import type { NextFunction, Request, Response } from 'express';
import type { ServiceContextCode } from '../../src/domain/types.ts';

const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 120;
const MAX_TRACKED_IPS = 1000;
const requestHits = new Map<string, number[]>();

export function apiRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').trim().slice(0, 96);
  const now = Date.now();

  if (!requestHits.has(clientIp) && requestHits.size >= MAX_TRACKED_IPS) {
    for (const [key, hits] of requestHits.entries()) {
      const active = hits.filter((ts) => now - ts < RATE_WINDOW_MS);
      if (active.length === 0) {
        requestHits.delete(key);
      } else {
        requestHits.set(key, active);
      }
      if (requestHits.size < MAX_TRACKED_IPS * 0.8) break;
    }
    if (requestHits.size >= MAX_TRACKED_IPS) {
      const oldestKey = requestHits.keys().next().value;
      if (oldestKey !== undefined) requestHits.delete(oldestKey);
    }
  }

  const timestamps = (requestHits.get(clientIp) || []).filter(
    (ts) => now - ts < RATE_WINDOW_MS
  );

  if (timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    requestHits.set(clientIp, timestamps);
    res.status(429).json({
      error: 'มีการส่งคำขอมากเกินกำหนดใน 1 นาที กรุณารอสักครู่แล้วลองใหม่',
      errorCategory: 'quota_exhausted',
      shortReason: 'api_rate_limit',
      retryable: true,
    });
    return;
  }

  timestamps.push(now);
  requestHits.set(clientIp, timestamps);
  next();
}

const ALLOWED_CONTEXTS: ReadonlySet<ServiceContextCode> = new Set([
  'normal_class',
  'exam_week',
  'rain_forecast',
  'friday_early',
  'campus_event',
]);

export function sanitizeServiceContext(raw?: string): ServiceContextCode {
  if (raw && ALLOWED_CONTEXTS.has(raw as ServiceContextCode)) {
    return raw as ServiceContextCode;
  }
  const text = (raw || '').toLowerCase();
  if (text.includes('สอบ') || text.includes('exam')) return 'exam_week';
  if (text.includes('ฝน') || text.includes('rain')) return 'rain_forecast';
  if (text.includes('ศุกร์') || text.includes('friday')) return 'friday_early';
  if (text.includes('งาน') || text.includes('event') || text.includes('กิจกรรม')) {
    return 'campus_event';
  }
  return 'normal_class';
}
