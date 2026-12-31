import { create } from 'zustand';

import type { AmbienceStatus } from '../logic/ambiencePlayer';
import { unlockAmbience } from './ambienceEngine';

/** Never persisted or included in backups: launching the diary always starts quietly. */
export const useAmbienceSession = create<{
  requested: boolean;
  bookOpen: boolean;
  status: AmbienceStatus;
  musicRequested: boolean;
  musicStatus: AmbienceStatus;
}>(() => ({ requested: false, bookOpen: false, status: 'off', musicRequested: false, musicStatus: 'off' }));

export function startAmbience(): void {
  unlockAmbience();
  // A failed load is retried by a fresh Play gesture.
  useAmbienceSession.setState({ requested: false });
  useAmbienceSession.setState({ requested: true });
}

export function stopAmbience(): void {
  useAmbienceSession.setState({ requested: false });
}

export function startWritingMusic(): void {
  unlockAmbience();
  stopWritingMusic();
  useAmbienceSession.setState({ musicRequested: true });
}

export function stopWritingMusic(): void {
  useAmbienceSession.setState({ musicRequested: false });
}

export function stopWritingAudio(): void {
  useAmbienceSession.setState({ requested: false, musicRequested: false });
}

export function setAmbienceBookOpen(bookOpen: boolean): void {
  useAmbienceSession.setState(bookOpen ? { bookOpen } : { bookOpen, requested: false, musicRequested: false });
}
