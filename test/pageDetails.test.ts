import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { WEATHER_STICKERS, hasPageDetails, pageDetailsChanged, selectWeather } from '../src/logic/pageDetails.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (name: string) => readFileSync(join(root, name), 'utf8');
function sources(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? sources(path) : /\.(tsx?|jsx?)$/.test(path) ? [path] : [];
  });
}

describe('offline page details', () => {
  it('has distinct weather stickers and selects, replaces, or removes them locally', () => {
    assert.equal(WEATHER_STICKERS.length, 9);
    assert.equal(new Set(WEATHER_STICKERS.map(({ label }) => label)).size, 9);
    assert.equal(selectWeather(undefined, 'Sunny'), 'Sunny');
    assert.equal(selectWeather('Sunny', 'Rainy'), 'Rainy');
    assert.equal(selectWeather('Rainy', 'Rainy'), null);
    assert.equal(selectWeather('Clear 20°C', 'Starry night'), 'Starry night');
  });

  it('saves a new page with only manual place or weather; whitespace is not content', () => {
    assert.equal(hasPageDetails({ placeLabel: 'A café' }), true);
    assert.equal(hasPageDetails({ weather: 'Snowy' }), true);
    assert.equal(hasPageDetails({ placeLabel: '   ', weather: null }), false);
    assert.equal(hasPageDetails({}), false);
  });

  it('allows clearing the last item of metadata on an established page', () => {
    assert.equal(pageDetailsChanged({ weather: 'Rain 12°C' }, { weather: null }), true);
    assert.equal(pageDetailsChanged({ placeLabel: 'This place' }, { placeLabel: null }), true);
    assert.equal(pageDetailsChanged({}, { weather: null }), false);
    assert.equal(pageDetailsChanged(undefined, { weather: null }), false);
  });

  it('does not reinterpret legacy labels, weather or saved preference keys', () => {
    const old = { placeLabel: 'This place', weather: 'Clear 20°C', body: 'Fictional entry', settings: { locationOnEntry: true, weatherOnEntry: true } };
    const restored = JSON.parse(JSON.stringify(old));
    assert.deepEqual(restored, old);
    assert.equal(hasPageDetails(restored), true);
    assert.equal(pageDetailsChanged(old, restored), false);
    const editor = read('app/entry/[id].tsx');
    assert.match(editor, /placeLabel: entry\.placeLabel/);
    assert.match(editor, /weather: entry\.weather/);
    assert.match(editor, /hasPageDetails\(latest\) \|\| pageDetailsChanged\(stored, latest\)/);
    const extras = read('src/components/EntryExtras.tsx');
    assert.match(extras, /state\.settings\.locationOnEntry/);
    assert.match(extras, /state\.settings\.weatherOnEntry/);
    assert.match(extras, /useState\(isNew && showPlace\)/);
    assert.match(extras, /useState\(isNew && showWeather\)/);
  });

  it('has no location request or weather URL in shipped app sources or dependencies', () => {
    for (const path of [...sources('src'), ...sources('app'), 'app.config.ts', 'app.json', 'package.json', 'package-lock.json']) {
      assert.doesNotMatch(read(path), /open-meteo\.com|expo-location|navigator\.geolocation|requestForegroundPermissionsAsync|getCurrentPositionAsync|weatherUrl\(/, path);
    }
    assert.match(read('app/privacy.tsx'), /does not request GPS access/);
  });
});
