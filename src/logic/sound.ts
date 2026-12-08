export const BUDDY_SOUND_IDS = [
  'mochi',
  'batsy',
  'sprout',
  'glitter',
  'prism',
  'inky',
  'pip',
  'nova',
  'shelly',
  'ghosty',
  'ember',
  'lumi',
] as const;

export const PAGE_SOUND_IDS = [
  'real-1-slow-journal',
  'real-1-slow-journal-faster',
  'real-1-slow-journal-slower',
  'real-2-journal-rustle',
  'real-2-journal-rustle-faster',
  'real-2-journal-rustle-slower',
  'real-4-book-page-turn',
  'real-4-book-page-turn-faster',
  'real-4-book-page-turn-slower',
  'real-5-book-page-flip',
  'real-5-book-page-flip-faster',
  'real-5-book-page-flip-slower',
  'real-6-heavy-sketchbook',
  'real-6-heavy-sketchbook-faster',
  'real-6-heavy-sketchbook-slower',
] as const;

export const FX_SOUND_IDS = ['flip', 'match', 'miss', 'catch-1', 'catch-2', 'catch-3', 'blot', 'tick', 'coins', 'rare', 'sticker'] as const;
export type FxSoundId = (typeof FX_SOUND_IDS)[number];

/** `effect` covers moods, the Plus chime, games, stickers and rewards: the master switch and volume only. */
export type SoundKind = 'buddy' | 'page' | 'open' | 'effect';

export type SoundPrefs = {
  soundEnabled: boolean;
  buddySounds: boolean;
  pageSounds: boolean;
  soundVolume: number;
  bookOpenMusic?: boolean;
};

export function canPlaySound(kind: SoundKind, prefs: SoundPrefs): boolean {
  if (!prefs.soundEnabled) return false;
  if (!(prefs.soundVolume > 0)) return false;
  if (kind === 'buddy' && !prefs.buddySounds) return false;
  if (kind === 'page' && !prefs.pageSounds) return false;
  if (kind === 'open' && prefs.bookOpenMusic === false) return false;
  return true;
}

/**
 * Playback level for a sound, 0 when it should stay silent. The files are leveled by
 * loudness for their role, so every kind plays at the chosen volume with no per-kind cap.
 */
export function soundVolume(kind: SoundKind, prefs: SoundPrefs): number {
  if (!canPlaySound(kind, prefs)) return 0;
  return Math.min(1, Math.max(0, prefs.soundVolume));
}

/** A catch sound for the n-th catch, never the same one twice in a row. */
export function catchSound(count: number): FxSoundId {
  return (['catch-1', 'catch-2', 'catch-3'] as const)[((count % 3) + 3) % 3];
}

/** The tick of the spin wheel's pointer: one per wedge it passes. Returns how many wedges have gone by. */
export function wedgesPassed(rotationDegrees: number, wedgeDegrees: number): number {
  if (!(wedgeDegrees > 0) || !Number.isFinite(rotationDegrees)) return 0;
  return Math.floor(Math.max(0, rotationDegrees) / wedgeDegrees);
}

/** One id per completed turn. A disabled page channel yields nothing, and nothing is dropped for being fast. */
export function pageTurnsForCommits(count: number, prefs: SoundPrefs, random: () => number = Math.random): string[] {
  const played: string[] = [];
  let previous: string | null = null;
  for (let i = 0; i < count; i += 1) {
    if (!canPlaySound('page', prefs)) continue;
    const id = pickPageSound(PAGE_SOUND_IDS, previous, random);
    if (!id) continue;
    played.push(id);
    previous = id;
  }
  return played;
}

/** Picks a page-turn clip, skipping the one that just played when another exists. */
export function pickPageSound(ids: readonly string[], previous: string | null, random: () => number = Math.random): string {
  if (ids.length === 0) return '';
  const pool = previous ? ids.filter((id) => id !== previous) : [...ids];
  const choices = pool.length > 0 ? pool : [...ids];
  const index = Math.min(choices.length - 1, Math.max(0, Math.floor(random() * choices.length)));
  return choices[index];
}
