import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { claimAudioUse, type AudioClaim } from '../services/audioMode';
import { IconButton, MicIcon } from './IconButton';
import { Button } from './ui';

export function VoiceNote({ value, onChange, compact = false }: { value: string | null | undefined; onChange: (next: string | null) => void; compact?: boolean }) {
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mounted = useRef(true);
  const claim = useRef<AudioClaim | null>(null);
  const starting = useRef(false);
  const stopping = useRef(false);
  const releaseRecording = (previous = claim.current, stream = streamRef.current) => {
    stream?.getTracks().forEach((track) => track.stop());
    if (streamRef.current === stream) streamRef.current = null;
    if (claim.current === previous) claim.current = null;
    if (previous) void previous.release();
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const media = recorder.current;
      if (media) {
        media.onstop = null;
        if (media.state !== 'inactive') media.stop();
      }
      releaseRecording();
    };
  }, []);

  async function start() {
    if (starting.current || stopping.current || recording) return;
    starting.current = true;
    const owned = claimAudioUse('record');
    claim.current = owned;
    let stream: MediaStream | null = null;
    try {
      if (!(await owned.ready)) throw new Error('Audio is unavailable.');
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      if (!mounted.current || claim.current !== owned || !owned.isCurrent()) {
        releaseRecording(owned, stream);
        return;
      }
      const media = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      media.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      media.onstop = () => {
        releaseRecording(owned, stream);
        if (recorder.current === media) recorder.current = null;
        const blob = new Blob(chunks, { type: media.mimeType || 'audio/webm' });
        const reader = new FileReader();
        const finish = () => {
          stopping.current = false;
          if (mounted.current) { setSaving(false); setRecording(false); }
        };
        reader.onload = () => {
          if (mounted.current) onChange(typeof reader.result === 'string' ? reader.result : null);
          finish();
        };
        reader.onerror = () => {
          if (mounted.current) setError('The voice note could not be saved. Try recording it again.');
          finish();
        };
        reader.onabort = finish;
        reader.readAsDataURL(blob);
      };
      recorder.current = media;
      media.start();
      setRecording(true);
      setError('');
    } catch {
      releaseRecording(owned, stream);
      if (mounted.current) setError('The microphone was not available.');
    } finally {
      starting.current = false;
    }
  }

  function stop() {
    if (stopping.current) return;
    stopping.current = true;
    setSaving(true);
    try {
      recorder.current?.stop();
      setRecording(false);
    } catch {
      releaseRecording();
      stopping.current = false;
      setSaving(false);
      setRecording(false);
      setError('The voice note could not be saved. Try recording it again.');
    }
  }

  const label = recording ? 'Stop voice note' : saving ? 'Saving voice note' : value ? 'Replace voice note' : 'Record a voice note';
  const press = saving ? () => undefined : recording ? stop : start;
  if (compact) {
    return (
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <IconButton label={label} onPress={press}>
          <MicIcon color={recording ? '#8C2F39' : '#3A2A32'} />
        </IconButton>
        {value ? <IconButton label="Remove voice note" onPress={() => onChange(null)}><Text style={{ fontSize: 16 }}>×</Text></IconButton> : null}
        {error ? <Text>{error}</Text> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Button label={label} onPress={press} />
      {value ? <Button label="Remove voice note" tone="ghost" onPress={() => onChange(null)} /> : null}
      {error ? <Text>{error}</Text> : null}
    </View>
  );
}
