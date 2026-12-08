import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Makes the app's synthesized sounds: pal and mood voices, the Plus chime, the book
 * openings, and the game, sticker and reward sounds. Page turns are recordings; see
 * assets/sounds/pageturn/LICENSES.md.
 *
 *   node scripts/synthesize-sounds.mjs
 *
 * Book openings are written as MP3, so this needs ffmpeg with libmp3lame on the PATH.
 * Every sound is leveled by loudness (K-weighted, loudest 200 ms), not by its peak,
 * so a pal, a mood and a game sound at the same app volume sound about as loud as
 * their role calls for. The noise is seeded per sound, so a rerun writes the same files.
 */

const SR = 22050;
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds');

function hash(text) {
  let h = 2166136261;
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return h >>> 0;
}

function rng(seed) {
  let state = seed || 1;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

let random = rng(1);
function seed(id) {
  random = rng(hash(id));
}

function env(i, n, attack = 0.015, release = 0.08) {
  const t = i / SR;
  const dur = n / SR;
  const a = attack <= 0 ? 1 : Math.min(1, t / attack);
  const r = release <= 0 ? 1 : Math.min(1, (dur - t) / release);
  return Math.max(0, Math.min(a, r));
}

/** A sine voice. `partial` adds the 2nd harmonic; `harmonics` adds the 2nd, 3rd, ... in order. */
function tone(freq, dur, { slide = 0, vib = 0, partial = 0, harmonics = [], amp = 0.45, attack = 0.012, release = 0.08 } = {}) {
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / SR;
    const f = freq + slide * t + (vib ? Math.sin((2 * Math.PI * 7 * t)) * vib : 0);
    phase += (2 * Math.PI * f) / SR;
    let s = Math.sin(phase) + partial * Math.sin(phase * 2);
    for (let h = 0; h < harmonics.length; h += 1) s += harmonics[h] * Math.sin(phase * (h + 2));
    out[i] = s * env(i, n, attack, release) * amp;
  }
  return out;
}

function silence(dur) {
  return new Float32Array(Math.floor(SR * dur));
}

function concat(parts) {
  const n = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Float32Array(n);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Noise with a leaky high-pass (`color` near 1 keeps the lows) and an optional low-pass in Hz. */
function noise(dur, { amp = 0.35, color = 0.85, crack = 0.015, attack = 0.008, release = 0.1, lowpass = 0 } = {}) {
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  const smooth = lowpass > 0 ? 1 - Math.exp((-2 * Math.PI * lowpass) / SR) : 1;
  let prev = 0;
  let y = 0;
  let low = 0;
  for (let i = 0; i < n; i += 1) {
    const white = random() * 2 - 1;
    y = color * (y + white - prev);
    prev = white;
    const pop = random() < crack ? (random() * 2 - 1) : 0;
    low += smooth * (y * 0.28 + pop * 0.55 - low);
    out[i] = low * env(i, n, attack, release) * amp;
  }
  return out;
}

/** Soft saturation: rounds off peaks and adds overtones, so a low voice reads louder on a phone. */
function saturate(samples, drive = 2) {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (peak < 1e-6) return samples;
  const norm = Math.tanh(drive);
  return Float32Array.from(samples, (v) => (Math.tanh((drive * v) / peak) / norm) * peak);
}

function mixAt(base, extra, offsetSeconds = 0) {
  const offset = Math.floor(SR * offsetSeconds);
  const length = Math.max(base.length, offset + extra.length);
  const out = new Float32Array(length);
  out.set(base);
  for (let i = 0; i < extra.length; i += 1) out[offset + i] += extra[i];
  return out;
}

function biquad(x, b, a) {
  const y = new Float64Array(x.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i += 1) {
    const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
}

/** The ITU-R BS.1770 K-weighting filters, derived for this sample rate. */
function kWeight(x) {
  let k = Math.tan((Math.PI * 1681.974450955533) / SR);
  const vh = 10 ** (3.999843853973347 / 20);
  const vb = vh ** 0.4996667741545416;
  let q = 0.7071752369554196;
  let a0 = 1 + k / q + k * k;
  const shelved = biquad(
    x,
    [(vh + (vb * k) / q + k * k) / a0, (2 * (k * k - vh)) / a0, (vh - (vb * k) / q + k * k) / a0],
    [1, (2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0],
  );
  k = Math.tan((Math.PI * 38.13547087602444) / SR);
  q = 0.5003270373238773;
  a0 = 1 + k / q + k * k;
  return biquad(shelved, [1, -2, 1], [1, (2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0]);
}

/** Loudness of the loudest 200 ms, in LUFS. */
function loudness(samples) {
  const k = kWeight(samples);
  const n = Math.round(0.2 * SR);
  let sum = 0;
  let best = 0;
  for (let i = 0; i < Math.max(k.length, n); i += 1) {
    sum += (k[i] ?? 0) ** 2;
    if (i >= n) sum -= k[i - n] ** 2;
    best = Math.max(best, sum / n);
  }
  return 10 * Math.log10(Math.max(best, 1e-12)) - 0.691;
}

const CEILING = 0.89;
const report = [];

/** Scales a sound to `target` LUFS, without letting its peak pass about -1 dBFS. */
function level(name, samples, target) {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (peak < 1e-6) return samples;
  let gain = 10 ** ((target - loudness(samples)) / 20);
  if (peak * gain > CEILING) gain = CEILING / peak;
  const out = Float32Array.from(samples, (v) => v * gain);
  report.push(`${name.padEnd(22)} ${loudness(out).toFixed(1).padStart(6)} LUFS (target ${target})`);
  return out;
}

function wavBytes(data) {
  const dataSize = data.length * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SR, 24);
  buffer.writeUInt32LE(SR * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < data.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, data[i]));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return buffer;
}

function writeWav(folder, id, samples, target) {
  const path = join(root, folder, `${id}.wav`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, wavBytes(level(`${folder}/${id}`, samples, target)));
}

const scratch = mkdtempSync(join(tmpdir(), 'diary-sounds-'));
function writeMp3(folder, id, samples, target) {
  const wav = join(scratch, `${id}.wav`);
  writeFileSync(wav, wavBytes(level(`${folder}/${id}`, samples, target)));
  const path = join(root, folder, `${id}.mp3`);
  mkdirSync(dirname(path), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-ar', '44100', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '96k', path]);
}

/** Loudness targets in LUFS. Page turns are about -15, the most frequent sound. */
const TARGET = {
  pal: -10,
  mood: -10,
  plus: -7,
  open: -12,
  flip: -16,
  tick: -19,
  catch: -12,
  blot: -12,
  match: -10,
  miss: -14,
  coins: -9,
  rare: -8,
  sticker: -14,
};

const buddies = {
  mochi: () => concat([tone(620, 0.09, { slide: -400, amp: 0.4 }), silence(0.02), tone(380, 0.16, { slide: -80, amp: 0.32, release: 0.1 })]),
  batsy: () => concat([tone(1680, 0.05, { slide: 500, amp: 0.28 }), silence(0.02), tone(1420, 0.07, { slide: -700, amp: 0.26 })]),
  sprout: () => concat([tone(320, 0.08, { partial: 0.3, amp: 0.4 }), silence(0.03), tone(430, 0.1, { partial: 0.25, amp: 0.36 })]),
  glitter: () => concat([tone(880, 0.06, { amp: 0.3 }), tone(1180, 0.06, { amp: 0.28 }), tone(1560, 0.1, { amp: 0.24, release: 0.08 })]),
  prism: () => tone(640, 0.28, { vib: 40, partial: 0.15, amp: 0.34, release: 0.12 }),
  // Low voices carry upper harmonics so a phone speaker, which plays little under 250 Hz, still sounds them.
  inky: () => tone(170, 0.18, { slide: -40, partial: 0.45, harmonics: [0, 0.4, 0.3, 0.2], amp: 0.5, attack: 0.02, release: 0.06 }),
  pip: () => concat([tone(980, 0.06, { amp: 0.36 }), silence(0.03), tone(1240, 0.08, { amp: 0.3 })]),
  nova: () => concat([tone(1320, 0.05, { amp: 0.28 }), silence(0.02), tone(1760, 0.12, { slide: 80, amp: 0.22, release: 0.1 })]),
  shelly: () => concat([tone(520, 0.16, { partial: 0.2, amp: 0.28, release: 0.1 }), tone(780, 0.2, { amp: 0.18, attack: 0.04, release: 0.12 })]),
  ghosty: () => tone(360, 0.36, { vib: 12, amp: 0.22, attack: 0.08, release: 0.16 }),
  ember: () => saturate(concat([
    tone(150, 0.1, { slide: 80, partial: 0.6, harmonics: [0, 0.45, 0.35, 0.25], amp: 0.42 }),
    tone(210, 0.14, { slide: -30, partial: 0.4, harmonics: [0, 0.4, 0.3], amp: 0.34 }),
  ])),
  lumi: () => concat([tone(784, 0.14, { partial: 0.15, amp: 0.3, release: 0.1 }), silence(0.02), tone(1175, 0.18, { amp: 0.22, release: 0.12 })]),
};

const moods = {
  happy: () => concat([tone(1046, 0.12, { amp: 0.22, attack: 0.005, release: 0.08 }), silence(0.02), tone(1318, 0.18, { amp: 0.2, release: 0.12 })]),
  excited: () => concat([tone(784, 0.08, { amp: 0.16 }), tone(988, 0.08, { amp: 0.16 }), tone(1318, 0.08, { amp: 0.18 }), tone(1568, 0.16, { amp: 0.16, release: 0.1 })]),
  calm: () => tone(523, 0.7, { amp: 0.12, attack: 0.12, release: 0.28, partial: 0.15 }),
  loved: () => concat([tone(659, 0.22, { amp: 0.18, attack: 0.02, release: 0.12 }), silence(0.03), tone(784, 0.28, { amp: 0.16, release: 0.16 })]),
  sad: () => concat([tone(440, 0.22, { amp: 0.14, release: 0.1 }), tone(349, 0.26, { amp: 0.12, slide: -20, release: 0.14 })]),
  angry: () => saturate(tone(98, 0.16, { amp: 0.28, attack: 0.004, release: 0.08, partial: 0.2, harmonics: [0.3, 0.55, 0.45, 0.35, 0.25] })),
  anxious: () => tone(880, 0.45, { amp: 0.1, vib: 28, attack: 0.02, release: 0.12 }),
  tired: () => tone(392, 0.7, { amp: 0.12, slide: -180, attack: 0.08, release: 0.22 }),
  grateful: () => concat([tone(523, 0.2, { amp: 0.16, release: 0.1 }), tone(659, 0.28, { amp: 0.14, release: 0.16 })]),
  hopeful: () => concat([tone(392, 0.18, { amp: 0.14 }), tone(587, 0.32, { amp: 0.16, slide: 20, release: 0.16 })]),
  fired: () => concat([tone(220, 0.06, { amp: 0.2, partial: 0.3 }), tone(440, 0.08, { amp: 0.18 }), tone(880, 0.14, { amp: 0.16, slide: 40, release: 0.08 })]),
};

const plus = () => concat([
  tone(1046, 0.11, { amp: 0.14, attack: 0.004, release: 0.07 }),
  tone(1318, 0.11, { amp: 0.14, release: 0.07 }),
  tone(1568, 0.11, { amp: 0.15, release: 0.08 }),
  tone(2093, 0.16, { amp: 0.14, partial: 0.12, release: 0.1 }),
  silence(0.03),
  tone(1568, 0.1, { amp: 0.1 }),
  tone(2093, 0.1, { amp: 0.11 }),
  tone(2637, 0.28, { amp: 0.12, partial: 0.18, release: 0.16 }),
  tone(3136, 0.34, { amp: 0.07, attack: 0.01, release: 0.22 }),
]);

/** A coin: a bright ping with one inharmonic overtone. */
function ping(freq, dur) {
  return mixAt(tone(freq, dur, { amp: 0.22, attack: 0.001, release: dur * 0.9 }), tone(freq * 2.4, dur * 0.6, { amp: 0.08, attack: 0.001, release: dur * 0.5 }));
}

const fx = {
  flip: () => mixAt(noise(0.07, { amp: 0.5, color: 0.3, crack: 0.004, attack: 0.002, release: 0.05 }), tone(1250, 0.035, { amp: 0.2, slide: -6000, attack: 0.001, release: 0.025 })),
  match: () => concat([tone(1047, 0.09, { amp: 0.3, partial: 0.2, attack: 0.004, release: 0.05 }), tone(1568, 0.24, { amp: 0.28, partial: 0.15, release: 0.16 })]),
  miss: () => concat([tone(659, 0.1, { amp: 0.26, slide: -200, attack: 0.006, release: 0.06 }), tone(494, 0.18, { amp: 0.24, slide: -150, release: 0.12 })]),
  'catch-1': () => mixAt(tone(660, 0.075, { slide: 660 * 8, amp: 0.34, partial: 0.15, attack: 0.002, release: 0.045 }), noise(0.012, { amp: 0.25, color: 0.2, crack: 0, attack: 0.001, release: 0.008 })),
  'catch-2': () => mixAt(tone(784, 0.075, { slide: 784 * 8, amp: 0.34, partial: 0.15, attack: 0.002, release: 0.045 }), noise(0.012, { amp: 0.25, color: 0.2, crack: 0, attack: 0.001, release: 0.008 })),
  'catch-3': () => mixAt(tone(880, 0.075, { slide: 880 * 8, amp: 0.34, partial: 0.15, attack: 0.002, release: 0.045 }), noise(0.012, { amp: 0.25, color: 0.2, crack: 0, attack: 0.001, release: 0.008 })),
  blot: () => mixAt(
    tone(240, 0.17, { slide: -500, partial: 0.5, harmonics: [0, 0.4, 0.3], amp: 0.36, attack: 0.003, release: 0.1 }),
    noise(0.13, { amp: 0.55, color: 0.9, crack: 0.01, attack: 0.002, release: 0.09, lowpass: 1400 }),
  ),
  tick: () => mixAt(tone(2100, 0.016, { amp: 0.4, attack: 0.0005, release: 0.012 }), noise(0.01, { amp: 0.3, color: 0.2, crack: 0, attack: 0.0005, release: 0.008 })),
  coins: () => mixAt(ping(2637, 0.22), ping(3136, 0.26), 0.07),
  rare: () => {
    let out = silence(0.01);
    [1047, 1319, 1568, 2093].forEach((freq, i) => {
      out = mixAt(out, tone(freq, 0.16, { amp: 0.2, partial: 0.2, attack: 0.003, release: 0.12 }), i * 0.07);
    });
    out = mixAt(out, tone(3136, 0.6, { amp: 0.09, attack: 0.004, release: 0.5 }), 0.3);
    out = mixAt(out, tone(4186, 0.5, { amp: 0.07, attack: 0.004, release: 0.45 }), 0.3);
    return mixAt(out, noise(0.35, { amp: 0.05, color: 0.2, crack: 0.02, attack: 0.01, release: 0.3 }), 0.3);
  },
  sticker: () => mixAt(tone(480, 0.06, { slide: 7000, amp: 0.32, attack: 0.001, release: 0.04 }), noise(0.025, { amp: 0.2, color: 0.4, crack: 0, attack: 0.001, release: 0.02 })),
};

const FX_TARGET = {
  flip: TARGET.flip,
  match: TARGET.match,
  miss: TARGET.miss,
  'catch-1': TARGET.catch,
  'catch-2': TARGET.catch,
  'catch-3': TARGET.catch,
  blot: TARGET.blot,
  tick: TARGET.tick,
  coins: TARGET.coins,
  rare: TARGET.rare,
  sticker: TARGET.sticker,
};

function phrase(notes, { amp = 0.08, partial = 0.4, attack = 0.01, release = 0.2, gap = 0.05 } = {}) {
  const parts = [];
  for (const [freq, dur] of notes) {
    parts.push(tone(freq, dur, { amp, partial, attack, release: Math.min(release, dur * 0.75) }));
    parts.push(silence(gap));
  }
  return concat(parts);
}

const materials = {
  leather: () => concat([noise(0.55, { amp: 0.22, color: 0.94, crack: 0.004, attack: 0.04, release: 0.28 }), tone(90, 0.18, { amp: 0.08, partial: 0.2 })]),
  cloth: () => concat([tone(70, 0.16, { amp: 0.16, attack: 0.002, release: 0.1 }), noise(0.22, { amp: 0.08, color: 0.7, crack: 0, attack: 0.01, release: 0.12 })]),
  sparkle: () => phrase([[1568, 0.08], [2093, 0.1], [2637, 0.14], [3136, 0.16]], { amp: 0.05, partial: 0.7, gap: 0.02 }),
  paper: () => noise(0.28, { amp: 0.2, color: 0.35, crack: 0.04, attack: 0.002, release: 0.08 }),
  metal: () => concat([tone(1480, 0.08, { amp: 0.08, partial: 0.8, release: 0.12 }), tone(2210, 0.16, { amp: 0.05, partial: 0.4, release: 0.14 })]),
  vinyl: () => concat([tone(180, 0.07, { amp: 0.1, attack: 0.003, release: 0.05 }), noise(0.12, { amp: 0.06, color: 0.5, crack: 0.004, attack: 0.001, release: 0.06 })]),
  sky: () => noise(0.7, { amp: 0.06, color: 0.97, crack: 0, attack: 0.12, release: 0.3 }),
  lava: () => tone(98, 0.45, { amp: 0.1, vib: 14, slide: 30, partial: 0.3, harmonics: [0, 0.35, 0.25], attack: 0.04, release: 0.2 }),
};

const scales = {
  leather: [196, 220, 247, 262, 294, 330, 392],
  cloth: [262, 294, 330, 392, 440, 494, 523],
  sparkle: [784, 880, 988, 1175, 1319, 1568],
  paper: [349, 392, 440, 523, 587, 659],
  metal: [523, 587, 659, 784, 880, 1047, 1175],
  vinyl: [311, 349, 415, 466, 523, 622],
  sky: [247, 294, 349, 392, 466, 523, 587],
  lava: [220, 247, 277, 330, 370, 415, 494],
};

const styleMaterial = {
  cutesy: 'sparkle', girlypop: 'sparkle', kawaii: 'cloth', candy: 'paper', cottagecore: 'cloth',
  academia: 'leather', steampunk: 'metal', grunge: 'leather', ocean: 'sky', forest: 'cloth',
  goth: 'leather', witchy: 'sky', galaxy: 'sky', 'galaxy-drift': 'sky', minimal: 'paper',
  aurora: 'sparkle', 'sparkle-rain': 'sparkle', y2k: 'metal', retro: 'vinyl', vaporwave: 'vinyl',
  psychedelic: 'vinyl', neon: 'metal', 'neon-glow': 'metal', cyberpunk: 'metal', rainbow: 'sparkle',
  sunset: 'cloth', 'lava-lamp': 'lava',
};

/** A short tune from the style's scale that comes home to the scale's first note, held. */
function opening(id, material) {
  const scale = scales[material];
  const notes = [];
  let length = 0;
  while (length < 1.5) {
    const freq = scale[Math.floor(random() * scale.length)];
    const dur = 0.16 + random() * 0.2;
    notes.push([freq * (random() > 0.82 ? 2 : 1), dur]);
    length += dur + 0.045;
  }
  const last = notes[notes.length - 1][0];
  notes.push([last > scale[0] * 1.5 ? scale[0] * 2 : scale[0], 0.42]);
  const tune = phrase(notes, { amp: 0.065, partial: material === 'sparkle' || material === 'metal' ? 0.55 : 0.28, gap: 0.045 });
  return mixAt(tune, materials[material](), 0.05);
}

for (const [id, make] of Object.entries(buddies)) {
  seed(`buddy:${id}`);
  writeWav('buddies', id, make(), TARGET.pal);
}
for (const [id, make] of Object.entries(moods)) {
  seed(`mood:${id}`);
  writeWav('moods', id, make(), TARGET.mood);
}
seed('plus');
writeWav('plus', 'celebrate', plus(), TARGET.plus);
for (const [id, make] of Object.entries(fx)) {
  seed(`fx:${id}`);
  writeWav('fx', id, make(), FX_TARGET[id]);
}
for (const [id, material] of Object.entries(styleMaterial)) {
  seed(id);
  writeMp3('open', id, opening(id, material), TARGET.open);
}
rmSync(scratch, { recursive: true, force: true });

console.log(report.join('\n'));
console.log(`wrote ${Object.keys(buddies).length} pal sounds, ${Object.keys(moods).length} mood sounds, the Plus chime, ${Object.keys(fx).length} game and reward sounds, and ${Object.keys(styleMaterial).length} book openings`);
