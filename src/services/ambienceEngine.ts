import { createAudioPlayer } from 'expo-audio';

import type { AmbienceId } from '../logic/ambience';
import type { AmbiencePlayback } from '../logic/ambiencePlayer';
import { ensureEffectsMode, getAudioUse } from './audioMode';
import { AMBIENCE_SOUNDS } from './ambienceAssets';
import type { WritingTrack } from '../logic/writingMusic';
import { WRITING_MUSIC } from './writingMusicAssets';

export function unlockAmbience(): void {
  // An explicit Play can retry a failed effects restore. Active voice/record owners
  // remain protected by the coordinator, even if the native setup failed.
  void ensureEffectsMode();
}

export function loadAmbience(scene: AmbienceId): Promise<AmbiencePlayback> {
  return loadLoop(AMBIENCE_SOUNDS[scene]);
}

export function loadWritingMusic(track: WritingTrack): Promise<AmbiencePlayback> {
  return loadLoop(WRITING_MUSIC[track]);
}

async function loadLoop(asset: number): Promise<AmbiencePlayback> {
  await ensureEffectsMode();
  if (getAudioUse() !== 'effects') throw new Error('A voice note is using audio.');
  const player = createAudioPlayer(asset);
  try {
    player.loop = true;
    player.volume = 0;
  } catch (error) {
    player.remove();
    throw error;
  }
  return {
    play() {
      if (getAudioUse() !== 'effects') throw new Error('A voice note is using audio.');
      player.play();
    },
    setVolume(value) { player.volume = value; },
    dispose() {
      try { player.pause(); } finally { player.remove(); }
    },
  };
}
