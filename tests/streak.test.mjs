import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trackingStreak } from '../js/streak.js';

test('tracking streak: days in a row with food logged', () => {
  const today = '2026-11-28';
  assert.deepEqual(trackingStreak([], today), { days: 0, todayDone: false });
  assert.deepEqual(trackingStreak(['2026-11-28'], today), { days: 1, todayDone: true });
  // still alive while today has nothing yet
  assert.deepEqual(trackingStreak(['2026-11-25', '2026-11-26', '2026-11-27'], today), { days: 3, todayDone: false });
  assert.deepEqual(trackingStreak(['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-28'], today), { days: 4, todayDone: true });
  // a missed day ends it
  assert.deepEqual(trackingStreak(['2026-11-20', '2026-11-21', '2026-11-23', '2026-11-28'], today), { days: 1, todayDone: true });
  assert.deepEqual(trackingStreak(['2026-11-25', '2026-11-26'], today), { days: 0, todayDone: false });
  // across a month and a year
  assert.equal(trackingStreak(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01').days, 3);
  // days after today don't count
  assert.equal(trackingStreak(['2026-11-29', '2026-11-30'], today).days, 0);
});
