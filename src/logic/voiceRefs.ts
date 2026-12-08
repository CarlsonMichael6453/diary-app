import type { DiaryEntry } from '../models/types';

/**
 * A page keeps its voice note as `diary-voice://<key>`. The recording itself lives in
 * IndexedDB on the web and in the app's documents folder on phones, the same way photos
 * do. The recorder's own address is not kept: on the web it is a blob link that dies on
 * reload, and on phones it is a cache file the system may delete.
 */
export const VOICE_REF_PREFIX = 'diary-voice://';

const KEY_RE = /^[A-Za-z0-9_.-]+$/;
const DATA_AUDIO_RE = /^data:(audio\/[a-zA-Z0-9.+-]+)((?:;[a-zA-Z0-9.+-]+=[^;,]*)*);base64,([\s\S]+)$/i;

export function isVoiceRef(uri: string | null | undefined): uri is string {
  return typeof uri === 'string' && uri.startsWith(VOICE_REF_PREFIX);
}

export function voiceKeyFromRef(ref: string): string | null {
  if (!isVoiceRef(ref)) return null;
  const key = ref.slice(VOICE_REF_PREFIX.length);
  return KEY_RE.test(key) && !key.includes('..') ? key : null;
}

export function makeVoiceRef(key: string): string {
  return `${VOICE_REF_PREFIX}${key}`;
}

export function parseAudioDataUrl(dataUrl: string): { mime: string; base64: string } | null {
  const match = DATA_AUDIO_RE.exec(dataUrl);
  if (!match) return null;
  return { mime: `${match[1].toLowerCase()}${match[2] ?? ''}`, base64: match[3].replace(/\s+/g, '') };
}

export function isInlineVoice(uri: string | null | undefined): boolean {
  return typeof uri === 'string' && DATA_AUDIO_RE.test(uri);
}

/** A recording made before voice notes were stored: a file the recorder left in the phone's cache. */
export function isLegacyVoiceFile(uri: string | null | undefined): boolean {
  return typeof uri === 'string' && uri.startsWith('file://');
}

/** A blob link from an earlier web session. Nothing can read it after a reload. */
export function isDeadVoiceLink(uri: string | null | undefined): boolean {
  return typeof uri === 'string' && uri.startsWith('blob:');
}

export function extensionForAudioMime(mime: string): string {
  const base = mime.toLowerCase().split(';')[0]?.trim() ?? '';
  if (base === 'audio/webm') return 'webm';
  if (base === 'audio/ogg') return 'ogg';
  if (base === 'audio/mpeg' || base === 'audio/mp3') return 'mp3';
  if (base === 'audio/wav' || base === 'audio/x-wav' || base === 'audio/wave') return 'wav';
  if (base === 'audio/aac') return 'aac';
  if (base === 'audio/x-caf') return 'caf';
  return 'm4a';
}

export function mimeForAudioExtension(ext: string): string {
  switch (ext.toLowerCase()) {
    case 'webm':
      return 'audio/webm';
    case 'ogg':
      return 'audio/ogg';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'aac':
      return 'audio/aac';
    case 'caf':
      return 'audio/x-caf';
    default:
      return 'audio/mp4';
  }
}

export function collectVoiceKeys(entries: readonly DiaryEntry[]): Set<string> {
  const keys = new Set<string>();
  for (const entry of entries) {
    const key = entry.voiceNote ? voiceKeyFromRef(entry.voiceNote) : null;
    if (key) keys.add(key);
  }
  return keys;
}

/** Voice notes that still need storing: ones a backup carried inline, and old cache files on phones. */
export function voiceNeedsStoring(uri: string | null | undefined, platform: string): uri is string {
  if (!uri) return false;
  if (isInlineVoice(uri)) return true;
  return platform !== 'web' && isLegacyVoiceFile(uri);
}

export type VoiceWriter = (uri: string) => Promise<string>;

/**
 * Stores every voice note that is still inline or in a cache file and swaps in its
 * `diary-voice://` reference. A note that cannot be stored keeps its old value.
 */
export async function storeVoiceNotes(
  entries: readonly DiaryEntry[],
  platform: string,
  write: VoiceWriter,
): Promise<{ replacements: Map<string, string>; failed: number }> {
  const replacements = new Map<string, string>();
  let failed = 0;
  for (const entry of entries) {
    const uri = entry.voiceNote;
    if (!voiceNeedsStoring(uri, platform) || replacements.has(uri)) continue;
    try {
      replacements.set(uri, await write(uri));
    } catch {
      failed += 1;
    }
  }
  return { replacements, failed };
}

export function applyVoiceReplacements(entries: readonly DiaryEntry[], replacements: ReadonlyMap<string, string>): DiaryEntry[] {
  if (replacements.size === 0) return [...entries];
  return entries.map((entry) => {
    const next = entry.voiceNote ? replacements.get(entry.voiceNote) : undefined;
    return next ? { ...entry, voiceNote: next } : entry;
  });
}

/** Reads a stored recording back as a `data:audio/...;base64,...` URL, or null when it is gone. */
export type VoiceReader = (ref: string) => Promise<string | null>;

/**
 * For backup files: swaps each `diary-voice://` reference for the recording itself, so
 * the backup restores its voice notes on another device. Each recording is read once.
 */
export async function inlineVoiceNotes(
  entries: readonly DiaryEntry[],
  read: VoiceReader,
): Promise<{ entries: DiaryEntry[]; inlined: number; missing: number }> {
  const reads = new Map<string, Promise<string | null>>();
  const next = await Promise.all(
    entries.map(async (entry) => {
      const ref = entry.voiceNote;
      if (!isVoiceRef(ref)) return entry;
      let task = reads.get(ref);
      if (!task) {
        task = read(ref)
          .then((data) => (data && isInlineVoice(data) ? data : null))
          .catch(() => null);
        reads.set(ref, task);
      }
      const data = await task;
      return data ? { ...entry, voiceNote: data } : entry;
    }),
  );
  let inlined = 0;
  let missing = 0;
  for (const task of reads.values()) {
    if (await task) inlined += 1;
    else missing += 1;
  }
  return { entries: next, inlined, missing };
}
