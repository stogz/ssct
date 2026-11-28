// Tracking streak: days in a row with food logged. Pure, no DOM.
import { shiftDate } from './units.js';

// Counts back from today, or from yesterday while nothing's logged today yet (the streak is still alive
// until today ends). `dates`: the days with food logged (YYYY-MM-DD, any order, repeats fine).
export function trackingStreak(dates, today) {
  const logged = new Set(dates);
  const todayDone = logged.has(today);
  let day = todayDone ? today : shiftDate(today, -1);
  let days = 0;
  while (logged.has(day)) {
    days++;
    day = shiftDate(day, -1);
  }
  return { days, todayDone };
}
