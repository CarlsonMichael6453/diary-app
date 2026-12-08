import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { uid } from '../logic/id';
import { base64ToBytes, bytesToBase64 } from '../logic/photoRefs';
import {
  collectVoiceKeys,
  extensionForAudioMime,
  inlineVoiceNotes,
  isDeadVoiceLink,
  isInlineVoice,
  isLegacyVoiceFile,
  isVoiceRef,
  makeVoiceRef,
  mimeForAudioExtension,
  parseAudioDataUrl,
  voiceKeyFromRef,
} from '../logic/voiceRefs';
import type { DiaryEntry, Snapshot } from '../models/types';

/** Voice notes have their own store and folder, so photo cleanup never touches them. */
const DB_NAME = 'diary-app-voices';
const STORE_NAME = 'voices';
const NATIVE_DIR_NAME = 'diary-voices';

type StoredVoice = { key: string; buffer: ArrayBuffer; mime: string };

const resolvedCache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const memoryFallback = new Map<string, StoredVoice>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
let dirPromise: Promise<string> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME, { keyPath: 'key' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
}

async function put(record: StoredVoice): Promise<void> {
  const db = await openDb();
  if (!db) {
    memoryFallback.set(record.key, record);
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('The voice note could not be stored in IndexedDB.'));
    tx.onabort = () => reject(tx.error ?? new Error('Storing the voice note in IndexedDB was cancelled.'));
  });
}

async function get(key: string): Promise<StoredVoice | null> {
  const db = await openDb();
  if (!db) return memoryFallback.get(key) ?? null;
  return new Promise((resolve) => {
    const req = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve((req.result as StoredVoice | undefined) ?? memoryFallback.get(key) ?? null);
    req.onerror = () => resolve(memoryFallback.get(key) ?? null);
  });
}

function webUrl(record: StoredVoice): string {
  return URL.createObjectURL(new Blob([record.buffer], { type: record.mime }));
}

async function nativeDir(): Promise<string> {
  dirPromise ??= (async () => {
    const FileSystem = await import('expo-file-system/legacy');
    const base = FileSystem.documentDirectory;
    if (!base) throw new Error('No documents folder is available for voice notes.');
    const dir = `${base}${NATIVE_DIR_NAME}/`;
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    return dir;
  })().catch((error: unknown) => {
    dirPromise = null;
    throw error;
  });
  return dirPromise;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/** Stores a voice note a backup carried inline and returns its reference. */
async function saveDataUrl(dataUrl: string): Promise<string> {
  const parsed = parseAudioDataUrl(dataUrl);
  if (!parsed) throw new Error('That is not a voice recording.');
  const key = `${uid('vn')}.${extensionForAudioMime(parsed.mime)}`;
  const ref = makeVoiceRef(key);
  if (Platform.OS === 'web') {
    const record = { key, buffer: toArrayBuffer(base64ToBytes(parsed.base64)), mime: parsed.mime };
    await put(record);
    resolvedCache.set(ref, webUrl(record));
    return ref;
  }
  const FileSystem = await import('expo-file-system/legacy');
  const target = `${await nativeDir()}${key}`;
  await FileSystem.writeAsStringAsync(target, parsed.base64, { encoding: FileSystem.EncodingType.Base64 });
  resolvedCache.set(ref, target);
  return ref;
}

/**
 * Keeps a recording for good and returns its `diary-voice://` reference. Takes what the
 * recorder made (a blob link on the web, a cache file on phones) or an inline data URL.
 */
export async function saveVoiceNote(uri: string): Promise<string> {
  if (isInlineVoice(uri)) return saveDataUrl(uri);
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    const mime = blob.type || 'audio/webm';
    const key = `${uid('vn')}.${extensionForAudioMime(mime)}`;
    const record = { key, buffer: await blob.arrayBuffer(), mime };
    await put(record);
    const ref = makeVoiceRef(key);
    resolvedCache.set(ref, webUrl(record));
    if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
    return ref;
  }
  const FileSystem = await import('expo-file-system/legacy');
  const ext = (/\.([a-z0-9]+)$/i.exec(uri.split('?')[0] ?? '')?.[1] ?? 'm4a').toLowerCase();
  const key = `${uid('vn')}.${ext}`;
  const target = `${await nativeDir()}${key}`;
  await FileSystem.copyAsync({ from: uri, to: target });
  void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
  const ref = makeVoiceRef(key);
  resolvedCache.set(ref, target);
  return ref;
}

/** A playable address for a page's voice note, or null when the recording is gone. */
export async function resolveVoiceUri(value: string): Promise<string | null> {
  if (isDeadVoiceLink(value)) return null;
  if (!isVoiceRef(value) && !isLegacyVoiceFile(value)) return value;
  const cached = resolvedCache.get(value);
  if (cached) return cached;
  const running = inflight.get(value);
  if (running) return running;
  const task = (async () => {
    if (Platform.OS === 'web') {
      const key = voiceKeyFromRef(value);
      const record = key ? await get(key) : null;
      if (!record) return null;
      const url = webUrl(record);
      resolvedCache.set(value, url);
      return url;
    }
    const FileSystem = await import('expo-file-system/legacy');
    const key = voiceKeyFromRef(value);
    const path = key ? `${await nativeDir()}${key}` : value;
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) return null;
    resolvedCache.set(value, path);
    return path;
  })()
    .catch(() => null)
    .finally(() => inflight.delete(value));
  inflight.set(value, task);
  return task;
}

function dataUrlFromBuffer(buffer: ArrayBuffer, mime: string): Promise<string> {
  const fallback = () => `data:${mime};base64,${bytesToBase64(new Uint8Array(buffer))}`;
  if (typeof FileReader === 'undefined') return Promise.resolve(fallback());
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' && reader.result.startsWith('data:audio/') ? reader.result : fallback());
    reader.onerror = () => resolve(fallback());
    reader.readAsDataURL(new Blob([buffer], { type: mime }));
  });
}

/** The recording as a `data:audio/...;base64,...` URL for a backup file, or null when it is gone. */
export async function readVoiceDataUrl(ref: string): Promise<string | null> {
  const key = voiceKeyFromRef(ref);
  if (!key) return null;
  const mimeFromKey = mimeForAudioExtension(key.split('.').pop() ?? 'm4a');
  if (Platform.OS === 'web') {
    const record = await get(key);
    return record ? dataUrlFromBuffer(record.buffer, record.mime || mimeFromKey) : null;
  }
  try {
    const FileSystem = await import('expo-file-system/legacy');
    const base64 = await FileSystem.readAsStringAsync(`${await nativeDir()}${key}`, { encoding: FileSystem.EncodingType.Base64 });
    return base64 ? `data:${mimeFromKey};base64,${base64}` : null;
  } catch {
    return null;
  }
}

/** A backup snapshot with every voice note written into it. */
export async function packVoiceNotes(snapshot: Snapshot): Promise<{ snapshot: Snapshot; voices: number; missing: number }> {
  const packed = await inlineVoiceNotes(snapshot.entries, readVoiceDataUrl);
  return { snapshot: { ...snapshot, entries: packed.entries }, voices: packed.inlined, missing: packed.missing };
}

/** Deletes recordings no page uses any more (a removed or replaced voice note, a deleted page). */
export async function pruneUnusedVoiceNotes(entries: readonly DiaryEntry[]): Promise<void> {
  const keep = collectVoiceKeys(entries);
  try {
    if (Platform.OS === 'web') {
      for (const key of Array.from(memoryFallback.keys())) if (!keep.has(key)) memoryFallback.delete(key);
      const db = await openDb();
      if (!db) return;
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAllKeys();
        req.onsuccess = () => {
          for (const raw of (req.result as IDBValidKey[]) ?? []) {
            const key = String(raw);
            if (keep.has(key)) continue;
            store.delete(raw);
            const ref = makeVoiceRef(key);
            const url = resolvedCache.get(ref);
            if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
            resolvedCache.delete(ref);
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
      return;
    }
    const FileSystem = await import('expo-file-system/legacy');
    const dir = await nativeDir();
    for (const name of await FileSystem.readDirectoryAsync(dir)) {
      if (keep.has(name)) continue;
      await FileSystem.deleteAsync(`${dir}${name}`, { idempotent: true });
      resolvedCache.delete(makeVoiceRef(name));
    }
  } catch {
    // Best-effort cleanup only.
  }
}

/** The playable address of a voice note: `undefined` while it loads, `null` when it is gone. */
export function useVoiceUri(value: string | null | undefined): string | null | undefined {
  const [uri, setUri] = useState<string | null | undefined>(() => (value ? resolvedCache.get(value) : null));
  useEffect(() => {
    if (!value) {
      setUri(null);
      return;
    }
    const cached = resolvedCache.get(value);
    setUri(cached ?? undefined);
    if (cached) return;
    let active = true;
    void resolveVoiceUri(value).then((next) => {
      if (active) setUri(next);
    });
    return () => {
      active = false;
    };
  }, [value]);
  return uri;
}
