import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  restingCalories, maintenance, trendAt, bodyFatAt, goalProgress, calorieTarget, daysBetween, addDays, suggestedExtras,
  normalizeGoal, goalRecord, goalStart, planAt, weightBand, BODY_FAT_BAND, weightAtBodyFat,
  kgToLb, lbToKg, cmFromFeetInches, feetInchesFromCm,
} from '../js/plan.js';

const close = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const profile = { sex: 'male', age: 30, heightCm: 180, activity: 'moderate' };

test('resting calories: Mifflin-St Jeor by sex, Katch-McArdle with body fat', () => {
  close(restingCalories(profile, 80).kcal, 1780); // 800 + 1125 - 150 + 5
  close(restingCalories({ ...profile, sex: 'female' }, 80).kcal, 1614);
  const katch = restingCalories({}, 80, 20); // lean mass 64 kg; no sex, age or height needed
  assert.equal(katch.method, 'katch');
  close(katch.kcal, 1752.4);
  assert.equal(restingCalories({ sex: 'male' }, 80), null); // missing age/height and no body fat
  // Mifflin-St Jeor needs male or female ("Other" was a choice once)
  assert.equal(restingCalories({ ...profile, sex: undefined }, 80), null);
  assert.equal(restingCalories({ ...profile, sex: 'other' }, 80), null);
});

test('maintenance multiplies by activity', () => {
  const m = maintenance(profile, 80);
  close(m.calories, 1780 * 1.55);
  assert.equal(m.activity.key, 'moderate');
  assert.equal(maintenance({ ...profile, activity: undefined }, 80), null);
});

test('trend weight is the 7-day average, body fat the latest in 30 days', () => {
  const ws = [
    { date: '2026-10-01', kg: 82, bodyFat: 24 },
    { date: '2026-11-01', kg: 80, bodyFat: 22 },
    { date: '2026-11-05', kg: 79 },
    { date: '2026-11-07', kg: 78.5 },
  ];
  close(trendAt(ws, '2026-11-07').kg, (80 + 79 + 78.5) / 3);
  assert.deepEqual(trendAt(ws, '2026-11-07').readings.map((r) => r.date), ['2026-11-01', '2026-11-05', '2026-11-07']);
  close(trendAt(ws, '2026-11-10').kg, (79 + 78.5) / 2);
  assert.equal(trendAt(ws, '2026-11-10').bodyFat, 22);
  assert.equal(trendAt(ws, '2026-12-15').bodyFat, null); // too old
  assert.equal(trendAt(ws, '2026-12-15').kg, 78.5); // latest weigh-in when the week is empty
  assert.equal(trendAt(ws, '2026-09-30'), null);
});

test('body fat is smoothed like weight', () => {
  const ws = [
    { date: '2026-10-01', kg: 82, bodyFat: 24 },
    { date: '2026-11-03', kg: 80, bodyFat: 22.4 },
    { date: '2026-11-05', kg: 79, bodyFat: 21.6 },
    { date: '2026-11-07', kg: 78.5 },
  ];
  close(bodyFatAt(ws, '2026-11-07').pct, 22); // the readings in the week
  assert.equal(bodyFatAt(ws, '2026-11-07').lastDate, '2026-11-05');
  close(trendAt(ws, '2026-11-07').bodyFat, 22);
  assert.equal(bodyFatAt(ws, '2026-10-20').pct, 24); // none that week: the latest reading, however old
  assert.equal(trendAt(ws, '2026-10-20').bodyFat, 24); // still within 30 days
  assert.equal(bodyFatAt(ws, '2026-12-31').pct, 21.6);
  assert.equal(trendAt(ws, '2026-12-31').bodyFat, null); // too old for the calorie estimate
  assert.equal(bodyFatAt(ws, '2026-09-30'), null);
});

test('the plan line', () => {
  const goal = { start: 90, startDate: '2026-11-01', target: 85, targetDate: '2026-12-01' }; // 30 days
  assert.equal(planAt(goal, '2026-11-01'), 90);
  close(planAt(goal, '2026-11-16'), 87.5);
  assert.equal(planAt(goal, '2026-12-01'), 85);
  assert.equal(planAt(goal, '2027-01-15'), 85); // holds at the goal afterwards
  assert.equal(planAt(goal, '2026-10-28'), 90); // before the start: the average you started from
});

test('goal progress: plan, needed rate and status', () => {
  const goal = { start: 90, startDate: '2026-11-01', target: 85, targetDate: '2026-12-01' }; // 30 days
  const on = (date, value) => [{ date, value }]; // one weigh-in
  const band = weightBand(87.5); // 0.875 kg
  const onTrack = goalProgress(goal, on('2026-11-16', 87.5), '2026-11-16', band);
  close(onTrack.planPerDay, -5 / 30);
  close(onTrack.expected, 87.5);
  assert.equal(onTrack.status, 'on-track');
  assert.equal(onTrack.daysLeft, 15);
  const behind = goalProgress(goal, on('2026-11-16', 88.5), '2026-11-16', band);
  assert.equal(behind.status, 'behind');
  close(behind.diff, 1);
  close(behind.neededPerDay, (85 - 88.5) / 15);
  assert.equal(goalProgress(goal, on('2026-11-16', 86.5), '2026-11-16', band).status, 'ahead');
  assert.equal(goalProgress(goal, on('2026-11-16', 84.9), '2026-11-16', band).status, 'reached');
  assert.equal(goalProgress(goal, on('2026-12-03', 86), '2026-12-03', band).status, 'overdue');
  const gain = { start: 60, startDate: '2026-11-01', target: 63, targetDate: '2026-12-31' };
  assert.equal(goalProgress(gain, on('2026-12-01', 60.2), '2026-12-01', weightBand(60.2)).status, 'behind'); // should be ~61.5 by now
  // body fat, in percentage points
  const bf = { start: 25, startDate: '2026-11-01', target: 18, targetDate: '2027-01-10' }; // 70 days, 0.1 a day
  assert.equal(goalProgress(bf, on('2026-12-06', 22.3), '2026-12-06', BODY_FAT_BAND).status, 'on-track'); // plan says 21.5
  assert.equal(goalProgress(bf, on('2026-12-06', 22.7), '2026-12-06', BODY_FAT_BAND).status, 'behind');
  assert.equal(goalProgress(bf, on('2026-12-06', 20.3), '2026-12-06', BODY_FAT_BAND).status, 'ahead');
  close(goalProgress(bf, on('2026-12-06', 22.7), '2026-12-06', BODY_FAT_BAND).neededPerDay, (18 - 22.7) / 35);
});

test('on track allows for day-to-day swings, and the 7-day average is compared fairly', () => {
  assert.equal(weightBand(93), 0.93); // 1% of your weight: 2.05 lb at 205 lb
  assert.equal(weightBand(40), 0.5); // at least 0.5 kg
  // Losing 1 kg a week, weighing in every day exactly on plan.
  const goal = { start: 100, startDate: '2026-11-01', target: 90, targetDate: '2027-01-10' }; // 70 days
  const week = [...Array(7)].map((_, i) => addDays('2026-11-15', i)); // Nov 15–21
  const onPlan = week.map((date) => ({ date, value: planAt(goal, date) }));
  const today = '2026-11-21';
  const p = goalProgress(goal, onPlan, today, weightBand(98));
  close(p.diff, 0); // dead on plan...
  assert.equal(p.status, 'on-track');
  assert.ok(p.current - planAt(goal, today) > 0.4); // ...though the average trails today's plan by 3 days' worth
  // One morning 0.9 kg (2 lb) heavy doesn't knock you off track, even as the week's only weigh-in.
  const heavy = onPlan.map((r, i) => (i === 6 ? { ...r, value: r.value + 0.9 } : r));
  assert.equal(goalProgress(goal, heavy, today, weightBand(98)).status, 'on-track');
  assert.equal(goalProgress(goal, heavy.slice(6), today, weightBand(98)).status, 'on-track');
  // A whole week 1.2 kg over is behind.
  const over = onPlan.map((r) => ({ ...r, value: r.value + 1.2 }));
  assert.equal(goalProgress(goal, over, today, weightBand(98)).status, 'behind');
});

test('saved goals: weight goals keep their old shape, body fat goals are new', () => {
  const old = { startKg: 93, startDate: '2026-11-01', targetKg: 85, targetDate: '2027-02-01' }; // saved before body fat goals
  assert.deepEqual(normalizeGoal(old), { metric: 'weight', start: 93, target: 85, startDate: '2026-11-01', targetDate: '2027-02-01' });
  const bf = { metric: 'bodyFat', start: 25, target: 18, startDate: '2026-11-01', targetDate: '2027-02-01' };
  assert.deepEqual(goalRecord(bf), { metric: 'bodyFat', startDate: '2026-11-01', targetDate: '2027-02-01', startPct: 25, targetPct: 18 });
  assert.deepEqual(normalizeGoal(goalRecord(bf)), bf);
  assert.deepEqual(goalRecord(normalizeGoal(old)), { metric: 'weight', ...old });
  assert.equal(normalizeGoal(undefined), null);
  assert.equal(normalizeGoal({ metric: 'bodyFat', startKg: 90, targetKg: 80, startDate: '2026-11-01', targetDate: '2027-02-01' }), null);
});

test('a goal starts from the 7-day average on its start date', () => {
  // The user's case: the goal was set with only today's weigh-in, then earlier ones were added.
  const lb = (x) => x * 0.45359237;
  const goal = { metric: 'weight', start: lb(203.2), target: lb(185), startDate: '2026-11-25', targetDate: '2027-02-23' };
  const ws = [
    { date: '2026-11-19', kg: lb(207.4) },
    { date: '2026-11-21', kg: lb(206.5) },
    { date: '2026-11-23', kg: lb(204.1) },
    { date: '2026-11-25', kg: lb(203.2) },
    { date: '2026-11-26', kg: lb(202.9) }, // after the start: doesn't move it
  ];
  close(goalStart(goal, ws), lb(205.3), 0.001);
  const today = { ...goal, start: goalStart(goal, ws) };
  const trend = trendAt(ws.slice(0, 4), '2026-11-25');
  const p = goalProgress(today, trend.readings, '2026-11-25', weightBand(trend.kg));
  assert.equal(p.status, 'on-track');
  close(p.diff, 0); // exactly on plan the day it starts
  // body fat goals use the body fat average
  const bfGoal = { metric: 'bodyFat', start: 30, target: 22, startDate: '2026-11-25', targetDate: '2027-02-23' };
  close(goalStart(bfGoal, [{ date: '2026-11-24', kg: 90, bodyFat: 26 }, { date: '2026-11-25', kg: 90, bodyFat: 25 }]), 25.5);
  // no weigh-ins that far back: the saved start
  assert.equal(goalStart(goal, [{ date: '2026-12-01', kg: 90 }]), lb(203.2));
  assert.equal(goalStart(bfGoal, [{ date: '2026-11-25', kg: 90 }]), 30);
});

test('the weight you would be at a body fat goal, keeping lean mass', () => {
  close(weightAtBodyFat(100, 25, 18), 75 / 0.82); // 75 kg lean
  close(weightAtBodyFat(80, 30, 30), 80);
  assert.ok(weightAtBodyFat(60, 15, 18) > 60); // gaining body fat means gaining weight
});

test('calorie target follows any pace, above a minimum', () => {
  const normal = calorieTarget(2500, -0.5, 'male');
  assert.equal(normal.calories, 1950); // 2500 - 550
  assert.equal(normal.floored, false);
  assert.equal(calorieTarget(3000, -1, 'male').calories, 1900); // 1 kg a week: faster than 1% of most people's weight, not capped
  const floored = calorieTarget(1500, -0.8, 'female');
  assert.equal(floored.floored, true);
  assert.equal(floored.calories, 1200);
  close(floored.perWeekKg, ((1200 - 1500) * 7) / 7700);
  assert.equal(calorieTarget(2500, -1.5, 'male').calories, 1500); // the minimum for men
  assert.equal(calorieTarget(2000, -1, undefined).calories, 1200); // sex not set (body fat known): 1,200
  assert.equal(calorieTarget(1100, -0.5, 'female').calories, 1100); // never above maintenance to lose
  assert.equal(calorieTarget(2500, 1, 'male').calories, 3600); // gaining isn't capped either
  assert.equal(calorieTarget(2345, 0, 'male').calories, 2350); // maintenance, rounded
});

test('dates and units', () => {
  assert.equal(daysBetween('2026-03-07', '2026-03-09'), 2); // across a DST change
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(addDays('2026-02-27', 2), '2026-03-01');
  close(kgToLb(1), 2.20462);
  close(lbToKg(220.462), 100);
  close(cmFromFeetInches(5, 10), 177.8);
  assert.deepEqual(feetInchesFromCm(177.8), { ft: 5, inches: 10 });
  assert.deepEqual(feetInchesFromCm(182.88), { ft: 6, inches: 0 });
});

test('suggested sodium, sugar and fiber', () => {
  // from the plan's calories
  assert.deepEqual(suggestedExtras({ calories: 2000, age: 35, sex: 'male' }), { sodium: 2300, sugar: 50, fiber: 28 });
  assert.deepEqual(suggestedExtras({ calories: 2600, age: 35, sex: 'male' }), { sodium: 2300, sugar: 65, fiber: 36 });
  assert.deepEqual(suggestedExtras({ calories: 1600, age: 60, sex: 'female' }), { sodium: 2300, sugar: 40, fiber: 22 });
  // sodium only changes by age
  assert.equal(suggestedExtras({ calories: 2200, age: 13 }).sodium, 1800);
  assert.equal(suggestedExtras({ calories: 1400, age: 80 }).sodium, 2300);
  // no calories yet: fiber by age and sex, sugar 50 g
  assert.deepEqual(suggestedExtras({ age: 30, sex: 'male' }), { sodium: 2300, sugar: 50, fiber: 38 });
  assert.deepEqual(suggestedExtras({ age: 55, sex: 'female' }), { sodium: 2300, sugar: 50, fiber: 21 });
  assert.deepEqual(suggestedExtras({}), { sodium: 2300, sugar: 50, fiber: 28 });
});
