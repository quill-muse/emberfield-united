// audio.js — every sound is synthesized with WebAudio: a referee whistle,
// a boot thump, a save glove smack and a looping crowd bed whose gain swells
// with excitement and erupts when a goal goes in. No audio files, no network.

export class SoundEngine {
  constructor() {
    this.context = null;
    this.crowdGain = null;
    this.excitement = 0.15; // 0 calm .. 1 roaring, eased toward a target
    this.excitementTarget = 0.15;
  }

  /** Create the context on a user gesture (browser autoplay rule). */
  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    this.startCrowdBed();
  }

  // A looped buffer of filtered noise stands in for the crowd; its level is
  // driven by `excitement` each frame from the match.
  startCrowdBed() {
    const ctx = this.context;
    const seconds = 2;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04; // brownish noise: softer than white
      data[i] = last * 3.2;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 620;
    filter.Q.value = 0.6;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.0;
    source.connect(filter).connect(this.crowdGain).connect(ctx.destination);
    source.start();
  }

  /** Called every frame; eases the crowd level toward its target. */
  update(dt) {
    if (!this.context || !this.crowdGain) return;
    this.excitement += (this.excitementTarget - this.excitement) * Math.min(1, dt * 1.6);
    this.excitementTarget += (0.15 - this.excitementTarget) * Math.min(1, dt * 0.25);
    const level = 0.015 + this.excitement * 0.11;
    this.crowdGain.gain.setTargetAtTime(level, this.context.currentTime, 0.1);
  }

  /** Raise the crowd's baseline for a while (attack building, shot, goal). */
  swell(amount) {
    this.excitementTarget = Math.min(1, this.excitementTarget + amount);
  }

  tone({ frequency, endFrequency = frequency, duration, type = 'sine', volume = 0.2, when = 0 }) {
    if (!this.context) return;
    const ctx = this.context;
    const start = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  noiseBurst({ duration, volume, frequency = 900 }) {
    if (!this.context) return;
    const ctx = this.context;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  /** Boot on ball: a low thump whose weight follows strike power. */
  kick(power = 0.5) {
    this.tone({ frequency: 120 + power * 40, endFrequency: 42, duration: 0.13, type: 'sine', volume: 0.25 + power * 0.3 });
    this.noiseBurst({ duration: 0.05, volume: 0.08 + power * 0.1, frequency: 700 });
  }

  /** Gloves or a boot block: a short smack. */
  saveSmack() {
    this.noiseBurst({ duration: 0.09, volume: 0.22, frequency: 1400 });
    this.tone({ frequency: 220, endFrequency: 90, duration: 0.08, volume: 0.12 });
  }

  /** Referee whistle: two warbling bursts (or three for full time). */
  whistle(long = false) {
    if (!this.context) return;
    const bursts = long ? [0, 0.22, 0.44] : [0, 0.18];
    const ctx = this.context;
    for (const offset of bursts) {
      const start = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      const warble = ctx.createOscillator();
      const warbleGain = ctx.createGain();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      warble.frequency.value = 32;
      warbleGain.gain.value = 260;
      warble.connect(warbleGain).connect(osc.frequency);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.06, start + 0.02);
      gain.gain.setValueAtTime(0.06, start + 0.13);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.17);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      warble.start(start);
      osc.stop(start + 0.2);
      warble.stop(start + 0.2);
    }
  }

  /** A goal: the crowd erupts and stays loud for the celebration. */
  goalRoar() {
    this.excitement = 1;
    this.excitementTarget = 1;
    this.noiseBurst({ duration: 0.7, volume: 0.16, frequency: 2600 });
  }
}
