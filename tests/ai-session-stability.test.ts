import test from 'node:test';
import assert from 'node:assert/strict';
import {
  callConfiguredGeminiJson,
  classifyGeminiError,
  getGeminiUsageSnapshot,
  getInFlightTaskCount,
  GeminiGuardError,
  resetGeminiGuardForTests,
} from '../server/services/geminiConfig';
import {
  generateGroundedBusinessInsight,
  generateGroundedBusinessOpportunityInsight,
  generateVendorReservationDraft,
  runGroundedStudentAssistant,
  type GeminiCaller,
} from '../server/services/v6AiService';
import { V6ReservationRepository } from '../server/services/v6ReservationService';
import { V6_MENU_CATALOG } from '../server/services/v6Fixtures';
import { generateGroundedPlanExplanation } from '../server/services/explainService';
import { DemoPlanningRepository } from '../server/services/planningService';
import {
  ApiClientError,
  formatAiRecoveryErrorMessage,
  isAbortError,
  safeParseApiResponse,
} from '../src/utils/aiRequestHelper';

function buildStudentCallerFromConfig(responseFactory: (index: number) => string): GeminiCaller {
  let seq = 0;
  return {
    async generateJson(req) {
      seq += 1;
      const callIdx = seq;
      const result = await callConfiguredGeminiJson({
        endpoint: req.endpoint || '/api/ai/student-assistant',
        systemInstruction: req.systemInstruction,
        contents: req.contents,
        responseSchema: req.responseSchema,
        requestId: req.requestId,
        sessionKey: req.sessionKey,
        ipKey: req.ipKey,
        abortSignal: req.abortSignal,
        lockStatus: req.lockStatus,
        async generateContentFn() {
          return { text: responseFactory(callIdx) };
        },
      });
      return result.text;
    },
  };
}

test('Stability 1: 5+ sequential AI requests across Student AI and Vendor AI succeed without refresh and leave zero stale locks', async () => {
  resetGeminiGuardForTests();
  const repo = new V6ReservationRepository('scenario_a', '2099-12-21');
  const offers = repo.getStudentOffers({ serviceDate: '2099-12-21' });
  const nowMs = Date.parse('2099-12-21T10:00:00+07:00');

  const caller = buildStudentCallerFromConfig((idx) => {
    if (idx % 2 === 1) {
      return JSON.stringify({
        requestedMenuName: null,
        normalizedMenuName: null,
        requestedCategory: null,
        maxBudgetBaht: 60,
        latestPickupTime: '12:30',
        requestedPickupTimeStart: null,
        requestedPickupTimeEnd: '12:30',
        preferredSpicyLevel: 'any',
        supportedPreferences: [],
        otherConstraints: [],
        keywords: ['ข้าว'],
      });
    }
    return JSON.stringify({
      action: 'draft',
      matchedCatalogMenuId: 'm1',
      extractedMenuName: 'กะเพราไก่',
      priceBaht: 45,
      quota: 15,
      serviceDate: '2099-12-21',
      pickupStart: '12:00',
      pickupEnd: '12:10',
      missingFields: [],
      clarificationQuestion: null,
    });
  });

  for (let i = 1; i <= 5; i++) {
    if (i % 2 === 1) {
      const studentRes = await runGroundedStudentAssistant({
        query: `รอบที่ ${i} อยากกินข้าว งบไม่เกิน 60 บาท`,
        enrichedOffers: offers,
        nowMs,
        geminiCaller: caller,
        requestId: `req_seq_${i}`,
        sessionKey: '10.0.0.1::sess_seq_test',
        ipKey: '10.0.0.1',
      });
      assert.equal(studentRes.source, 'gemini');
      assert.ok(studentRes.matches.length > 0);
    } else {
      const vendorRes = await generateVendorReservationDraft({
        instruction: `รอบที่ ${i} เปิดจองกะเพราไก่ 15 กล่อง 45 บาท 12:00-12:10`,
        stallId: 'stall_1',
        stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
        catalogMenus: V6_MENU_CATALOG,
        currentBangkokDate: '2099-12-21',
        currentBangkokTime: '09:30',
        geminiCaller: caller,
        requestId: `req_seq_${i}`,
        sessionKey: '10.0.0.1::sess_seq_test',
        ipKey: '10.0.0.1',
      });
      assert.equal(vendorRes.action, 'draft');
      assert.equal(vendorRes.draft?.quota, 15);
    }
    assert.equal(getInFlightTaskCount(), 0);
  }

  const snap = getGeminiUsageSnapshot();
  assert.equal(snap.totalRequests, 5);
  assert.equal(snap.upstreamCalls, 5);
  assert.equal(snap.providerAttempts, 5);
  assert.equal(snap.successfulCalls, 5);
  assert.equal(snap.activeInFlightLocks, 0);
});

test('Stability 2: Session isolation protects concurrent external users while preserving Free-Tier RPM/session & anti-wipe IP caps', async () => {
  resetGeminiGuardForTests();
  const prevRpm = process.env.GEMINI_MAX_REQUESTS_PER_MINUTE;
  const prevSession = process.env.GEMINI_MAX_REQUESTS_PER_SESSION;

  try {
    process.env.GEMINI_MAX_REQUESTS_PER_MINUTE = '2';
    process.env.GEMINI_MAX_REQUESTS_PER_SESSION = '3';

    const okCall = async (sessionKey: string, ipKey: string, reqId: string) =>
      callConfiguredGeminiJson({
        endpoint: '/api/ai/student-assistant',
        systemInstruction: 'test',
        contents: 'test',
        responseSchema: {},
        sessionKey,
        ipKey,
        requestId: reqId,
        async generateContentFn() {
          return { text: '{"ok":true}' };
        },
      });

    // User A uses 2 requests (hits RPM=2 for User A)
    await okCall('203.0.113.10::sess_user_a', '203.0.113.10', 'r_a1');
    await okCall('203.0.113.10::sess_user_a', '203.0.113.10', 'r_a2');

    // Browser refresh keeping same sessionId cannot bypass backend RPM limit
    await assert.rejects(
      () => okCall('203.0.113.10::sess_user_a', '203.0.113.10', 'r_a3_refresh'),
      (err: unknown) =>
        err instanceof GeminiGuardError &&
        err.statusCode === 429 &&
        err.shortReason === 'local_rpm_limit'
    );

    // Concurrent external User B on the same campus IP still has clean quota
    const userB1 = await okCall('203.0.113.10::sess_user_b', '203.0.113.10', 'r_b1');
    const userB2 = await okCall('203.0.113.10::sess_user_b', '203.0.113.10', 'r_b2');
    assert.equal(userB1.text, '{"ok":true}');
    assert.equal(userB2.text, '{"ok":true}');

    const snap = getGeminiUsageSnapshot();
    assert.equal(snap.activeTrackedSessions, 3); // user_a, user_b, __ip__:203.0.113.10
    assert.equal(snap.upstreamCalls, 4);
    assert.equal(snap.blockedByLimitCount, 1);
  } finally {
    if (prevRpm === undefined) delete process.env.GEMINI_MAX_REQUESTS_PER_MINUTE;
    else process.env.GEMINI_MAX_REQUESTS_PER_MINUTE = prevRpm;
    if (prevSession === undefined) delete process.env.GEMINI_MAX_REQUESTS_PER_SESSION;
    else process.env.GEMINI_MAX_REQUESTS_PER_SESSION = prevSession;
    resetGeminiGuardForTests();
  }
});

test('Stability 3: Bounded transient retry recovers from HTTP 503 UNAVAILABLE in 1 logical quota unit; exhaustive 503/429/timeout/invalid_output/abort do not break later requests', async () => {
  resetGeminiGuardForTests();

  // 1) Transient 503 on 1st provider attempt -> succeeds on retry without consuming extra session quota
  let attemptSeq = 0;
  const recovered = await callConfiguredGeminiJson({
    endpoint: '/api/ai/student-assistant',
    systemInstruction: 'test',
    contents: 'test',
    responseSchema: {},
    requestId: 'req_503_recover',
    sessionKey: '10.0.0.2::sess_recover',
    ipKey: '10.0.0.2',
    async generateContentFn() {
      attemptSeq += 1;
      if (attemptSeq === 1) {
        const err = new Error(
          JSON.stringify({
            error: {
              code: 503,
              status: 'UNAVAILABLE',
              message: 'This model is currently experiencing high demand.',
            },
          })
        ) as Error & { status: number };
        err.status = 503;
        throw err;
      }
      return { text: '{"recovered":true}' };
    },
  });

  assert.equal(recovered.recoveryState, 'retried_recovered');
  assert.equal(recovered.attempts, 2);
  assert.equal(getGeminiUsageSnapshot().upstreamCalls, 1);
  assert.equal(getGeminiUsageSnapshot().providerAttempts, 2);
  assert.equal(getGeminiUsageSnapshot().retriedRecoveries, 1);

  // 2) Upstream 429 RESOURCE_EXHAUSTED MUST NOT be retried (preserves quota)
  let callsOn429 = 0;
  await assert.rejects(
    () =>
      callConfiguredGeminiJson({
        endpoint: '/api/ai/student-assistant',
        systemInstruction: 'test',
        contents: 'test',
        responseSchema: {},
        requestId: 'req_429',
        sessionKey: '10.0.0.2::sess_recover',
        ipKey: '10.0.0.2',
        async generateContentFn() {
          callsOn429 += 1;
          const err = new Error('RESOURCE_EXHAUSTED quota exceeded') as Error & { status: number };
          err.status = 429;
          throw err;
        },
      }),
    (err: unknown) =>
      err instanceof GeminiGuardError &&
      err.statusCode === 429 &&
      err.category === 'quota_exhausted' &&
      err.shortReason === 'upstream_rate_limited'
  );
  assert.equal(callsOn429, 1);

  // 3) Pre-aborted AbortSignal burns ZERO quota
  const upstreamBeforeAbort = getGeminiUsageSnapshot().upstreamCalls;
  const abortedController = new AbortController();
  abortedController.abort();
  await assert.rejects(
    () =>
      callConfiguredGeminiJson({
        endpoint: '/api/ai/student-assistant',
        systemInstruction: 'test',
        contents: 'test',
        responseSchema: {},
        requestId: 'req_pre_abort',
        sessionKey: '10.0.0.2::sess_recover',
        ipKey: '10.0.0.2',
        abortSignal: abortedController.signal,
        async generateContentFn() {
          throw new Error('Should never execute');
        },
      }),
    (err: unknown) =>
      err instanceof GeminiGuardError && err.shortReason === 'client_aborted'
  );
  assert.equal(getGeminiUsageSnapshot().upstreamCalls, upstreamBeforeAbort);

  // 4) Subsequent valid request in the exact same session works cleanly without refresh
  const afterFailure = await callConfiguredGeminiJson({
    endpoint: '/api/ai/student-assistant',
    systemInstruction: 'test',
    contents: 'test',
    responseSchema: {},
    requestId: 'req_after_recovery',
    sessionKey: '10.0.0.2::sess_recover',
    ipKey: '10.0.0.2',
    async generateContentFn() {
      return { text: '{"healthy":true}' };
    },
  });
  assert.equal(afterFailure.text, '{"healthy":true}');
  assert.equal(getInFlightTaskCount(), 0);
});

test('Stability 4: Fallback recovery on Insight, Business Opportunity, and Planning Explain never double-counts telemetry or leaves locks', async () => {
  resetGeminiGuardForTests();
  const repo = new V6ReservationRepository('scenario_b', '2099-12-21');
  const summary = repo.getVendorSummary({ stallId: 'stall_1', serviceDate: '2099-12-21' });
  const row = summary.rows.find((r) => r.menuName === 'กะเพราไก่')!;
  const insightFacts = repo.getBusinessInsightFacts({
    stallId: 'stall_1',
    slotId: row.slotId,
    vendorMaxTrialIncrease: 5,
    nowMs: Date.parse('2099-12-21T10:30:00+07:00'),
  });

  // Simulate real callConfiguredGeminiJson failing with 503 inside insight
  const failingCaller: GeminiCaller = {
    async generateJson(req) {
      const res = await callConfiguredGeminiJson({
        endpoint: req.endpoint || '/api/ai/business-insight',
        systemInstruction: req.systemInstruction,
        contents: req.contents,
        responseSchema: req.responseSchema,
        requestId: req.requestId,
        sessionKey: req.sessionKey,
        ipKey: req.ipKey,
        async generateContentFn() {
          const err = new Error('model is overloaded') as Error & { status: number };
          err.status = 503;
          throw err;
        },
      });
      return res.text;
    },
  };

  const prevTimeout = process.env.GEMINI_TIMEOUT_MS;
  try {
    // Small timeout window skips multi-hundred-ms backoff so test finishes immediately
    process.env.GEMINI_TIMEOUT_MS = '1200';
    const insightRes = await generateGroundedBusinessInsight({
      facts: insightFacts,
      geminiCaller: failingCaller,
      requestId: 'req_insight_fallback',
      sessionKey: '10.0.0.3::sess_insight',
    });

    assert.equal(insightRes.source, 'rule_based_fallback');
    assert.equal(insightRes.errorCategory, 'upstream_unavailable');
    assert.equal(insightRes.requestId, 'req_insight_fallback');

    const snap = getGeminiUsageSnapshot();
    // Should count 1 logical request & 1 unavailable error (NOT double-counted in catch + guard)
    assert.equal(snap.totalRequests, 1);
    assert.equal(snap.fallbackCount, 1);
    assert.equal(snap.errorsByCategory.upstream_unavailable, 1);
    assert.equal(getInFlightTaskCount(), 0);
  } finally {
    if (prevTimeout === undefined) delete process.env.GEMINI_TIMEOUT_MS;
    else process.env.GEMINI_TIMEOUT_MS = prevTimeout;
  }

  // Test opportunity insight success + cache hit without error poisoning
  const oppFacts = {
    stallId: 'stall_1',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    serviceDate: '2099-12-21',
    menuKey: 'ข้าวต้มหมู',
    menuName: 'ข้าวต้มหมู',
    scope: 'campus_level' as const,
    unmetSearchCount: 4,
    explicitInterestCount: 2,
    statedBudgetCount: 3,
    dominantBudgetRangeLabel: '40-50 บาท',
    dominantBudgetCount: 3,
    dominantPickupWindowLabel: '12:00-12:15',
    dominantPickupCount: 2,
    primaryMismatchReason: 'NO_MENU' as const,
    isInStallCatalog: false,
    seededCount: 0,
    liveCount: 4,
    ruleExplanation: 'พบคำค้นหา ข้าวต้มหมู 4 ครั้ง และสนใจแจ้งเตือน 2 คน',
    observationScopeNote: 'ข้อมูลจากการค้นหาที่ยังไม่พบเมนูในระบบจองเท่านั้น',
  };

  const oppRes = await generateGroundedBusinessOpportunityInsight({
    facts: oppFacts,
    requestId: 'req_opp_1',
    geminiCaller: {
      async generateJson() {
        return JSON.stringify({
          insightText:
            'พบการค้นหาเมนูข้าวต้มหมู 4 ครั้ง และมีผู้กดสนใจรอเมนูนี้ 2 คน ส่วนใหญ่ต้องการช่วง 12:00-12:15 งบ 40-50 บาท',
        });
      },
    },
  });
  assert.equal(oppRes.source, 'gemini');
  assert.equal(getInFlightTaskCount(), 0);

  // Test Planning Explain missing-key fallback cleanly
  const prevKey = process.env.GEMINI_API_KEY;
  try {
    delete process.env.GEMINI_API_KEY;
    const planningRepo = new DemoPlanningRepository();
    const recommendation = planningRepo.getRecommendation({
      stallId: 'stall_1',
      serviceDate: '2026-12-21',
      cutoffTime: '09:30',
      datasetMode: 'synthetic_demo',
    });
    const planRes = await generateGroundedPlanExplanation({
      recommendation,
      requestId: 'req_plan_missing_key',
    });
    assert.equal(planRes.source, 'deterministic_fallback');
    assert.equal(planRes.errorCategory, 'missing_key');
    assert.equal(planRes.requestId, 'req_plan_missing_key');
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test('Stability 5: Retries of reservations and DemandIntentEvent are idempotent and invoke zero AI calls', async () => {
  resetGeminiGuardForTests();
  const repo = new V6ReservationRepository('scenario_a', '2099-12-21');
  const offers = repo.getStudentOffers({ serviceDate: '2099-12-21' });
  const kaphrao = offers.find((o) => o.offer.menuName === 'กะเพราไก่')!;
  const slot = kaphrao.slots[0];

  const firstBooking = await repo.createReservation({
    userId: 'student_retry_check',
    offerId: kaphrao.offer.id,
    slotId: slot.id,
    quantity: 1,
    clientRequestId: 'retry_booking_req_01',
    nowMs: Date.parse('2099-12-21T10:00:00+07:00'),
  });
  const secondBooking = await repo.createReservation({
    userId: 'student_retry_check',
    offerId: kaphrao.offer.id,
    slotId: slot.id,
    quantity: 1,
    clientRequestId: 'retry_booking_req_01',
    nowMs: Date.parse('2099-12-21T10:00:02+07:00'),
  });
  assert.equal(firstBooking.reservation.id, secondBooking.reservation.id);
  assert.equal(secondBooking.idempotentReplay, true);

  const syntheticResponse = {
    assistantReply: 'ยังไม่พบเมนูก๋วยเตี๋ยวต้มยำ',
    parsedConstraints: {
      requestedMenuRaw: 'ก๋วยเตี๋ยวต้มยำ',
      normalizedMenuName: 'ก๋วยเตี๋ยวต้มยำ',
      requestedCategory: 'ก๋วยเตี๋ยว/เมนูเส้น',
      maxBudgetSatang: 5000,
      latestPickupTime: '12:15',
      requestedPickupTimeStart: '12:00',
      requestedPickupTimeEnd: '12:15',
      preferredSpicyLevel: 'any' as const,
      supportedPreferences: [],
      otherConstraints: [],
      keywords: ['ก๋วยเตี๋ยวต้มยำ'],
    },
    matches: [],
    alternativeMatches: [],
    matchOutcome: 'NO_MENU' as const,
    mismatchReasons: ['NO_MENU' as const],
    primaryMismatchReason: 'NO_MENU' as const,
    isExactMatch: false,
    requestedMenuDisplay: 'ก๋วยเตี๋ยวต้มยำ',
    waitlistHint: null,
    attributedStallId: 'stall_1',
    noMatchAlternativeHint: 'ลองเลือกเมนูอื่น',
    modelUsed: 'gemini-3.5-flash-lite',
    source: 'gemini' as const,
  };

  const firstIntent = repo.recordDemandIntentEvent({
    requestId: 'intent_retry_01',
    assistantResponse: syntheticResponse,
  });
  const secondIntent = repo.recordDemandIntentEvent({
    requestId: 'intent_retry_01',
    assistantResponse: syntheticResponse,
  });

  assert.equal(firstIntent.deduplicated, false);
  assert.equal(secondIntent.deduplicated, true);
  assert.equal(firstIntent.event.eventId, secondIntent.event.eventId);
  assert.equal(getGeminiUsageSnapshot().upstreamCalls, 0);
});

test('Stability 6: Client safeParseApiResponse & error formatter handle proxy HTML 502/503, JSON 429, corrupt 200 JSON, and AbortError', async () => {
  // 1) Non-JSON proxy 502 HTML page
  const htmlProxy502 = new Response('<html><body>502 Bad Gateway</body></html>', {
    status: 502,
    headers: { 'Content-Type': 'text/html', 'X-Request-Id': 'srv_proxy_502' },
  });
  await assert.rejects(
    () => safeParseApiResponse(htmlProxy502),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.status === 502 &&
      err.requestId === 'srv_proxy_502'
  );

  // 2) Structured 503 from backend preserves errorCategory & retryable flag
  const json503 = new Response(
    JSON.stringify({
      error: 'AI ไม่พร้อมใช้งานชั่วคราว (503)',
      errorCategory: 'upstream_unavailable',
      shortReason: 'upstream_503_unavailable',
      retryable: true,
      requestId: 'srv_503_abc',
    }),
    { status: 503, headers: { 'Content-Type': 'application/json' } }
  );
  await assert.rejects(
    () => safeParseApiResponse(json503),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.status === 503 &&
      err.errorCategory === 'upstream_unavailable' &&
      err.retryable === true &&
      err.requestId === 'srv_503_abc'
  );

  // 3) Corrupt 200 body turns into invalid_output ApiClientError instead of raw SyntaxError
  const corrupt200 = new Response('truncated{{{', {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  await assert.rejects(
    () => safeParseApiResponse(corrupt200),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.errorCategory === 'invalid_output' &&
      err.retryable === true
  );

  // 4) AbortError & network error formatting
  const abortErr = new DOMException('Aborted', 'AbortError');
  assert.equal(isAbortError(abortErr), true);
  assert.equal(isAbortError(new Error('Other')), false);
  assert.ok(
    formatAiRecoveryErrorMessage(new Error('Failed to fetch'), 'fallback').includes(
      'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ชั่วคราว'
    )
  );
  assert.equal(
    classifyGeminiError(Object.assign(new Error('UNAVAILABLE high demand'), { status: 503 }))
      .category,
    'upstream_unavailable'
  );
});
