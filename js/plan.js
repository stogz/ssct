// Weight and body fat goals, and calorie estimates. Pure functions, no DOM.
// Internally weights are kg and heights cm; the app converts for display.

export const KG_PER_LB = 0.45359237;
export const CM_PER_INCH = 2.54;
export const kgToLb = (kg) => kg / KG_PER_LB;
export const lbToKg = (lb) => lb * KG_PER_LB;
export const cmFromFeetInches = (ft, inches) => ((Number(ft) || 0) * 12 + (Number(inches) || 0)) * CM_PER_INCH;
export function feetInchesFromCm(cm) {
  const total = Math.round(cm / CM_PER_INCH);
  return { ft: Math.floor(total / 12), inches: total % 12 };
}

// Energy in a kilogram of body-weight change (the familiar ~3,500 kcal per pound).
export const KCAL_PER_KG = 7700;

export const ACTIVITY = [
  { key: 'sedentary', label: 'Sedentary', hint: 'desk job, little exercise', factor: 1.2 },
  { key: 'light', label: 'Lightly active', hint: 'exercise 1–3 days a week', factor: 1.375 },
  { key: 'moderate', label: 'Moderately active', hint: 'exercise 3–5 days a week', factor: 1.55 },
  { key: 'active', label: 'Very active', hint: 'hard exercise 6–7 days a week', factor: 1.725 },
  { key: 'extra', label: 'Extra active', hint: 'physical job plus hard exercise', factor: 1.9 },
];

// ----- dates (YYYY-MM-DD keys, counted in whole days) -----
const DAY = 86400000;
const utc = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / DAY);
export const addDays = (key, n) => new Date(utc(key) + n * DAY).toISOString().slice(0, 10);

// Smoothed weight on `date`: the average of the weigh-ins in the 7 days up to it (or the latest one
// before that), so a salty dinner doesn't look like a setback. Body fat: smoothed the same way, but only
// from readings in the 30 days up to `date` (an old reading says little about today's body).
// `weights` ({ date, kg, bodyFat }) must be sorted oldest first.
// `readings` ({ date, value }) are the weigh-ins behind the average, for comparing with a plan.
export function trendAt(weights, date) {
  const upTo = weights.filter((w) => w.date <= date);
  if (!upTo.length) return null;
  const readings = weekReadings(upTo, date, (w) => w.kg);
  const bf = bodyFatAt(weights, date);
  return {
    kg: mean(readings.map((r) => r.value)),
    readings,
    bodyFat: bf && bf.lastDate >= addDays(date, -29) ? bf.pct : null,
    lastDate: upTo[upTo.length - 1].date,
  };
}

// Smoothed body fat on `date`: the average of the readings in the 7 days up to it, or the latest reading
// before that however old. `lastDate` is when the latest reading was taken.
export function bodyFatAt(weights, date) {
  const upTo = weights.filter((w) => w.date <= date && w.bodyFat > 0);
  if (!upTo.length) return null;
  const readings = weekReadings(upTo, date, (w) => w.bodyFat);
  return { pct: mean(readings.map((r) => r.value)), readings, lastDate: upTo[upTo.length - 1].date };
}

// The rows in the 7 days up to `date` (or the last row, if none are that recent) as { date, value }.
// `rows` are sorted oldest first and none is after `date`.
function weekReadings(rows, date, value) {
  const weekStart = addDays(date, -6);
  const week = rows.filter((w) => w.date >= weekStart);
  return (week.length ? week : [rows[rows.length - 1]]).map((w) => ({ date: w.date, value: value(w) }));
}

const mean = (xs) => xs.reduce((sum, x) => sum + x, 0) / xs.length;

// Resting energy per day: Katch-McArdle when body fat is known (it uses lean mass),
// otherwise Mifflin-St Jeor from sex, age, height and weight.
export function restingCalories(profile, weightKg, bodyFat) {
  if (!(weightKg > 0)) return null;
  if (bodyFat > 0 && bodyFat < 70) {
    return { kcal: 370 + 21.6 * weightKg * (1 - bodyFat / 100), method: 'katch' };
  }
  const { age, heightCm, sex } = profile || {};
  if (!(age > 0 && heightCm > 0) || !['male', 'female'].includes(sex)) return null;
  return { kcal: 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161), method: 'mifflin' };
}

// Calories a day that keep your weight steady.
export function maintenance(profile, weightKg, bodyFat) {
  const activity = ACTIVITY.find((a) => a.key === profile?.activity);
  const rest = restingCalories(profile, weightKg, bodyFat);
  if (!activity || !rest) return null;
  return { calories: rest.kcal * activity.factor, resting: rest.kcal, method: rest.method, activity };
}

// ----- weight and body fat goals -----
// A goal is { metric: 'weight' | 'bodyFat', start, target, startDate, targetDate }, with start and target
// in kg or body fat %. Saved, weight goals keep the startKg/targetKg names they always had, and body fat
// goals use startPct/targetPct.
export function normalizeGoal(saved) {
  if (!saved?.startDate || !saved?.targetDate) return null;
  const metric = saved.metric === 'bodyFat' ? 'bodyFat' : 'weight';
  const [start, target] = metric === 'bodyFat' ? [saved.startPct, saved.targetPct] : [saved.startKg, saved.targetKg];
  if (!(start > 0 && target > 0)) return null;
  return { metric, start, target, startDate: saved.startDate, targetDate: saved.targetDate };
}

export function goalRecord({ metric, start, target, startDate, targetDate }) {
  return metric === 'bodyFat'
    ? { metric, startDate, targetDate, startPct: start, targetPct: target }
    : { metric: 'weight', startDate, targetDate, startKg: start, targetKg: target };
}

// A goal starts from your 7-day average on its start date, worked out from your weigh-ins the same way as
// your current average, so a new goal starts on track, and weigh-ins added later for earlier days (or
// synced from another device) move the start along with the average. The saved start is the fallback
// when no weigh-ins reach back that far.
export function goalStart(goal, weights) {
  const at = goal.metric === 'bodyFat' ? bodyFatAt(weights, goal.startDate)?.pct : trendAt(weights, goal.startDate)?.kg;
  return at > 0 ? at : goal.start;
}

// The on-track range: how far either side of the plan still counts as on track, because weight
// moves around from day to day (water, salt, food still in you). 1% of your weight, at least 0.5 kg;
// body fat scales wander too, so 1 point for body fat.
export const weightBand = (kg) => Math.max(0.5, kg * 0.01);
export const BODY_FAT_BAND = 1; // percentage points

// Where the plan has you on `date`: a straight line from the start to the goal, then the goal once its
// date has passed. Before the start it's the start, the average you began from.
export function planAt(goal, date) {
  const totalDays = Math.max(1, daysBetween(goal.startDate, goal.targetDate));
  const t = Math.min(Math.max(daysBetween(goal.startDate, date), 0), totalDays);
  return goal.start + ((goal.target - goal.start) / totalDays) * t;
}

// Where you stand against a goal on `today`. `readings` ({ date, value } in the goal's unit: kg or %)
// are the ones behind your current 7-day average. Each is compared with where the plan had you on its
// own day and the gaps averaged: comparing the 7-day average (which trails a few days behind on a moving
// plan) with where the plan is today would always look a few days behind, and averaging means one heavy
// morning only moves you by its share of the week. Within `band` of the plan counts as on track.
// Rates are per day; negative means going down.
export function goalProgress(goal, readings, today, band) {
  const current = mean(readings.map((r) => r.value));
  const totalDays = Math.max(1, daysBetween(goal.startDate, goal.targetDate));
  const losing = goal.target < goal.start;
  const planPerDay = (goal.target - goal.start) / totalDays;
  const diff = mean(readings.map((r) => r.value - planAt(goal, r.date))); // positive = above the plan
  const daysLeft = daysBetween(today, goal.targetDate);
  const remaining = goal.target - current;
  const reached = losing ? current <= goal.target : current >= goal.target;
  const neededPerDay = daysLeft > 0 ? remaining / daysLeft : 0;
  let status;
  if (reached) status = 'reached';
  else if (daysLeft <= 0) status = 'overdue';
  else if (Math.abs(diff) <= band) status = 'on-track';
  else status = (losing ? diff > 0 : diff < 0) ? 'behind' : 'ahead';
  return { current, losing, totalDays, daysLeft, planPerDay, neededPerDay, expected: current - diff, diff, band, remaining, status };
}

// ----- when you're well ahead of or behind your plan -----
// Your recent pace: the straight line through your readings ({ date, value }, oldest first) over the last
// 4 weeks of the plan, in units a day. null until there are 2 weeks and 4 readings to go on.
export function recentPace(readings, today, startDate, days = 28) {
  const windowStart = addDays(today, 1 - days);
  const from = windowStart > startDate ? windowStart : startDate;
  const rs = readings.filter((r) => r.date >= from && r.date <= today);
  if (rs.length < 4) return null;
  const span = daysBetween(rs[0].date, rs[rs.length - 1].date);
  if (span < 13) return null;
  const xs = rs.map((r) => daysBetween(from, r.date));
  const mx = mean(xs);
  const my = mean(rs.map((r) => r.value));
  let num = 0;
  let den = 0;
  rs.forEach((r, i) => { num += (xs[i] - mx) * (r.value - my); den += (xs[i] - mx) ** 2; });
  return { perDay: num / den, days: span };
}

// Ways to change the plan when it doesn't fit how things are going: you're outside the on-track range, or
// the date has passed. Each starts a new plan from today, from where you are:
//  - { type: 'date', date }: same goal, by the date your recent pace gets you there (or the plan's own
//    pace, `atPlanPace`, if you've stalled)
//  - { type: 'target', target }: same date, the goal your recent pace reaches by then. A goal further than
//    the one you have (when you're ahead) only within `floor` (losing) — no floor, no suggestion.
// Nothing in the first 2 weeks, while early water-weight swings would mislead.
export function planAdvice(goal, progress, pace, today, floor = null) {
  if (!progress || !['behind', 'ahead', 'overdue'].includes(progress.status) || !pace) return null;
  if (daysBetween(goal.startDate, today) < 14) return null;
  const dir = goal.target < goal.start ? -1 : 1;
  const toGo = goal.target - progress.current; // same sign as dir while the goal is still ahead of you
  const moving = pace.perDay * dir > Math.abs(progress.planPerDay) * 0.1; // at a tenth of the plan's pace or more
  const options = [];
  if (toGo * dir > 0) {
    const perDay = moving ? pace.perDay : progress.planPerDay;
    const days = Math.ceil(toGo / perDay);
    const date = addDays(today, days);
    if (days >= 7 && days <= 3 * 365 && Math.abs(daysBetween(goal.targetDate, date)) >= 7) {
      options.push({ type: 'date', date, atPlanPace: !moving });
    }
  }
  if (progress.status !== 'overdue' && progress.daysLeft >= 14 && moving) {
    let target = progress.current + pace.perDay * progress.daysLeft;
    const further = (target - goal.target) * dir > 0;
    if (further && dir < 0) target = floor == null ? null : Math.max(target, floor);
    if (target != null && Math.abs(target - goal.target) >= progress.band) options.push({ type: 'target', target });
  }
  return options.length ? { status: progress.status, gap: progress.diff, pace, options } : null;
}

// The furthest goal advice will suggest when losing: a BMI of 18.5 for weight (it needs your height), and
// 8% (men) or 15% (women) body fat. null when it can't tell.
export function healthyFloor(metric, profile) {
  if (metric === 'bodyFat') return profile?.sex === 'male' ? 8 : profile?.sex === 'female' ? 15 : null;
  return profile?.heightCm > 0 ? 18.5 * (profile.heightCm / 100) ** 2 : null;
}

// What you'd weigh at `targetPct` body fat if your lean mass (everything but fat) stays the same.
export function weightAtBodyFat(weightKg, bodyFatPct, targetPct) {
  return (weightKg * (1 - bodyFatPct / 100)) / (1 - targetPct / 100);
}

// Daily calories for changing weight by `perWeekKg` (negative = lose), at whatever pace the goal needs,
// but never below a minimum (1,500 kcal for men, 1,200 otherwise) unless maintenance itself is lower.
export function calorieTarget(maintenanceKcal, perWeekKg, sex) {
  const minimum = Math.min(sex === 'male' ? 1500 : 1200, maintenanceKcal);
  const raw = maintenanceKcal + (perWeekKg * KCAL_PER_KG) / 7;
  const floored = raw < minimum;
  const calories = Math.round(Math.max(raw, minimum) / 10) * 10;
  return {
    calories,
    adjustment: calories - maintenanceKcal, // kcal a day below (negative) or above maintenance
    perWeekKg: ((calories - maintenanceKcal) * 7) / KCAL_PER_KG, // what these calories actually aim for
    floored,
    minimum,
  };
}

// Daily sodium, sugar and fiber amounts suggested for you.
//  - Fiber: at least 14 g per 1,000 kcal eaten (US National Academies; the basis of the 25–38 g adult targets).
//  - Sugar: under 10% of calories (WHO and US Dietary Guidelines advice on sugars), at 4 kcal per gram.
//  - Sodium: under 2,300 mg from age 14 (1,800 mg at 9–13), the limit for lowering long-term health risks.
//    It's set by age only: guidelines don't scale it with body size.
// `calories` is your daily calorie target (from your plan: height, weight, age, sex and activity). Without it,
// fiber falls back to the Adequate Intake for your age and sex, and sugar to 50 g (10% of 2,000 kcal).
export function suggestedExtras({ calories, age, sex } = {}) {
  const sodium = age > 0 && age < 14 ? 1800 : 2300;
  if (calories > 0) {
    return { sodium, sugar: Math.round((calories * 0.1) / 4), fiber: Math.round((calories * 14) / 1000) };
  }
  let fiber = 28;
  if (sex === 'male') fiber = age >= 51 ? 30 : 38;
  else if (sex === 'female') fiber = age >= 51 ? 21 : 25;
  return { sodium, sugar: 50, fiber };
}
