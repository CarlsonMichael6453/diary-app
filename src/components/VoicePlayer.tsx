import { useEffect, useRef } from 'react';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

import { claimAudioUse, type AudioClaim } from '../services/audioMode';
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
  const claim = useRef<AudioClaim | null>(null);
  const starting = useRef(false);
  const mounted = useRef(true);

  const release = (previous = claim.current) => {
    if (claim.current === previous) claim.current = null;
    if (previous) void previous.release();
  };

  useEffect(() => {
    if (!status.playing && !starting.current) release();
  }, [status.playing]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      release();
    };
  }, []);

  async function toggle() {
    if (starting.current) return;
    if (status.playing) {
      try { player.pause(); } catch { /* The native player may already be released. */ }
      finally { release(); }
      return;
    }
    // Explicitly chosen voice notes may play in silent mode, after owning the session.
    starting.current = true;
    const owned = claimAudioUse('voice');
    claim.current = owned;
    let started = false;
    try {
      if (!(await owned.ready) || !mounted.current || claim.current !== owned || !owned.isCurrent()) return;
      if (status.duration > 0 && status.currentTime >= status.duration - 0.05) await player.seekTo(0);
      if (!mounted.current || claim.current !== owned || !owned.isCurrent()) return;
      player.play();
      started = true;
    } catch {
      // Missing/interrupted audio must not break the diary.
    } finally {
      starting.current = false;
      if (!started || !mounted.current || !owned.isCurrent()) release(owned);
    }
  }

  return <VoiceChip playing={status.playing} position={status.currentTime} duration={status.duration} onToggle={() => void toggle()} />;
}
