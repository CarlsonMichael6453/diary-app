import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

import * as ambience from '../src/logic/ambience';
import * as players from '../src/logic/ambiencePlayer';
import * as music from '../src/logic/writingMusic';
import { createAudioModeCoordinator } from '../src/logic/audioModeCoordinator';

const settle = () => new Promise<void>((done) => setImmediate(done));

describe('writing music', () => {
  it('binds each title to its own bundled AAC file, separate from the ambience library', () => {
    const manifest = readFileSync(new URL('../src/services/writingMusicAssets.ts', import.meta.url), 'utf8');
    assert.deepEqual(music.WRITING_TRACKS.map((t) => t.name), [
      'Pastel Morning', 'Midnight Library', 'Whispering Leaves', 'Late Night Pages', 'Solitude Pages',
    ]);
    for (const { id } of music.WRITING_TRACKS) {
      assert.ok(manifest.includes(`'${id}': require('../../assets/sounds/music/${id}.m4a')`));
      const data = readFileSync(new URL(`../assets/sounds/music/${id}.m4a`, import.meta.url));
      assert.equal(data.toString('ascii', 4, 8), 'ftyp');
      assert.ok(data.includes('mp4a') && data.includes('mdat') && data.length > 1_000_000);
    }
  });

  it('falls back safely for older diaries and rejects paths in a restored track setting', () => {
    assert.equal(music.writingTrack(undefined).id, 'pastel-morning');
    assert.equal(music.writingTrack('https://example.invalid/music').id, 'pastel-morning');
    assert.equal(music.writingTrack('solitude-pages').name, 'Solitude Pages');
    assert.equal(music.musicVolume(undefined), 0.2);
    assert.equal(music.musicVolume(NaN), 0.2);
    assert.equal(music.musicVolume(-1), 0);
    assert.equal(music.musicVolume(100), 1);
  });

  it('ignores a cancelled browser play promise after a new selection', async () => {
    let reject!: (error: Error) => void;
    const pending = new Promise<void>((_, fail) => { reject = fail; });
    const states: string[] = [];
    const player = players.createAmbiencePlayer<music.WritingTrack>({
      status: (value) => states.push(value),
      load: async (id) => ({
        play: () => id === 'pastel-morning' ? pending : Promise.resolve(),
        setVolume() {}, dispose() { states.push('disposed ' + id); },
      }),
    });
    const on = { volume: 0.2, requested: true, play: true };
    const first = player.update({ ...on, scene: 'pastel-morning' });
    await settle();
    await player.update({ ...on, scene: 'midnight-library' });
    reject(new Error('Interrupted by a new load'));
    await first;
    assert.deepEqual(states, ['loading', 'disposed pastel-morning', 'loading', 'playing']);
    player.dispose();
  });
});

function store<T>(initial: T) {
  let state = initial;
  const listeners = new Set<(next: T, prev: T) => void>();
  return {
    getState: () => state,
    subscribe(listener: (next: T, prev: T) => void) { listeners.add(listener); return () => listeners.delete(listener); },
    setState(patch: Partial<T>) {
      const prev = state;
      state = { ...state, ...patch };
      for (const notify of listeners) notify(state, prev);
    },
  };
}

// Exercise the actual effect with synthetic settings and audio handles only.
it('mixes music and ambience independently, suspends both for voice, and forgets playback on lock or app exit', async () => {
  const source = ts.transpileModule(readFileSync(new URL('../src/components/AmbienceSync.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const session = store({ bookOpen: true, requested: false, musicRequested: false, status: 'off', musicStatus: 'off' });
  const diary = store({ settings: { soundEnabled: true, musicTrack: 'midnight-library', ambienceScene: 'midnight-library', musicVolume: 0.2 } });
  const audio = createAudioModeCoordinator(async () => undefined);
  const active = new Map<string, number>();
  let cleanup!: () => void;
  let appState!: (value: string) => void;
  let loads = 0;
  const load = (kind: string) => async (id: string) => {
    loads++;
    const key = kind + id;
    return { play() {}, setVolume(level: number) { active.set(key, level); }, dispose() { active.delete(key); } };
  };
  const modules: Record<string, unknown> = {
    react: { useEffect(effect: () => () => void) { cleanup = effect(); } },
    'react-native': {
      Platform: { OS: 'ios' },
      AppState: { currentState: 'active', addEventListener(_: string, callback: typeof appState) { appState = callback; return { remove() {} }; } },
    },
    '../logic/ambience': ambience, '../logic/ambiencePlayer': players, '../logic/writingMusic': music,
    '../services/ambience': {
      useAmbienceSession: session, stopWritingAudio: () => session.setState({ requested: false, musicRequested: false }),
    },
    '../services/ambienceEngine': { loadAmbience: load('scene-'), loadWritingMusic: load('music-') },
    '../services/audioMode': audio, '../store/useDiary': { useDiary: diary },
  };
  const exports = {} as { AmbienceSync(): null };
  runInNewContext(source, { exports, require: (name: string) => modules[name] });
  exports.AmbienceSync();
  assert.equal(loads, 0);
  session.setState({ requested: true, musicRequested: true });
  await settle();
  assert.equal(active.size, 2);
  diary.setState({ settings: { ...diary.getState().settings, musicVolume: 0.6 } });
  assert.equal(active.get('music-midnight-library'), 0.6);
  assert.equal(active.get('scene-midnight-library'), 0.35);
  assert.equal(loads, 2);
  const mic = audio.claimAudioUse('record');
  assert.equal(active.size, 0);
  await mic.ready;
  await mic.release();
  await settle();
  assert.equal(active.size, 2);
  const voice = audio.claimAudioUse('voice');
  assert.equal(active.size, 0);
  await voice.ready;
  await voice.release();
  await settle();
  assert.equal(active.size, 2);
  diary.setState({ settings: { ...diary.getState().settings, soundEnabled: false } });
  assert.equal(active.size, 0);
  diary.setState({ settings: { ...diary.getState().settings, soundEnabled: true } });
  await settle();
  assert.equal(active.size, 0);
  session.setState({ requested: true, musicRequested: true });
  await settle();
  assert.equal(active.size, 2);
  session.setState({ bookOpen: false });
  assert.equal(active.size, 0);
  session.setState({ bookOpen: true });
  await settle();
  assert.equal(active.size, 0);
  session.setState({ musicRequested: true });
  await settle();
  assert.equal(active.size, 1);
  appState('background');
  appState('active');
  await settle();
  assert.equal(active.size, 0);
  assert.equal(session.getState().musicRequested, false);
  cleanup();
});
