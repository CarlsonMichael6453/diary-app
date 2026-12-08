import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { PLUS_PRICE, PURCHASES_ENABLED, hasPlus } from '../src/logic/plus';

type PluginEntry = string | [string, Record<string, unknown>];
type AppJson = {
  expo: {
    plugins: PluginEntry[];
    ios: { supportsTablet?: boolean; config?: { usesNonExemptEncryption?: boolean } };
  };
};

const app = (JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')) as AppJson).expo;

function options(name: string): Record<string, unknown> {
  const entry = app.plugins.find((item) => (Array.isArray(item) ? item[0] : item) === name);
  return Array.isArray(entry) ? entry[1] : {};
}

describe('App Store config', () => {
  it('explains every permission in its own words', () => {
    const asks: [string, string][] = [
      ['expo-audio', 'microphonePermission'],
      ['expo-image-picker', 'photosPermission'],
      ['expo-image-picker', 'cameraPermission'],
      ['expo-location', 'locationWhenInUsePermission'],
      ['expo-sensors', 'motionPermission'],
    ];
    for (const [plugin, key] of asks) {
      const text = options(plugin)[key];
      assert.equal(typeof text, 'string', `${plugin} ${key}`);
      assert.match(String(text), /^Diary App /, `${plugin} ${key}`);
    }
  });

  it('uses one microphone explanation for both plugins that set it', () => {
    assert.equal(options('expo-image-picker').microphonePermission, options('expo-audio').microphonePermission);
    assert.equal(options('expo-location').motionUsagePermission, options('expo-sensors').motionPermission);
  });

  it('asks for location only while the app is in use', () => {
    assert.equal(options('expo-location').locationAlwaysPermission, false);
    assert.equal(options('expo-location').locationAlwaysAndWhenInUsePermission, false);
  });

  it('does not claim to play audio in the background', () => {
    assert.equal(options('expo-audio').enableBackgroundPlayback, false);
  });

  it('is iPhone only and declares its encryption', () => {
    assert.equal(app.ios.supportsTablet, false);
    assert.equal(app.ios.config?.usesNonExemptEncryption, true);
  });
});

describe('Diary Plus without a store', () => {
  it('includes Plus items for everyone while purchases are off', () => {
    assert.equal(hasPlus({ premium: false }), !PURCHASES_ENABLED);
    assert.equal(hasPlus({ premium: true }), true);
    assert.equal(PLUS_PRICE, PURCHASES_ENABLED ? 'Diary Plus' : 'Free');
  });
});
