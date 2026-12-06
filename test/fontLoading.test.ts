import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { FONT_CHOICES } from '../src/theme/fonts';
import { firstPaintFontNames, pickFonts } from '../src/theme/fontLoading';
import { THEMES } from '../src/theme/themes';

const layout = readFileSync(new URL('../app/_layout.tsx', import.meta.url), 'utf8');
const fontMap = layout.slice(layout.indexOf('const FONTS = {'), layout.indexOf('};', layout.indexOf('const FONTS = {')));
const loaded = new Set(fontMap.match(/[A-Z][A-Za-z]+_[0-9]{3}[A-Za-z]+/g) ?? []);

describe('first-paint fonts', () => {
  it('waits only for the default book’s three fonts', () => {
    assert.deepEqual(firstPaintFontNames({ themeId: 'cutesy', activeBookId: 'daily', books: [{ id: 'daily', themeId: 'cutesy' }] }), [
      'Fraunces_700Bold',
      'Nunito_600SemiBold',
      'Caveat_700Bold',
    ]);
  });

  it('follows the open book’s theme and typeface over the general settings', () => {
    const names = firstPaintFontNames({
      themeId: 'cutesy',
      fontId: 'nunito',
      activeBookId: 'travel',
      books: [
        { id: 'daily', themeId: 'cutesy' },
        { id: 'travel', themeId: THEMES[THEMES.length - 1].id, fontId: 'lora' },
      ],
    });
    const theme = THEMES[THEMES.length - 1];
    for (const name of [theme.display, theme.body, theme.script, 'Lora_700Bold', 'Lora_400Regular', 'Lora_600SemiBold']) {
      assert.ok(names.includes(name), name);
    }
    assert.ok(!names.includes('Nunito_800ExtraBold'), 'the book’s own font wins over the general one');
    assert.equal(new Set(names).size, names.length, 'no duplicates');
    assert.ok(names.length <= 6);
  });

  it('falls back to the first theme for an unknown id and skips names the font map lacks', () => {
    assert.deepEqual(firstPaintFontNames({ themeId: 'gone' }), [THEMES[0].display, THEMES[0].body, THEMES[0].script].filter((name, index, all) => all.indexOf(name) === index));
    assert.deepEqual(pickFonts({ A_400Regular: 1, B_700Bold: 2 }, ['B_700Bold', 'Missing_400Regular']), { B_700Bold: 2 });
  });

  it('loads every font a theme or the font picker names', () => {
    assert.equal(loaded.size, 32);
    const named = new Set<string>();
    for (const theme of THEMES) for (const name of [theme.display, theme.body, theme.script]) named.add(name);
    for (const choice of FONT_CHOICES) for (const name of [choice.display, choice.body, choice.script]) named.add(name);
    for (const name of named) assert.ok(loaded.has(name), `${name} is used but never loaded`);
  });

  it('shows the diary after the first-paint fonts on the web, not after all 32', () => {
    assert.match(layout, /pickFonts\(FONTS, firstPaintFontNames\(useDiary\.getState\(\)\.settings\)\)/);
    assert.match(layout, /if \(web\) Font\.loadAsync\(FONTS\)\.catch\(\(\) => undefined\);/);
    assert.doesNotMatch(layout, /useFonts\(/);
  });
});
