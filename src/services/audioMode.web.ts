/** Browsers have no audio session to configure; see audioMode.ts for the phone apps. */
export type AudioUse = 'effects' | 'voice' | 'record';

export function setAudioUse(_use: AudioUse): Promise<void> {
  return Promise.resolve();
}

export function ensureEffectsMode(): Promise<void> {
  return Promise.resolve();
}
