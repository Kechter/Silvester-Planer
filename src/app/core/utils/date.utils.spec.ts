import { formatDateDe, formatDayShort, getDaysUntil, getTripDays } from './date.utils';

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
});
