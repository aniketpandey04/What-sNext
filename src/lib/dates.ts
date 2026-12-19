import { QuietHours } from '../types/models';

/** Returns the device's IANA timezone, e.g. "Asia/Kolkata" or "America/New_York". */
export function getDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Formats a Date as a local calendar key "YYYY-MM-DD" in the given IANA timezone. */
export function toLocalDateKey(date: Date, timeZone: string = getDeviceTimezone()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/** Returns today's "YYYY-MM-DD" key in the specified timezone. */
export function todayKey(timeZone: string = getDeviceTimezone()): string {
  return toLocalDateKey(new Date(), timeZone);
}

/** Adds days purely in calendar space (DST-safe). */
export function addDaysToKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Difference in calendar days: b - a. */
export function diffCalendarDays(aKey: string, bKey: string): number {
  const [ay, am, ad] = aKey.split('-').map(Number);
  const [by, bm, bd] = bKey.split('-').map(Number);
  const aUtc = Date.UTC(ay, am - 1, ad);
  const bUtc = Date.UTC(by, bm - 1, bd);
  return Math.round((bUtc - aUtc) / 86_400_000);
}

/** Returns 0 (Sun) .. 6 (Sat) for a local calendar key. */
export function dayOfWeekFromKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Parses "HH:mm" into minutes since midnight. */
export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** Checks whether a wall-clock "HH:mm" falls inside a quiet-hours window (supports overnight). */
export function isInsideQuietHours(hhmm: string, quiet: QuietHours): boolean {
  if (!quiet.enabled) return false;
  const nowMin = timeToMinutes(hhmm);
  const startMin = timeToMinutes(quiet.start);
  const endMin = timeToMinutes(quiet.end);
  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return nowMin >= startMin && nowMin < endMin;
  }
  // Overnight window, e.g. 22:00 -> 07:00
  return nowMin >= startMin || nowMin < endMin;
}

/** Formats a friendly date label like "Sat, Dec 19". */
export function formatDisplayDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(dt);
}

/** Returns greeting string appropriate for local time of day. */
export function getGreeting(timeZone: string = getDeviceTimezone()): string {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    hour12: false,
  }).format(new Date());
  const hour = Number(hourStr) % 24;
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
