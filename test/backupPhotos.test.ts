import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  backupSavedMessage,
  bytesToBinaryString,
  importedMessage,
  isSealedBackup,
  isZipName,
} from '../src/logic/backupFiles';
import {
  bytesToBase64,
  hasInlineBase64Photos,
  inlineBookPhotos,
  isPhotoRef,
  makePhotoRef,
  migrateBookPhotos,
  packSnapshotPhotos,
  photoKeyFromRef,
} from '../src/logic/photoRefs';
import { streakDates, writingStreak } from '../src/logic/streak';
import type { DiaryEntry, Snapshot } from '../src/models/types';
import { defaultRoom, SAMPLE_FRAME } from '../src/room/edit';

function jpeg(seed: number, length = 600): string {
  const raw = new Uint8Array(length);
  raw[0] = 0xff;
  raw[1] = 0xd8;
  for (let i = 2; i < length; i += 1) raw[i] = (seed * 13 + i * 7) & 0xff;
  return `data:image/jpeg;base64,${bytesToBase64(raw)}`;
}

function page(id: string, photos: string[], extra: Partial<DiaryEntry> = {}): DiaryEntry {
  return {
    id,
    date: '2026-12-01',
    title: id,
    body: 'words',
    mood: 'calm',
    photos,
    photoPlacements: photos.map((uri, index) => ({ id: `pl-${id}-${index}`, uri, x: 0.4, y: 0.6, scale: 1, rotation: 0, frame: 'tape' as const, z: 20 + index })),
    stickers: [],
    themeOverride: null,
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  };
}

/** A stand-in for IndexedDB or the app's photo folder. */
function fakeStore(initial: Record<string, string> = {}) {
  const files = new Map(Object.entries(initial));
  const reads: string[] = [];
  let next = 0;
  return {
    files,
    reads,
    read: async (ref: string) => {
      reads.push(ref);
      const key = photoKeyFromRef(ref);
      return key ? files.get(key) ?? null : null;
    },
    write: async (dataUrl: string) => {
      next += 1;
      const key = `restored-${next}.jpg`;
      files.set(key, dataUrl);
      return makePhotoRef(key);
    },
  };
}

describe('backups carry their photos', () => {
  it('puts each stored photo into the backup and reads a shared photo once', async () => {
    const beach = jpeg(1);
    const cake = jpeg(2);
    const store = fakeStore({ 'ph-beach.jpg': beach, 'ph-cake.jpg': cake });
    const entries = [
      page('a', [makePhotoRef('ph-beach.jpg'), makePhotoRef('ph-cake.jpg')]),
      page('b', [makePhotoRef('ph-beach.jpg')]),
      page('words-only', []),
    ];

    const result = await inlineBookPhotos({ entries }, store.read);

    assert.deepEqual(result.entries[0].photos, [beach, cake]);
    assert.deepEqual(result.entries[0].photoPlacements?.map((photo) => photo.uri), [beach, cake]);
    assert.deepEqual(result.entries[1].photos, [beach]);
    assert.equal(result.entries[2], entries[2], 'a page without photos is passed through untouched');
    assert.equal(result.inlinedCount, 2);
    assert.equal(result.missingCount, 0);
    assert.equal(store.reads.length, 2, 'beach is read once although three places use it');
    assert.equal(hasInlineBase64Photos(result.entries), true);
    assert.ok(isPhotoRef(entries[0].photos[0]), 'the live entries are not changed');
  });

  it('keeps a reference it cannot read and counts it as missing', async () => {
    const store = fakeStore({ 'ph-here.jpg': jpeg(3) });
    const failing = async (ref: string) => {
      if (ref.includes('boom')) throw new Error('disk error');
      return store.read(ref);
    };
    const gone = makePhotoRef('ph-gone.jpg');
    const boom = makePhotoRef('ph-boom.jpg');
    const result = await inlineBookPhotos({ entries: [page('a', [makePhotoRef('ph-here.jpg'), gone, boom])] }, failing);
    assert.equal(result.entries[0].photos[1], gone);
    assert.equal(result.entries[0].photos[2], boom);
    assert.equal(result.inlinedCount, 1);
    assert.equal(result.missingCount, 2);
  });

  it('ignores a reader that hands back something other than an image data URL', async () => {
    const result = await inlineBookPhotos({ entries: [page('a', [makePhotoRef('ph-x.jpg')])] }, async () => 'blob:https://example.com/1');
    assert.equal(result.entries[0].photos[0], makePhotoRef('ph-x.jpg'));
    assert.equal(result.missingCount, 1);
  });

  it('carries room frame photos and leaves the sample SVG frames alone', async () => {
    const frame = jpeg(4);
    const store = fakeStore({ 'ph-frame.jpg': frame });
    const room = defaultRoom();
    const withPhoto = { ...room, items: [...room.items, { id: 'mine', kind: 'frame', x: 0.5, y: 0.5, flip: false, photo: makePhotoRef('ph-frame.jpg') }] };
    const result = await inlineBookPhotos({ entries: [], room: withPhoto }, store.read);
    assert.equal(result.room?.items.find((item) => item.id === 'mine')?.photo, frame);
    assert.ok(result.room?.items.some((item) => item.photo === SAMPLE_FRAME));
    const untouched = await inlineBookPhotos({ entries: [], room }, store.read);
    assert.equal(untouched.room, room);
  });

  it('round-trips through a restore: inline, store again, and read back the same pictures', async () => {
    const beach = jpeg(5, 2048);
    const device = fakeStore({ 'ph-beach.jpg': beach });
    const entries = [page('a', [makePhotoRef('ph-beach.jpg')])];

    const backup = await inlineBookPhotos({ entries }, device.read);
    const json = JSON.parse(JSON.stringify(backup.entries)) as DiaryEntry[];

    const otherPhone = fakeStore();
    const restored = await migrateBookPhotos({ entries: json, room: defaultRoom() }, otherPhone.write);
    assert.equal(restored.failedCount, 0);
    assert.ok(isPhotoRef(restored.entries[0].photos[0]));
    assert.equal(restored.entries[0].photos[0], restored.entries[0].photoPlacements?.[0].uri);
    assert.equal(await otherPhone.read(restored.entries[0].photos[0]), beach);
  });

  it('packs a whole snapshot and only replaces the room when a frame changed', async () => {
    const store = fakeStore({ 'ph-a.jpg': jpeg(6) });
    const room = defaultRoom();
    const snapshot = {
      version: 2,
      exportedAt: '2026-12-05T00:00:00.000Z',
      settings: { room, bookTitle: 'Mine' },
      entries: [page('a', [makePhotoRef('ph-a.jpg')])],
      wallet: { coins: 5 },
    } as unknown as Snapshot;
    const packed = await packSnapshotPhotos(snapshot, store.read);
    assert.equal(packed.photos, 1);
    assert.equal(packed.missing, 0);
    assert.equal(packed.snapshot.settings, snapshot.settings);
    assert.equal(packed.snapshot.wallet, snapshot.wallet);
    assert.equal(packed.snapshot.exportedAt, snapshot.exportedAt);
    assert.equal(hasInlineBase64Photos(packed.snapshot.entries), true);
  });
});

describe('sample pages and the writing streak', () => {
  it('leaves sample pages out of the streak', () => {
    const today = '2026-12-05';
    const samples = [
      { date: '2026-12-04', sample: true },
      { date: '2026-12-03', sample: true },
    ];
    assert.equal(writingStreak(samples.map((entry) => entry.date), today), 2, 'the old count');
    assert.equal(writingStreak(streakDates(samples), today), 0);
    const mine = [...samples, { date: '2026-12-05' }, { date: '2026-12-04', sample: false }];
    assert.deepEqual(streakDates(mine), ['2026-12-05', '2026-12-04']);
    assert.equal(writingStreak(streakDates(mine), today), 2);
  });

  it('counts the streak without samples everywhere it is shown or paid', () => {
    for (const path of ['../app/(tabs)/index.tsx', '../app/(tabs)/games.tsx', '../app/widget-preview.tsx', '../app/entry/[id].tsx', '../src/store/useDiary.ts']) {
      const source = readFileSync(new URL(path, import.meta.url), 'utf8');
      assert.doesNotMatch(source, /writingStreak\([a-zA-Z]+\.map\(/, path);
      assert.match(source, /writingStreak\(streakDates\(/, path);
    }
  });
});

describe('backup files', () => {
  it('reads a zip one character per byte so it can be unzipped', () => {
    const bytes = new Uint8Array(70_000);
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = i & 0xff;
    const text = bytesToBinaryString(bytes);
    assert.equal(text.length, bytes.length);
    for (let i = 0; i < 512; i += 1) assert.equal(text.charCodeAt(i), i & 0xff);
    assert.equal(text.charCodeAt(69_999), 69_999 & 0xff);
    assert.equal(bytesToBinaryString(new Uint8Array([0x50, 0x4b, 0x03, 0x04])), 'PK\u0003\u0004');
    assert.equal(isZipName('Journal.ZIP'), true);
    assert.equal(isZipName('diary-backup.json'), false);
    assert.equal(isZipName(undefined), false);
  });

  it('spots a locked backup and words the notices', () => {
    assert.equal(isSealedBackup({ version: 2, encrypted: true, salt: 'a', payload: 'b' }), true);
    assert.equal(isSealedBackup({ version: 2, entries: [] }), false);
    assert.equal(isSealedBackup(null), false);
    assert.equal(isSealedBackup('encrypted'), false);
    assert.equal(importedMessage(1, 'day-one'), 'Added 1 page from Day One.');
    assert.equal(importedMessage(12, 'daylio'), 'Added 12 pages from Daylio.');
    assert.equal(importedMessage(2, 'mystery'), 'Added 2 pages from that file.');
    assert.equal(backupSavedMessage('Downloaded diary-backup.json.', 0, 0), 'Downloaded diary-backup.json.');
    assert.equal(backupSavedMessage('Downloaded diary-backup.json.', 3, 0), 'Downloaded diary-backup.json. 3 photos are inside it.');
    assert.equal(
      backupSavedMessage('Downloaded diary-backup.json.', 1, 1),
      'Downloaded diary-backup.json. 1 photo is inside it. 1 photo could not be read on this device and stayed out.',
    );
    assert.equal(
      backupSavedMessage('Downloaded diary-backup.json.', 0, 0, 2, 1),
      'Downloaded diary-backup.json. 2 voice notes are inside it. 1 voice note could not be read on this device and stayed out.',
    );
  });

  it('saves one kind of backup, with photos, and records when it was saved', () => {
    const settings = readFileSync(new URL('../app/(tabs)/settings.tsx', import.meta.url), 'utf8');
    const panel = readFileSync(new URL('../src/components/LibraryPanel.tsx', import.meta.url), 'utf8');
    assert.doesNotMatch(settings, /label="Save a backup"/);
    assert.doesNotMatch(settings, /label="Choose a backup file"/);
    assert.doesNotMatch(settings, /Share\.share\(\{ message: json \}\)/);
    assert.match(settings, /Erase everything on this device/);
    assert.match(panel, /await packBackup\(snapshot\(\)\)/);
    assert.match(panel, /markBackup\(new Date\(\)\.toISOString\(\)\)/);
    assert.match(panel, /isSealedBackup\(parsed\)/);
  });

  it('keeps web downloads and file pickers in the page for Safari', () => {
    const files = readFileSync(new URL('../src/services/files.ts', import.meta.url), 'utf8');
    assert.match(files, /document\.body\.appendChild\(anchor\)/);
    assert.match(files, /setTimeout\(\(\) => URL\.revokeObjectURL\(url\), 60_000\)/);
    assert.doesNotMatch(files, /anchor\.click\(\);\n\s+URL\.revokeObjectURL\(url\);/);
    assert.match(files, /document\.body\.appendChild\(input\)/);
    assert.match(files, /addEventListener\('cancel'/);
  });
});
