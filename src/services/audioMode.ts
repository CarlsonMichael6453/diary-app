import { setAudioModeAsync } from 'expo-audio';
import { createAudioModeCoordinator } from '../logic/audioModeCoordinator';
export type { AudioUse, AudioClaim } from '../logic/audioModeCoordinator';

/**
 * One owner for the phone's audio session, so sound effects, voice-note playback and
 * recording do not undo each other's settings.
 *
 * - `effects`: page turns, pals and game sounds. They follow the silent switch and mix
 *   with music from other apps.
 * - `voice`: playing a voice note the person tapped. It plays with the silent switch on,
 *   like any media, and lowers other apps' music while it talks.
 * - `record`: recording a voice note. iOS refuses to record unless the session allows
 *   recording, and it rejects recording together with playsInSilentMode false.
 */

const MODES = {
  effects: { playsInSilentMode: false, allowsRecording: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false },
  voice: { playsInSilentMode: true, allowsRecording: false, interruptionMode: 'duckOthers', shouldPlayInBackground: false },
  record: { playsInSilentMode: true, allowsRecording: true, interruptionMode: 'doNotMix', shouldPlayInBackground: false },
} as const;

const coordinator = createAudioModeCoordinator((use) => setAudioModeAsync(MODES[use]));
export const { setAudioUse, claimAudioUse, ensureEffectsMode, getAudioUse, subscribeAudioUse } = coordinator;
