import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { bytesToBase64 } from '../src/logic/photoRefs';
import {
  applyVoiceReplacements,
  collectVoiceKeys,
  extensionForAudioMime,
  inlineVoiceNotes,
  isDeadVoiceLink,
  isInlineVoice,
  isVoiceRef,
  makeVoiceRef,
  mimeForAudioExtension,
  parseAudioDataUrl,
  storeVoiceNotes,
  voiceKeyFromRef,
  voiceNeedsStoring,
} from '../src/logic/voiceRefs';
import type { DiaryEntry } from '../src/models/types';

function clip(seed: number, mime = 'audio/mp4'): string {
  const raw = new Uint8Array(300);
  for (let i = 0; i < raw.length; i += 1) raw[i] = (seed * 31 + i * 5) & 0xff;
  return `data:${mime};base64,${bytesToBase64(raw)}`;
}

function page(id: string, voiceNote: string | null): DiaryEntry {
  return {
    id,
    date: '2026-12-01',
    title: id,
    body: 'words',
    mood: 'calm',
    photos: [],
    stickers: [],
    themeOverride: null,
    createdAt: 1,
    updatedAt: 1,
    voiceNote,
  };
}

function read(relative: string): string {
  return readFileSync(new URL(relative, import.meta.url), 'utf8');
}

describe('voice notes', () => {
  it('keeps a recording behind a diary-voice reference with a safe key', () => {
    const ref = makeVoiceRef('vn-1.m4a');
    assert.equal(ref, 'diary-voice://vn-1.m4a');
    assert.equal(isVoiceRef(ref), true);
    assert.equal(voiceKeyFromRef(ref), 'vn-1.m4a');
    assert.equal(voiceKeyFromRef('diary-voice://../photos/x.jpg'), null);
    assert.equal(voiceKeyFromRef('diary-voice://a/b.m4a'), null);
    assert.equal(voiceKeyFromRef('diary-photo://a.jpg'), null);
    assert.equal(isVoiceRef('blob:https://example.test/1'), false);
    assert.equal(isDeadVoiceLink('blob:https://example.test/1'), true);
  });

  it('reads the data URLs browsers make for recordings, codec included', () => {
    const webm = clip(1, 'audio/webm;codecs=opus');
    assert.equal(isInlineVoice(webm), true);
    assert.equal(parseAudioDataUrl(webm)?.mime, 'audio/webm;codecs=opus');
    assert.equal(extensionForAudioMime('audio/webm;codecs=opus'), 'webm');
    assert.equal(extensionForAudioMime('audio/mp4'), 'm4a');
    assert.equal(extensionForAudioMime('audio/mpeg'), 'mp3');
    assert.equal(mimeForAudioExtension('m4a'), 'audio/mp4');
    assert.equal(mimeForAudioExtension('webm'), 'audio/webm');
    assert.equal(isInlineVoice('data:image/png;base64,AAAA'), false);
    assert.equal(parseAudioDataUrl('data:audio/mp4,not-base64'), null);
  });

  it('stores voice notes a backup carried, and phone cache files, but not dead web links', () => {
    assert.equal(voiceNeedsStoring(clip(2), 'web'), true);
    assert.equal(voiceNeedsStoring(clip(2), 'ios'), true);
    assert.equal(voiceNeedsStoring('file:///var/mobile/Caches/recording-1.m4a', 'ios'), true);
    assert.equal(voiceNeedsStoring('file:///data/cache/Audio/recording-1.m4a', 'android'), true);
    assert.equal(voiceNeedsStoring('blob:https://example.test/1', 'web'), false);
    assert.equal(voiceNeedsStoring(makeVoiceRef('vn-2.m4a'), 'ios'), false);
    assert.equal(voiceNeedsStoring(null, 'web'), false);
  });

  it('stores each recording once and leaves a note that fails to store as it was', async () => {
    const shared = clip(3);
    const broken = clip(4);
    const entries = [page('a', shared), page('b', shared), page('c', broken), page('d', makeVoiceRef('vn-keep.m4a')), page('e', null)];
    const writes: string[] = [];
    const { replacements, failed } = await storeVoiceNotes(entries, 'web', async (uri) => {
      writes.push(uri);
      if (uri === broken) throw new Error('disk full');
      return makeVoiceRef(`vn-${writes.length}.m4a`);
    });
    assert.equal(writes.length, 2);
    assert.equal(failed, 1);
    const next = applyVoiceReplacements(entries, replacements);
    assert.equal(next[0].voiceNote, 'diary-voice://vn-1.m4a');
    assert.equal(next[1].voiceNote, 'diary-voice://vn-1.m4a');
    assert.equal(next[2].voiceNote, broken);
    assert.equal(next[3].voiceNote, 'diary-voice://vn-keep.m4a');
    assert.deepEqual([...collectVoiceKeys(next)].sort(), ['vn-1.m4a', 'vn-keep.m4a']);
  });

  it('writes stored recordings into a backup and counts the ones that are gone', async () => {
    const stored = new Map([['vn-1.m4a', clip(5)]]);
    const reads: string[] = [];
    const entries = [page('a', makeVoiceRef('vn-1.m4a')), page('b', makeVoiceRef('vn-1.m4a')), page('c', makeVoiceRef('vn-gone.m4a')), page('d', null)];
    const packed = await inlineVoiceNotes(entries, async (ref) => {
      reads.push(ref);
      return stored.get(voiceKeyFromRef(ref) ?? '') ?? null;
    });
    assert.deepEqual(reads, ['diary-voice://vn-1.m4a', 'diary-voice://vn-gone.m4a']);
    assert.equal(packed.inlined, 1);
    assert.equal(packed.missing, 1);
    assert.equal(packed.entries[0].voiceNote, clip(5));
    assert.equal(packed.entries[1].voiceNote, clip(5));
    assert.equal(packed.entries[2].voiceNote, 'diary-voice://vn-gone.m4a');
    assert.equal(packed.entries[3].voiceNote, null);
  });

  it('turns recording on before it records, and keeps the recording instead of the recorder link', () => {
    const mode = read('../src/services/audioMode.ts');
    assert.match(mode, /record: \{ playsInSilentMode: true, allowsRecording: true/);
    assert.match(mode, /effects: \{ playsInSilentMode: false, allowsRecording: false/);
    const note = read('../src/components/VoiceNote.tsx');
    assert.ok(note.indexOf("claimAudioUse('record')") < note.indexOf('prepareToRecordAsync'), 'the session allows recording before the recorder prepares');
    assert.match(note, /onChange\(await saveVoiceNote\(uri\)\)/);
    assert.doesNotMatch(note, /onChange\(recorder\.uri\)/);
    assert.match(read('../src/components/LibraryPanel.tsx'), /packVoiceNotes\(packed\.snapshot\)/);
  });
});
