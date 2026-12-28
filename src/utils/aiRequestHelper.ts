export class ApiClientError extends Error {
  status: number;
  errorCategory?: string;
  shortReason?: string;
  retryable: boolean;
  requestId?: string;

  constructor(params: {
    message: string;
    status: number;
    errorCategory?: string;
    shortReason?: string;
    retryable?: boolean;
    requestId?: string;
  }) {
    super(params.message);
    this.name = 'ApiClientError';
    this.status = params.status;
    this.errorCategory = params.errorCategory;
    this.shortReason = params.shortReason;
    this.retryable = Boolean(params.retryable);
    this.requestId = params.requestId;
  }
}

const SESSION_STORAGE_KEY = 'kinrai_ai_session_id';
let fallbackMemorySessionId: string | null = null;

function generateOpaqueToken(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

export function getClientAiSessionId(): string {
  if (typeof window !== 'undefined') {
    try {
      const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
        return existing;
      }
      const created = generateOpaqueToken('sess');
      window.localStorage.setItem(SESSION_STORAGE_KEY, created);
      return created;
    } catch {
      // Fallback when storage is unavailable
    }
  }
  if (!fallbackMemorySessionId) {
    fallbackMemorySessionId = generateOpaqueToken('sess');
  }
  return fallbackMemorySessionId;
}

export function createClientRequestId(prefix = 'req'): string {
  return generateOpaqueToken(prefix);
}

export function buildAiHeaders(clientRequestId?: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Kinrai-Session-Id': getClientAiSessionId(),
    'X-Client-Request-Id': clientRequestId || createClientRequestId('ai'),
  };
}

export function isAbortError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (err instanceof Error && err.name === 'AbortError') return true;
  return false;
}

export async function safeParseApiResponse<T>(
  response: Response,
  fallbackMessage?: string
): Promise<T> {
  const rawText = await response.text();
  let parsed: (T & {
    error?: string;
    errorCategory?: string;
    shortReason?: string;
    retryable?: boolean;
    requestId?: string;
  }) | null = null;

  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText) as T & {
        error?: string;
        errorCategory?: string;
        shortReason?: string;
        retryable?: boolean;
        requestId?: string;
      };
    } catch {
      parsed = null;
    }
  }

  const headerRequestId = response.headers.get('X-Request-Id') || undefined;

  if (!response.ok) {
    const defaultMsg =
      fallbackMessage ||
      (response.status === 503
        ? 'บริการ AI มีผู้ใช้งานหนาแน่นชั่วคราว (503) กรุณากดลองใหม่อีกครั้ง'
        : response.status === 429
        ? 'ส่งคำขอ AI ถี่เกินกำหนดชั่วคราว (429) กรุณารอสักครู่แล้วลองใหม่'
        : response.status === 504 || response.status === 408
        ? 'การเชื่อมต่อ AI ใช้เวลานานเกินกำหนด กรุณาลองใหม่อีกครั้ง'
        : `เกิดข้อผิดพลาดจากเซิร์ฟเวอร์ (${response.status})`);

    throw new ApiClientError({
      message: parsed?.error || defaultMsg,
      status: response.status,
      errorCategory: parsed?.errorCategory,
      shortReason: parsed?.shortReason,
      retryable:
        parsed?.retryable ??
        (response.status === 503 || response.status === 429 || response.status === 504),
      requestId: parsed?.requestId || headerRequestId,
    });
  }

  if (parsed === null) {
    throw new ApiClientError({
      message: fallbackMessage || 'เซิร์ฟเวอร์ตอบกลับข้อมูลไม่สมบูรณ์ กรุณาลองใหม่อีกครั้ง',
      status: 502,
      errorCategory: 'invalid_output',
      shortReason: 'non_json_success_body',
      retryable: true,
      requestId: headerRequestId,
    });
  }

  return parsed;
}

export function formatAiRecoveryErrorMessage(err: unknown, fallbackMessage: string): string {
  if (err instanceof ApiClientError) {
    return err.message || fallbackMessage;
  }
  if (err instanceof Error) {
    const lower = err.message.toLowerCase();
    if (lower.includes('failed to fetch') || lower.includes('networkerror')) {
      return 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ชั่วคราว กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง';
    }
    return err.message || fallbackMessage;
  }
  return fallbackMessage;
}
