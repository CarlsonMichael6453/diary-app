import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { applyScrollLock, isScrollableBox, restoreScrollLock, type LockableStyle } from '../src/logic/scrollLock';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const style = (overrides: Partial<LockableStyle> = {}): LockableStyle => ({
  overflow: '',
  overflowY: '',
  touchAction: '',
  overscrollBehavior: '',
  ...overrides,
});

describe('stroke scroll lock', () => {
  it('locks an element against scrolling and gesture takeover', () => {
    const target = style({ overflowY: 'auto' });
    applyScrollLock(target);
    assert.equal(target.overflow, 'hidden');
    assert.equal(target.overflowY, 'hidden');
    assert.equal(target.touchAction, 'none');
    assert.equal(target.overscrollBehavior, 'none');
  });

  it('restores the exact prior values, including ones that were set', () => {
    const target = style({ overflow: 'visible', overflowY: 'auto', touchAction: 'pan-y', overscrollBehavior: 'auto' });
    const saved = applyScrollLock(target);
    restoreScrollLock(target, saved);
    assert.deepEqual(target, style({ overflow: 'visible', overflowY: 'auto', touchAction: 'pan-y', overscrollBehavior: 'auto' }));
  });

  it('restores empty prior values back to empty', () => {
    const target = style();
    const saved = applyScrollLock(target);
    restoreScrollLock(target, saved);
    assert.deepEqual(target, style());
  });

  it('only treats genuinely scrollable boxes as scroll containers', () => {
    assert.equal(isScrollableBox({ scrollHeight: 900, clientHeight: 400, overflowY: 'auto' }), true);
    assert.equal(isScrollableBox({ scrollHeight: 900, clientHeight: 400, overflowY: 'scroll' }), true);
    assert.equal(isScrollableBox({ scrollHeight: 400, clientHeight: 400, overflowY: 'auto' }), false);
    assert.equal(isScrollableBox({ scrollHeight: 900, clientHeight: 400, overflowY: 'visible' }), false);
    assert.equal(isScrollableBox({ scrollHeight: 900, clientHeight: 400, overflowY: 'hidden' }), false);
  });
});

describe('drawing surface scroll-lock wiring', () => {
  const pad = read('../src/components/DrawingPad.tsx');

  it('sets touch-action none directly on the DOM node and its SVG hit targets', () => {
    assert.match(pad, /node\.style\.touchAction = 'none'/);
    assert.match(pad, /svg\.style\.touchAction = 'none'/);
    assert.match(pad, /touchAction: active \? 'none' : 'auto'/);
  });

  it('blocks single-touch moves with non-passive listeners so Safari cannot scroll mid-stroke', () => {
    assert.match(pad, /addEventListener\('touchmove', blockTouchMove, \{ passive: false \}\)/);
    assert.match(pad, /addEventListener\('touchstart', blockTouchStart, \{ passive: false \}\)/);
    assert.match(pad, /pointers\.size === 1 && event\.cancelable\) event\.preventDefault\(\)/);
  });

  it('engages the scroll lock on stroke start and releases it when the stroke ends', () => {
    assert.match(pad, /engageLock\(\);\n      const spot = local\(event\);/);
    assert.match(pad, /if \(pointers\.size === 0\) releaseLock\(\);/);
    assert.match(pad, /targets\.push\(document\.documentElement, document\.body\)/);
  });

  it('releases the lock for a two-finger scroll and on unmount', () => {
    assert.match(pad, /releaseLock\(\);\n        node\.style\.pointerEvents = 'none';/);
    assert.match(pad, /return \(\) => \{\n      releaseLock\(\);/);
  });
});
