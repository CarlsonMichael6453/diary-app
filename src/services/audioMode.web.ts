import { createAudioModeCoordinator } from '../logic/audioModeCoordinator';
export type { AudioUse, AudioClaim } from '../logic/audioModeCoordinator';

/** No browser session to configure, but voice notes still suspend writing ambience. */
const coordinator = createAudioModeCoordinator(async () => undefined);
export const { setAudioUse, claimAudioUse, ensureEffectsMode, getAudioUse, subscribeAudioUse } = coordinator;
