import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const SCENES = ['rainy-window', 'midnight-library', 'enchanted-forest', 'cozy-cafe'];

function readLoop(id: string) {
  const file = readFileSync(new URL(`../assets/sounds/ambience/${id}.wav`, import.meta.url));
  assert.equal(file.toString('ascii', 0, 4), 'RIFF', `${id}: RIFF header`);
  assert.equal(file.toString('ascii', 8, 12), 'WAVE', `${id}: WAVE header`);
  let format: Buffer | undefined;
  let pcm: Buffer | undefined;
  for (let offset = 12; offset + 8 <= file.length;) {
    const name = file.toString('ascii', offset, offset + 4);
    const length = file.readUInt32LE(offset + 4);
    assert.ok(offset + 8 + length <= file.length, `${id}: complete ${name} chunk`);
    if (name === 'fmt ') format = file.subarray(offset + 8, offset + 8 + length);
    if (name === 'data') pcm = file.subarray(offset + 8, offset + 8 + length);
    offset += 8 + length + length % 2;
  }
  assert.ok(format && pcm, `${id}: format and audio payload`);
  assert.equal(format.readUInt16LE(0), 1, `${id}: uncompressed PCM`);
  assert.equal(format.readUInt16LE(2), 1, `${id}: mono`);
  assert.equal(format.readUInt16LE(14), 16, `${id}: 16-bit`);
  const rate = format.readUInt32LE(4);
  const samples = Float64Array.from({ length: pcm.length / 2 }, (_, i) => pcm.readInt16LE(i * 2) / 32768);
  return { file, rate, samples };
}

describe('bundled ambience audio', () => {
  it('ships four distinct, compact, offline loops with usable duration', () => {
    const hashes = new Set<string>();
    let bytes = 0;
    for (const id of SCENES) {
      const { file, rate, samples } = readLoop(id);
      assert.equal(rate, 22050, id);
      assert.ok(samples.length / rate >= 20 && samples.length / rate <= 30, `${id}: 20–30 second loop`);
      hashes.add(createHash('sha256').update(file).digest('hex'));
      bytes += file.length;
    }
    assert.equal(hashes.size, SCENES.length, 'every scene has its own audio');
    assert.ok(bytes < 5 * 1024 * 1024, 'the bundled set stays below 5 MiB');
  });

  it('keeps headroom, a gentle signal level, and no material DC offset', () => {
    for (const id of SCENES) {
      const { samples } = readLoop(id);
      let peak = 0;
      let total = 0;
      let energy = 0;
      for (const sample of samples) {
        peak = Math.max(peak, Math.abs(sample));
        total += sample;
        energy += sample * sample;
      }
      const rmsDb = 10 * Math.log10(energy / samples.length);
      assert.ok(peak < 0.29, `${id}: no clipped or startling peaks`);
      assert.ok(rmsDb >= -29 && rmsDb <= -23, `${id}: RMS ${rmsDb.toFixed(1)} dBFS`);
      assert.ok(Math.abs(total / samples.length) < 0.0001, `${id}: no DC bias`);
    }
  });

  it('has an ordinary sample transition at the seam and no silent loop ends', () => {
    for (const id of SCENES) {
      const { samples, rate } = readLoop(id);
      let deltaEnergy = 0;
      let startEnergy = 0;
      let endEnergy = 0;
      for (let i = 1; i < samples.length; i++) deltaEnergy += (samples[i] - samples[i - 1]) ** 2;
      for (let i = 0; i < rate; i++) {
        startEnergy += samples[i] ** 2;
        endEnergy += samples[samples.length - 1 - i] ** 2;
      }
      const seam = Math.abs(samples[0] - samples[samples.length - 1]);
      const ordinaryDelta = Math.sqrt(deltaEnergy / (samples.length - 1));
      assert.ok(seam < ordinaryDelta * 4, `${id}: boundary is within normal noise variation`);
      assert.ok(startEnergy / rate > 0.0004, `${id}: no silent lead-in`);
      assert.ok(endEnergy / rate > 0.0004, `${id}: no silent tail`);
      assert.ok(startEnergy / endEnergy > 0.5 && startEnergy / endEnergy < 2, `${id}: no abrupt end-to-start level change`);
    }
  });
});
