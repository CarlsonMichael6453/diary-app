import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createWidgetPhotoSync } from '../src/logic/widgetPhotoSync';
import type { WidgetPhoto } from '../src/logic/widgetSnapshot';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

const photo = { date: '2026-12-08', uri: 'diary-photo://old.jpg' };
const newer = { ...photo, uri: 'diary-photo://new.jpg' };

describe('widget photo synchronization', () => {
  it('does not restore a photo when sharing is revoked during resolution', async () => {
    let allowed = true;
    const pending = deferred<string>();
    const writes: WidgetPhoto[][] = [];
    const sync = createWidgetPhotoSync({ resolve: () => pending.promise, allowed: () => allowed, write: async (p) => { writes.push(p); return true; } });
    const old = sync.sync([photo], 'old');
    allowed = false;
    sync.invalidate();
    assert.equal(await sync.sync([], 'denied'), true);
    pending.resolve('file:///private/old.jpg');
    assert.equal(await old, false);
    assert.deepEqual(writes, [[]]);
  });

  it('does not revive pending work after OFF then ON', async () => {
    let allowed = true;
    const pending = deferred<string>();
    const writes: WidgetPhoto[][] = [];
    const sync = createWidgetPhotoSync({ resolve: (uri) => uri === photo.uri ? pending.promise : Promise.resolve(uri), allowed: () => allowed, write: async (p) => { writes.push(p); return true; } });
    const old = sync.sync([photo], 'old');
    allowed = false;
    await sync.sync([], 'denied');
    allowed = true;
    await sync.sync([newer], 'new');
    pending.resolve('file:///private/old.jpg');
    await old;
    assert.deepEqual(writes, [[], [newer]]);
  });

  it('keeps only the newest photo when resolutions finish out of order', async () => {
    const pending = deferred<string>();
    const writes: WidgetPhoto[][] = [];
    const sync = createWidgetPhotoSync({ resolve: (uri) => uri === photo.uri ? pending.promise : Promise.resolve(uri), allowed: () => true, write: async (p) => { writes.push(p); return true; } });
    const old = sync.sync([photo], 'old');
    await sync.sync([newer], 'new');
    pending.resolve(photo.uri);
    assert.equal(await old, false);
    assert.deepEqual(writes, [[newer]]);
  });

  it('drops pending resolutions after effect teardown', async () => {
    const pending = deferred<string>();
    let writes = 0;
    const sync = createWidgetPhotoSync({ resolve: () => pending.promise, allowed: () => true, write: async () => { writes++; return true; } });
    const old = sync.sync([photo], 'old');
    sync.invalidate();
    pending.resolve(photo.uri);
    await old;
    assert.equal(writes, 0);
  });

  it('rechecks current permission even without an explicit invalidation', async () => {
    const pending = deferred<string>();
    let allowed = true;
    const sync = createWidgetPhotoSync({ resolve: () => pending.promise, allowed: () => allowed, write: async () => { assert.fail('must not write'); } });
    const old = sync.sync([photo], 'old');
    allowed = false;
    pending.resolve(photo.uri);
    assert.equal(await old, false);
  });

  it('does not resolve or forward private photos when sharing starts off', async () => {
    const sync = createWidgetPhotoSync({ resolve: async () => { assert.fail('must not resolve'); }, allowed: () => false, write: async () => { assert.fail('must not write'); } });
    assert.equal(await sync.sync([photo], 'denied'), false);
  });

  it('forwards the exact native revision and valid photos despite one resolver failing', async () => {
    const writes: unknown[] = [];
    const sync = createWidgetPhotoSync({ resolve: async (uri) => { if (uri === photo.uri) throw Error('missing'); return uri; }, allowed: () => true, write: async (p, r) => { writes.push([p, r]); return true; } });
    assert.equal(await sync.sync([photo, newer], 'native-token'), false, 'partial results remain retryable');
    assert.deepEqual(writes, [[[newer], 'native-token']]);
  });

  it('retries missing photo URIs instead of treating them as a successful copy', async () => {
    let missing = true;
    const writes: WidgetPhoto[][] = [];
    const sync = createWidgetPhotoSync({ resolve: async (uri) => missing ? null : uri, allowed: () => true, write: async (p) => { writes.push(p); return true; } });
    assert.equal(await sync.sync([photo], 'first'), false);
    missing = false;
    assert.equal(await sync.sync([photo], 'retry'), true);
    assert.deepEqual(writes, [[], [photo]]);
  });

  it('propagates a native failure so the caller can retry', async () => {
    let fail = true;
    const sync = createWidgetPhotoSync({ resolve: async (uri) => uri, allowed: () => false, write: async () => { if (fail) throw Error('disk unavailable'); return true; } });
    await assert.rejects(sync.sync([], 'first'), /disk unavailable/);
    fail = false;
    assert.equal(await sync.sync([], 'retry'), true);
  });

  it('does not claim success when native code rejects a superseded revision', async () => {
    const sync = createWidgetPhotoSync({ resolve: async (uri) => uri, allowed: () => true, write: async () => false });
    assert.equal(await sync.sync([photo], 'old'), false);
  });

  it('does not mark an in-flight native result current after revocation', async () => {
    const started = deferred<void>();
    const finished = deferred<boolean>();
    const sync = createWidgetPhotoSync({ resolve: async (uri) => uri, allowed: () => true, write: async () => { started.resolve(); return finished.promise; } });
    const old = sync.sync([photo], 'old');
    await started.promise;
    sync.invalidate();
    finished.resolve(true);
    assert.equal(await old, false);
  });
});
