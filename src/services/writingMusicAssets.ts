import type { WritingTrack } from '../logic/writingMusic';

// Separate from the ambience WAVs, including the soundscape also called Midnight Library.
export const WRITING_MUSIC: Record<WritingTrack, number> = {
  'pastel-morning': require('../../assets/sounds/music/pastel-morning.m4a'),
  'midnight-library': require('../../assets/sounds/music/midnight-library.m4a'),
  'whispering-leaves': require('../../assets/sounds/music/whispering-leaves.m4a'),
  'late-night-pages': require('../../assets/sounds/music/late-night-pages.m4a'),
  'solitude-pages': require('../../assets/sounds/music/solitude-pages.m4a'),
};
