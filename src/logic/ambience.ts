/** Names and preferences shared by the phone and web ambience players. */
export const AMBIENCE_SCENES = [
  { id: 'rainy-window', name: 'Rainy Window', description: 'Gentle rain and distant wind', emoji: '🌧️' },
  { id: 'midnight-library', name: 'Midnight Library', description: 'Quiet room tone and a soft fireplace', emoji: '📚' },
  { id: 'enchanted-forest', name: 'Enchanted Forest', description: 'Birdsong and rustling leaves', emoji: '🌿' },
  { id: 'cozy-cafe', name: 'Cozy Café', description: 'Soft café murmur and rain', emoji: '☕' },
] as const;

export type AmbienceId = (typeof AMBIENCE_SCENES)[number]['id'];
export const DEFAULT_AMBIENCE: AmbienceId = 'rainy-window';
export const DEFAULT_AMBIENCE_VOLUME = 0.35;

export function ambienceScene(value: unknown): AmbienceId {
  return AMBIENCE_SCENES.some((scene) => scene.id === value) ? value as AmbienceId : DEFAULT_AMBIENCE;
}

export function ambienceVolume(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : DEFAULT_AMBIENCE_VOLUME;
}

export function canPlayAmbience(input: {
  requested: boolean;
  soundEnabled: boolean;
  bookOpen: boolean;
  foreground: boolean;
  audioUse: string | null;
  volume: number;
}): boolean {
  return input.requested && input.soundEnabled && input.bookOpen && input.foreground &&
    (input.audioUse === 'effects' || input.audioUse === null) && input.volume > 0;
}
