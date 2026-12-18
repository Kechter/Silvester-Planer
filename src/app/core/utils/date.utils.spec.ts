import {
  buildIcsFilename,
  buildTripIcs,
  formatDateDe,
  formatDayShort,
  getDaysUntil,
  getTripDays
} from './date.utils';

describe('date.utils', () => {
  it('generates inclusive trip days across year boundary (30.12.2026 - 03.01.2027)', () => {
    const days = getTripDays('2026-12-30', '2027-01-03');
    expect(days).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03'
    ]);
  });

  it('returns empty array when endDate is before startDate', () => {
    expect(getTripDays('2027-01-03', '2026-12-30')).toEqual([]);
  });

  it('formats German short day and full date labels', () => {
    expect(formatDayShort('2026-12-31')).toBe('Do, 31.12.');
    expect(formatDateDe('2026-12-30')).toBe('30.12.2026');
  });

  it('computes relative days until trip start', () => {
    const now = new Date(2026, 11, 28, 15, 30); // Dec 28, 2026
    expect(getDaysUntil('2026-12-30', now)).toBe(2);
    expect(getDaysUntil('2026-12-28', now)).toBe(0);
  });

  it('generates valid RFC 5545 VCALENDAR with trip span, scheduled meals, and scheduled activities', () => {
    const ics = buildTripIcs({
      trip: {
        id: 't1',
        title: 'Silvester 2026/27',
        subtitle: 'Hütte im Riesengebirge',
        start_date: '2026-12-30',
        end_date: '2027-01-03',
        location: 'Harrachov, Tschechien'
      },
      meals: [
        {
          id: 'm1',
          title: 'Raclette, Käse & mehr',
          planned_day: '2026-12-31',
          cook_ids: ['u1', 'u2'],
          notes: 'Mit Baguette; extra Pilze\nVeggie-Option'
        },
        {
          id: 'm2',
          title: 'Ungeplantes Gericht',
          planned_day: null,
          cook_ids: [],
          notes: ''
        }
      ],
      activities: [
        {
          id: 'a1',
          title: 'Skifahren am Berg',
          category: 'outdoor',
          planned_day: '2027-01-01',
          status: 'planned',
          notes: 'Start 10:00 Uhr'
        },
        {
          id: 'a2',
          title: 'Spontane Idee',
          category: 'other',
          planned_day: null,
          status: 'idea',
          notes: ''
        }
      ],
      members: [
        { id: 'u1', username: 'Jonathan' },
        { id: 'u2', username: 'Paul' }
      ],
      generatedAt: new Date(Date.UTC(2026, 11, 18, 12, 0, 0))
    });

    // Uses CRLF line endings
    expect(ics.includes('\r\n')).toBeTrue();
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBeTrue();
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBeTrue();
    expect(ics).toContain('VERSION:2.0\r\n');
    expect(ics).toContain('DTSTAMP:20261218T120000Z\r\n');

    // Unfold lines for content assertions
    const unfolded = ics.replace(/\r\n /g, '');

    // Trip overview spans inclusive 2026-12-30..2027-01-03 => exclusive DTEND 20270104
    expect(unfolded).toContain('UID:trip-t1@silvester-planer');
    expect(unfolded).toContain('DTSTART;VALUE=DATE:20261230');
    expect(unfolded).toContain('DTEND;VALUE=DATE:20270104');

    // Scheduled meal with year-rollover DTEND (2026-12-31 -> 20270101) and RFC 5545 escaping
    expect(unfolded).toContain('UID:meal-m1@silvester-planer');
    expect(unfolded).toContain('DTSTART;VALUE=DATE:20261231');
    expect(unfolded).toContain('DTEND;VALUE=DATE:20270101');
    expect(unfolded).toContain('SUMMARY:Essen: Raclette\\, Käse & mehr');
    expect(unfolded).toContain('DESCRIPTION:Koch-Team: Jonathan\\, Paul\\nMit Baguette\\; extra Pilze\\nVeggie-Option');

    // Scheduled activity included; unscheduled items omitted
    expect(unfolded).toContain('UID:activity-a1@silvester-planer');
    expect(unfolded).toContain('DTSTART;VALUE=DATE:20270101');
    expect(unfolded).toContain('DTEND;VALUE=DATE:20270102');
    expect(unfolded).toContain('SUMMARY:Skifahren am Berg');
    expect(unfolded).not.toContain('Ungeplantes Gericht');
    expect(unfolded).not.toContain('Spontane Idee');

    // Every folded line respects 75-octet limit
    const rawLines = ics.split('\r\n').filter((l) => l.length > 0);
    const encoder = new TextEncoder();
    for (const line of rawLines) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
  });

  it('builds sanitized .ics filenames', () => {
    expect(buildIcsFilename('Silvester Hütte 2026/27')).toBe('silvester-huette-2026-27.ics');
    expect(buildIcsFilename('   ')).toBe('silvester-plan.ics');
  });
});
