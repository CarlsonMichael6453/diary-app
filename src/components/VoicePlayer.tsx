import { useEffect, useRef } from 'react';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

import { setAudioUse } from '../services/audioMode';
import { useVoiceUri } from '../services/voiceStorage';
import { VoiceChip, VoiceMissing } from './VoiceChip';

export function VoicePlayer({ source }: { source: string }) {
  const uri = useVoiceUri(source);
  if (uri === null) return <VoiceMissing />;
  if (uri === undefined) return <VoiceChip playing={false} position={0} duration={0} onToggle={() => undefined} />;
  return <StoredVoice uri={uri} />;
}

function StoredVoice({ uri }: { uri: string }) {
  const player = useAudioPlayer(uri, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const voiceMode = useRef(false);

  useEffect(() => {
    if (status.playing || !voiceMode.current) return;
    voiceMode.current = false;
    void setAudioUse('effects');
  }, [status.playing]);

  useEffect(
    () => () => {
      if (voiceMode.current) void setAudioUse('effects');
    },
    [],
  );

  async function toggle() {
    if (status.playing) {
      player.pause();
      return;
    }
    // A voice note is something the person chose to hear, so it plays with the silent switch on.
    voiceMode.current = true;
    await setAudioUse('voice');
    if (status.duration > 0 && status.currentTime >= status.duration - 0.05) await player.seekTo(0);
    player.play();
  }

  return <VoiceChip playing={status.playing} position={status.currentTime} duration={status.duration} onToggle={() => void toggle()} />;
}
