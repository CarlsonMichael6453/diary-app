import { MOODS, type MoodId } from '../data/moods';
import type { DiaryEntry } from '../models/types';
import { addDays } from './dates';

/** A mood tapped on the Mood check-in widget. The widget queues these; the app applies them when it opens. */
export type CheckIn = { date: string; mood: MoodId };

const MOOD_IDS = new Set<string>(MOODS.map((mood) => mood.id));
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function parseCheckIns(json: string): CheckIn[] {
  try {
    const raw: unknown = JSON.parse(json);
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((item): CheckIn[] => {
      if (!item || typeof item !== 'object') return [];
      const { date, mood } = item as Record<string, unknown>;
      if (typeof date !== 'string' || !DATE_KEY.test(date) || typeof mood !== 'string' || !MOOD_IDS.has(mood)) return [];
      return [{ date, mood: mood as MoodId }];
    });
  } catch {
    return [];
  }
}

/** Later check-ins win. Only the last month is kept. */
export function mergeCheckIns(current: Record<string, MoodId> | undefined, checkIns: readonly CheckIn[], today: string, keepDays = 30): Record<string, MoodId> {
  const oldest = addDays(today, -keepDays);
  const merged: Record<string, MoodId> = {};
  for (const [date, mood] of Object.entries(current ?? {})) if (date >= oldest) merged[date] = mood;
  for (const { date, mood } of checkIns) if (date >= oldest) merged[date] = mood;
  return merged;
}

/** The newest page of each checked-in day takes the mood, so the page and the widget agree. */
export function pagesForCheckIns(entries: readonly DiaryEntry[], checkIns: readonly CheckIn[], now: number): DiaryEntry[] {
  const lastByDate = new Map<string, MoodId>();
  for (const { date, mood } of checkIns) lastByDate.set(date, mood);
  const updates: DiaryEntry[] = [];
  lastByDate.forEach((mood, date) => {
    let latest: DiaryEntry | null = null;
    for (const entry of entries) {
      if (entry.date === date && !entry.sample && (!latest || entry.updatedAt > latest.updatedAt)) latest = entry;
    }
    if (latest && latest.mood !== mood) updates.push({ ...latest, mood, updatedAt: now });
  });
  return updates;
}
