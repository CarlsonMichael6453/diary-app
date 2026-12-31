import { Asset } from 'expo-asset';

import type { AmbienceId } from '../logic/ambience';
import type { AmbiencePlayback } from '../logic/ambiencePlayer';
import { AMBIENCE_SOUNDS } from './ambienceAssets';
import type { WritingTrack } from '../logic/writingMusic';
import { WRITING_MUSIC } from './writingMusicAssets';

let live: AudioContext | null = null;
const buffers = new Map<AmbienceId, Promise<AudioBuffer>>();

function context(): AudioContext {
  if (live) return live;
  if (typeof window === 'undefined') throw new Error('Audio is unavailable.');
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) throw new Error('Audio is unavailable.');
  live = new Context();
  return live;
}

/** Called directly by Play so Safari's resume request stays inside the user gesture. */
export function unlockAmbience(): void {
  try {
    const ctx = context();
    void ctx.resume().catch(() => undefined);
    const blank = ctx.createBufferSource();
    blank.buffer = ctx.createBuffer(1, 1, 22050);
    blank.connect(ctx.destination);
    blank.onended = () => blank.disconnect();
    blank.start();
  } catch { /* The player reports the error and lets the person try again. */ }
}

function buffer(scene: AmbienceId, ctx: AudioContext): Promise<AudioBuffer> {
  const cached = buffers.get(scene);
  if (cached) return cached;
  const task = (async () => {
    const response = await fetch(Asset.fromModule(AMBIENCE_SOUNDS[scene]).uri);
    if (!response.ok) throw new Error('The ambience could not load.');
    const data = await response.arrayBuffer();
    return new Promise<AudioBuffer>((resolve, reject) => {
      const result = ctx.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined;
      result?.then(resolve, reject);
    });
  })().catch((error: unknown) => {
    buffers.delete(scene);
    throw error;
  });
  buffers.set(scene, task);
  return task;
}

/** Stream only the selected bundled track. The short WAV cache holds no songs. */
export async function loadWritingMusic(track: WritingTrack): Promise<AmbiencePlayback> {
  const ctx = context();
  const media = new Audio();
  media.preload = 'none';
  media.loop = true;
  media.src = Asset.fromModule(WRITING_MUSIC[track]).uri;
  const source = ctx.createMediaElementSource(media);
  const gain = ctx.createGain();
  gain.gain.value = 0;
  source.connect(gain);
  gain.connect(ctx.destination);
  return {
    async play() {
      await Promise.all([ctx.resume(), media.play()]);
      if (ctx.state !== 'running') throw new Error('Tap Play to allow music.');
    },
    setVolume(value) { gain.gain.setTargetAtTime(value, ctx.currentTime, 0.04); },
    dispose() {
      media.pause();
      media.removeAttribute('src');
      media.load();
      source.disconnect();
      gain.disconnect();
    },
  };
}

export async function loadAmbience(scene: AmbienceId): Promise<AmbiencePlayback> {
  const ctx = context();
  const decoded = await buffer(scene, ctx);
  if (ctx.state !== 'running') throw new Error('Tap Play to allow audio.');
  const node = ctx.createBufferSource();
  const gain = ctx.createGain();
  node.buffer = decoded;
  node.loop = true;
  gain.gain.value = 0;
  node.connect(gain);
  gain.connect(ctx.destination);
  let started = false;
  return {
    play() {
      if (ctx.state !== 'running') throw new Error('Tap Play to allow audio.');
      node.start();
      started = true;
    },
    setVolume(value) { gain.gain.setTargetAtTime(value, ctx.currentTime, 0.04); },
    dispose() {
      if (started) node.stop();
      node.disconnect();
      gain.disconnect();
    },
  };
}
