import type { AmbienceId } from '../logic/ambience';

/** Original bundled loops. No streaming service or microphone is used for ambience. */
export const AMBIENCE_SOUNDS: Record<AmbienceId, number> = {
  'rainy-window': require('../../assets/sounds/ambience/rainy-window.wav'),
  'midnight-library': require('../../assets/sounds/ambience/midnight-library.wav'),
  'enchanted-forest': require('../../assets/sounds/ambience/enchanted-forest.wav'),
  'cozy-cafe': require('../../assets/sounds/ambience/cozy-cafe.wav'),
};
