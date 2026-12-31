/** Stable IDs only. A restored setting can never supply a path or remote URL. */
export const WRITING_TRACKS = [
  { id: 'pastel-morning', name: 'Pastel Morning', duration: '2:14' },
  { id: 'midnight-library', name: 'Midnight Library', duration: '2:22' },
  { id: 'whispering-leaves', name: 'Whispering Leaves', duration: '3:05' },
  { id: 'late-night-pages', name: 'Late Night Pages', duration: '2:19' },
  { id: 'solitude-pages', name: 'Solitude Pages', duration: '2:20' },
] as const;

export type WritingTrack = (typeof WRITING_TRACKS)[number]['id'];
export const DEFAULT_MUSIC = WRITING_TRACKS[0].id;
export const DEFAULT_MUSIC_VOLUME = 0.2;

export function writingTrack(value: unknown) {
  return WRITING_TRACKS.find((track) => track.id === value) ?? WRITING_TRACKS[0];
}

export function musicVolume(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value)) : DEFAULT_MUSIC_VOLUME;
}
