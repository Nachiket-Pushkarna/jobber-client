import { describe, expect, it, vi } from 'vitest';

import { TimeAgo } from 'src/shared/utils/timeago.utils';

describe('TimeAgo', () => {
  const delivery = '2026-12-04T12:00:00';

  it('formats delivery dates shown in order details', () => {
    expect(TimeAgo.dayMonthYear(delivery)).toBe('4 December, 2026');
    expect(TimeAgo.formatDateToMonthAndYear(delivery)).toBe('December, 2026');
    expect(TimeAgo.dayWithTime(delivery)).toBe('4 Dec at 12:00');
  });

  it.each(['', 'invalid-date'])('returns an empty label for an unusable timestamp (%j)', (value) => {
    expect(TimeAgo.dayMonthYear(value)).toBe('');
  });

  it('treats two times on the same delivery date as equal', () => {
    expect(TimeAgo.compareDates('2026-12-04T08:10:00', delivery)).toBe(0);
  });

  it('distinguishes a proposed date from the existing delivery date', () => {
    expect(TimeAgo.compareDates(delivery, '2026-12-05T12:00:00')).not.toBe(0);
  });

  it.each([
    ['2026-11-30T12:00:00', '2026-12-01T12:00:00'],
    ['2026-12-09T12:00:00', '2026-12-10T12:00:00'],
    ['2026-12-31T12:00:00', '2027-01-01T12:00:00']
  ])('sorts %s before %s in either comparison direction', (earlier, later) => {
    expect(TimeAgo.compareDates(earlier, later)).toBe(1);
    expect(TimeAgo.compareDates(later, earlier)).toBe(-1);
  });

  it('labels inbox messages today, yesterday, and on older dates', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00'));
    expect(TimeAgo.chatMessageTransform(delivery)).toBe('Today');
    expect(TimeAgo.chatMessageTransform('2026-12-03T12:00:00')).toBe('Yesterday');
    expect(TimeAgo.chatMessageTransform('2026-12-01T12:00:00')).toBe('Tuesday');
    expect(TimeAgo.chatMessageTransform('2026-11-01T12:00:00')).toBe('1 November, 2026');
    expect(TimeAgo.chatMessageTransform('')).toBe('');
  });

  it.each([
    [2, '2 seconds ago'],
    [60, 'a minute ago'],
    [120, '2 minutes ago'],
    [3600, 'an hour ago'],
    [7200, '2 hours ago']
  ])('formats a message sent %i seconds ago', (seconds, expected) => {
    const now = new Date('2026-12-04T12:00:00');
    expect(TimeAgo.timeDifference(now, new Date(now.getTime() - seconds * 1000))).toBe(expected);
  });

  it('describes day, week, and month distances from a fixed date', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(delivery));
    expect(TimeAgo.dateInDays('2026-11-02T12:00:00')).toBe('1 month');
    expect(TimeAgo.dateInDays('2026-10-01T12:00:00')).toBe('2 months');
    expect(TimeAgo.dateInDays('2026-11-20T12:00:00')).toBe('2 weeks');
    expect(TimeAgo.dateInDays('2026-12-02T12:00:00')).toBe('2 days');
  });

  it('uses weekday, month-day and year labels for older chat activity', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00'));
    expect(TimeAgo.transform('2026-12-01T12:00:00')).toBe('Tuesday');
    expect(TimeAgo.transform('2026-11-20T12:00:00')).toBe('Nov 20');
    expect(TimeAgo.transform('2026-07-01T12:00:00')).toBe('Jul 1');
    expect(TimeAgo.transform('2025-12-04T12:00:00')).toBe('Dec 4, 2025');
    expect(TimeAgo.transform('')).toBe('');
  });

  it('formats a time-of-day label without dropping leading digits', () => {
    expect(TimeAgo.timeFormat('2026-12-04T09:05:00')).toBe('09:05 AM');
    expect(TimeAgo.formatDateToMonthAndYear('')).toBe('');
  });
});
