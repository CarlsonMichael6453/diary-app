import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AMBIENCE_SCENES, ambienceScene, ambienceVolume, canPlayAmbience } from '../src/logic/ambience';
import { createAmbiencePlayer, type AmbiencePlayback, type AmbienceStatus } from '../src/logic/ambiencePlayer';
import { createAudioModeCoordinator, stopRecordingWithClaim, type AudioUse } from '../src/logic/audioModeCoordinator';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function playback(name: string, events: string[]): AmbiencePlayback {
  return {
    play() { events.push(`play:${name}`); },
    setVolume(value) { events.push(`volume:${name}:${value}`); },
    dispose() { events.push(`dispose:${name}`); },
  };
}

const rain = { scene: 'rainy-window' as const, volume: 0.35, play: true, requested: true };

describe('writing ambience preferences', () => {
  it('offers the four requested scenes and handles old or malformed backup preferences', () => {
    assert.deepEqual(AMBIENCE_SCENES.map((scene) => scene.name), ['Rainy Window', 'Midnight Library', 'Enchanted Forest', 'Cozy Café']);
    assert.equal(ambienceScene(undefined), 'rainy-window');
    assert.equal(ambienceScene('file:///private/photo'), 'rainy-window');
    assert.equal(ambienceScene('cozy-cafe'), 'cozy-cafe');
    assert.equal(ambienceVolume(undefined), 0.35);
    assert.equal(ambienceVolume(NaN), 0.35);
    assert.equal(ambienceVolume(Infinity), 0.35);
    assert.equal(ambienceVolume(-1), 0);
    assert.equal(ambienceVolume(5), 1);
  });

  it('requires a requested session, master sound, open book, foreground and no voice use', () => {
    const on = { requested: true, soundEnabled: true, bookOpen: true, foreground: true, audioUse: 'effects', volume: 0.35 };
    assert.equal(canPlayAmbience(on), true);
    assert.equal(canPlayAmbience({ ...on, requested: false }), false);
    assert.equal(canPlayAmbience({ ...on, soundEnabled: false }), false);
    assert.equal(canPlayAmbience({ ...on, bookOpen: false }), false);
    assert.equal(canPlayAmbience({ ...on, foreground: false }), false);
    assert.equal(canPlayAmbience({ ...on, audioUse: 'record' }), false);
    assert.equal(canPlayAmbience({ ...on, audioUse: 'voice' }), false);
    assert.equal(canPlayAmbience({ ...on, volume: 0 }), false);
  });
});

describe('one ambience loop at a time', () => {
  it('does not load or play at startup', async () => {
    let loads = 0;
    const statuses: AmbienceStatus[] = [];
    const player = createAmbiencePlayer({ load: async () => { loads++; return playback('rain', []); }, status: (s) => statuses.push(s) });
    await player.update({ ...rain, play: false, requested: false });
    assert.equal(loads, 0);
    assert.deepEqual(statuses, ['off']);
  });

  it('drops a late load when stopped, backgrounded, locked or suspended for voice', async () => {
    for (const requested of [false, true]) {
      const pending = deferred<AmbiencePlayback>();
      const events: string[] = [];
      const player = createAmbiencePlayer({ load: () => pending.promise, status: () => undefined });
      const start = player.update(rain);
      await player.update({ ...rain, requested, play: false });
      pending.resolve(playback('old', events));
      await start;
      assert.deepEqual(events, ['dispose:old']);
    }
  });

  it('a newer scene wins even when the old one loads last', async () => {
    const pending = deferred<AmbiencePlayback>();
    const events: string[] = [];
    const player = createAmbiencePlayer({
      load: (scene) => scene === 'rainy-window' ? pending.promise : Promise.resolve(playback('forest', events)),
      status: () => undefined,
    });
    const old = player.update(rain);
    await player.update({ ...rain, scene: 'enchanted-forest' });
    pending.resolve(playback('rain', events));
    await old;
    assert.deepEqual(events, ['volume:forest:0.35', 'play:forest', 'dispose:rain']);
  });

  it('releases the previous playing loop before a replacement can play', async () => {
    const events: string[] = [];
    const player = createAmbiencePlayer({ load: async (scene) => playback(scene, events), status: () => undefined });
    await player.update(rain);
    await player.update({ ...rain, scene: 'midnight-library' });
    assert.ok(events.indexOf('dispose:rainy-window') < events.indexOf('play:midnight-library'));
    await player.update({ ...rain, play: false, requested: false });
    assert.equal(events.at(-1), 'dispose:midnight-library');
  });

  it('changes volume without restarting and uses the latest level after a pending load', async () => {
    const pending = deferred<AmbiencePlayback>();
    const events: string[] = [];
    let loads = 0;
    const player = createAmbiencePlayer({ load: () => { loads++; return pending.promise; }, status: () => undefined });
    const start = player.update(rain);
    const quieter = player.update({ ...rain, volume: 0.2 });
    pending.resolve(playback('rain', events));
    await Promise.all([start, quieter]);
    await player.update({ ...rain, volume: 0.6 });
    assert.equal(loads, 1);
    assert.deepEqual(events, ['volume:rain:0.2', 'play:rain', 'volume:rain:0.6']);
  });

  it('reports failures and can retry without keeping a failed resource', async () => {
    const statuses: AmbienceStatus[] = [];
    const events: string[] = [];
    let attempt = 0;
    const player = createAmbiencePlayer({
      load: async () => {
        if (!attempt++) throw new Error('unavailable');
        return playback('rain', events);
      },
      status: (s) => statuses.push(s),
    });
    await player.update(rain);
    await player.update(rain);
    assert.deepEqual(statuses, ['loading', 'error', 'loading', 'playing']);
    assert.deepEqual(events, ['volume:rain:0.35', 'play:rain']);
  });

  it('disposes a prepared player if playback itself fails', async () => {
    let disposed = false;
    let status: AmbienceStatus = 'off';
    const player = createAmbiencePlayer({
      load: async () => ({ play() { throw new Error('autoplay blocked'); }, setVolume() {}, dispose() { disposed = true; } }),
      status: (s) => { status = s; },
    });
    await player.update(rain);
    assert.equal(disposed, true);
    assert.equal(status, 'error');
  });

  it('contains volume errors from a released player and allows a fresh retry', async () => {
    const events: string[] = [];
    const statuses: AmbienceStatus[] = [];
    let loads = 0;
    let volumes = 0;
    const player = createAmbiencePlayer({
      load: async () => {
        loads++;
        return {
          play() { events.push('play'); },
          setVolume() { if (++volumes === 2) throw new Error('Native player released'); },
          dispose() { events.push('dispose'); },
        };
      },
      status: (value) => statuses.push(value),
    });
    await player.update(rain);
    await assert.doesNotReject(player.update({ ...rain, volume: 0.2 }));
    assert.equal(statuses.at(-1), 'error');
    assert.deepEqual(events, ['play', 'dispose']);
    await player.update(rain);
    assert.equal(loads, 2);
    assert.equal(statuses.at(-1), 'playing');
  });

  it('cancels a pending load when its owner unmounts', async () => {
    const pending = deferred<AmbiencePlayback>();
    const events: string[] = [];
    const player = createAmbiencePlayer({ load: () => pending.promise, status: () => undefined });
    const start = player.update(rain);
    player.dispose();
    pending.resolve(playback('rain', events));
    await start;
    assert.deepEqual(events, ['dispose:rain']);
  });
});

describe('ambience and voice audio coordination', () => {
  it('suspends before a voice session is configured and waits for effects mode before resuming', async () => {
    const effectReady = deferred<void>();
    const events: string[] = [];
    let effects = 0;
    const audio = createAudioModeCoordinator(async (use) => {
      events.push(`configure:${use}`);
      if (use === 'effects' && effects++ > 0) await effectReady.promise;
    });
    audio.subscribeAudioUse(() => events.push(`notify:${audio.getAudioUse()}`));
    await audio.ensureEffectsMode();
    const voice = audio.setAudioUse('voice');
    assert.equal(audio.getAudioUse(), 'voice');
    assert.equal(events.at(-1), 'notify:voice');
    await voice;
    const restore = audio.setAudioUse('effects');
    await Promise.resolve();
    assert.equal(audio.getAudioUse(), 'voice');
    effectReady.resolve();
    await restore;
    assert.equal(audio.getAudioUse(), 'effects');
    assert.ok(events.indexOf('notify:voice') < events.indexOf('configure:voice'));
  });

  it('sound effects cannot take the session away from a recording', async () => {
    const configured: AudioUse[] = [];
    const audio = createAudioModeCoordinator(async (use) => { configured.push(use); });
    await audio.setAudioUse('record');
    await audio.ensureEffectsMode();
    assert.equal(audio.getAudioUse(), 'record');
    assert.deepEqual(configured, ['record']);
  });

  it('does not announce an older queued effects state over a newer recording request', async () => {
    const ready = deferred<void>();
    const audio = createAudioModeCoordinator((use) => use === 'effects' ? ready.promise : Promise.resolve());
    const effect = audio.setAudioUse('effects');
    const recording = audio.setAudioUse('record');
    ready.resolve();
    await effect;
    assert.equal(audio.getAudioUse(), 'record');
    await recording;
    assert.equal(audio.getAudioUse(), 'record');
  });

  it('retains failed voice and recording ownership so ambience cannot reclaim effects', async () => {
    for (const use of ['voice', 'record'] as const) {
      const configurations: AudioUse[] = [];
      const audio = createAudioModeCoordinator(async (mode) => {
        configurations.push(mode);
        if (mode === use) throw new Error('Audio session unavailable');
      });
      const announcements: (AudioUse | null)[] = [];
      audio.subscribeAudioUse(() => {
        announcements.push(audio.getAudioUse());
        // This is the ambience listener's automatic path when audio becomes free.
        if (audio.getAudioUse() === null || audio.getAudioUse() === 'effects') void audio.ensureEffectsMode();
      });
      await audio.ensureEffectsMode();
      const owner = audio.claimAudioUse(use);
      assert.equal(await owner.ready, false);
      await audio.ensureEffectsMode();
      assert.equal(audio.getAudioUse(), use);
      assert.equal(owner.isCurrent(), false);
      assert.deepEqual(configurations, ['effects', use]);
      assert.deepEqual(announcements, ['effects', use]);
      await owner.release();
      assert.equal(audio.getAudioUse(), 'effects');
      assert.deepEqual(configurations, ['effects', use, 'effects']);
    }
  });

  it('can retry failed effects setup without allowing retries to steal voice ownership', async () => {
    const configurations: AudioUse[] = [];
    const audio = createAudioModeCoordinator(async (use) => {
      configurations.push(use);
      if (configurations.length === 1) throw new Error('Interrupted during startup');
    });
    await audio.ensureEffectsMode();
    assert.equal(audio.getAudioUse(), null);
    await audio.ensureEffectsMode();
    assert.equal(audio.getAudioUse(), 'effects');
    assert.deepEqual(configurations, ['effects', 'effects']);
    const voice = audio.claimAudioUse('voice');
    assert.equal(await voice.ready, true);
    await audio.ensureEffectsMode();
    assert.deepEqual(configurations, ['effects', 'effects', 'voice']);
    await voice.release();
  });

  it('lets an explicit Play retry effects restoration after recording, with no unsafe early resume', async () => {
    let effects = 0;
    const announced: (AudioUse | null)[] = [];
    const audio = createAudioModeCoordinator(async (use) => {
      if (use === 'effects' && ++effects === 2) throw new Error('Audio was interrupted while stopping');
    });
    audio.subscribeAudioUse(() => announced.push(audio.getAudioUse()));
    await audio.ensureEffectsMode();
    const recording = audio.claimAudioUse('record');
    await recording.ready;
    await recording.release();
    assert.equal(audio.getAudioUse(), 'record');
    assert.deepEqual(announced, ['effects', 'record']);
    // The native Play handler calls this even while the ambience gate is paused.
    await audio.ensureEffectsMode();
    assert.equal(audio.getAudioUse(), 'effects');
    assert.equal(effects, 3);
    assert.deepEqual(announced, ['effects', 'record', 'effects']);
  });

  it('old voice completion cannot take the session from a newer recording', async () => {
    const configurations: AudioUse[] = [];
    const audio = createAudioModeCoordinator(async (use) => { configurations.push(use); });
    const voice = audio.claimAudioUse('voice');
    assert.equal(await voice.ready, true);
    const recording = audio.claimAudioUse('record');
    assert.equal(await recording.ready, true);
    await voice.release();
    await audio.setAudioUse('effects');
    assert.equal(audio.getAudioUse(), 'record');
    assert.equal(recording.isCurrent(), true);
    assert.deepEqual(configurations, ['voice', 'record']);
    await recording.release();
    assert.equal(audio.getAudioUse(), 'effects');
  });

  it('duplicate old recording cleanup cannot release a newer voice session', async () => {
    const configurations: AudioUse[] = [];
    const audio = createAudioModeCoordinator(async (use) => { configurations.push(use); });
    const recording = audio.claimAudioUse('record');
    await recording.ready;
    await recording.release();
    const voice = audio.claimAudioUse('voice');
    assert.equal(await voice.ready, true);
    await recording.release();
    assert.equal(audio.getAudioUse(), 'voice');
    assert.equal(voice.isCurrent(), true);
    assert.deepEqual(configurations, ['record', 'effects', 'voice']);
    await voice.release();
  });

  it('retains the session until every same-mode owner releases it', async () => {
    const configurations: AudioUse[] = [];
    const audio = createAudioModeCoordinator(async (use) => { configurations.push(use); });
    const first = audio.claimAudioUse('voice');
    const second = audio.claimAudioUse('voice');
    assert.deepEqual(await Promise.all([first.ready, second.ready]), [true, true]);
    await first.release();
    assert.equal(second.isCurrent(), true);
    assert.equal(audio.getAudioUse(), 'voice');
    assert.deepEqual(configurations, ['voice']);
    await second.release();
    assert.deepEqual(configurations, ['voice', 'effects']);
  });

  it('does not start a new voice player while a recording owns the microphone', async () => {
    const configurations: AudioUse[] = [];
    const audio = createAudioModeCoordinator(async (use) => { configurations.push(use); });
    const recording = audio.claimAudioUse('record');
    assert.equal(await recording.ready, true);
    const voice = audio.claimAudioUse('voice');
    assert.equal(await voice.ready, false);
    assert.equal(voice.isCurrent(), false);
    await voice.release();
    assert.deepEqual(configurations, ['record']);
    assert.equal(recording.isCurrent(), true);
    await recording.release();
  });

  it('keeps a detached recording claim until asynchronous microphone stop finishes', async () => {
    const stopped = deferred<void>();
    const configurations: AudioUse[] = [];
    const audio = createAudioModeCoordinator(async (use) => { configurations.push(use); });
    const recording = audio.claimAudioUse('record');
    await recording.ready;
    // VoiceNote detaches its ref before calling this, so unmount cannot release it early.
    const stop = stopRecordingWithClaim(() => stopped.promise, recording);
    await audio.ensureEffectsMode();
    assert.equal(recording.isCurrent(), true);
    assert.equal(audio.getAudioUse(), 'record');
    assert.deepEqual(configurations, ['record']);
    stopped.resolve();
    await stop;
    assert.equal(recording.isCurrent(), false);
    assert.equal(audio.getAudioUse(), 'effects');
  });
});
