// Synthesised sound only: every effect is an oscillator or filtered noise through the Web
// Audio API, so the game ships no audio files and makes no network request. The engine hum
// follows the throttle; everything else is a short one-shot. Audio starts on the first user
// gesture (browsers require it) and M mutes it.

export function createAudio() {
  let context = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 42;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(frequency, seconds, type, volume, slideTo) {
    if (!ensure() || !context || !master) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function noise(seconds, volume, frequency) {
    if (!ensure() || !context || !master) return;
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  return {
    /** Call from any user gesture so the context is allowed to start. */
    unlock() {
      if (ensure() && context && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** Throttle 0..1: the engine hum follows it. */
    engine(throttle) {
      if (!context || !engineGain || !engineOsc) return;
      const target = muted ? 0 : throttle * 0.09;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(42 + throttle * 46, context.currentTime, 0.1);
    },
    scanTick() {
      tone(880, 0.12, 'sine', 0.16, 1320);
    },
    scanDone() {
      tone(660, 0.12, 'sine', 0.2);
      setTimeout(() => tone(990, 0.2, 'sine', 0.2), 110);
    },
    harvest() {
      tone(1240, 0.07, 'triangle', 0.12, 1560);
    },
    thud() {
      noise(0.18, 0.3, 220);
      tone(90, 0.18, 'sine', 0.3, 45);
    },
    alarm() {
      tone(520, 0.22, 'square', 0.1, 780);
      setTimeout(() => tone(520, 0.22, 'square', 0.1, 780), 260);
    },
    dock() {
      tone(392, 0.14, 'sine', 0.18);
      setTimeout(() => tone(523, 0.14, 'sine', 0.18), 130);
      setTimeout(() => tone(659, 0.22, 'sine', 0.18), 260);
    },
    fanfare() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((note, i) => setTimeout(() => tone(note, 0.3, 'triangle', 0.2), i * 150));
    },
    toggleMute() {
      muted = !muted;
      if (master && context) master.gain.setTargetAtTime(muted ? 0 : 0.5, context.currentTime, 0.05);
      return muted;
    },
  };
}
