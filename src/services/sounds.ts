import type { MoodId } from '../data/moods';
import { BUDDY_SOUND_IDS, FX_SOUND_IDS, PAGE_SOUND_IDS, catchSound, pickPageSound, soundVolume, type FxSoundId, type SoundKind } from '../logic/sound';
import { useDiary } from '../store/useDiary';
import { BUDDY_SOUNDS, FX_SOUNDS, MOOD_SOUNDS, OPEN_SOUNDS, PAGE_SOUNDS, PLUS_SOUND } from './soundAssets';
import { playSound, warmSounds } from './soundEngine';

type PageSoundId = (typeof PAGE_SOUND_IDS)[number];

let lastPageId: string | null = null;
let suppressRouteUntil = 0;
let catches = 0;

function volumeFor(kind: SoundKind): number {
  return soundVolume(kind, useDiary.getState().settings);
}

function openId(styleId: string): string {
  return OPEN_SOUNDS[styleId] ? styleId : 'cutesy';
}

export function playBuddySound(buddyId: string): void {
  if (!(BUDDY_SOUND_IDS as readonly string[]).includes(buddyId)) return;
  const id = buddyId as (typeof BUDDY_SOUND_IDS)[number];
  playSound(`buddy:${id}`, BUDDY_SOUNDS[id], volumeFor('buddy'));
}

export function playMoodSound(moodId: MoodId): void {
  const source = MOOD_SOUNDS[moodId];
  if (source) playSound(`mood:${moodId}`, source, volumeFor('effect'));
}

export function playPageTurn(): boolean {
  const volume = volumeFor('page');
  if (!(volume > 0)) return false;
  const id = pickPageSound(PAGE_SOUND_IDS, lastPageId) as PageSoundId;
  if (!id) return false;
  lastPageId = id;
  playSound(`page:${id}`, PAGE_SOUNDS[id], volume);
  return true;
}

/** A curl, arrow, Back, or open committed. The matching route-change sound is skipped so this one is the only play. */
export function playCurlCommit(): boolean {
  suppressRouteUntil = Date.now() + 700;
  return playPageTurn();
}

/** Tab and screen changes. Skipped when a page curl just committed the same navigation. */
export function playRouteTurn(): boolean {
  if (Date.now() < suppressRouteUntil) return false;
  return playPageTurn();
}

/** Opening the closed book. Not a page turn. Follows the master switch, volume, and the book-opening toggle. */
export function playBookOpen(styleId: string): boolean {
  const volume = volumeFor('open');
  if (!(volume > 0)) return false;
  const id = openId(styleId);
  playSound(`open:${id}`, OPEN_SOUNDS[id], volume);
  return true;
}

export function playPlusSound(): void {
  playSound('plus', PLUS_SOUND, volumeFor('effect'));
}

export function playGameSound(id: FxSoundId): void {
  playSound(`fx:${id}`, FX_SOUNDS[id], volumeFor('effect'));
}

/** Sticker catch: three pitches in turn, so a fast run of catches does not drone. */
export function playCatchSound(): void {
  playGameSound(catchSound(catches));
  catches += 1;
}

/** A sticker or outfit drop gets the bigger sparkle; coins alone get the coin clink. */
export function playRewardSound(rare: boolean): void {
  playGameSound(rare ? 'rare' : 'coins');
}

export function playStickerSound(): void {
  playGameSound('sticker');
}

/** Loads the page turns ahead of time. Call after the first screen is up. */
export function warmPageTurns(): void {
  warmSounds(PAGE_SOUND_IDS.map((id) => [`page:${id}`, PAGE_SOUNDS[id]] as const));
}

/** Loads one book's opening, so the cover's first tap plays it without a wait. */
export function warmBookOpen(styleId: string): void {
  const id = openId(styleId);
  warmSounds([[`open:${id}`, OPEN_SOUNDS[id]]]);
}

export function warmGameSounds(): void {
  warmSounds(FX_SOUND_IDS.map((id) => [`fx:${id}`, FX_SOUNDS[id]] as const));
}
