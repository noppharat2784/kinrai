import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export const DEFAULT_GEMINI_MODEL_ID = 'gemini-3.5-flash-lite';

export type GeminiErrorCategory =
  | 'missing_key'
  | 'permission_denied'
  | 'quota_exhausted'
  | 'upstream_unavailable'
  | 'model_unavailable'
  | 'timeout'
  | 'network_error'
  | 'invalid_output'
  | 'upstream_error';

export type RateLimiterDecision =
  | 'allowed'
  | 'blocked_rpm'
  | 'blocked_session'
  | 'bypassed_cache'
  | 'bypassed_validation'
  | 'blocked_missing_key';

export type CacheStatus = 'hit' | 'miss' | 'bypass';
export type LockStatus = 'acquired' | 'coalesced' | 'released' | 'none';
export type RecoveryState = 'none' | 'retried_recovered' | 'fallback' | 'failed';

export const FRIENDLY_AI_UNAVAILABLE_THAI =
  'AI ไม่พร้อมใช้งานชั่วคราว คุณยังสามารถใช้งานระบบจองได้ตามปกติ';

export class GeminiGuardError extends Error {
  statusCode: number;
  category: GeminiErrorCategory;
  shortReason: string;
  retryable: boolean;

  constructor(
    statusCode: number,
    message: string,
    category: GeminiErrorCategory,
    shortReason = '',
    retryable = false
  ) {
    super(message);
    this.name = 'GeminiGuardError';
    this.statusCode = statusCode;
    this.category = category;
    this.shortReason = shortReason;
    this.retryable = retryable;
  }
}

export function getConfiguredGeminiModelId(): string {
  const fromEnv =
    process.env.GEMINI_MODEL_ID?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    '';
  return fromEnv || DEFAULT_GEMINI_MODEL_ID;
}

export function getLowestSupportedThinkingConfig(
  modelId: string
): { thinkingLevel: ThinkingLevel } | undefined {
  const normalized = modelId.toLowerCase();
  if (normalized.includes('flash-lite') || normalized.startsWith('gemini-3.')) {
    return { thinkingLevel: ThinkingLevel.MINIMAL };
  }
  if (normalized.startsWith('gemini-4-')) {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  return undefined;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.floor(parsed);
}

export interface GeminiRuntimeLimits {
  maxRequestsPerMinute: number;
  maxRequestsPerSession: number;
  timeoutMs: number;
}

export function getGeminiLimits(): GeminiRuntimeLimits {
  return {
    maxRequestsPerMinute: parsePositiveInt(process.env.GEMINI_MAX_REQUESTS_PER_MINUTE, 12),
    maxRequestsPerSession: parsePositiveInt(process.env.GEMINI_MAX_REQUESTS_PER_SESSION, 120),
    timeoutMs: parsePositiveInt(process.env.GEMINI_TIMEOUT_MS, 12000),
  };
}

const RPM_WINDOW_MS = 60_000;
const SESSION_WINDOW_MS = 6 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const MAX_TRACKED_ACTORS = 500;
const MAX_TRANSIENT_RETRIES = 2;

interface ActorQuotaBucket {
  recentTimestamps: number[];
  sessionCount: number;
  sessionWindowStartMs: number;
  lastSeenMs: number;
}

const actorQuotaBuckets = new Map<string, ActorQuotaBucket>();
let totalSessionUpstreamRequests = 0;

// Cached GoogleGenAI client keyed by apiKey to reuse HTTP keep-alive connections cleanly
let cachedAiClient: { apiKey: string; client: GoogleGenAI } | null = null;

function getSharedGoogleGenAiClient(apiKey: string): GoogleGenAI {
  if (cachedAiClient && cachedAiClient.apiKey === apiKey) {
    return cachedAiClient.client;
  }
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      // Disable hidden SDK retries so our bounded retry policy retains strict timeout & quota control
      retryOptions: { attempts: 1 },
    },
  });
  cachedAiClient = { apiKey, client };
  return client;
}

interface TelemetryState {
  totalRequests: number;
  upstreamCalls: number;
  providerAttempts: number;
  successfulCalls: number;
  retriedRecoveries: number;
  cacheHits: number;
  fallbackCount: number;
  blockedByLimitCount: number;
  totalLatencyMs: number;
  latencySamples: number;
  lastLatencyMs: number | null;
  errorsByCategory: Record<GeminiErrorCategory, number>;
}

function createEmptyErrorsByCategory(): Record<GeminiErrorCategory, number> {
  return {
    missing_key: 0,
    permission_denied: 0,
    quota_exhausted: 0,
    upstream_unavailable: 0,
    model_unavailable: 0,
    timeout: 0,
    network_error: 0,
    invalid_output: 0,
    upstream_error: 0,
  };
}

let telemetry: TelemetryState = {
  totalRequests: 0,
  upstreamCalls: 0,
  providerAttempts: 0,
  successfulCalls: 0,
  retriedRecoveries: 0,
  cacheHits: 0,
  fallbackCount: 0,
  blockedByLimitCount: 0,
  totalLatencyMs: 0,
  latencySamples: 0,
  lastLatencyMs: null,
  errorsByCategory: createEmptyErrorsByCategory(),
};

const insightCache = new Map<string, unknown>();
const inFlightTasks = new Map<string, Promise<unknown>>();
const inFlightLockStatus = new Map<string, LockStatus>();

export function resetGeminiGuardForTests(): void {
  actorQuotaBuckets.clear();
  totalSessionUpstreamRequests = 0;
  cachedAiClient = null;
  telemetry = {
    totalRequests: 0,
    upstreamCalls: 0,
    providerAttempts: 0,
    successfulCalls: 0,
    retriedRecoveries: 0,
    cacheHits: 0,
    fallbackCount: 0,
    blockedByLimitCount: 0,
    totalLatencyMs: 0,
    latencySamples: 0,
    lastLatencyMs: null,
    errorsByCategory: createEmptyErrorsByCategory(),
  };
  insightCache.clear();
  inFlightTasks.clear();
  inFlightLockStatus.clear();
}

export function clearGeminiInsightCache(): void {
  insightCache.clear();
}

export function getCachedInsight<T>(cacheKey: string): T | undefined {
  return insightCache.get(cacheKey) as T | undefined;
}

export function setCachedInsight<T>(cacheKey: string, value: T): void {
  if (insightCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = insightCache.keys().next().value;
    if (oldestKey !== undefined) {
      insightCache.delete(oldestKey);
    }
  }
  insightCache.set(cacheKey, value);
}

export function getInFlightTaskCount(): number {
  return inFlightTasks.size;
}

export async function runDeduplicatedGeminiTask<T>(
  dedupeKey: string,
  task: (lockStatus: LockStatus) => Promise<T>
): Promise<T> {
  const existing = inFlightTasks.get(dedupeKey) as Promise<T> | undefined;
  if (existing) {
    inFlightLockStatus.set(dedupeKey, 'coalesced');
    return existing;
  }

  let promiseRef: Promise<T>;
  try {
    promiseRef = Promise.resolve()
      .then(() => task('acquired'))
      .finally(() => {
        if (inFlightTasks.get(dedupeKey) === promiseRef) {
          inFlightTasks.delete(dedupeKey);
        }
        inFlightLockStatus.set(dedupeKey, 'released');
      });
    inFlightTasks.set(dedupeKey, promiseRef);
    return await promiseRef;
  } catch (err) {
    if (inFlightTasks.get(dedupeKey) === promiseRef!) {
      inFlightTasks.delete(dedupeKey);
    }
    throw err;
  }
}

export interface AiDiagnosticEvent {
  requestId: string;
  feature: string;
  timestamp: string;
  httpStatus: number;
  errorCategory: GeminiErrorCategory | null;
  durationMs: number;
  rateLimiterDecision: RateLimiterDecision;
  cacheStatus: CacheStatus;
  lockStatus: LockStatus;
  recoveryState: RecoveryState;
}

export function logAiDiagnostic(event: AiDiagnosticEvent): void {
  // Strictly PII-free, credential-free, prompt-free structured diagnostic log
  console.info(
    JSON.stringify({
      tag: 'ai-diagnostic',
      requestId: event.requestId,
      feature: event.feature,
      timestamp: event.timestamp,
      httpStatus: event.httpStatus,
      errorCategory: event.errorCategory,
      durationMs: Math.max(0, Math.round(event.durationMs)),
      rateLimiterDecision: event.rateLimiterDecision,
      cacheStatus: event.cacheStatus,
      lockStatus: event.lockStatus,
      recoveryState: event.recoveryState,
    })
  );
}

export function recordGeminiCallMetric(params: {
  endpoint: string;
  modelId: string;
  outcome: 'ok' | 'cached' | 'fallback' | 'error';
  latencyMs: number;
  errorCategory?: GeminiErrorCategory;
  requestId?: string;
  rateLimiterDecision?: RateLimiterDecision;
  cacheStatus?: CacheStatus;
  lockStatus?: LockStatus;
  recoveryState?: RecoveryState;
  httpStatus?: number;
}): void {
  telemetry.totalRequests += 1;
  if (params.outcome === 'ok') {
    telemetry.successfulCalls += 1;
  } else if (params.outcome === 'cached') {
    telemetry.cacheHits += 1;
  } else if (params.outcome === 'fallback') {
    telemetry.fallbackCount += 1;
  }
  if (params.errorCategory) {
    telemetry.errorsByCategory[params.errorCategory] += 1;
  }
  if (params.latencyMs >= 0) {
    telemetry.lastLatencyMs = Math.round(params.latencyMs);
    telemetry.totalLatencyMs += Math.round(params.latencyMs);
    telemetry.latencySamples += 1;
  }

  const feature = params.endpoint.replace(/^\/api\/(?:ai|planning)\//, '') || params.endpoint;
  const httpStatus =
    params.httpStatus ??
    (params.outcome === 'ok' || params.outcome === 'cached' || params.outcome === 'fallback'
      ? 200
      : 500);

  logAiDiagnostic({
    requestId: params.requestId || `srv_${Date.now().toString(36)}`,
    feature,
    timestamp: new Date().toISOString(),
    httpStatus,
    errorCategory: params.errorCategory ?? null,
    durationMs: params.latencyMs,
    rateLimiterDecision:
      params.rateLimiterDecision ??
      (params.outcome === 'cached' ? 'bypassed_cache' : 'allowed'),
    cacheStatus:
      params.cacheStatus ?? (params.outcome === 'cached' ? 'hit' : 'miss'),
    lockStatus: params.lockStatus ?? 'none',
    recoveryState:
      params.recoveryState ??
      (params.outcome === 'fallback'
        ? 'fallback'
        : params.outcome === 'error'
        ? 'failed'
        : 'none'),
  });

  // Backwards-compatible PII-free usage telemetry log
  console.info(
    JSON.stringify({
      tag: 'gemini-usage',
      endpoint: params.endpoint,
      modelId: params.modelId,
      outcome: params.outcome,
      ...(params.errorCategory ? { category: params.errorCategory } : {}),
      latencyMs: Math.round(params.latencyMs),
      sessionUpstreamCalls: totalSessionUpstreamRequests,
    })
  );
}

export function recordGeminiFallbackRecovery(params: {
  endpoint: string;
  modelId: string;
  errorCategory?: GeminiErrorCategory;
  requestId?: string;
  latencyMs?: number;
  alreadyCounted?: boolean;
}): void {
  const latencyMs = Math.max(0, Math.round(params.latencyMs ?? 0));
  if (!params.alreadyCounted) {
    recordGeminiCallMetric({
      endpoint: params.endpoint,
      modelId: params.modelId,
      outcome: 'fallback',
      latencyMs,
      errorCategory: params.errorCategory,
      requestId: params.requestId,
      recoveryState: 'fallback',
      httpStatus: 200,
    });
    return;
  }

  telemetry.fallbackCount += 1;
  const feature = params.endpoint.replace(/^\/api\/(?:ai|planning)\//, '') || params.endpoint;
  logAiDiagnostic({
    requestId: params.requestId || `srv_${Date.now().toString(36)}`,
    feature,
    timestamp: new Date().toISOString(),
    httpStatus: 200,
    errorCategory: params.errorCategory ?? null,
    durationMs: latencyMs,
    rateLimiterDecision: 'allowed',
    cacheStatus: 'miss',
    lockStatus: 'released',
    recoveryState: 'fallback',
  });
}

export function getGeminiUsageSnapshot() {
  return {
    modelId: getConfiguredGeminiModelId(),
    limits: getGeminiLimits(),
    totalRequests: telemetry.totalRequests,
    upstreamCalls: telemetry.upstreamCalls,
    providerAttempts: telemetry.providerAttempts,
    successfulCalls: telemetry.successfulCalls,
    retriedRecoveries: telemetry.retriedRecoveries,
    cacheHits: telemetry.cacheHits,
    fallbackCount: telemetry.fallbackCount,
    blockedByLimitCount: telemetry.blockedByLimitCount,
    activeTrackedSessions: actorQuotaBuckets.size,
    activeInFlightLocks: inFlightTasks.size,
    avgLatencyMs:
      telemetry.latencySamples > 0
        ? Math.round(telemetry.totalLatencyMs / telemetry.latencySamples)
        : null,
    lastLatencyMs: telemetry.lastLatencyMs,
    errorsByCategory: { ...telemetry.errorsByCategory },
    cacheEntries: insightCache.size,
  };
}

function normalizeActorKey(sessionKey?: string): string {
  const clean = (sessionKey || '').trim().slice(0, 128);
  return clean || '__default_session__';
}

function getOrCreateActorBucket(actorKey: string, now: number): ActorQuotaBucket {
  let bucket = actorQuotaBuckets.get(actorKey);
  if (!bucket) {
    if (actorQuotaBuckets.size >= MAX_TRACKED_ACTORS) {
      let oldestKey: string | undefined;
      let oldestSeen = Infinity;
      for (const [key, value] of actorQuotaBuckets.entries()) {
        if (value.lastSeenMs < oldestSeen) {
          oldestSeen = value.lastSeenMs;
          oldestKey = key;
        }
      }
      if (oldestKey !== undefined) {
        actorQuotaBuckets.delete(oldestKey);
      }
    }
    bucket = {
      recentTimestamps: [],
      sessionCount: 0,
      sessionWindowStartMs: now,
      lastSeenMs: now,
    };
    actorQuotaBuckets.set(actorKey, bucket);
  }

  bucket.lastSeenMs = now;
  bucket.recentTimestamps = bucket.recentTimestamps.filter((ts) => now - ts < RPM_WINDOW_MS);
  if (now - bucket.sessionWindowStartMs >= SESSION_WINDOW_MS) {
    bucket.sessionCount = 0;
    bucket.sessionWindowStartMs = now;
  }
  return bucket;
}

export function consumeGeminiQuotaOrThrow(
  endpoint: string,
  options?: { sessionKey?: string; ipKey?: string; requestId?: string }
): void {
  const limits = getGeminiLimits();
  const now = Date.now();
  const actorKey = normalizeActorKey(options?.sessionKey);
  const bucket = getOrCreateActorBucket(actorKey, now);

  if (bucket.recentTimestamps.length >= limits.maxRequestsPerMinute) {
    telemetry.blockedByLimitCount += 1;
    recordGeminiCallMetric({
      endpoint,
      modelId: getConfiguredGeminiModelId(),
      outcome: 'error',
      latencyMs: 0,
      errorCategory: 'quota_exhausted',
      requestId: options?.requestId,
      rateLimiterDecision: 'blocked_rpm',
      cacheStatus: 'bypass',
      lockStatus: 'none',
      recoveryState: 'failed',
      httpStatus: 429,
    });
    throw new GeminiGuardError(
      429,
      `${FRIENDLY_AI_UNAVAILABLE_THAI} (ส่งคำขอ AI ถี่เกินกำหนดใน 1 นาที กรุณารอสักครู่แล้วลองใหม่)`,
      'quota_exhausted',
      'local_rpm_limit',
      true
    );
  }

  if (bucket.sessionCount >= limits.maxRequestsPerSession) {
    telemetry.blockedByLimitCount += 1;
    recordGeminiCallMetric({
      endpoint,
      modelId: getConfiguredGeminiModelId(),
      outcome: 'error',
      latencyMs: 0,
      errorCategory: 'quota_exhausted',
      requestId: options?.requestId,
      rateLimiterDecision: 'blocked_session',
      cacheStatus: 'bypass',
      lockStatus: 'none',
      recoveryState: 'failed',
      httpStatus: 429,
    });
    throw new GeminiGuardError(
      429,
      `${FRIENDLY_AI_UNAVAILABLE_THAI} (ใช้งานครบโควตา AI สำหรับเซสชันนี้แล้วเพื่อประหยัด Free Tier)`,
      'quota_exhausted',
      'local_session_limit',
      false
    );
  }

  // Anti-storage-wipe ceiling per IP (allows multiple isolated sessions behind campus NAT, blocks infinite refresh bypass)
  const ipBucketKey = options?.ipKey ? `__ip__:${normalizeActorKey(options.ipKey)}` : null;
  let ipBucket: ActorQuotaBucket | null = null;
  if (ipBucketKey && ipBucketKey !== actorKey) {
    ipBucket = getOrCreateActorBucket(ipBucketKey, now);
    const ipRpmCap = Math.max(limits.maxRequestsPerMinute * 4, limits.maxRequestsPerMinute + 10);
    const ipSessionCap = Math.max(limits.maxRequestsPerSession * 4, limits.maxRequestsPerSession + 40);
    if (ipBucket.recentTimestamps.length >= ipRpmCap || ipBucket.sessionCount >= ipSessionCap) {
      telemetry.blockedByLimitCount += 1;
      recordGeminiCallMetric({
        endpoint,
        modelId: getConfiguredGeminiModelId(),
        outcome: 'error',
        latencyMs: 0,
        errorCategory: 'quota_exhausted',
        requestId: options?.requestId,
        rateLimiterDecision: 'blocked_rpm',
        cacheStatus: 'bypass',
        lockStatus: 'none',
        recoveryState: 'failed',
        httpStatus: 429,
      });
      throw new GeminiGuardError(
        429,
        `${FRIENDLY_AI_UNAVAILABLE_THAI} (เครือข่ายนี้ส่งคำขอ AI ถึงขีดจำกัดชั่วคราว กรุณารอสักครู่)`,
        'quota_exhausted',
        'local_ip_limit',
        true
      );
    }
  }

  bucket.recentTimestamps.push(now);
  bucket.sessionCount += 1;
  if (ipBucket) {
    ipBucket.recentTimestamps.push(now);
    ipBucket.sessionCount += 1;
  }
  totalSessionUpstreamRequests += 1;
  telemetry.upstreamCalls += 1;
}

export function classifyGeminiError(err: unknown): {
  status: number;
  category: GeminiErrorCategory;
  message: string;
  shortReason: string;
  retryable: boolean;
} {
  if (err instanceof GeminiGuardError) {
    return {
      status: err.statusCode,
      category: err.category,
      message: err.message,
      shortReason: err.shortReason || err.category,
      retryable: err.retryable,
    };
  }

  const rawStatus =
    typeof (err as { status?: number })?.status === 'number'
      ? (err as { status: number }).status
      : 500;
  const rawMessage = err instanceof Error ? err.message : 'Gemini unavailable';

  let parsedMessage = rawMessage;
  let apiStatusText = '';
  let apiCode = rawStatus;

  const jsonMatch = rawMessage.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (parsed.error) {
        if (typeof parsed.error.code === 'number') apiCode = parsed.error.code;
        if (parsed.error.message) parsedMessage = parsed.error.message;
        if (parsed.error.status) apiStatusText = parsed.error.status;
      }
    } catch {
      // ignore malformed JSON
    }
  }

  const lower = parsedMessage.toLowerCase();

  if (lower.includes('gemini_api_key is not configured') || lower.includes('missing api key')) {
    return {
      status: 503,
      category: 'missing_key',
      message: `${FRIENDLY_AI_UNAVAILABLE_THAI} (ยังไม่ได้ตั้งค่าคีย์ AI บนเซิร์ฟเวอร์)`,
      shortReason: 'missing_key',
      retryable: false,
    };
  }

  if (
    apiCode === 400 &&
    (parsedMessage.includes('API_KEY_INVALID') || lower.includes('api key not valid'))
  ) {
    return {
      status: 400,
      category: 'missing_key',
      message: `${FRIENDLY_AI_UNAVAILABLE_THAI} (คีย์ AI ยังไม่ถูกต้อง)`,
      shortReason: 'api_key_invalid',
      retryable: false,
    };
  }

  if (
    apiCode === 403 ||
    apiCode === 401 ||
    apiStatusText === 'PERMISSION_DENIED' ||
    apiStatusText === 'UNAUTHENTICATED' ||
    lower.includes('free tier is not available') ||
    lower.includes('permission_denied')
  ) {
    return {
      status: apiCode === 401 ? 401 : 403,
      category: 'permission_denied',
      message: `${FRIENDLY_AI_UNAVAILABLE_THAI} (สิทธิ์การเชื่อมต่อ AI ไม่ถูกต้องหรือไม่เปิดใช้งานแบบฟรี)`,
      shortReason: 'permission_denied',
      retryable: false,
    };
  }

  if (apiCode === 429 || apiStatusText === 'RESOURCE_EXHAUSTED' || lower.includes('quota')) {
    return {
      status: 429,
      category: 'quota_exhausted',
      message: `${FRIENDLY_AI_UNAVAILABLE_THAI} (โควตาการใช้งาน Gemini API เต็มชั่วคราว กรุณารอสักครู่)`,
      shortReason: 'upstream_rate_limited',
      retryable: false,
    };
  }

  if (
    apiCode === 503 ||
    apiStatusText === 'UNAVAILABLE' ||
    lower.includes('high demand') ||
    lower.includes('spikes in demand') ||
    lower.includes('service unavailable')
  ) {
    return {
      status: 503,
      category: 'upstream_unavailable',
      message: `${FRIENDLY_AI_UNAVAILABLE_THAI} (บริการ AI มีผู้ใช้งานหนาแน่นชั่วคราว กรุณากดลองใหม่อีกครั้ง)`,
      shortReason: 'upstream_503_unavailable',
      retryable: true,
    };
  }

  if (
    apiCode === 404 ||
    apiStatusText === 'NOT_FOUND' ||
    (lower.includes('model') && lower.includes('not found'))
  ) {
    return {
      status: 404,
      category: 'model_unavailable',
      message: `${FRIENDLY_AI_UNAVAILABLE_THAI} (โมเดลที่ตั้งค่าไม่พร้อมใช้งานในสิทธิ์นี้)`,
      shortReason: 'model_unavailable',
      retryable: false,
    };
  }

  if (
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('abort') ||
    apiCode === 504
  ) {
    return {
      status: 504,
      category: 'timeout',
      message: `${FRIENDLY_AI_UNAVAILABLE_THAI} (การเชื่อมต่อ AI ใช้เวลานานเกินกำหนด กรุณาลองใหม่)`,
      shortReason: 'timeout',
      retryable: false,
    };
  }

  if (
    lower.includes('fetch failed') ||
    lower.includes('econnrefused') ||
    lower.includes('econnreset') ||
    lower.includes('enotfound') ||
    lower.includes('socket hang up') ||
    lower.includes('network')
  ) {
    return {
      status: 503,
      category: 'network_error',
      message: `${FRIENDLY_AI_UNAVAILABLE_THAI} (ไม่สามารถเชื่อมต่อเครือข่าย AI ได้ชั่วคราว)`,
      shortReason: 'network_error',
      retryable: true,
    };
  }

  if (lower.includes('รูปแบบไม่ถูกต้อง') || lower.includes('invalid json') || err instanceof SyntaxError) {
    return {
      status: 502,
      category: 'invalid_output',
      message: `${FRIENDLY_AI_UNAVAILABLE_THAI} (ข้อมูลที่ได้รับจาก AI ไม่ครบถ้วน กรุณาลองใหม่)`,
      shortReason: 'invalid_output',
      retryable: false,
    };
  }

  return {
    status: apiCode >= 400 && apiCode < 600 ? apiCode : 502,
    category: 'upstream_error',
    message: FRIENDLY_AI_UNAVAILABLE_THAI,
    shortReason: `http_${apiCode}`,
    retryable: false,
  };
}

function isEligibleForTransientRetry(classified: ReturnType<typeof classifyGeminiError>): boolean {
  return (
    classified.category === 'upstream_unavailable' ||
    classified.category === 'network_error'
  );
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Gemini request aborted'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Gemini request aborted'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface GeminiContentRequestParams {
  modelId: string;
  contents: string;
  systemInstruction: string;
  responseSchema: unknown;
  thinkingConfig?: { thinkingLevel: ThinkingLevel };
  abortSignal: AbortSignal;
}

export async function callConfiguredGeminiJson(params: {
  endpoint: string;
  systemInstruction: string;
  contents: string;
  responseSchema: unknown;
  requestId?: string;
  sessionKey?: string;
  ipKey?: string;
  abortSignal?: AbortSignal;
  lockStatus?: LockStatus;
  generateContentFn?: (req: GeminiContentRequestParams) => Promise<{ text?: string | null }>;
}): Promise<{
  text: string;
  modelUsed: string;
  latencyMs: number;
  recoveryState: RecoveryState;
  attempts: number;
}> {
  const modelId = getConfiguredGeminiModelId();
  const requestId = params.requestId || `srv_${Date.now().toString(36)}`;
  const apiKey = process.env.GEMINI_API_KEY || (params.generateContentFn ? 'test_key' : '');
  if (!apiKey) {
    recordGeminiCallMetric({
      endpoint: params.endpoint,
      modelId,
      outcome: 'error',
      latencyMs: 0,
      errorCategory: 'missing_key',
      requestId,
      rateLimiterDecision: 'blocked_missing_key',
      cacheStatus: 'bypass',
      lockStatus: params.lockStatus ?? 'none',
      recoveryState: 'failed',
      httpStatus: 503,
    });
    throw new GeminiGuardError(
      503,
      `${FRIENDLY_AI_UNAVAILABLE_THAI} (ยังไม่ได้ตั้งค่าคีย์ AI บนเซิร์ฟเวอร์)`,
      'missing_key',
      'missing_key',
      false
    );
  }

  if (params.abortSignal?.aborted) {
    throw new GeminiGuardError(
      499,
      'คำขอถูกยกเลิกก่อนเชื่อมต่อ AI กรุณาลองใหม่อีกครั้ง',
      'timeout',
      'client_aborted',
      true
    );
  }

  // Enforce local Free Tier RPM and per-session caps once per logical request
  consumeGeminiQuotaOrThrow(params.endpoint, {
    sessionKey: params.sessionKey,
    ipKey: params.ipKey,
    requestId,
  });

  const limits = getGeminiLimits();
  const thinkingConfig = getLowestSupportedThinkingConfig(modelId);
  const startedAt = Date.now();
  const deadlineMs = startedAt + limits.timeoutMs;
  const controller = new AbortController();

  const onExternalAbort = () => controller.abort();
  if (params.abortSignal) {
    if (params.abortSignal.aborted) {
      controller.abort();
    } else {
      params.abortSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timeoutTimer = setTimeout(() => controller.abort(), limits.timeoutMs);

  const invokeProvider = async (): Promise<{ text?: string | null }> => {
    telemetry.providerAttempts += 1;
    if (params.generateContentFn) {
      return params.generateContentFn({
        modelId,
        contents: params.contents,
        systemInstruction: params.systemInstruction,
        responseSchema: params.responseSchema,
        thinkingConfig,
        abortSignal: controller.signal,
      });
    }
    const ai = getSharedGoogleGenAiClient(apiKey);
    return ai.models.generateContent({
      model: modelId,
      contents: params.contents,
      config: {
        ...(thinkingConfig ? { thinkingConfig } : {}),
        systemInstruction: params.systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: params.responseSchema as never,
        abortSignal: controller.signal,
      },
    });
  };

  let lastClassified: ReturnType<typeof classifyGeminiError> | null = null;
  let attempts = 0;

  try {
    for (let retryIndex = 0; retryIndex <= MAX_TRANSIENT_RETRIES; retryIndex++) {
      attempts = retryIndex + 1;
      if (controller.signal.aborted) {
        throw new Error('Gemini request timed out');
      }

      try {
        const res = await Promise.race([
          invokeProvider(),
          new Promise<never>((_, reject) => {
            if (controller.signal.aborted) {
              reject(new Error('Gemini request timed out'));
              return;
            }
            controller.signal.addEventListener(
              'abort',
              () => reject(new Error('Gemini request timed out')),
              { once: true }
            );
          }),
        ]);

        const latencyMs = Date.now() - startedAt;
        const recoveryState: RecoveryState = retryIndex > 0 ? 'retried_recovered' : 'none';
        if (retryIndex > 0) {
          telemetry.retriedRecoveries += 1;
        }

        recordGeminiCallMetric({
          endpoint: params.endpoint,
          modelId,
          outcome: 'ok',
          latencyMs,
          requestId,
          rateLimiterDecision: 'allowed',
          cacheStatus: 'miss',
          lockStatus: params.lockStatus ?? 'none',
          recoveryState,
          httpStatus: 200,
        });

        return {
          text: (res.text ?? '{}').trim(),
          modelUsed: modelId,
          latencyMs,
          recoveryState,
          attempts,
        };
      } catch (err) {
        const classified = classifyGeminiError(err);
        lastClassified = classified;

        const remainingMs = deadlineMs - Date.now();
        const backoffMs = Math.min(900, 320 * Math.pow(2, retryIndex) + Math.floor(Math.random() * 140));
        const canRetry =
          retryIndex < MAX_TRANSIENT_RETRIES &&
          !controller.signal.aborted &&
          isEligibleForTransientRetry(classified) &&
          remainingMs > backoffMs + 1200;

        if (!canRetry) {
          break;
        }

        await sleepWithAbort(backoffMs, controller.signal);
      }
    }

    const latencyMs = Date.now() - startedAt;
    const finalClassified = lastClassified ?? classifyGeminiError(new Error('Gemini unavailable'));
    recordGeminiCallMetric({
      endpoint: params.endpoint,
      modelId,
      outcome: 'error',
      latencyMs,
      errorCategory: finalClassified.category,
      requestId,
      rateLimiterDecision: 'allowed',
      cacheStatus: 'miss',
      lockStatus: params.lockStatus ?? 'none',
      recoveryState: 'failed',
      httpStatus: finalClassified.status,
    });
    throw new GeminiGuardError(
      finalClassified.status,
      finalClassified.message,
      finalClassified.category,
      finalClassified.shortReason,
      finalClassified.retryable
    );
  } catch (err) {
    if (err instanceof GeminiGuardError) {
      throw err;
    }
    const latencyMs = Date.now() - startedAt;
    const classified = classifyGeminiError(err);
    recordGeminiCallMetric({
      endpoint: params.endpoint,
      modelId,
      outcome: 'error',
      latencyMs,
      errorCategory: classified.category,
      requestId,
      rateLimiterDecision: 'allowed',
      cacheStatus: 'miss',
      lockStatus: params.lockStatus ?? 'none',
      recoveryState: 'failed',
      httpStatus: classified.status,
    });
    throw new GeminiGuardError(
      classified.status,
      classified.message,
      classified.category,
      classified.shortReason,
      classified.retryable
    );
  } finally {
    clearTimeout(timeoutTimer);
    if (params.abortSignal) {
      params.abortSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
