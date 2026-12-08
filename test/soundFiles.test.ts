import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { STYLE_OPEN } from '../src/logic/bookOpen';
import { BUDDY_SOUND_IDS, FX_SOUND_IDS, PAGE_SOUND_IDS } from '../src/logic/sound';

const assets = readFileSync(new URL('../src/services/soundAssets.ts', import.meta.url), 'utf8');

function section(name: string): string[] {
  const start = assets.indexOf(`export const ${name}`);
  assert.ok(start >= 0, name);
  const end = assets.indexOf('};', start);
  return [...assets.slice(start, end).matchAll(/'?([\w-]+)'?: require\('(\.\.\/\.\.\/assets\/sounds\/[^']+)'\)/g)].map((match) => `${match[1]}=${match[2]}`);
}

describe('sound files', () => {
  it('points every sound at a file that is in the repository', () => {
    const paths = [...assets.matchAll(/require\('(\.\.\/\.\.\/assets\/sounds\/[^']+)'\)/g)].map((match) => match[1]);
    assert.ok(paths.length >= 76);
    for (const path of paths) assert.ok(existsSync(new URL(path.replace('../../', '../'), import.meta.url)), path);
  });

  it('has a sound for every pal, page turn, game event and book style', () => {
    const ids = (name: string) => section(name).map((pair) => pair.split('=')[0]);
    assert.deepEqual(ids('BUDDY_SOUNDS').sort(), [...BUDDY_SOUND_IDS].sort());
    assert.deepEqual(ids('PAGE_SOUNDS').sort(), [...PAGE_SOUND_IDS].sort());
    assert.deepEqual(ids('FX_SOUNDS').sort(), [...FX_SOUND_IDS].sort());
    assert.deepEqual(ids('OPEN_SOUNDS').sort(), Object.keys(STYLE_OPEN).sort());
  });

  it('ships the book openings as small MP3s, not WAVs', () => {
    const files = readdirSync(new URL('../assets/sounds/open/', import.meta.url));
    assert.equal(files.filter((name) => name.endsWith('.wav')).length, 0);
    assert.equal(files.filter((name) => name.endsWith('.mp3')).length, Object.keys(STYLE_OPEN).length);
  });

  it('gives Fired up its own sound instead of a copy of Excited', () => {
    const fired = readFileSync(new URL('../assets/sounds/moods/fired.wav', import.meta.url));
    const excited = readFileSync(new URL('../assets/sounds/moods/excited.wav', import.meta.url));
    assert.notDeepEqual(fired, excited);
  });
});
