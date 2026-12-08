import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CATCH_ROUND_SECONDS, stepCatchClock } from '../src/logic/catchClock';
import { BUDDY_SOUND_IDS, FX_SOUND_IDS, PAGE_SOUND_IDS, canPlaySound, catchSound, pageTurnsForCommits, pickPageSound, soundVolume, wedgesPassed, type SoundPrefs } from '../src/logic/sound';
import { claimHorizontalSwipe, releaseSwipe } from '../src/logic/swipe';

const on: SoundPrefs = { soundEnabled: true, buddySounds: true, pageSounds: true, soundVolume: 0.7 };

describe('sounds', () => {
  it('gives every pal a sound and keeps at least five page turns', () => {
    assert.equal(BUDDY_SOUND_IDS.length, 12);
    assert.equal(new Set(BUDDY_SOUND_IDS).size, 12);
    for (const id of ['mochi', 'batsy', 'sprout', 'glitter', 'prism', 'inky', 'pip', 'nova', 'shelly', 'ghosty', 'ember', 'lumi']) {
      assert.ok(BUDDY_SOUND_IDS.includes(id as (typeof BUDDY_SOUND_IDS)[number]), id);
    }
    assert.equal(PAGE_SOUND_IDS.length, 15);
    assert.equal(new Set(PAGE_SOUND_IDS).size, 15);
    for (const stem of ['real-1-slow-journal', 'real-2-journal-rustle', 'real-4-book-page-turn', 'real-5-book-page-flip', 'real-6-heavy-sketchbook']) {
      for (const suffix of ['', '-faster', '-slower']) {
        assert.ok(PAGE_SOUND_IDS.includes(`${stem}${suffix}` as (typeof PAGE_SOUND_IDS)[number]), `${stem}${suffix}`);
      }
    }
  });

  it('respects the master switch, each channel, and a zero volume', () => {
    assert.equal(canPlaySound('buddy', on), true);
    assert.equal(canPlaySound('page', on), true);
    assert.equal(canPlaySound('buddy', { ...on, soundEnabled: false }), false);
    assert.equal(canPlaySound('page', { ...on, soundEnabled: false }), false);
    assert.equal(canPlaySound('buddy', { ...on, buddySounds: false }), false);
    assert.equal(canPlaySound('page', { ...on, buddySounds: false }), true);
    assert.equal(canPlaySound('page', { ...on, pageSounds: false }), false);
    assert.equal(canPlaySound('buddy', { ...on, soundVolume: 0 }), false);
  });

  it('plays a page-turn sound for every completed turn, even in a rapid run', () => {
    const played = pageTurnsForCommits(8, on, () => 0.2);
    assert.equal(played.length, 8);
    for (let i = 1; i < played.length; i += 1) assert.notEqual(played[i], played[i - 1]);
    assert.deepEqual(pageTurnsForCommits(5, { ...on, soundEnabled: false }), []);
    assert.deepEqual(pageTurnsForCommits(5, { ...on, pageSounds: false }), []);
    assert.deepEqual(pageTurnsForCommits(5, { ...on, soundVolume: 0 }), []);
  });

  it('does not play the same page-turn sound twice in a row', () => {
    let previous: string | null = null;
    for (let i = 0; i < 24; i += 1) {
      const next = pickPageSound(PAGE_SOUND_IDS, previous, () => 0);
      assert.notEqual(next, previous);
      assert.ok(PAGE_SOUND_IDS.includes(next as (typeof PAGE_SOUND_IDS)[number]));
      previous = next;
    }
    assert.equal(pickPageSound(['only'], 'only', () => 0), 'only');
  });

  it('follows the book-opening switch and plays every kind at the chosen volume', () => {
    assert.equal(canPlaySound('open', on), true);
    assert.equal(canPlaySound('open', { ...on, bookOpenMusic: false }), false);
    assert.equal(canPlaySound('open', { ...on, bookOpenMusic: true }), true);
    assert.equal(canPlaySound('effect', { ...on, buddySounds: false, pageSounds: false, bookOpenMusic: false }), true);
    assert.equal(canPlaySound('effect', { ...on, soundEnabled: false }), false);
    for (const kind of ['buddy', 'page', 'open', 'effect'] as const) assert.equal(soundVolume(kind, on), 0.7, kind);
    assert.equal(soundVolume('effect', { ...on, soundVolume: 1 }), 1);
    assert.equal(soundVolume('open', { ...on, bookOpenMusic: false }), 0);
    assert.equal(soundVolume('page', { ...on, soundVolume: 3 }), 1);
  });

  it('gives the games their own sounds and never repeats a catch pop', () => {
    assert.equal(new Set(FX_SOUND_IDS).size, FX_SOUND_IDS.length);
    for (const id of ['flip', 'match', 'miss', 'blot', 'tick', 'coins', 'rare', 'sticker']) assert.ok((FX_SOUND_IDS as readonly string[]).includes(id), id);
    const pops = Array.from({ length: 7 }, (_, i) => catchSound(i));
    for (let i = 1; i < pops.length; i += 1) assert.notEqual(pops[i], pops[i - 1]);
    assert.deepEqual(new Set(pops), new Set(['catch-1', 'catch-2', 'catch-3']));
  });

  it('ticks once for each wedge the spin pointer passes', () => {
    assert.equal(wedgesPassed(0, 60), 0);
    assert.equal(wedgesPassed(59.9, 60), 0);
    assert.equal(wedgesPassed(60, 60), 1);
    assert.equal(wedgesPassed(1770, 60), 29);
    assert.equal(wedgesPassed(-5, 60), 0);
    assert.equal(wedgesPassed(100, 0), 0);
    assert.equal(wedgesPassed(Number.NaN, 60), 0);
  });

  it('runs the sticker catch clock once a second and ticks the last three', () => {
    let seconds = CATCH_ROUND_SECONDS;
    const ticks: number[] = [];
    let steps = 0;
    for (;;) {
      const step = stepCatchClock(seconds);
      steps += 1;
      seconds = step.seconds;
      if (step.tick) ticks.push(seconds);
      if (step.done) break;
    }
    assert.equal(steps, 25);
    assert.deepEqual(ticks, [3, 2, 1]);
    assert.deepEqual(stepCatchClock(0), { seconds: 0, tick: false, done: true });
  });

  it('locks a sideways swipe and leaves typing and vertical drags alone', () => {
    assert.equal(claimHorizontalSwipe(40, 4, false), true);
    assert.equal(claimHorizontalSwipe(-30, 6, false), true);
    assert.equal(claimHorizontalSwipe(24, 12, false), true);
    assert.equal(claimHorizontalSwipe(18, 14, false), false);
    assert.equal(claimHorizontalSwipe(8, 2, false), false);
    assert.equal(claimHorizontalSwipe(10, 40, false), false);
    assert.equal(claimHorizontalSwipe(40, 4, true), false);
    assert.equal(releaseSwipe(-0.2), 'next');
    assert.equal(releaseSwipe(0.2), 'prev');
    assert.equal(releaseSwipe(0.1), 'cancel');
    assert.equal(releaseSwipe(-0.05, -1200), 'next');
    assert.equal(releaseSwipe(0.05, 1200), 'prev');
    assert.equal(releaseSwipe(-0.5, 1200), 'next');
  });
});
