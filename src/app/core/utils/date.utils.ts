const WEEKDAYS_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/**
 * Generates an inclusive list of ISO date strings (YYYY-MM-DD) between startDate and endDate.
 */
export function getTripDays(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate) {
    return [];
  }
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) {
    return [];
  }

  const start = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
    return [];
  }

  const days: string[] = [];
  const cursor = new Date(start);
  let guard = 0;
  while (cursor <= end && guard < 60) {
    const y = cursor.getUTCFullYear();
    const m = String(cursor.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cursor.getUTCDate()).padStart(2, '0');
    days.push(`${y}-${m}-${d}`);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard++;
  }
  return days;
}

/**
 * Formats YYYY-MM-DD as short German label, e.g. "Mi, 30.12.".
 */
export function formatDayShort(isoDate: string): string {
  if (!isoDate) {
    return '';
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) {
    return isoDate;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  const wd = WEEKDAYS_SHORT[dt.getUTCDay()] ?? '';
  return `${wd}, ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.`;
}

/**
 * Formats YYYY-MM-DD as full German date, e.g. "30.12.2026".
 */
export function formatDateDe(isoDate: string): string {
  if (!isoDate) {
    return '';
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) {
    return isoDate;
  }
  return `${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}`;
}

/**
 * Returns relative days until startDate from today (local date), or null if invalid.
 */
export function getDaysUntil(startDate: string, now: Date = new Date()): number | null {
  if (!startDate) {
    return null;
  }
  const [y, m, d] = startDate.split('-').map(Number);
  if (!y || !m || !d) {
    return null;
  }
  const targetUtc = Date.UTC(y, m - 1, d);
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}
