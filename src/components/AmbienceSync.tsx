import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { ambienceScene, ambienceVolume, canPlayAmbience } from '../logic/ambience';
import { createAmbiencePlayer } from '../logic/ambiencePlayer';
import { useAmbienceSession, stopAmbience } from '../services/ambience';
import { loadAmbience } from '../services/ambienceEngine';
import { getAudioUse, subscribeAudioUse } from '../services/audioMode';
import { useDiary } from '../store/useDiary';

/** Audio lives above routes, so navigating to a page keeps the chosen atmosphere. */
export function AmbienceSync() {
  useEffect(() => {
    let foreground = AppState.currentState === 'active';
    const visible = () => Platform.OS !== 'web' || typeof document === 'undefined' || document.visibilityState !== 'hidden';
    const player = createAmbiencePlayer({
      load: loadAmbience,
      status: (status) => useAmbienceSession.setState({ status }),
    });
    const sync = () => {
      const session = useAmbienceSession.getState();
      const prefs = useDiary.getState().settings;
      const inForeground = foreground && visible();
      if (session.requested && (!prefs.soundEnabled || !session.bookOpen || !inForeground)) {
        stopAmbience();
        return;
      }
      const volume = ambienceVolume(prefs.ambienceVolume);
      void player.update({
        scene: ambienceScene(prefs.ambienceScene),
        volume,
        requested: session.requested,
        play: canPlayAmbience({
          requested: session.requested, soundEnabled: prefs.soundEnabled, bookOpen: session.bookOpen,
          foreground: inForeground, audioUse: getAudioUse(), volume,
        }),
      });
    };
    const unsubscribeSession = useAmbienceSession.subscribe((state, previous) => {
      if (state.requested !== previous.requested || state.bookOpen !== previous.bookOpen) sync();
    });
    const unsubscribeDiary = useDiary.subscribe((state, previous) => {
      const a = state.settings, b = previous.settings;
      if (a.soundEnabled !== b.soundEnabled || a.ambienceScene !== b.ambienceScene || a.ambienceVolume !== b.ambienceVolume) sync();
    });
    const unsubscribeAudio = subscribeAudioUse(sync);
    const appState = AppState.addEventListener('change', (next) => {
      foreground = next === 'active';
      sync();
    });
    const onVisibility = () => sync();
    const onPageHide = () => stopAmbience();
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', onPageHide);
    }
    sync();
    return () => {
      unsubscribeSession();
      unsubscribeDiary();
      unsubscribeAudio();
      appState.remove();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', onPageHide);
      }
      player.dispose();
      useAmbienceSession.setState({ requested: false, status: 'off' });
    };
  }, []);
  return null;
}
