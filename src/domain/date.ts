export const BANGKOK_TIMEZONE = 'Asia/Bangkok';
export const DEFAULT_DEMO_SERVICE_DATE = '2026-12-21';
export const DEFAULT_CUTOFF_TIME = '09:00';

/**
 * Returns local YYYY-MM-DD in Asia/Bangkok (+07:00).
 */
export function getBangkokServiceDate(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BANGKOK_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '12';
  const day = parts.find((p) => p.type === 'day')?.value ?? '21';
  return `${year}-${month}-${day}`;
}

export function isValidServiceDate(serviceDate: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(serviceDate);
}

/**
 * Returns weekday index (0 = Sunday ... 6 = Saturday) for a YYYY-MM-DD date in Asia/Bangkok.
 */
export function getWeekdayFromServiceDate(serviceDate: string): number {
  if (!isValidServiceDate(serviceDate)) return 1;
  const parsed = new Date(`${serviceDate}T12:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return 1;
  const weekdayStr = new Intl.DateTimeFormat('en-US', {
    timeZone: BANGKOK_TIMEZONE,
    weekday: 'short',
  }).format(parsed);
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return map[weekdayStr] ?? 1;
}

export function toBangkokCutoffIso(serviceDate: string, hhmm: string = DEFAULT_CUTOFF_TIME): string {
  const cleanHhmm = /^\d{2}:\d{2}$/.test(hhmm) ? hhmm : DEFAULT_CUTOFF_TIME;
  return `${serviceDate}T${cleanHhmm}:00+07:00`;
}

export function isAtOrBeforeCutoff(isoTimestamp: string, cutoffIso: string): boolean {
  const ts = Date.parse(isoTimestamp);
  const cut = Date.parse(cutoffIso);
  if (Number.isNaN(ts) || Number.isNaN(cut)) return false;
  return ts <= cut;
}

export function formatThaiServiceDate(serviceDate: string): string {
  if (!isValidServiceDate(serviceDate)) return serviceDate;
  const date = new Date(`${serviceDate}T12:00:00+07:00`);
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: BANGKOK_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
