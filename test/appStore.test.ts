import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';


type PluginEntry = string | [string, Record<string, unknown>];
type AppJson = {
  expo: {
    plugins: PluginEntry[];
    ios: { bundleIdentifier?: string; supportsTablet?: boolean; config?: { usesNonExemptEncryption?: boolean } };
    android: { package?: string; blockedPermissions?: string[] };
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
  });

  it('does not install a location plugin or declare location permissions', () => {
    assert.ok(!app.plugins.some((entry) => (Array.isArray(entry) ? entry[0] : entry) === 'expo-location'));
    assert.doesNotMatch(JSON.stringify(app.ios), /NSLocation/);
    for (const name of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'ACCESS_BACKGROUND_LOCATION']) {
      assert.ok(app.android.blockedPermissions?.includes(`android.permission.${name}`));
    }
  });

  it('does not claim to play audio in the background', () => {
    assert.equal(options('expo-audio').enableBackgroundPlayback, false);
  });

  it('is iPhone only and declares its encryption', () => {
    assert.equal(app.ios.supportsTablet, false);
    assert.equal(app.ios.config?.usesNonExemptEncryption, true);
  });

  it('uses the KoiFlame bundle identifier and Android package', () => {
    assert.equal(app.ios.bundleIdentifier, 'com.koiflame.diary');
    assert.equal(app.android.package, 'com.koiflame.diary');
  });
});
