import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Four original, seamless writing soundscapes. No samples, speech, external tools,
 * or packages are used. Rebuild with: node scripts/synthesize-ambience.mjs
 *
 * Noise filters reach their periodic steady state before rendering; envelopes
 * and event tails wrap at the boundary. The loops have no start/end silence.
 * PCM WAV avoids MP3 encoder padding on native loop playback.
 */
const SR = 22050;
const SECONDS = 24;
const COUNT = SR * SECONDS;
const TAU = Math.PI * 2;
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds', 'ambience');

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function rms(samples) {
  let energy = 0;
  for (const sample of samples) energy += sample * sample;
  return Math.sqrt(energy / samples.length);
}

function normalize(samples, level = 1) {
  const gain = level / Math.max(rms(samples), 1e-12);
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return samples;
}

// Running the same period twice warms both poles; every buffer starts in the
// state left by its own last sample. A small DC offset is removed at mastering.
function noise(rng, lowHz, highHz = 0, length = COUNT, periodic = true) {
  const white = Float64Array.from({ length }, () => rng() * 2 - 1);
  const result = new Float64Array(length);
  const lowAlpha = 1 - Math.exp(-TAU * lowHz / SR);
  const highAlpha = highHz ? 1 - Math.exp(-TAU * highHz / SR) : 0;
  let low = 0;
  let low2 = 0;
  let high = 0;
  const passes = periodic ? 2 : 1;
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < length; i++) {
      low += lowAlpha * (white[i] - low);
      low2 += lowAlpha * (low - low2);
      high += highAlpha * (low2 - high);
      result[i] = low2 - high;
    }
  }
  return normalize(result);
}

function layer(destination, source, gain, movement = () => 1) {
  for (let i = 0; i < destination.length; i++) destination[i] += source[i] * gain * movement(i / SR);
}

function event(destination, source, start, gain) {
  const offset = Math.round(start * SR);
  for (let i = 0; i < source.length; i++) {
    const index = ((offset + i) % COUNT + COUNT) % COUNT;
    destination[index] += source[i] * gain;
  }
}

function grain(rng, seconds, lowHz, highHz = 0, decay = 6) {
  const count = Math.round(seconds * SR);
  const out = noise(rng, lowHz, highHz, count, false);
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const attack = Math.sin(Math.min(1, t / 0.12) * Math.PI / 2) ** 2;
    const release = (1 - t) ** 2;
    out[i] *= attack * release * Math.exp(-decay * t);
  }
  return out;
}

function resonant(seconds, hz, rng, brightness = 0.1) {
  const count = Math.round(seconds * SR);
  const out = new Float64Array(count);
  const jitter = 1 + (rng() - 0.5) * 0.02;
  for (let i = 0; i < count; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.008) * Math.exp(-t * 12) * (1 - t / seconds) ** 2;
    out[i] = env * (Math.sin(TAU * hz * t) + brightness * Math.sin(TAU * hz * 2.71 * jitter * t));
  }
  return out;
}

function rain(rng) {
  const out = new Float64Array(COUNT);
  layer(out, noise(rng, 4200, 260), 0.77, t => 1 + 0.055 * Math.sin(TAU * t / 24) + 0.035 * Math.cos(TAU * t * 3 / 24));
  layer(out, noise(rng, 650, 85), 0.31);
  layer(out, noise(rng, 210, 40), 0.16, t => 0.9 + 0.18 * Math.cos(TAU * t * 2 / 24 + 1.7));
  for (let t = 0.08; t < SECONDS; t += 0.06 + rng() * 0.23) {
    event(out, grain(rng, 0.045 + rng() * 0.09, 1700 + rng() * 2200, 500, 2), t, 0.09 + rng() * 0.16);
  }
  return out;
}

function library(rng) {
  const out = new Float64Array(COUNT);
  layer(out, noise(rng, 290, 38), 0.46, t => 0.9 + 0.11 * Math.sin(TAU * t * 2 / 24));
  layer(out, noise(rng, 1000, 100), 0.45, t => 0.9 + 0.17 * Math.cos(TAU * t * 3 / 24 + 1.2));
  layer(out, noise(rng, 1900, 450), 0.1);
  for (let t = 0.3; t < SECONDS; t += 0.23 + rng() * 0.72) {
    event(out, grain(rng, 0.1 + rng() * 0.22, 2300, 300, 4), t, 0.32 + rng() * 0.34);
    if (rng() < 0.3) event(out, resonant(0.25, 85 + rng() * 65, rng, 0.03), t + 0.07, 0.12);
  }
  return out;
}

function bird(rng, seconds, base) {
  const count = Math.round(seconds * SR);
  const out = new Float64Array(count);
  let phase = 0;
  const rise = 500 + rng() * 650;
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    const frequency = base + rise * Math.sin(Math.PI * u) + 55 * Math.sin(TAU * u * 5);
    phase += TAU * frequency / SR;
    const env = Math.sin(Math.PI * u) ** 2;
    out[i] = env * (Math.sin(phase) + 0.06 * Math.sin(phase * 2)) * (0.88 + 0.12 * Math.sin(TAU * u * 3));
  }
  return out;
}

function forest(rng) {
  const out = new Float64Array(COUNT);
  layer(out, noise(rng, 1700, 320), 0.52, t => 0.9 + 0.22 * Math.sin(TAU * t * 2 / 24 + 0.3) + 0.08 * Math.cos(TAU * t * 5 / 24));
  layer(out, noise(rng, 330, 55), 0.34, t => 0.9 + 0.12 * Math.cos(TAU * t / 24));
  layer(out, noise(rng, 4500, 2200), 0.045);
  for (let t = 1.1; t < SECONDS; t += 2.0 + rng() * 3.0) {
    const base = 1800 + rng() * 900;
    const gain = 0.22 + rng() * 0.12;
    event(out, bird(rng, 0.2 + rng() * 0.15, base), t, gain);
    event(out, bird(rng, 0.16 + rng() * 0.15, base * 1.06), t + 0.38, gain * 0.68);
    // Very low, softened reflection makes calls sit behind the leaves.
    event(out, bird(rng, 0.24, base), t + 0.12, gain * 0.12);
  }
  return out;
}

// A diffuse crowd impression made from filtered noise and low-level harmonic
// grains. There are no phonemes, recorded voices, words or intelligible speech.
function murmur(rng, seconds, fundamental) {
  const count = Math.round(seconds * SR);
  const breath = noise(rng, 1150, 180, count, false);
  const out = new Float64Array(count);
  const phase = rng() * TAU;
  for (let i = 0; i < count; i++) {
    const t = i / SR;
    const u = i / (count - 1);
    const env = Math.sin(Math.PI * u) ** 2 * (0.68 + 0.32 * Math.sin(TAU * t * 2.3 + phase) ** 2);
    let harmonics = 0;
    for (let h = 1; h <= 5; h++) {
      const frequency = fundamental * h;
      const formant = Math.exp(-(((frequency - 470) / 470) ** 2));
      harmonics += formant * Math.sin(TAU * frequency * t + 0.25 * Math.sin(TAU * t * 1.1)) / h;
    }
    out[i] = env * (0.62 * breath[i] + 0.18 * harmonics);
  }
  return out;
}

function cafe(rng) {
  const out = new Float64Array(COUNT);
  layer(out, noise(rng, 1450, 100), 0.43);
  layer(out, noise(rng, 3900, 350), 0.32, t => 0.95 + 0.04 * Math.sin(TAU * t / 24));
  layer(out, noise(rng, 340, 45), 0.16);
  // Overlapping soft grains avoid a single recognisable 'voice' in the foreground.
  for (let t = -2; t < SECONDS; t += 0.31 + rng() * 0.48) {
    event(out, murmur(rng, 0.75 + rng() * 1.6, 105 + rng() * 115), t, 0.24 + rng() * 0.12);
  }
  for (const t of [3.2, 9.7, 16.1, 21.8]) {
    event(out, resonant(0.5, 1100 + rng() * 280, rng, 0.15), t, 0.045);
    event(out, grain(rng, 0.14, 1800, 200, 2), t + 0.16, 0.11);
  }
  return out;
}

function master(samples) {
  let mean = 0;
  for (const sample of samples) mean += sample;
  mean /= samples.length;
  for (let i = 0; i < samples.length; i++) samples[i] -= mean;
  normalize(samples, 10 ** (-26 / 20));
  // Quiet mastering leaves >10 dB of headroom. Never hard-clip an event.
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (peak > 0.28) for (let i = 0; i < samples.length; i++) samples[i] *= 0.28 / peak;
  return samples;
}

function wav(samples) {
  const data = Buffer.alloc(44 + samples.length * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(SR, 24);
  data.writeUInt32LE(SR * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) data.writeInt16LE(Math.round(samples[i] * 32767), 44 + i * 2);
  return data;
}

mkdirSync(root, { recursive: true });
for (const [name, seed, make] of [
  ['rainy-window', 17129, rain],
  ['midnight-library', 81257, library],
  ['enchanted-forest', 53461, forest],
  ['cozy-cafe', 29761, cafe],
]) {
  const samples = master(make(random(seed)));
  writeFileSync(join(root, `${name}.wav`), wav(samples));
  let peak = 0;
  let deltaEnergy = 0;
  for (let i = 0; i < samples.length; i++) {
    peak = Math.max(peak, Math.abs(samples[i]));
    const delta = samples[i] - samples[(i + samples.length - 1) % samples.length];
    deltaEnergy += delta * delta;
  }
  console.log(`${name}: ${SECONDS}s, RMS ${(20 * Math.log10(rms(samples))).toFixed(2)} dBFS, peak ${(20 * Math.log10(peak)).toFixed(2)} dBFS, seam ${(Math.abs(samples[0] - samples.at(-1))).toFixed(6)}, delta RMS ${Math.sqrt(deltaEnergy / samples.length).toFixed(6)}`);
}
