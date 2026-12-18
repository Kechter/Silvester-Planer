import { Activity, ACTIVITY_CATEGORY_LABELS, Meal, Profile, Trip } from '../models/planner.models';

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

export interface TripCalendarInput {
  trip: Pick<Trip, 'id' | 'title' | 'start_date' | 'end_date' | 'location' | 'subtitle'>;
  meals: Array<Pick<Meal, 'id' | 'title' | 'planned_day' | 'notes' | 'cook_ids'>>;
  activities: Array<Pick<Activity, 'id' | 'title' | 'category' | 'planned_day' | 'status' | 'notes'>>;
  members?: Array<Pick<Profile, 'id' | 'username'>>;
  generatedAt?: Date;
}

function parseIsoDateUtc(isoDate: string | null | undefined): Date | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return null;
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    isNaN(dt.getTime()) ||
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

function formatIcsDate(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function addUtcDays(dt: Date, days: number): Date {
  const next = new Date(dt.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function formatIcsTimestampUtc(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mm = String(dt.getUTCMinutes()).padStart(2, '0');
  const ss = String(dt.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Folds an RFC 5545 content line at 75 UTF-8 octets using CRLF + single space.
 */
function foldIcsLine(line: string): string {
  const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  const byteLen = (s: string): number => (encoder ? encoder.encode(s).length : s.length);
  if (byteLen(line) <= 75) {
    return line;
  }
  const chunks: string[] = [];
  let current = '';
  let maxBytes = 75;
  for (const ch of line) {
    const candidate = current + ch;
    if (byteLen(candidate) > maxBytes && current.length > 0) {
      chunks.push(current);
      current = ch;
      maxBytes = 74; // Continuation lines start with a 1-byte space
    } else {
      current = candidate;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.join('\r\n ');
}

/**
 * Generates a valid RFC 5545 .ics (VCALENDAR) string for a trip and its scheduled
 * meals and activities. Pure function with no DOM dependencies.
 */
export function buildTripIcs(input: TripCalendarInput): string {
  const { trip, meals, activities, members = [], generatedAt = new Date() } = input;
  const dtstamp = formatIcsTimestampUtc(generatedAt);
  const memberNameMap = new Map<string, string>(members.map((m) => [m.id, m.username]));

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Silvester-Planer//Trip Schedule//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(trip.title || 'Silvester-Planer')}`
  ];

  const pushEvent = (opts: {
    uid: string;
    start: Date;
    endExclusive: Date;
    summary: string;
    description?: string;
    location?: string;
    category?: string;
  }): void => {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${opts.uid}`);
    lines.push(`DTSTAMP:${dtstamp}`);
    lines.push(`DTSTART;VALUE=DATE:${formatIcsDate(opts.start)}`);
    lines.push(`DTEND;VALUE=DATE:${formatIcsDate(opts.endExclusive)}`);
    lines.push(`SUMMARY:${escapeIcsText(opts.summary)}`);
    if (opts.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(opts.description)}`);
    }
    if (opts.location) {
      lines.push(`LOCATION:${escapeIcsText(opts.location)}`);
    }
    if (opts.category) {
      lines.push(`CATEGORIES:${escapeIcsText(opts.category)}`);
    }
    lines.push('END:VEVENT');
  };

  const tripStart = parseIsoDateUtc(trip.start_date);
  const tripEnd = parseIsoDateUtc(trip.end_date);
  if (tripStart && tripEnd && tripEnd >= tripStart) {
    pushEvent({
      uid: `trip-${trip.id}@silvester-planer`,
      start: tripStart,
      endExclusive: addUtcDays(tripEnd, 1),
      summary: trip.title || 'Silvester-Trip',
      description: trip.subtitle?.trim() || undefined,
      location: trip.location?.trim() || undefined
    });
  }

  const scheduledMeals = meals
    .filter((m) => Boolean(parseIsoDateUtc(m.planned_day)))
    .sort((a, b) => (a.planned_day || '').localeCompare(b.planned_day || ''));

  for (const meal of scheduledMeals) {
    const day = parseIsoDateUtc(meal.planned_day)!;
    const cooks = (meal.cook_ids || [])
      .map((id) => memberNameMap.get(id))
      .filter((name): name is string => Boolean(name));
    const descParts: string[] = [];
    if (cooks.length > 0) {
      descParts.push(`Koch-Team: ${cooks.join(', ')}`);
    }
    if (meal.notes?.trim()) {
      descParts.push(meal.notes.trim());
    }
    pushEvent({
      uid: `meal-${meal.id}@silvester-planer`,
      start: day,
      endExclusive: addUtcDays(day, 1),
      summary: `Essen: ${meal.title}`,
      description: descParts.join('\n') || undefined,
      location: trip.location?.trim() || undefined,
      category: 'Essen'
    });
  }

  const scheduledActivities = activities
    .filter((a) => Boolean(parseIsoDateUtc(a.planned_day)))
    .sort((a, b) => (a.planned_day || '').localeCompare(b.planned_day || ''));

  for (const act of scheduledActivities) {
    const day = parseIsoDateUtc(act.planned_day)!;
    const categoryLabel = ACTIVITY_CATEGORY_LABELS[act.category] || 'Aktivität';
    pushEvent({
      uid: `activity-${act.id}@silvester-planer`,
      start: day,
      endExclusive: addUtcDays(day, 1),
      summary: act.title,
      description: act.notes?.trim() || undefined,
      location: trip.location?.trim() || undefined,
      category: categoryLabel
    });
  }

  lines.push('END:VCALENDAR');
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

/**
 * Builds a clean, filesystem-safe .ics filename from a trip title.
 */
export function buildIcsFilename(title: string): string {
  const slug = (title || '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'silvester-plan'}.ics`;
}
