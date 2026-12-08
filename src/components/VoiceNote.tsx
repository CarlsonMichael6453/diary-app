import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder } from 'expo-audio';

import { setAudioUse } from '../services/audioMode';
import { saveVoiceNote } from '../services/voiceStorage';
import { IconButton, MicIcon } from './IconButton';
import { Button } from './ui';

export function VoiceNote({ value, onChange, compact = false }: { value: string | null | undefined; onChange: (next: string | null) => void; compact?: boolean }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const live = useRef(false);

  useEffect(
    () => () => {
      if (!live.current) return;
      live.current = false;
      try {
        void recorder.stop().catch(() => undefined);
      } catch {
        // The recorder may already be released with the screen.
      }
      void setAudioUse('effects');
    },
    [recorder],
  );

  async function start() {
    setError('');
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setError('The microphone is off for this app. Turn it on in Settings to record.');
        return;
      }
      await setAudioUse('record');
      await recorder.prepareToRecordAsync();
      recorder.record();
      live.current = true;
      setRecording(true);
    } catch {
      void setAudioUse('effects');
      setError('Recording did not start. Try again.');
    }
  }

  async function stop() {
    setRecording(false);
    live.current = false;
    setSaving(true);
    try {
      await recorder.stop();
      await setAudioUse('effects');
      const uri = recorder.uri;
      if (!uri) throw new Error('The recorder returned no file.');
      onChange(await saveVoiceNote(uri));
    } catch {
      void setAudioUse('effects');
      setError('The voice note could not be saved. Try recording it again.');
    } finally {
      setSaving(false);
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
