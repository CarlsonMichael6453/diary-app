import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { pageScrollAllowed } from '../src/logic/pageScroll';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('pageScrollAllowed', () => {
  it('lets the page scroll when the drawing Scroll option is on, even over writing sections', () => {
    assert.equal(pageScrollAllowed({ drawingMode: true, drawScroll: true, held: true }), true);
    assert.equal(pageScrollAllowed({ drawingMode: true, drawScroll: true, held: false }), true);
  });

  it('locks the page while drawing with Scroll off', () => {
    assert.equal(pageScrollAllowed({ drawingMode: true, drawScroll: false, held: false }), false);
    assert.equal(pageScrollAllowed({ drawingMode: true, drawScroll: false, held: true }), false);
  });

  it('holds scroll for writing sections when not drawing, and scrolls when they let go', () => {
    assert.equal(pageScrollAllowed({ drawingMode: false, drawScroll: false, held: true }), false);
    assert.equal(pageScrollAllowed({ drawingMode: false, drawScroll: false, held: false }), true);
  });
});

describe('drawing Scroll option wiring', () => {
  const entry = read('../app/entry/[id].tsx');
  const toolbar = read('../src/components/DrawingPad.tsx');

  it('offers a Scroll chip on the drawing toolbar', () => {
    assert.match(toolbar, /scrolling \? 'Back to drawing' : 'Scroll'/);
    assert.match(toolbar, /accessibilityLabel=\{scrolling \? 'Back to drawing' : 'Two-finger scroll'\}/);
  });

  it('uses pageScrollAllowed so section holds cannot cancel Scroll mode', () => {
    assert.match(entry, /pageScrollAllowed\(\{ drawingMode, drawScroll, held: !enabled \}\)/);
    assert.match(entry, /scrollEnabled=\{pageScrollAllowed\(\{ drawingMode, drawScroll, held: !scrollOn \}\)\}/);
    assert.match(entry, /if \(drawScrollRef\.current \|\| !sectionOf\(event\)/);
    assert.match(entry, /sectionTouchFor\(!drawScroll\)/);
  });

  it('lets writing areas pass through so a drag can scroll the page', () => {
    assert.ok((entry.match(/decorate \|\| drawScroll \? 'none' : 'auto'/g) ?? []).length >= 2);
  });

  it('keeps a separate pal row above the writing prompt without shrinking the prompt', () => {
    const row = entry.indexOf('{topPal ? pal : null}');
    assert.ok(row > 0 && row < entry.indexOf('{prompt ? <Text'));
    assert.match(entry, /const topPal = perch === 'tl' \|\| perch === 'tr' \|\| perch === 'banner';/);
    assert.match(entry, /fontFamily: theme\.script, fontSize: 22, marginTop: 8/);
    assert.match(entry, /minHeight: 220 \+ ruled/);
  });
});
