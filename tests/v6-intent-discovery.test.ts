import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVendorDemandDiscoverySummary,
  classifyStudentIntentAgainstCatalog,
  normalizeRequestedMenuName,
} from '../src/domain/v6Intent';
import type { DemandIntentEvent, StudentConstraintParse } from '../src/domain/v6Types';
import { V6ReservationRepository } from '../server/services/v6ReservationService';
import {
  GeminiCaller,
  generateGroundedBusinessOpportunityInsight,
  runGroundedStudentAssistant,
  validateOpportunityInsightAgainstFacts,
} from '../server/services/v6AiService';
import { resetGeminiGuardForTests } from '../server/services/geminiConfig';

function makeStaticCaller(jsonResponse: string): {
  caller: GeminiCaller;
  getCallCount: () => number;
} {
  let calls = 0;
  return {
    getCallCount: () => calls,
    caller: {
      async generateJson() {
        calls += 1;
        return jsonResponse;
      },
    },
  };
}

// ============================================================================
// 1. Single-Call Student Extraction + Unknown Preservation
// ============================================================================

test('V6.3: Student assistant uses strictly 1 Gemini call and preserves missing fields as null', async () => {
  resetGeminiGuardForTests();
  const repo = new V6ReservationRepository('scenario_c', '2099-12-21');
  const offers = repo.getStudentOffers({ serviceDate: '2099-12-21' });

  const mock = makeStaticCaller(
    JSON.stringify({
      requestedMenuName: 'สุกี้น้ำ',
      normalizedMenuName: 'สุกี้น้ำ',
      requestedCategory: 'ก๋วยเตี๋ยว/เมนูเส้น',
      maxBudgetBaht: null,
      latestPickupTime: null,
      requestedPickupTimeStart: null,
      requestedPickupTimeEnd: null,
      preferredSpicyLevel: 'any',
      supportedPreferences: [],
      otherConstraints: [],
      keywords: ['สุกี้น้ำ'],
    })
  );

  const response = await runGroundedStudentAssistant({
    query: 'อยากกินสุกี้น้ำ (single call test)',
    enrichedOffers: offers,
    nowMs: Date.parse('2099-12-21T10:00:00+07:00'),
    geminiCaller: mock.caller,
  });

  assert.equal(mock.getCallCount(), 1);
  assert.equal(response.parsedConstraints.normalizedMenuName, 'สุกี้น้ำ');
  assert.equal(response.parsedConstraints.maxBudgetSatang, null);
  assert.equal(response.parsedConstraints.latestPickupTime, null);
  assert.equal(response.parsedConstraints.preferredSpicyLevel, 'any');
  assert.equal(response.matchOutcome, 'NO_MENU');
  assert.equal(response.isExactMatch, false);
  assert.equal(response.matches.length, 0);
  assert.match(response.assistantReply, /ยังไม่พบเมนูสุกี้น้ำ/);
});

// ============================================================================
// 2. Deterministic Catalog Classification & Honest Alternatives
// ============================================================================

test('V6.3: Deterministic classifier distinguishes EXACT_MATCH, NO_MENU, FULLY_BOOKED, BUDGET_MISMATCH, PICKUP_TIME_MISMATCH, PREFERENCE_MISMATCH, and UNKNOWN', async () => {
  const repo = new V6ReservationRepository('scenario_a', '2099-12-21');
  const baseOffers = repo.getStudentOffers({ serviceDate: '2099-12-21' });
  const nowMs = Date.parse('2099-12-21T10:00:00+07:00');

  // EXACT_MATCH: ข้าวไก่กระเทียม (45 THB, non_spicy, 12:00-12:10) within 50 THB & <= 12:15
  const exact = classifyStudentIntentAgainstCatalog({
    constraints: {
      requestedMenuRaw: 'ข้าวไก่กระเทียม',
      normalizedMenuName: 'ข้าวไก่กระเทียม',
      maxBudgetSatang: 5000,
      latestPickupTime: '12:15',
      preferredSpicyLevel: 'non_spicy',
      keywords: ['ข้าวไก่กระเทียม'],
    },
    enrichedOffers: baseOffers,
    nowMs,
  });
  assert.equal(exact.matchOutcome, 'EXACT_MATCH');
  assert.equal(exact.isExactMatch, true);
  assert.ok(exact.exactCandidates.length >= 1);

  // NO_MENU: สุกี้น้ำ (not in catalog), returns genuine alternatives but NEVER marks exact
  const noMenu = classifyStudentIntentAgainstCatalog({
    constraints: {
      requestedMenuRaw: 'สุกี้น้ำ',
      normalizedMenuName: 'สุกี้น้ำ',
      maxBudgetSatang: 5000,
      latestPickupTime: '12:30',
      preferredSpicyLevel: 'any',
      keywords: ['สุกี้น้ำ'],
    },
    enrichedOffers: baseOffers,
    nowMs,
  });
  assert.equal(noMenu.matchOutcome, 'NO_MENU');
  assert.equal(noMenu.primaryMismatchReason, 'NO_MENU');
  assert.equal(noMenu.isExactMatch, false);
  assert.equal(noMenu.exactCandidates.length, 0);
  assert.ok(noMenu.alternativeCandidates.length > 0);

  // BUDGET_MISMATCH: กะเพราไก่ (45 THB) when max budget = 35 THB
  const budgetMismatch = classifyStudentIntentAgainstCatalog({
    constraints: {
      requestedMenuRaw: 'กะเพราไก่',
      normalizedMenuName: 'กะเพราไก่',
      maxBudgetSatang: 3500,
      latestPickupTime: null,
      preferredSpicyLevel: 'any',
      keywords: ['กะเพราไก่'],
    },
    enrichedOffers: baseOffers,
    nowMs,
  });
  assert.equal(budgetMismatch.matchOutcome, 'BUDGET_MISMATCH');
  assert.equal(budgetMismatch.primaryMismatchReason, 'BUDGET_MISMATCH');
  assert.equal(budgetMismatch.isExactMatch, false);
  assert.equal(budgetMismatch.attributedStallId, 'stall_1');

  // PICKUP_TIME_MISMATCH: กะเพราไก่ (slot ends 12:10) when student wants before 11:50
  const timeMismatch = classifyStudentIntentAgainstCatalog({
    constraints: {
      requestedMenuRaw: 'กะเพราไก่',
      normalizedMenuName: 'กะเพราไก่',
      maxBudgetSatang: 6000,
      latestPickupTime: '11:50',
      preferredSpicyLevel: 'any',
      keywords: ['กะเพราไก่'],
    },
    enrichedOffers: baseOffers,
    nowMs,
  });
  assert.equal(timeMismatch.matchOutcome, 'PICKUP_TIME_MISMATCH');
  assert.equal(timeMismatch.primaryMismatchReason, 'PICKUP_TIME_MISMATCH');
  assert.equal(timeMismatch.isExactMatch, false);

  // PREFERENCE_MISMATCH: กะเพราไก่ (spicy) when student strictly wants non_spicy
  const prefMismatch = classifyStudentIntentAgainstCatalog({
    constraints: {
      requestedMenuRaw: 'กะเพราไก่',
      normalizedMenuName: 'กะเพราไก่',
      maxBudgetSatang: 6000,
      latestPickupTime: null,
      preferredSpicyLevel: 'non_spicy',
      keywords: ['กะเพราไก่'],
    },
    enrichedOffers: baseOffers,
    nowMs,
  });
  assert.equal(prefMismatch.matchOutcome, 'PREFERENCE_MISMATCH');
  assert.equal(prefMismatch.primaryMismatchReason, 'PREFERENCE_MISMATCH');
  assert.equal(prefMismatch.isExactMatch, false);

  // FULLY_BOOKED: Scenario B has กะเพราไก่ full (0/10 available)
  const repoB = new V6ReservationRepository('scenario_b', '2099-12-21');
  const offersB = repoB.getStudentOffers({ serviceDate: '2099-12-21' });
  const fullyBooked = classifyStudentIntentAgainstCatalog({
    constraints: {
      requestedMenuRaw: 'กะเพราไก่',
      normalizedMenuName: 'กะเพราไก่',
      maxBudgetSatang: 6000,
      latestPickupTime: null,
      preferredSpicyLevel: 'any',
      keywords: ['กะเพราไก่'],
    },
    enrichedOffers: offersB,
    nowMs,
  });
  assert.equal(fullyBooked.matchOutcome, 'FULLY_BOOKED');
  assert.equal(fullyBooked.primaryMismatchReason, 'FULLY_BOOKED');
  assert.ok(fullyBooked.waitlistHint !== null);
  assert.equal(fullyBooked.waitlistHint?.menuName, 'กะเพราไก่');

  // UNKNOWN: Empty/unusable query with empty catalog
  const unknownRes = classifyStudentIntentAgainstCatalog({
    constraints: {
      requestedMenuRaw: null,
      normalizedMenuName: null,
      maxBudgetSatang: null,
      latestPickupTime: null,
      preferredSpicyLevel: 'any',
      keywords: [],
    },
    enrichedOffers: [],
    nowMs,
  });
  assert.equal(unknownRes.matchOutcome, 'UNKNOWN');
  assert.equal(unknownRes.primaryMismatchReason, 'UNKNOWN');
});

// ============================================================================
// 3. Storage Deduplication, Opt-out, API Failure Exclusion, Zero PII
// ============================================================================

test('V6.3: DemandIntentEvent deduplicates by requestId, never stores PII, and respects failures/opt-out', async () => {
  const repo = new V6ReservationRepository('scenario_a', '2099-12-21');
  const offers = repo.getStudentOffers({ serviceDate: '2099-12-21' });

  const mock = makeStaticCaller(
    JSON.stringify({
      requestedMenuName: 'สุกี้น้ำ',
      normalizedMenuName: 'สุกี้น้ำ',
      requestedCategory: 'ก๋วยเตี๋ยว/เมนูเส้น',
      maxBudgetBaht: 50,
      latestPickupTime: '12:30',
      preferredSpicyLevel: 'any',
      keywords: ['สุกี้น้ำ'],
    })
  );

  const assistantRes = await runGroundedStudentAssistant({
    query: 'อยากกินสุกี้น้ำ งบ 50 บาท รับก่อน 12:30 (dedupe test)',
    enrichedOffers: offers,
    nowMs: Date.parse('2099-12-21T10:00:00+07:00'),
    geminiCaller: mock.caller,
  });

  // First record
  const first = repo.recordDemandIntentEvent({
    requestId: 'req_unique_001',
    serviceDate: '2099-12-21',
    datasetMode: 'synthetic_demo',
    assistantResponse: assistantRes,
    isSeededDemo: false,
  });
  // Replay with same requestId -> deduplicated
  const second = repo.recordDemandIntentEvent({
    requestId: 'req_unique_001',
    serviceDate: '2099-12-21',
    datasetMode: 'synthetic_demo',
    assistantResponse: assistantRes,
    isSeededDemo: false,
  });

  assert.equal(first.deduplicated, false);
  assert.equal(second.deduplicated, true);
  assert.equal(first.event.eventId, second.event.eventId);

  const storedEvents = repo.listDemandIntentEvents('synthetic_demo');
  assert.equal(storedEvents.length, 1);

  // Zero PII verification on stored event
  const serialized = JSON.stringify(storedEvents[0]);
  assert.doesNotMatch(serialized, /userId|email|phone|student_name|สมชาย/i);
  assert.equal((storedEvents[0] as unknown as Record<string, unknown>).rawQuery, undefined);

  // Gemini error must NOT produce an event when caller throws
  resetGeminiGuardForTests();
  const failingCaller: GeminiCaller = {
    async generateJson() {
      throw new Error('429 RESOURCE_EXHAUSTED');
    },
  };
  await assert.rejects(() =>
    runGroundedStudentAssistant({
      query: 'อยากกินผัดซีอิ๊ว 50 บาท (error test)',
      enrichedOffers: offers,
      geminiCaller: failingCaller,
    })
  );
  assert.equal(repo.listDemandIntentEvents('synthetic_demo').length, 1);
});

// ============================================================================
// 4. Explicit Interest Opt-In Separation & No Double Counting
// ============================================================================

test('V6.3: Explicit interest updates intent event cleanly without creating reservations or double-counting search totals', async () => {
  const repo = new V6ReservationRepository('scenario_a', '2099-12-21');
  const offers = repo.getStudentOffers({ serviceDate: '2099-12-21' });
  const mock = makeStaticCaller(
    JSON.stringify({
      requestedMenuName: 'สุกี้น้ำ',
      normalizedMenuName: 'สุกี้น้ำ',
      requestedCategory: 'ก๋วยเตี๋ยว/เมนูเส้น',
      maxBudgetBaht: 50,
      latestPickupTime: '12:30',
      preferredSpicyLevel: 'any',
      keywords: ['สุกี้น้ำ'],
    })
  );

  const assistantRes = await runGroundedStudentAssistant({
    query: 'อยากกินสุกี้น้ำ งบ 50 บาท รับก่อน 12:30 (interest test)',
    enrichedOffers: offers,
    nowMs: Date.parse('2099-12-21T10:00:00+07:00'),
    geminiCaller: mock.caller,
  });

  const stored = repo.recordDemandIntentEvent({
    requestId: 'req_interest_001',
    serviceDate: '2099-12-21',
    datasetMode: 'synthetic_demo',
    assistantResponse: assistantRes,
  });

  const vendorBefore = repo.getVendorSummary({
    stallId: 'stall_1',
    serviceDate: '2099-12-21',
  });

  // Express explicit interest
  const firstClick = repo.expressIntentInterest({
    eventId: stored.event.eventId,
    serviceDate: '2099-12-21',
    datasetMode: 'synthetic_demo',
  });
  assert.equal(firstClick.alreadyExpressed, false);
  assert.equal(firstClick.event.explicitInterestStatus, 'expressed');

  // Re-click is idempotent
  const secondClick = repo.expressIntentInterest({
    eventId: stored.event.eventId,
    serviceDate: '2099-12-21',
    datasetMode: 'synthetic_demo',
  });
  assert.equal(secondClick.alreadyExpressed, true);

  // Confirmed reservations & waitlist untouched
  const vendorAfter = repo.getVendorSummary({
    stallId: 'stall_1',
    serviceDate: '2099-12-21',
  });
  assert.equal(vendorAfter.totalAllocatedQty, vendorBefore.totalAllocatedQty);
  assert.equal(
    vendorAfter.totalActiveInterestedUsers,
    vendorBefore.totalActiveInterestedUsers
  );

  // Demand summary keeps unmetSearchCount = 1 and explicitInterestCount = 1 strictly separate
  const discovery = repo.getVendorDemandDiscoverySummary({
    stallId: 'stall_1',
    serviceDate: '2099-12-21',
  });
  assert.equal(discovery.totalProcessedSearches, 1);
  assert.equal(discovery.unmetSearchCount, 1);
  assert.equal(discovery.explicitInterestCount, 1);
});

// ============================================================================
// 5. Vendor Demand Discovery Aggregation Math & Unknown Exclusion
// ============================================================================

test('V6.3: Vendor discovery summary sums reasonBreakdown strictly to unmetSearchCount and excludes unknown budgets from stated percentages', () => {
  const sampleEvents: DemandIntentEvent[] = [
    {
      eventId: 'e1',
      requestId: 'r1',
      timestamp: '2099-12-21T10:00:00+07:00',
      serviceDate: '2099-12-21',
      normalizedMenu: 'สุกี้น้ำ',
      requestedCategory: 'ก๋วยเตี๋ยว/เมนูเส้น',
      maxBudgetSatang: 5000,
      requestedPickupTime: '12:20',
      nonSensitivePreferences: [],
      matchOutcome: 'NO_MENU',
      mismatchReasons: ['NO_MENU'],
      primaryMismatchReason: 'NO_MENU',
      matchedOfferIds: [],
      explicitInterestStatus: 'expressed',
      attributedStallId: null,
      isSeededDemo: true,
      datasetMode: 'synthetic_demo',
    },
    {
      eventId: 'e2',
      requestId: 'r2',
      timestamp: '2099-12-21T10:05:00+07:00',
      serviceDate: '2099-12-21',
      normalizedMenu: 'สุกี้น้ำ',
      requestedCategory: 'ก๋วยเตี๋ยว/เมนูเส้น',
      maxBudgetSatang: null, // unknown budget!
      requestedPickupTime: null,
      nonSensitivePreferences: [],
      matchOutcome: 'NO_MENU',
      mismatchReasons: ['NO_MENU'],
      primaryMismatchReason: 'NO_MENU',
      matchedOfferIds: [],
      explicitInterestStatus: 'none',
      attributedStallId: null,
      isSeededDemo: false,
      datasetMode: 'synthetic_demo',
    },
    {
      eventId: 'e3',
      requestId: 'r3',
      timestamp: '2099-12-21T10:10:00+07:00',
      serviceDate: '2099-12-21',
      normalizedMenu: 'ข้าวผัดต้มยำทะเลแห้ง',
      requestedCategory: 'อาหารตามสั่ง',
      maxBudgetSatang: 4500,
      requestedPickupTime: '11:45',
      nonSensitivePreferences: [],
      matchOutcome: 'BUDGET_MISMATCH',
      mismatchReasons: ['BUDGET_MISMATCH'],
      primaryMismatchReason: 'BUDGET_MISMATCH',
      matchedOfferIds: [],
      explicitInterestStatus: 'none',
      attributedStallId: 'stall_1',
      isSeededDemo: true,
      datasetMode: 'synthetic_demo',
    },
    {
      eventId: 'e4',
      requestId: 'r4',
      timestamp: '2099-12-21T10:15:00+07:00',
      serviceDate: '2099-12-21',
      normalizedMenu: 'กะเพราไก่',
      requestedCategory: 'อาหารตามสั่ง',
      maxBudgetSatang: 5000,
      requestedPickupTime: '12:10',
      nonSensitivePreferences: [],
      matchOutcome: 'EXACT_MATCH',
      mismatchReasons: [],
      primaryMismatchReason: null,
      matchedOfferIds: ['offer_1'],
      explicitInterestStatus: 'none',
      attributedStallId: 'stall_1',
      isSeededDemo: true,
      datasetMode: 'synthetic_demo',
    },
  ];

  const summary = buildVendorDemandDiscoverySummary({
    stallId: 'stall_1',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    serviceDate: '2099-12-21',
    datasetMode: 'synthetic_demo',
    events: sampleEvents,
  });

  assert.equal(summary.totalProcessedSearches, 4);
  assert.equal(summary.exactMatchCount, 1);
  assert.equal(summary.unmetSearchCount, 3);
  assert.equal(summary.explicitInterestCount, 1);
  assert.equal(summary.seededDemoEventCount, 3);
  assert.equal(summary.liveEventCount, 1);
  assert.equal(summary.campusLevelUnmetCount, 2);
  assert.equal(summary.storeSpecificUnmetCount, 1);

  const reasonSum = summary.reasonBreakdown.reduce((acc, item) => acc + item.count, 0);
  assert.equal(reasonSum, summary.unmetSearchCount);

  const suki = summary.topUnavailableMenus.find((m) => m.menuKey === 'สุกี้น้ำ')!;
  assert.equal(suki.unmetSearchCount, 2);
  assert.equal(suki.statedBudgetCount, 1);
  assert.equal(suki.unknownBudgetCount, 1);
  assert.equal(suki.budgetBuckets[0].pct, 100); // 100% of stated budgets, NOT 50%
});

// ============================================================================
// 6. Business Opportunity AI Insight Caching, Validation & Fallback
// ============================================================================

test('V6.3: Business opportunity AI caches unchanged facts, invalidates on update, rejects hallucinated sums/profit, and falls back gracefully', async () => {
  resetGeminiGuardForTests();
  const repo = new V6ReservationRepository('scenario_c', '2099-12-21');
  const facts = repo.getBusinessOpportunityFacts({
    stallId: 'stall_1',
    menuKey: 'สุกี้น้ำ',
    serviceDate: '2099-12-21',
  });

  assert.equal(facts.unmetSearchCount, 14);
  assert.equal(facts.explicitInterestCount, 4);

  let callCount = 0;
  const goodCaller: GeminiCaller = {
    async generateJson() {
      callCount += 1;
      return JSON.stringify({
        insightText:
          'มีคำค้นหาสุกี้น้ำที่ยังไม่มีเมนูเปิดจอง 14 ครั้ง และมีผู้กดแจ้งความสนใจแยกต่างหาก 4 ครั้ง โดย 9 จาก 12 คำค้นหาที่ระบุงบอยู่ในช่วง 41–50 บาท หากร้านพร้อมทำเพิ่มสามารถทดลองสร้างรายการเปิดจองเพื่อทดสอบความสนใจได้',
      });
    },
  };

  const first = await generateGroundedBusinessOpportunityInsight({
    facts,
    geminiCaller: goodCaller,
  });
  const second = await generateGroundedBusinessOpportunityInsight({
    facts,
    geminiCaller: goodCaller,
  });

  assert.equal(first.source, 'gemini');
  assert.equal(second.source, 'gemini_cached');
  assert.equal(callCount, 1);

  // Cache invalidates when new search arrives
  const updatedFacts = { ...facts, unmetSearchCount: 15 };
  const third = await generateGroundedBusinessOpportunityInsight({
    facts: updatedFacts,
    geminiCaller: goodCaller,
  });
  assert.equal(third.source, 'gemini');
  assert.equal(callCount, 2);

  // Reject hallucinated sum (14 + 4 = 18) or unverified profit claims
  const badSumCheck = validateOpportunityInsightAgainstFacts(
    'มีดีมานด์รวม 18 จานสำหรับสุกี้น้ำแน่นอน',
    facts
  );
  assert.equal(badSumCheck.valid, false);

  const badProfitCheck = validateOpportunityInsightAgainstFacts(
    'เปิดขายสุกี้น้ำจะทำกำไรเพิ่ม 35% ทันที',
    facts
  );
  assert.equal(badProfitCheck.valid, false);

  // Throwing Gemini degrades cleanly to rule-based fallback
  const failingCaller: GeminiCaller = {
    async generateJson() {
      throw new Error('503 SERVICE_UNAVAILABLE');
    },
  };
  const fallback = await generateGroundedBusinessOpportunityInsight({
    facts,
    geminiCaller: failingCaller,
    bypassCache: true,
  });
  assert.equal(fallback.source, 'rule_based_fallback');
  assert.match(fallback.insightText, /สุกี้น้ำ/);
});

// ============================================================================
// 7. Scenario C End-to-End & Scenarios A/B Preservation
// ============================================================================

test('V6.3: Demo Scenario C seeds realistic unmet intent while Scenarios A and B keep clean zero seeded intent events', () => {
  const repoA = new V6ReservationRepository('scenario_a', '2099-12-21');
  assert.equal(
    repoA.getVendorDemandDiscoverySummary({ stallId: 'stall_1', serviceDate: '2099-12-21' })
      .totalProcessedSearches,
    0
  );

  const repoB = new V6ReservationRepository('scenario_b', '2099-12-21');
  assert.equal(
    repoB.getVendorDemandDiscoverySummary({ stallId: 'stall_1', serviceDate: '2099-12-21' })
      .totalProcessedSearches,
    0
  );

  const repoC = new V6ReservationRepository('scenario_c', '2099-12-21');
  const offersC = repoC.getStudentOffers({ serviceDate: '2099-12-21' });
  assert.equal(
    offersC.some((o) => normalizeRequestedMenuName(o.offer.menuName) === 'สุกี้น้ำ'),
    false
  );
  assert.equal(
    offersC.some((o) => normalizeRequestedMenuName(o.offer.menuName) === 'ราดหน้าทะเล'),
    false
  );

  const discoveryC = repoC.getVendorDemandDiscoverySummary({
    stallId: 'stall_1',
    serviceDate: '2099-12-21',
  });
  assert.equal(discoveryC.totalProcessedSearches, 24);
  assert.equal(discoveryC.exactMatchCount, 2);
  assert.equal(discoveryC.unmetSearchCount, 22);
  assert.equal(discoveryC.explicitInterestCount, 6);
  assert.equal(discoveryC.seededDemoEventCount, 24);
  assert.equal(discoveryC.topUnavailableMenus[0].menuName, 'สุกี้น้ำ');
  assert.equal(discoveryC.topUnavailableMenus[0].unmetSearchCount, 14);
  assert.equal(discoveryC.topUnavailableMenus[0].explicitInterestCount, 4);

  const sumReasonsC = discoveryC.reasonBreakdown.reduce((sum, r) => sum + r.count, 0);
  assert.equal(sumReasonsC, discoveryC.unmetSearchCount);
});
