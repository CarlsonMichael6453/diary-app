import { getBuddy } from '../buddies/catalog';
import { MOODS, type MoodId } from '../data/moods';
import { promptForDate } from '../data/prompts';
import type { DiaryEntry, Settings } from '../models/types';
import { getTheme, type Theme } from '../theme/themes';
import { addDays } from './dates';
import { sayingsForPal } from './sayings';

/**
 * The small, self-contained copy of the diary that the iPhone widgets read
 * (targets/widgets/WidgetSnapshot.swift decodes the same shape). It covers today
 * and the next two days, so the widgets roll over at midnight on their own.
 * Page words and photos are only included when "Show page words and photos" is on.
 */
export const WIDGET_SNAPSHOT_VERSION = 1;
export const WIDGET_DAYS_AHEAD = 3;
const WRITTEN_LIMIT = 400;
const MOOD_DAYS = 21;
const FAVORITE_WINDOW = 60;
const WORDS_LIMIT = 90;
export const DEFAULT_WIDGET_MOODS: MoodId[] = ['happy', 'calm', 'tired', 'sad', 'excited', 'loved'];

export type WidgetPalette = {
  paper: string;
  ink: string;
  soft: string;
  accent: string;
  accentInk: string;
  line: string;
  chip: string;
  chipInk: string;
};

export type WidgetMemory = {
  id: string;
  date: string;
  yearsAgo: number;
  mood: MoodId;
  words: string | null;
  hasPhoto: boolean;
};

export type WidgetDay = { prompt: string; saying: string; onThisDay: WidgetMemory | null };

export type WidgetSnapshot = {
  v: number;
  pal: { id: string; name: string } | null;
  theme: WidgetPalette;
  showWords: boolean;
  written: string[];
  moods: Record<string, MoodId>;
  pageIds: Record<string, string>;
  favoriteMoods: MoodId[];
  moodList: { id: MoodId; label: string; color: string }[];
  days: Record<string, WidgetDay>;
};

/** A photo the app should copy for the widgets: the first photo of an On this day page. */
export type WidgetPhoto = { date: string; uri: string };

type SnapshotSettings = Pick<Settings, 'buddyId' | 'books' | 'activeBookId' | 'themeId'> &
  Partial<Pick<Settings, 'widgetShowWords' | 'checkInMoods'>>;

export function buildWidgetSnapshot(input: {
  entries: readonly DiaryEntry[];
  settings: SnapshotSettings;
  today: string;
}): { snapshot: WidgetSnapshot; photos: WidgetPhoto[] } {
  const { settings, today } = input;
  const showWords = Boolean(settings.widgetShowWords);
  const checkIns = settings.checkInMoods ?? {};
  const pages = input.entries.filter((entry) => !entry.sample);

  const latestByDate = new Map<string, DiaryEntry>();
  for (const page of pages) {
    const current = latestByDate.get(page.date);
    if (!current || page.updatedAt > current.updatedAt) latestByDate.set(page.date, page);
  }

  const lastDay = addDays(today, WIDGET_DAYS_AHEAD - 1);
  const written = [...latestByDate.keys()]
    .filter((date) => date <= lastDay)
    .sort()
    .reverse()
    .slice(0, WRITTEN_LIMIT);

  const moods: Record<string, MoodId> = {};
  for (let back = 0; back <= MOOD_DAYS; back += 1) {
    const date = addDays(today, -back);
    const mood = latestByDate.get(date)?.mood ?? checkIns[date];
    if (mood) moods[date] = mood;
  }

  const pageIds: Record<string, string> = {};
  const days: Record<string, WidgetDay> = {};
  const photos: WidgetPhoto[] = [];
  const pal = settings.buddyId ? getBuddy(settings.buddyId) : undefined;
  const sayings = sayingsForPal(pal?.id ?? null);
  for (let ahead = 0; ahead < WIDGET_DAYS_AHEAD; ahead += 1) {
    const date = addDays(today, ahead);
    const page = latestByDate.get(date);
    if (page) pageIds[date] = page.id;
    const memory = memoryFor(date, pages, showWords);
    if (memory?.photo) photos.push({ date, uri: memory.photo });
    days[date] = {
      prompt: promptForDate(date),
      saying: sayings.length ? sayings[hash(`${date}:${pal?.id ?? ''}`) % sayings.length].text : 'I saved you a page',
      onThisDay: memory ? memory.widget : null,
    };
  }

  const book = settings.books.find((item) => item.id === settings.activeBookId);
  const snapshot: WidgetSnapshot = {
    v: WIDGET_SNAPSHOT_VERSION,
    pal: pal ? { id: pal.id, name: pal.name } : null,
    theme: widgetPalette(getTheme(book?.themeId ?? settings.themeId)),
    showWords,
    written,
    moods,
    pageIds,
    favoriteMoods: favoriteMoods(pages, checkIns, today),
    moodList: MOODS.map((mood) => ({ id: mood.id, label: mood.label, color: mood.color })),
    days,
  };
  return { snapshot, photos };
}

/** The page from this date in an earlier year, newest year first. */
function memoryFor(date: string, pages: readonly DiaryEntry[], showWords: boolean): { widget: WidgetMemory; photo: string | null } | null {
  const monthDay = date.slice(5);
  const year = Number(date.slice(0, 4));
  let best: DiaryEntry | null = null;
  for (const page of pages) {
    if (page.date.slice(5) !== monthDay || Number(page.date.slice(0, 4)) >= year) continue;
    if (!best || page.date > best.date || (page.date === best.date && page.updatedAt > best.updatedAt)) best = page;
  }
  if (!best) return null;
  const photo = showWords ? best.photos.find((uri) => typeof uri === 'string' && uri.length > 0) ?? null : null;
  return {
    widget: {
      id: best.id,
      date: best.date,
      yearsAgo: year - Number(best.date.slice(0, 4)),
      mood: best.mood,
      words: showWords ? excerpt(best) : null,
      hasPhoto: Boolean(photo),
    },
    photo,
  };
}

/** The page's title, or the start of its text, as plain words. */
export function excerpt(page: Pick<DiaryEntry, 'title' | 'body'>, limit = WORDS_LIMIT): string | null {
  const clean = (text: string | undefined) =>
    (text ?? '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/[*_#>`~]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  const text = clean(page.title) || clean(page.body);
  if (!text) return null;
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const space = cut.lastIndexOf(' ');
  return `${(space > limit / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:!?-]+$/, '')}…`;
}

/**
 * The faces on the Mood check-in widget. The usual six stay in their places; a mood the
 * person uses a lot takes the spot of one they rarely pick.
 */
export function favoriteMoods(pages: readonly DiaryEntry[], checkIns: Record<string, MoodId>, today: string): MoodId[] {
  const since = addDays(today, -FAVORITE_WINDOW);
  const counts = new Map<MoodId, number>();
  const add = (mood: MoodId) => counts.set(mood, (counts.get(mood) ?? 0) + 1);
  for (const page of pages) if (page.date >= since && page.date <= today) add(page.mood);
  for (const [date, mood] of Object.entries(checkIns)) if (date >= since && date <= today) add(mood);
  const count = (mood: MoodId) => counts.get(mood) ?? 0;
  const order = MOODS.map((mood) => mood.id);
  const extras = order
    .filter((mood) => !DEFAULT_WIDGET_MOODS.includes(mood) && count(mood) >= 3)
    .sort((a, b) => count(b) - count(a) || order.indexOf(a) - order.indexOf(b));
  const faces = [...DEFAULT_WIDGET_MOODS];
  for (const extra of extras) {
    let weakest = -1;
    for (let index = faces.length - 1; index >= 0; index -= 1) {
      if (!DEFAULT_WIDGET_MOODS.includes(faces[index])) continue;
      if (weakest < 0 || count(faces[index]) < count(faces[weakest])) weakest = index;
    }
    if (weakest >= 0 && count(faces[weakest]) < count(extra)) faces[weakest] = extra;
  }
  return faces;
}

/** Colors for widgets on the book's paper, adjusted so small text stays readable. */
export function widgetPalette(theme: Theme): WidgetPalette {
  const colors = theme.colors;
  const paper = hex6(colors.paper) ?? '#FFFDF8';
  const ink = hex6(colors.paperInk) ?? hex6(colors.ink) ?? '#3A2A30';
  const softColor = hex6(colors.paperSoft) ?? hex6(colors.inkSoft);
  const soft = softColor && contrast(softColor, paper) >= 4.5 ? softColor : ink;
  const accent = hex6(colors.accent) ?? ink;
  const onAccent = [hex6(colors.onAccent), ink, paper, '#FFFFFF', '#1C1C1C'].find(
    (color): color is string => Boolean(color) && contrast(color as string, accent) >= 4.5,
  );
  const chip = hex6(colors.chip) ?? paper;
  const chipInk = hex6(colors.chipInk) ?? ink;
  return {
    paper,
    ink,
    soft,
    accent: onAccent ? accent : ink,
    accentInk: onAccent ?? paper,
    line: hex6(colors.line) ?? softColor ?? ink,
    chip,
    chipInk: contrast(chipInk, chip) >= 4.5 ? chipInk : ink,
  };
}

export function hex6(color: string | undefined | null): string | null {
  if (!color) return null;
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color.trim());
  if (!match) return null;
  const digits = match[1].length === 3 ? match[1].replace(/./g, (digit) => digit + digit) : match[1].slice(0, 6);
  return `#${digits.toUpperCase()}`;
}

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

function hash(text: string): number {
  let value = 5381;
  for (let index = 0; index < text.length; index += 1) value = (value * 33 + text.charCodeAt(index)) >>> 0;
  return value;
}
