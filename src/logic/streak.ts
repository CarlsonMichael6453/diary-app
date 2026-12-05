import { addDays, todayKey } from './dates';

/**
 * The dates that count toward a writing streak: the owner's own pages. The
 * sample pages sit on recent days, so counting them gave a brand-new book a
 * 2-day streak, extra writing coins, and streak accessories nobody earned.
 */
export function streakDates(entries: Iterable<{ date: string; sample?: boolean }>): string[] {
  const dates: string[] = [];
  for (const entry of entries) {
    if (!entry.sample) dates.push(entry.date);
  }
  return dates;
}

export function writingStreak(dates: Iterable<string>, today = todayKey()): number {
  const days = new Set(dates);
  let cursor = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function loginProgress(lastDate: string | null, streak: number, today: string): {
  claimed: boolean;
  nextStreak: number;
  dayIndex: number;
} {
  if (lastDate === today) {
    const safe = Math.max(1, streak);
    return { claimed: true, nextStreak: safe, dayIndex: (safe - 1) % 7 };
  }
  const nextStreak = lastDate === addDays(today, -1) ? streak + 1 : 1;
  return { claimed: false, nextStreak, dayIndex: (nextStreak - 1) % 7 };
}
