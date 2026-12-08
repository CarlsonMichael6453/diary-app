import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { DRAW_COLORS, padStrokes, pageStrokes, pencilCursorCss, pencilSvg, strokeLayers, strokeRole, strokesFrom, type Stroke } from '../src/logic/drawing';

describe('drawing pencil', () => {
  it('offers a full palette and tints the pencil with the chosen color', () => {
    assert.ok(DRAW_COLORS.length >= 28);
    assert.equal(new Set(DRAW_COLORS).size, DRAW_COLORS.length);
    const cursor = pencilCursorCss('#2E86FF');
    assert.ok(cursor.includes('%232E86FF') || cursor.includes('#2E86FF'));
    assert.ok(cursor.startsWith('url("data:image/svg+xml,'));
    assert.ok(cursor.includes(' 3 29, crosshair'));
    assert.ok(pencilSvg('#FF4D6D').includes('#FF4D6D'));
    assert.ok(!pencilSvg('nope').includes('nope'));
  });

  it('punches out eraser strokes instead of painting the page color', () => {
    assert.equal(strokeRole('eraser'), 'erase');
    assert.equal(strokeRole('#111111'), 'ink');
    assert.equal(strokeRole('#F4F1EA'), 'ink');
    const raw = JSON.stringify([
      { points: '1,1 20,20', color: '#111111', size: 4, space: 'page' },
      { points: '8,8 16,16', color: 'eraser', size: 14, space: 'page' },
    ]);
    const strokes = pageStrokes(strokesFrom(raw));
    assert.deepEqual(strokes.map((stroke) => strokeRole(stroke.color)), ['ink', 'erase']);
    assert.ok(strokes.every((stroke) => stroke.color !== '#F4F1EA'));
  });

  it('layers strokes so an eraser only removes the ink drawn before it', () => {
    const ink = (points: string): Stroke => ({ points, color: '#111111', size: 4, space: 'page' });
    const erase = (points: string): Stroke => ({ points, color: 'eraser', size: 14, space: 'page' });

    // ink -> erase -> ink: the second ink is in its own unmasked layer.
    const layers = strokeLayers([ink('1,1 2,2'), erase('1,1 2,2'), ink('1,1 2,2')]);
    assert.equal(layers.length, 2);
    assert.deepEqual(layers[0].ink.map((s) => s.points), ['1,1 2,2']);
    assert.equal(layers[0].erases.length, 1);
    assert.equal(layers[1].ink.length, 1);
    assert.equal(layers[1].erases.length, 0);

    // Consecutive erases stay with the ink they follow; stacked
    // erase/ink rounds each get their own layer.
    const stacked = strokeLayers([ink('a'), erase('b'), erase('c'), ink('d'), erase('e'), ink('f')]);
    assert.equal(stacked.length, 3);
    assert.deepEqual(stacked.map((layer) => layer.erases.length), [2, 1, 0]);
    assert.deepEqual(stacked.map((layer) => layer.ink[0]?.points), ['a', 'd', 'f']);

    // An erase with no ink before it masks nothing that comes after.
    const leading = strokeLayers([erase('x'), ink('y')]);
    assert.equal(leading.length, 2);
    assert.equal(leading[0].ink.length, 0);
    assert.equal(leading[0].erases.length, 1);
    assert.equal(leading[1].ink.length, 1);
    assert.equal(leading[1].erases.length, 0);

    // Ink only, and nothing at all.
    assert.deepEqual(strokeLayers([ink('p'), ink('q')]).map((layer) => layer.ink.length), [2]);
    assert.deepEqual(strokeLayers([]), []);
  });

  it('keeps an old draw-box stroke in its box and a new stroke on the page', () => {
    const raw = JSON.stringify([
      { points: '4,8 12,20', color: '#111111' },
      { points: '40,80 90,120', color: '#2E86FF', size: 5, space: 'page' },
    ]);
    const strokes = strokesFrom(raw);
    assert.equal(padStrokes(strokes).length, 1);
    assert.equal(pageStrokes(strokes).length, 1);
    assert.equal(strokesFrom('not-json').length, 0);
  });
});

describe('drawing layer wiring', () => {
  const pad = readFileSync(new URL('../src/components/DrawingPad.tsx', import.meta.url), 'utf8');

  it('renders each stroke layer with its own mask instead of one global mask', () => {
    assert.match(pad, /const layers = strokeLayers\(all\);/);
    assert.match(pad, /const layerMaskId = `\$\{maskId\}-\$\{layerIndex\}`;/);
    assert.match(pad, /mask=\{layer\.erases\.length > 0 \? `url\(#\$\{layerMaskId\}\)` : undefined\}/);
    assert.ok(!pad.includes("const holes = all.filter"));
  });
});
