import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder } from 'expo-audio';

import { stopRecordingWithClaim } from '../logic/audioModeCoordinator';
import { claimAudioUse, type AudioClaim } from '../services/audioMode';
import { saveVoiceNote } from '../services/voiceStorage';
import { IconButton, MicIcon } from './IconButton';
import { Button } from './ui';

export function VoiceNote({ value, onChange, compact = false }: { value: string | null | undefined; onChange: (next: string | null) => void; compact?: boolean }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const live = useRef(false);
  const starting = useRef(false);
  const mounted = useRef(true);
  const claim = useRef<AudioClaim | null>(null);
  const releaseRecording = async (previous = claim.current) => {
    if (claim.current === previous) claim.current = null;
    if (previous) await previous.release();
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const wasLive = live.current;
      live.current = false;
      const previous = claim.current;
      claim.current = null;
      // Keep the recording claim until the microphone has actually stopped.
      if (wasLive) {
        void stopRecordingWithClaim(() => recorder.stop(), previous).catch(() => undefined);
      } else { void previous?.release(); }
    };
  }, [recorder]);

  async function start() {
    if (starting.current || live.current || saving) return;
    starting.current = true;
    setError('');
    let owned: AudioClaim | null = null;
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!mounted.current) return;
      if (!permission.granted) {
        setError('The microphone is off for this app. Turn it on in Settings to record.');
        return;
      }
      owned = claimAudioUse('record');
      claim.current = owned;
      if (!(await owned.ready) || !mounted.current || claim.current !== owned) throw new Error('Audio is unavailable.');
      await recorder.prepareToRecordAsync();
      if (!mounted.current || claim.current !== owned || !owned.isCurrent()) {
        await recorder.stop().catch(() => undefined);
        throw new Error('Recording was cancelled.');
      }
      recorder.record();
      live.current = true;
      setRecording(true);
    } catch {
      await releaseRecording(owned);
      if (mounted.current) setError('Recording did not start. Try again.');
    } finally {
      starting.current = false;
    }
  }

  async function stop() {
    // The pending stop owns this claim, even if the component unmounts meanwhile.
    const owned = claim.current;
    claim.current = null;
    setRecording(false);
    live.current = false;
    setSaving(true);
    try {
      await stopRecordingWithClaim(() => recorder.stop(), owned);
      const uri = recorder.uri;
      if (!uri) throw new Error('The recorder returned no file.');
      onChange(await saveVoiceNote(uri));
    } catch {
      if (mounted.current) setError('The voice note could not be saved. Try recording it again.');
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  const label = recording ? 'Stop voice note' : saving ? 'Saving voice note' : value ? 'Replace voice note' : 'Record a voice note';
  const press = recording ? () => void stop() : () => void start();
  if (compact) {
    return (
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <IconButton label={label} onPress={saving ? () => undefined : press}>
          <MicIcon color={recording ? '#8C2F39' : '#3A2A32'} />
        </IconButton>
        {value && !recording ? <IconButton label="Remove voice note" onPress={() => onChange(null)}><Text style={{ fontSize: 16 }}>×</Text></IconButton> : null}
        {error ? <Text>{error}</Text> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Button label={label} onPress={saving ? () => undefined : press} />
      {value && !recording ? <Button label="Remove voice note" tone="ghost" onPress={() => onChange(null)} /> : null}
      {error ? <Text>{error}</Text> : null}
    </View>
  );
}
