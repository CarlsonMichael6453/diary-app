import type { MoodId } from '../data/moods';
import type { BUDDY_SOUND_IDS, FxSoundId, PAGE_SOUND_IDS } from '../logic/sound';

/** Every bundled sound file. Synthesized ones come from scripts/synthesize-sounds.mjs. */
export const BUDDY_SOUNDS: Record<(typeof BUDDY_SOUND_IDS)[number], number> = {
  mochi: require('../../assets/sounds/buddies/mochi.wav'),
  batsy: require('../../assets/sounds/buddies/batsy.wav'),
  sprout: require('../../assets/sounds/buddies/sprout.wav'),
  glitter: require('../../assets/sounds/buddies/glitter.wav'),
  prism: require('../../assets/sounds/buddies/prism.wav'),
  inky: require('../../assets/sounds/buddies/inky.wav'),
  pip: require('../../assets/sounds/buddies/pip.wav'),
  nova: require('../../assets/sounds/buddies/nova.wav'),
  shelly: require('../../assets/sounds/buddies/shelly.wav'),
  ghosty: require('../../assets/sounds/buddies/ghosty.wav'),
  ember: require('../../assets/sounds/buddies/ember.wav'),
  lumi: require('../../assets/sounds/buddies/lumi.wav'),
};

export const MOOD_SOUNDS: Record<MoodId, number> = {
  happy: require('../../assets/sounds/moods/happy.wav'),
  calm: require('../../assets/sounds/moods/calm.wav'),
  sad: require('../../assets/sounds/moods/sad.wav'),
  anxious: require('../../assets/sounds/moods/anxious.wav'),
  excited: require('../../assets/sounds/moods/excited.wav'),
  grateful: require('../../assets/sounds/moods/grateful.wav'),
  angry: require('../../assets/sounds/moods/angry.wav'),
  tired: require('../../assets/sounds/moods/tired.wav'),
  loved: require('../../assets/sounds/moods/loved.wav'),
  hopeful: require('../../assets/sounds/moods/hopeful.wav'),
  fired: require('../../assets/sounds/moods/fired.wav'),
};

export const PAGE_SOUNDS: Record<(typeof PAGE_SOUND_IDS)[number], number> = {
  'real-1-slow-journal': require('../../assets/sounds/pageturn/real-1-slow-journal.mp3'),
  'real-1-slow-journal-faster': require('../../assets/sounds/pageturn/real-1-slow-journal-faster.mp3'),
  'real-1-slow-journal-slower': require('../../assets/sounds/pageturn/real-1-slow-journal-slower.mp3'),
  'real-2-journal-rustle': require('../../assets/sounds/pageturn/real-2-journal-rustle.mp3'),
  'real-2-journal-rustle-faster': require('../../assets/sounds/pageturn/real-2-journal-rustle-faster.mp3'),
  'real-2-journal-rustle-slower': require('../../assets/sounds/pageturn/real-2-journal-rustle-slower.mp3'),
  'real-4-book-page-turn': require('../../assets/sounds/pageturn/real-4-book-page-turn.mp3'),
  'real-4-book-page-turn-faster': require('../../assets/sounds/pageturn/real-4-book-page-turn-faster.mp3'),
  'real-4-book-page-turn-slower': require('../../assets/sounds/pageturn/real-4-book-page-turn-slower.mp3'),
  'real-5-book-page-flip': require('../../assets/sounds/pageturn/real-5-book-page-flip.mp3'),
  'real-5-book-page-flip-faster': require('../../assets/sounds/pageturn/real-5-book-page-flip-faster.mp3'),
  'real-5-book-page-flip-slower': require('../../assets/sounds/pageturn/real-5-book-page-flip-slower.mp3'),
  'real-6-heavy-sketchbook': require('../../assets/sounds/pageturn/real-6-heavy-sketchbook.mp3'),
  'real-6-heavy-sketchbook-faster': require('../../assets/sounds/pageturn/real-6-heavy-sketchbook-faster.mp3'),
  'real-6-heavy-sketchbook-slower': require('../../assets/sounds/pageturn/real-6-heavy-sketchbook-slower.mp3'),
};

export const OPEN_SOUNDS: Record<string, number> = {
  cutesy: require('../../assets/sounds/open/cutesy.mp3'),
  girlypop: require('../../assets/sounds/open/girlypop.mp3'),
  kawaii: require('../../assets/sounds/open/kawaii.mp3'),
  candy: require('../../assets/sounds/open/candy.mp3'),
  cottagecore: require('../../assets/sounds/open/cottagecore.mp3'),
  academia: require('../../assets/sounds/open/academia.mp3'),
  steampunk: require('../../assets/sounds/open/steampunk.mp3'),
  grunge: require('../../assets/sounds/open/grunge.mp3'),
  ocean: require('../../assets/sounds/open/ocean.mp3'),
  forest: require('../../assets/sounds/open/forest.mp3'),
  goth: require('../../assets/sounds/open/goth.mp3'),
  witchy: require('../../assets/sounds/open/witchy.mp3'),
  galaxy: require('../../assets/sounds/open/galaxy.mp3'),
  'galaxy-drift': require('../../assets/sounds/open/galaxy-drift.mp3'),
  minimal: require('../../assets/sounds/open/minimal.mp3'),
  aurora: require('../../assets/sounds/open/aurora.mp3'),
  'sparkle-rain': require('../../assets/sounds/open/sparkle-rain.mp3'),
  y2k: require('../../assets/sounds/open/y2k.mp3'),
  retro: require('../../assets/sounds/open/retro.mp3'),
  vaporwave: require('../../assets/sounds/open/vaporwave.mp3'),
  psychedelic: require('../../assets/sounds/open/psychedelic.mp3'),
  neon: require('../../assets/sounds/open/neon.mp3'),
  'neon-glow': require('../../assets/sounds/open/neon-glow.mp3'),
  cyberpunk: require('../../assets/sounds/open/cyberpunk.mp3'),
  rainbow: require('../../assets/sounds/open/rainbow.mp3'),
  sunset: require('../../assets/sounds/open/sunset.mp3'),
  'lava-lamp': require('../../assets/sounds/open/lava-lamp.mp3'),
};

export const FX_SOUNDS: Record<FxSoundId, number> = {
  flip: require('../../assets/sounds/fx/flip.wav'),
  match: require('../../assets/sounds/fx/match.wav'),
  miss: require('../../assets/sounds/fx/miss.wav'),
  'catch-1': require('../../assets/sounds/fx/catch-1.wav'),
  'catch-2': require('../../assets/sounds/fx/catch-2.wav'),
  'catch-3': require('../../assets/sounds/fx/catch-3.wav'),
  blot: require('../../assets/sounds/fx/blot.wav'),
  tick: require('../../assets/sounds/fx/tick.wav'),
  coins: require('../../assets/sounds/fx/coins.wav'),
  rare: require('../../assets/sounds/fx/rare.wav'),
  sticker: require('../../assets/sounds/fx/sticker.wav'),
};

export const PLUS_SOUND: number = require('../../assets/sounds/plus/celebrate.wav');
