import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const screensWithoutLocalBack = [
  '../app/album.tsx',
  '../app/buddies.tsx',
  '../app/color-designer.tsx',
  '../app/feedback.tsx',
  '../app/games/catch.tsx',
  '../app/games/memory.tsx',
  '../app/games/spin.tsx',
  '../app/privacy.tsx',
  '../app/stats.tsx',
  '../app/sticker-store.tsx',
  '../app/widget-preview.tsx',
] as const;

function read(relative: string): string {
  return readFileSync(new URL(relative, import.meta.url), 'utf8');
}

describe('navigation polish', () => {
  it('keeps the shared Screen top bar with Back on screens that dropped a local Back button', () => {
    const screen = read('../src/components/Screen.tsx');
    assert.match(screen, /nav = true/);
    assert.match(screen, /\{nav \? <NavRow \/> : null\}/);
    assert.match(screen, /accessibilityLabel="Back"/);
    assert.match(screen, /‹ Back/);

    for (const path of screensWithoutLocalBack) {
      const source = read(path);
      assert.match(source, /<Screen[\s>]/, path);
      assert.doesNotMatch(source, /nav=\{false\}/, path);
      assert.doesNotMatch(source, /label="Back"/, path);
      assert.doesNotMatch(source, />Back<\/Text>/, path);
    }
  });

  it('keeps the entry page Back because that screen hides the shared top bar', () => {
    const entry = read('../app/entry/[id].tsx');
    assert.match(entry, /<Screen nav=\{false\}/);
    assert.match(entry, /accessibilityLabel="Back"/);
    assert.match(entry, /‹ Back/);
  });

  it('styles Home and Tap to open with chipInk and underlines the links', () => {
    const screen = read('../src/components/Screen.tsx');
    const lock = read('../src/components/LockScreen.tsx');
    assert.match(screen, /color: home \? theme\.colors\.chipInk : theme\.colors\.ink/);
    assert.match(lock, /color: theme\.colors\.chipInk, fontFamily: theme\.body, fontSize: 18, textDecorationLine: 'underline'/);
  });

  it('leaves Back and Home off the five tab screens, where the tab bar already navigates', () => {
    for (const tab of ['index', 'calendar', 'search', 'games', 'settings']) {
      assert.match(read(`../app/(tabs)/${tab}.tsx`), /<Screen nav=\{false\}>/, tab);
    }
  });

  it('keeps Send feedback in Settings, at the bottom, and off the diary home', () => {
    const home = read('../app/(tabs)/index.tsx');
    const settings = read('../app/(tabs)/settings.tsx');
    assert.doesNotMatch(home, /Send feedback/);
    const feedback = settings.indexOf('label="Send feedback"');
    assert.ok(feedback > settings.indexOf('Erase everything on this device'), 'feedback comes after the device section');
  });

  it('drops the web focus outline on page title and body, and places bottom pals below page actions', () => {
    const entry = read('../app/entry/[id].tsx');
    assert.match(entry, /const pageInputWeb = \(Platform\.OS === 'web' \? \{ outlineStyle: 'none', outlineWidth: 0 \} : \{\}\) as object;/);
    assert.equal((entry.match(/pageInputWeb/g) ?? []).length, 3);
    const pal = entry.slice(entry.indexOf('const pal = buddy'), entry.indexOf('return (\n    <Screen nav='));
    assert.match(pal, /<BuddyView[\s\S]*layout="row"/);
    assert.doesNotMatch(pal, /position: 'absolute'/);
    assert.match(entry, /paddingRight: padding\.paddingRight, paddingBottom: 16[\s\S]*\{topPal \? null : pal\}\s*<StickerLayer/);
  });
});
