import { createAudioPlayer } from 'expo-audio';

import type { AmbienceId } from '../logic/ambience';
import type { AmbiencePlayback } from '../logic/ambiencePlayer';
import { ensureEffectsMode, getAudioUse } from './audioMode';
import { AMBIENCE_SOUNDS } from './ambienceAssets';

export function unlockAmbience(): void {
  // An explicit Play can retry a failed effects restore. Active voice/record owners
  // remain protected by the coordinator, even if the native setup failed.
  void ensureEffectsMode();
}

export async function loadAmbience(scene: AmbienceId): Promise<AmbiencePlayback> {
  await ensureEffectsMode();
  if (getAudioUse() !== 'effects') throw new Error('A voice note is using audio.');
  const player = createAudioPlayer(AMBIENCE_SOUNDS[scene]);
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
