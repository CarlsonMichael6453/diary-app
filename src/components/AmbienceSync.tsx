import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { ambienceScene, ambienceVolume, canPlayAmbience } from '../logic/ambience';
import { createAmbiencePlayer } from '../logic/ambiencePlayer';
import { musicVolume, writingTrack } from '../logic/writingMusic';
import { useAmbienceSession, stopWritingAudio } from '../services/ambience';
import { loadAmbience, loadWritingMusic } from '../services/ambienceEngine';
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
    const music = createAmbiencePlayer({
      load: loadWritingMusic,
      status: (musicStatus) => useAmbienceSession.setState({ musicStatus }),
    });
    const sync = () => {
      const session = useAmbienceSession.getState();
      const prefs = useDiary.getState().settings;
      const inForeground = foreground && visible();
      if ((session.requested || session.musicRequested) && (!prefs.soundEnabled || !session.bookOpen || !inForeground)) {
        stopWritingAudio();
        return;
      }
      const gates = {
        soundEnabled: prefs.soundEnabled, bookOpen: session.bookOpen,
        foreground: inForeground, audioUse: getAudioUse(),
      };
      const volume = ambienceVolume(prefs.ambienceVolume);
      void player.update({
        scene: ambienceScene(prefs.ambienceScene),
        volume,
        requested: session.requested,
        play: canPlayAmbience({ ...gates, requested: session.requested, volume }),
      });
      const level = musicVolume(prefs.musicVolume);
      void music.update({
        scene: writingTrack(prefs.musicTrack).id,
        volume: level,
        requested: session.musicRequested,
        play: canPlayAmbience({ ...gates, requested: session.musicRequested, volume: level }),
      });
    };
    const unsubscribeSession = useAmbienceSession.subscribe((state, previous) => {
      if (state.requested !== previous.requested || state.musicRequested !== previous.musicRequested ||
          state.bookOpen !== previous.bookOpen) sync();
    });
    const unsubscribeDiary = useDiary.subscribe((state, previous) => {
      const a = state.settings, b = previous.settings;
      if (a.soundEnabled !== b.soundEnabled || a.ambienceScene !== b.ambienceScene || a.ambienceVolume !== b.ambienceVolume ||
          a.musicTrack !== b.musicTrack || a.musicVolume !== b.musicVolume) sync();
    });
    const unsubscribeAudio = subscribeAudioUse(sync);
    const appState = AppState.addEventListener('change', (next) => {
      foreground = next === 'active';
      sync();
    });
    const onVisibility = () => sync();
    const onPageHide = () => stopWritingAudio();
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
      music.dispose();
      useAmbienceSession.setState({ requested: false, status: 'off', musicRequested: false, musicStatus: 'off' });
    };
  }, []);
  return null;
}
