import type { AmbienceId } from './ambience';

export type AmbiencePlayback = {
  play(): void;
  setVolume(value: number): void;
  dispose(): void;
};
export type AmbienceStatus = 'off' | 'loading' | 'playing' | 'paused' | 'error';
type Request = { scene: AmbienceId; volume: number; play: boolean; requested: boolean };

/** One looping voice, with cancellation for late loads and scene changes. */
export function createAmbiencePlayer(deps: {
  load: (scene: AmbienceId) => Promise<AmbiencePlayback>;
  status: (status: AmbienceStatus) => void;
}) {
  let generation = 0;
  let active: AmbiencePlayback | null = null;
  let desired: Request | null = null;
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

  function update(next: Request): Promise<void> {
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
    const task = deps.load(next.scene).then((player) => {
      if (ticket !== generation || !desired?.play) {
        player.dispose();
        return;
      }
      active = player;
      try {
        player.setVolume(desired.volume);
        player.play();
        deps.status('playing');
      } catch {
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
