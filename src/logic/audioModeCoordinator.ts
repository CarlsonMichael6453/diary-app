export type AudioUse = 'effects' | 'voice' | 'record';
export type AudioClaim = { ready: Promise<boolean>; isCurrent(): boolean; release(): Promise<void> };

/** Keep microphone ownership through asynchronous stop, including an unmount. */
export async function stopRecordingWithClaim(stop: () => Promise<void>, claim: AudioClaim | null) {
  try { await stop(); } finally { await claim?.release(); }
}

/** Serializes native sessions; each voice component releases only its own claim. */
export function createAudioModeCoordinator(configure: (use: AudioUse) => Promise<void>) {
  let requested: AudioUse | null = null;
  let configured: AudioUse | null = null;
  let announced: AudioUse | null = null;
  let failed = false;
  let revision = 0;
  let queue: Promise<void> = Promise.resolve();
  const claims = new Map<symbol, 'voice' | 'record'>();
  const listeners = new Set<() => void>();
  const announce = (use: AudioUse) => {
    if (announced === use) return;
    announced = use;
    for (const listener of listeners) listener();
  };
  const claimedMode = (): 'voice' | 'record' | null =>
    [...claims.values()].includes('record') ? 'record' : claims.size ? 'voice' : null;

  function setAudioUse(use: AudioUse): Promise<void> {
    // A stale effects cleanup must never release another component's recording/voice claim.
    use = claimedMode() ?? use;
    if (requested === use && !failed) return queue;
    requested = use;
    failed = false;
    const ticket = ++revision;
    // Stop ambience before the microphone or silent-mode voice session starts.
    if (use !== 'effects') announce(use);
    queue = queue.then(() => configure(use)).then(() => {
      configured = use;
      if (ticket === revision) announce(use);
    }, () => {
      if (ticket === revision) {
        failed = true;
        // Keep the request and the busy announcement. An implicit effects request
        // cannot reclaim the session after a failed voice/record configuration.
      }
    });
    return queue;
  }

  function claimAudioUse(use: 'voice' | 'record'): AudioClaim {
    const token = Symbol(use);
    claims.set(token, use);
    const ready = setAudioUse(use);
    const isCurrent = () => claims.has(token) && claimedMode() === use && requested === use && !failed;
    return {
      ready: ready.then(() => isCurrent() && configured === use),
      isCurrent,
      release() {
        if (!claims.delete(token)) return queue;
        return setAudioUse(claimedMode() ?? 'effects');
      },
    };
  }

  return {
    setAudioUse,
    claimAudioUse,
    // Only an explicit owner release may switch a voice/record request to effects.
    ensureEffectsMode: () => !requested || (requested === 'effects' && failed) ? setAudioUse('effects') : queue,
    getAudioUse: () => announced,
    subscribeAudioUse: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
