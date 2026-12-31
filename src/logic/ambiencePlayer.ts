import type { AmbienceId } from './ambience';

export type AmbiencePlayback = {
  play(): void | Promise<void>;
  setVolume(value: number): void;
  dispose(): void;
};
export type AmbienceStatus = 'off' | 'loading' | 'playing' | 'paused' | 'error';
type Request<Id> = { scene: Id; volume: number; play: boolean; requested: boolean };

/** One looping voice, with cancellation for late loads and scene changes. */
export function createAmbiencePlayer<Id extends string = AmbienceId>(deps: {
  load: (scene: Id) => Promise<AmbiencePlayback>;
  status: (status: AmbienceStatus) => void;
}) {
  let generation = 0;
  let active: AmbiencePlayback | null = null;
  let desired: Request<Id> | null = null;
  let loading: Promise<void> | null = null;

  function dispose() {
    generation += 1;
    loading = null;
    if (active) {
      const previous = active;
      active = null;
      try { previous.dispose(); } catch { /* A released player is already silent. */ }
    }
  }

  function update(next: Request<Id>): Promise<void> {
    const sameScene = desired?.scene === next.scene;
    desired = next;
    if (!next.play) {
      dispose();
      deps.status(next.requested ? 'paused' : 'off');
      return Promise.resolve();
    }
    if (sameScene && active) {
      try {
        active.setVolume(next.volume);
      } catch {
        dispose();
        deps.status('error');
      }
      return Promise.resolve();
    }
    if (sameScene && loading) return loading;

    // Stop before preparing the next scene; at most one loop can be audible.
    dispose();
    const ticket = generation;
    deps.status('loading');
    const task = deps.load(next.scene).then(async (player) => {
      if (ticket !== generation || !desired?.play) {
        player.dispose();
        return;
      }
      active = player;
      try {
        player.setVolume(desired.volume);
        const starting = player.play();
        if (starting) await starting;
        if (ticket === generation) deps.status('playing');
      } catch {
        // A cancelled HTMLMediaElement.play() may reject after a new song starts.
        if (ticket !== generation) return;
        dispose();
        deps.status('error');
      }
    }).catch(() => {
      if (ticket === generation) deps.status('error');
    }).finally(() => {
      if (ticket === generation) loading = null;
    });
    loading = task;
    return task;
  }

  return { update, dispose };
}
