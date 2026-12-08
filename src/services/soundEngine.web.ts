import { Asset } from 'expo-asset';

/**
 * Sound effects in the browser, through the Web Audio API. Each file is fetched and
 * decoded once and then starts at once through its own gain, so quick repeats overlap
 * and the volume setting works in Safari on iPhone, where an <audio> element's volume
 * cannot be changed. Like the phone apps, it follows the iPhone's silent switch.
 */

type ContextClass = typeof AudioContext;
type OfflineClass = typeof OfflineAudioContext;

/** A sound that took longer than this to load is dropped instead of playing late. */
const LATE_MS = 1500;

let live: AudioContext | null = null;
let decoder: BaseAudioContext | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();

function context(): AudioContext | null {
  if (live) return live;
  if (typeof window === 'undefined') return null;
  const Context: ContextClass | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: ContextClass }).webkitAudioContext;
  if (!Context) return null;
  try {
    live = new Context();
  } catch {
    return null;
  }
  return live;
}

/** Decoding needs no tap, so files can be ready before the first one. */
function decodingContext(): BaseAudioContext | null {
  if (live) return live;
  if (decoder) return decoder;
  if (typeof window === 'undefined') return null;
  const Offline: OfflineClass | undefined = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: OfflineClass }).webkitOfflineAudioContext;
  if (!Offline) return null;
  try {
    decoder = new Offline(1, 1, 44100);
  } catch {
    return null;
  }
  return decoder;
}

function decode(ctx: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    // Older Safari only reports through the callbacks.
    const result = ctx.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined;
    if (result && typeof result.then === 'function') result.then(resolve, reject);
  });
}

function soundUrl(source: number): string | null {
  try {
    return Asset.fromModule(source).uri || null;
  } catch {
    return null;
  }
}

function load(key: string, source: number): Promise<AudioBuffer | null> {
  const cached = buffers.get(key);
  if (cached) return cached;
  const task = (async () => {
    const url = soundUrl(source);
    const ctx = decodingContext();
    if (!url || !ctx) return null;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`The sound ${key} did not load (HTTP ${response.status}).`);
    return decode(ctx, await response.arrayBuffer());
  })().catch(() => {
    buffers.delete(key);
    return null;
  });
  buffers.set(key, task);
  return task;
}

/** Browsers start audio only from a tap or a key. iOS also needs a sound started inside it. */
function unlock(): void {
  const ctx = context();
  if (!ctx || ctx.state === 'running') return;
  void ctx.resume().catch(() => undefined);
  try {
    const blank = ctx.createBufferSource();
    blank.buffer = ctx.createBuffer(1, 1, 22050);
    blank.connect(ctx.destination);
    blank.start(0);
  } catch {
    // The next tap tries again.
  }
}

if (typeof window !== 'undefined') {
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
}

function playWithElement(source: number, volume: number): void {
  const url = soundUrl(source);
  if (!url || typeof Audio === 'undefined') return;
  try {
    const element = new Audio(url);
    element.volume = volume;
    void element.play().catch(() => undefined);
  } catch {
    // No way to play sound here.
  }
}

export function playSound(key: string, source: number, volume: number): void {
  if (!(volume > 0)) return;
  const ctx = context();
  if (!ctx) {
    playWithElement(source, volume);
    return;
  }
  const askedAt = Date.now();
  const ready = ctx.state === 'running' ? Promise.resolve() : ctx.resume().catch(() => undefined);
  void Promise.all([load(key, source), ready]).then(([buffer]) => {
    if (!buffer || ctx.state !== 'running' || Date.now() - askedAt > LATE_MS) return;
    const node = ctx.createBufferSource();
    const gain = ctx.createGain();
    node.buffer = buffer;
    gain.gain.value = Math.min(1, volume);
    node.connect(gain);
    gain.connect(ctx.destination);
    node.onended = () => {
      node.disconnect();
      gain.disconnect();
    };
    node.start();
  });
}

/** Fetches and decodes sounds ahead of time, so their first play has nothing to wait for. */
export function warmSounds(sounds: readonly (readonly [string, number])[]): void {
  for (const [key, source] of sounds) void load(key, source);
}
