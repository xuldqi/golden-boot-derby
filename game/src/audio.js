// Synthesised sound, no audio files: every effect is built with the Web Audio API.
// The context is created on the first user gesture; until then every call is a no-op,
// so the headless self-test and screenshots run silent without failing.
export function createAudio() {
  let context = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (context !== null) return context;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      context = new AC();
    } catch {
      context = null;
    }
    return context;
  }

  /** Call from a key or pointer handler: browsers only let sound start after a gesture. */
  function unlock() {
    const ctx = ensure();
    if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function noise() {
    if (noiseBuffer !== null) return noiseBuffer;
    const ctx = ensure();
    if (ctx === null) return null;
    const length = Math.floor(ctx.sampleRate * 1.5);
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return noiseBuffer;
  }

  function tone({ type, from, to, seconds, gain, when = 0 }) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    try {
      const t0 = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t0);
      if (to !== undefined && to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
      amp.gain.setValueAtTime(0, t0);
      amp.gain.linearRampToValueAtTime(gain, t0 + 0.01);
      amp.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
      osc.connect(amp).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + seconds + 0.05);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  function burst({ seconds, gain, frequency, type = 'bandpass', when = 0 }) {
    const ctx = ensure();
    const buffer = noise();
    if (ctx === null || buffer === null || muted) return;
    try {
      const t0 = ctx.currentTime + when;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(gain, t0);
      amp.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
      src.connect(filter).connect(amp).connect(ctx.destination);
      src.start(t0);
      src.stop(t0 + seconds + 0.05);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    unlock,
    /** A struck ball: a low thump. */
    kick() {
      tone({ type: 'sine', from: 130, to: 48, seconds: 0.14, gain: 0.5 });
      burst({ seconds: 0.06, gain: 0.25, frequency: 900 });
    },
    /** A pass: a short click. */
    pass() {
      burst({ seconds: 0.05, gain: 0.2, frequency: 1800, type: 'highpass' });
    },
    /** A ball off a wall: a soft tick. */
    bounce() {
      tone({ type: 'triangle', from: 320, to: 240, seconds: 0.06, gain: 0.15 });
    },
    /** kind 'kickoff' is two peeps, 'fulltime' one long blast. */
    whistle(kind) {
      if (kind === 'kickoff') {
        tone({ type: 'square', from: 2100, seconds: 0.16, gain: 0.12 });
        tone({ type: 'square', from: 2100, seconds: 0.16, gain: 0.12, when: 0.24 });
      } else {
        tone({ type: 'square', from: 2100, seconds: 0.9, gain: 0.12 });
      }
    },
    /** The crowd: filtered noise swelling and fading. */
    cheer() {
      burst({ seconds: 1.4, gain: 0.35, frequency: 1000 });
      burst({ seconds: 1.0, gain: 0.2, frequency: 2400, when: 0.1 });
    },
    /** A goal horn: a low sawtooth swell. */
    horn() {
      tone({ type: 'sawtooth', from: 175, to: 165, seconds: 0.8, gain: 0.18 });
      tone({ type: 'sawtooth', from: 262, to: 248, seconds: 0.8, gain: 0.1 });
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
