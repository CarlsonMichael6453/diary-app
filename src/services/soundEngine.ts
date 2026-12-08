import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

import { ensureEffectsMode } from './audioMode';

/**
 * Sound effects on iOS and Android. Players are made the first time a sound is needed,
 * not at startup, and each sound keeps up to three so quick repeats can overlap.
 */
const MAX_VOICES = 3;
const pools = new Map<string, AudioPlayer[]>();

function take(key: string, source: number): AudioPlayer {
  let list = pools.get(key);
  if (!list) {
    list = [];
    pools.set(key, list);
  }
  const free = list.find((player) => !player.playing);
  if (free) return free;
  if (list.length < MAX_VOICES) {
    const player = createAudioPlayer(source);
    list.push(player);
    return player;
  }
  const oldest = list.shift() as AudioPlayer;
  list.push(oldest);
  return oldest;
}

async function start(player: AudioPlayer): Promise<void> {
  await ensureEffectsMode();
  if (player.currentTime > 0) {
    try {
      await player.seekTo(0);
    } catch {
      // A player that has not loaded yet starts from the beginning anyway.
    }
  }
  player.play();
}

export function playSound(key: string, source: number, volume: number): void {
  if (!(volume > 0)) return;
  try {
    const player = take(key, source);
    player.volume = Math.min(1, volume);
    void start(player).catch(() => undefined);
  } catch {
    // Sound is decoration; it must never break a tap.
  }
}

/** Makes one player for each sound ahead of time, so the first play has nothing to load. */
export function warmSounds(sounds: readonly (readonly [string, number])[]): void {
  for (const [key, source] of sounds) {
    if (pools.has(key)) continue;
    try {
      pools.set(key, [createAudioPlayer(source)]);
    } catch {
      // Loading on first play still works.
    }
  }
}
