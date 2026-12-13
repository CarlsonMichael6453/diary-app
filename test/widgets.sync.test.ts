import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

import { createWidgetPhotoSync } from '../src/logic/widgetPhotoSync';
import { buildWidgetSnapshot, type WidgetPhoto, type WidgetSnapshot } from '../src/logic/widgetSnapshot';
import { mergeCheckIns, pagesForCheckIns, parseCheckIns } from '../src/logic/widgetCheckIns';
import type { DiaryEntry, Settings } from '../src/models/types';

const TODAY = '2026-12-08';
const source = ts.transpileModule(readFileSync(new URL('../src/components/WidgetSync.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

const settle = () => new Promise<void>((done) => setImmediate(done));
function entry(uri = 'diary-photo://old.jpg'): DiaryEntry {
  return { id: 'memory', date: '2025-12-08', title: 'Private title', body: 'Private words', mood: 'happy', photos: [uri], updatedAt: 1 } as DiaryEntry;
}

/** Execute the real effect with a deterministic store, native bridge and clock.
 * React rendering and RN imports are unnecessary for this nonvisual component. */
function mount(options: {
  resolve?: (uri: string) => Promise<string | null>;
  write?: (photos: WidgetPhoto[], revision: string) => Promise<boolean>;
  publish?: () => boolean;
} = {}) {
  let state = {
    entries: [entry()],
    settings: { buddyId: 'mochi', books: [], themeId: 'cutesy', widgetShowWords: true } as unknown as Settings,
  };
  type State = typeof state;
  let listener: ((state: State, previous: State) => void) | undefined;
  let foreground: ((value: string) => void) | undefined;
  let cleanup: (() => void) | undefined;
  let timerId = 0;
  const timers = new Map<number, () => void>();
  const published: WidgetSnapshot[] = [];
  const writes: WidgetPhoto[][] = [];
  let resolves = 0;
  const store = {
    getState: () => state,
    subscribe: (next: typeof listener) => { listener = next; return () => { listener = undefined; }; },
  };
  const modules: Record<string, unknown> = {
    react: { useEffect: (effect: () => (() => void)) => { cleanup = effect(); } },
    'react-native': {
      Platform: { OS: 'ios' },
      AppState: { addEventListener: (_event: string, next: typeof foreground) => { foreground = next; return { remove: () => { foreground = undefined; } }; } },
    },
    '../logic/dates': { todayKey: () => TODAY },
    '../logic/widgetCheckIns': { mergeCheckIns, pagesForCheckIns, parseCheckIns },
    '../logic/widgetSnapshot': { buildWidgetSnapshot },
    '../logic/widgetPhotoSync': { createWidgetPhotoSync },
    '../services/photoStorage': { resolvePhotoUri: async (uri: string) => { resolves++; return options.resolve ? options.resolve(uri) : uri; } },
    '../services/widgetBridge': {
      widgetsAvailable: () => true,
      takePendingMoods: () => '[]',
      setWidgetSnapshot: (json: string) => {
        if (options.publish?.() === false) return null;
        published.push(JSON.parse(json));
        return `native-${published.length}`;
      },
      setWidgetPhotos: async (photos: WidgetPhoto[], revision: string) => {
        writes.push(photos);
        return options.write ? options.write(photos, revision) : true;
      },
    },
    '../store/useDiary': { useDiary: store, useHydrated: () => true },
  };
  const exports: { WidgetSync?: () => null } = {};
  runInNewContext(source, {
    exports,
    require: (name: string) => {
      assert.ok(name in modules, `Unexpected dependency ${name}`);
      return modules[name];
    },
    setTimeout: (callback: () => void) => { const id = ++timerId; timers.set(id, callback); return id; },
    clearTimeout: (id: number) => timers.delete(id),
  });
  exports.WidgetSync!();

  function update(next: Partial<typeof state>) {
    const previous = state;
    state = { ...state, ...next };
    listener?.(state, previous);
  }
  return {
    published, writes, timers,
    resolutions: () => resolves,
    setting: (patch: Partial<Settings>) => update({ settings: { ...state.settings, ...patch } }),
    entries: (entries: DiaryEntry[]) => update({ entries }),
    foreground: () => foreground?.('active'),
    cleanup: () => cleanup?.(),
  };
}

describe('WidgetSync effect privacy integration', () => {
  it('publishes denial immediately, clears a pending debounce and never restores the delayed photo', async () => {
    const pending = deferred<string>();
    const app = mount({ resolve: () => pending.promise });
    app.setting({ soundVolume: 0.3 });
    assert.equal(app.timers.size, 1, 'ordinary settings stay debounced');
    app.setting({ widgetShowWords: false });
    assert.equal(app.timers.size, 0, 'revocation cancels the pending timer');
    assert.equal(app.published.at(-1)?.showWords, false);
    assert.equal(app.published.at(-1)?.days[TODAY].onThisDay?.words, null);
    pending.resolve('file:///private/old.jpg');
    await settle();
    assert.deepEqual(app.writes, [[]]);
    app.cleanup();
  });

  it('clears deleted photos immediately while an old URI is resolving', async () => {
    const pending = deferred<string>();
    const app = mount({ resolve: () => pending.promise });
    app.entries([]);
    assert.equal(app.timers.size, 0);
    assert.equal(app.published.at(-1)?.days[TODAY].onThisDay, null);
    pending.resolve('file:///private/old.jpg');
    await settle();
    assert.deepEqual(app.writes, [[]]);
    app.cleanup();
  });

  it('does not resolve photos when native publication failed', async () => {
    const app = mount({ publish: () => false });
    await settle();
    assert.equal(app.resolutions(), 0);
    assert.deepEqual(app.writes, []);
    app.cleanup();
  });

  it('republishes after a failed revocation even when re-enabling restores the previous snapshot', async () => {
    let attempts = 0;
    const app = mount({ publish: () => ++attempts !== 2 });
    await settle();
    assert.equal(app.writes.length, 1, 'the initial allowed copy finished');

    // Native revocation saves denial before deleting files. Deletion can fail,
    // so a failed return must invalidate the cached successful ON snapshot.
    app.setting({ widgetShowWords: false });
    assert.equal(attempts, 2);
    app.setting({ widgetShowWords: true });
    await settle();

    assert.equal(attempts, 3, 're-enabling reaches native code again');
    assert.equal(app.published.length, 2);
    assert.equal(app.published.at(-1)?.showWords, true);
    assert.equal(app.writes.length, 2, 'the restored permission gets a fresh copy');
    app.cleanup();
  });

  it('retries a failed native copy on foreground', async () => {
    let succeed = false;
    const app = mount({ write: async () => succeed });
    await settle();
    assert.equal(app.published.length, 1);
    succeed = true;
    app.foreground();
    await settle();
    assert.equal(app.published.length, 2);
    assert.equal(app.writes.length, 2);
    app.cleanup();
  });

  it('retries private cleanup on foreground even when the snapshot did not change', async () => {
    const app = mount();
    app.setting({ widgetShowWords: false });
    await settle();
    const count = app.published.length;
    app.foreground();
    await settle();
    assert.equal(app.published.length, count + 1);
    assert.equal(app.published.at(-1)?.showWords, false);
    assert.deepEqual(app.writes.at(-1), []);
    app.cleanup();
  });

  it('stops pending work, timers and event listeners after teardown', async () => {
    const pending = deferred<string>();
    const app = mount({ resolve: () => pending.promise });
    app.setting({ soundVolume: 0.3 });
    app.cleanup();
    pending.resolve('file:///private/old.jpg');
    await settle();
    app.foreground();
    app.setting({ widgetShowWords: false });
    assert.equal(app.timers.size, 0);
    assert.equal(app.published.length, 1);
    assert.deepEqual(app.writes, []);
  });
});
