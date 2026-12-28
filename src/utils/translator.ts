import {
  buildAiHeaders,
  createClientRequestId,
  safeParseApiResponse,
} from "./aiRequestHelper";

export interface NoteTranslationResult {
  isForeign: boolean;
  detectedLanguage: string;
  translatedThai: string;
  allergenAlert: string;
}

const translationCache = new Map<string, NoteTranslationResult>();
const inFlightRequests = new Map<string, Promise<NoteTranslationResult>>();

export function containsNonThaiScript(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  // Detect Latin, CJK, Hiragana/Katakana, Hangul, Arabic, Cyrillic, etc.
  return /[A-Za-z\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0600-\u06FF\u0400-\u04FF]/.test(trimmed);
}

export async function translateOrderNote(
  note: string,
  itemName?: string
): Promise<NoteTranslationResult> {
  const trimmed = note.trim();
  const cacheKey = `${trimmed}::${itemName || ""}`;

  const cached = translationCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const existingPromise = inFlightRequests.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  let requestPromise: Promise<NoteTranslationResult>;
  requestPromise = (async () => {
    try {
      const reqId = createClientRequestId("trans");
      const response = await fetch("/api/ai/translate-note", {
        method: "POST",
        headers: buildAiHeaders(reqId),
        body: JSON.stringify({ note: trimmed, itemName, clientRequestId: reqId }),
      });

      const data = await safeParseApiResponse<Partial<NoteTranslationResult>>(response);

      const result: NoteTranslationResult = {
        isForeign: Boolean(data.isForeign),
        detectedLanguage: data.detectedLanguage || "Unknown",
        translatedThai: data.translatedThai || trimmed,
        allergenAlert: data.allergenAlert || "",
      };

      translationCache.set(cacheKey, result);
      return result;
    } finally {
      if (inFlightRequests.get(cacheKey) === requestPromise) {
        inFlightRequests.delete(cacheKey);
      }
    }
  })();

  inFlightRequests.set(cacheKey, requestPromise);
  return requestPromise;
}
