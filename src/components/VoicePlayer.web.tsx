import { useEffect, useRef, useState } from 'react';

import { useVoiceUri } from '../services/voiceStorage';
import { VoiceChip, VoiceMissing } from './VoiceChip';

export function VoicePlayer({ source }: { source: string }) {
  const uri = useVoiceUri(source);
  if (uri === null) return <VoiceMissing />;
  if (uri === undefined) return <VoiceChip playing={false} position={0} duration={0} onToggle={() => undefined} />;
  return <StoredVoice uri={uri} />;
}

function StoredVoice({ uri }: { uri: string }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = new Audio(uri);
    audio.current = element;
    setFailed(false);
    const onTime = () => setPosition(element.currentTime || 0);
    const onMeta = () => setDuration(Number.isFinite(element.duration) ? element.duration : 0);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnd = () => {
      setPlaying(false);
      setPosition(0);
    };
    const onError = () => {
      setPlaying(false);
      setFailed(true);
    };
    element.addEventListener('timeupdate', onTime);
    element.addEventListener('loadedmetadata', onMeta);
    element.addEventListener('durationchange', onMeta);
    element.addEventListener('play', onPlay);
    element.addEventListener('pause', onPause);
    element.addEventListener('ended', onEnd);
    element.addEventListener('error', onError);
    return () => {
      element.pause();
      element.removeEventListener('timeupdate', onTime);
      element.removeEventListener('loadedmetadata', onMeta);
      element.removeEventListener('durationchange', onMeta);
      element.removeEventListener('play', onPlay);
      element.removeEventListener('pause', onPause);
      element.removeEventListener('ended', onEnd);
      element.removeEventListener('error', onError);
      audio.current = null;
    };
  }, [uri]);

  function toggle() {
    const element = audio.current;
    if (!element) return;
    if (!element.paused) {
      element.pause();
      return;
    }
    if (element.duration && element.currentTime >= element.duration - 0.05) element.currentTime = 0;
    void element.play().catch(() => setFailed(true));
  }

  if (failed) return <VoiceMissing />;
  return <VoiceChip playing={playing} position={position} duration={duration} onToggle={toggle} />;
}
