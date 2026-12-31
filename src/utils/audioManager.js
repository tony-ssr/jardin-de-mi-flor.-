import { ASSETS } from '../config.js';

/* global __HAS_CUSTOM_AUDIO__ */

// Romantic major-7th ambient chord progression (Hz)
const CHORD_PROGRESSION = [
  // Fmaj7
  [174.61, 220.0, 261.63, 329.63, 349.23],
  // Cmaj7/E
  [164.81, 196.0, 246.94, 293.66, 392.0],
  // Dm9
  [146.83, 220.0, 261.63, 329.63, 349.23],
  // Bbmaj7
  [116.54, 174.61, 220.0, 293.66, 349.23]
];

const SPARKLE_NOTES = [523.25, 659.25, 698.46, 783.99, 880.0, 1046.5];

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.reverbNode = null;
    this.customAudio = null;
    this.customSource = null;
    this.mode = 'none'; // 'custom' | 'synth' | 'none'
    this.muted = false;
    this.started = false;
    this.chordIndex = 0;
    this.chordTimer = null;
    this.sparkleTimer = null;
    this.activeOscillators = new Set();
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
      this.reverbNode = this._createReverb(2.8, 2.2);
      const reverbGain = this.ctx.createGain();
      reverbGain.gain.value = 0.42;
      this.reverbNode.connect(reverbGain);
      reverbGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _createReverb(duration, decay) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const impulse = this.ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.55;
      }
    }
    const convolver = this.ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  _fadeMasterTo(value, seconds = 1.1) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);
    this.masterGain.gain.exponentialRampToValueAtTime(Math.max(value, 0.0001), now + seconds);
  }

  _playChord(freqs) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const duration = 5.4;

    freqs.forEach((freq, i) => {
      // Paired slightly detuned warm oscillators
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const noteGain = this.ctx.createGain();

      oscA.type = i === 0 ? 'sine' : 'triangle';
      oscB.type = 'sine';
      oscA.frequency.value = freq;
      oscB.frequency.value = freq * 1.003;

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.linearRampToValueAtTime(980, now + 1.8);
      filter.frequency.linearRampToValueAtTime(380, now + duration);
      filter.Q.value = 0.7;

      const peak = (i === 0 ? 0.095 : 0.042) * (1 - i * 0.08);
      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.linearRampToValueAtTime(peak, now + 1.5);
      noteGain.gain.setValueAtTime(peak * 0.85, now + 3.2);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(noteGain);
      noteGain.connect(this.masterGain);
      noteGain.connect(this.reverbNode);

      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + duration + 0.1);
      oscB.stop(now + duration + 0.1);

      this.activeOscillators.add(oscA);
      this.activeOscillators.add(oscB);
      oscA.onended = () => {
        this.activeOscillators.delete(oscA);
        this.activeOscillators.delete(oscB);
      };
    });
  }

  _playSparkleNote() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const freq = SPARKLE_NOTES[Math.floor(Math.random() * SPARKLE_NOTES.length)];
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.022, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
    osc.connect(gain);
    gain.connect(this.reverbNode);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 2.5);
  }

  _startSynth() {
    this._stopSynthTimers();
    this.mode = 'synth';
    this.chordIndex = 0;
    this._playChord(CHORD_PROGRESSION[this.chordIndex]);
    this.chordTimer = window.setInterval(() => {
      this.chordIndex = (this.chordIndex + 1) % CHORD_PROGRESSION.length;
      this._playChord(CHORD_PROGRESSION[this.chordIndex]);
    }, 4000);
    this.sparkleTimer = window.setInterval(() => {
      if (Math.random() < 0.72) this._playSparkleNote();
    }, 1750);
  }

  _stopSynthTimers() {
    if (this.chordTimer !== null) {
      window.clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    if (this.sparkleTimer !== null) {
      window.clearInterval(this.sparkleTimer);
      this.sparkleTimer = null;
    }
  }

  _tryStartCustomAudio() {
    // Only attempt to load musica.mp3 if it was present at build time,
    // guaranteeing zero 404 requests in production consoles.
    const hasCustom =
      typeof __HAS_CUSTOM_AUDIO__ !== 'undefined' && Boolean(__HAS_CUSTOM_AUDIO__);
    if (!hasCustom) {
      this._startSynth();
      return;
    }

    try {
      if (!this.customAudio) {
        this.customAudio = new Audio(ASSETS.customAudio);
        this.customAudio.loop = true;
        this.customAudio.preload = 'auto';
        this.customAudio.crossOrigin = 'anonymous';
        this.customSource = this.ctx.createMediaElementSource(this.customAudio);
        this.customSource.connect(this.masterGain);
      }
      this.customAudio.currentTime = 0;
      const playPromise = this.customAudio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            this.mode = 'custom';
          })
          .catch(() => {
            this._startSynth();
          });
      } else {
        this.mode = 'custom';
      }
    } catch {
      this._startSynth();
    }
  }

  start() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.started = true;
    this._fadeMasterTo(this.muted ? 0.0001 : 0.72, 1.4);
    this._tryStartCustomAudio();
  }

  restart() {
    if (!this.started) {
      this.start();
      return;
    }
    this._ensureContext();
    if (this.mode === 'custom' && this.customAudio) {
      this.customAudio.currentTime = 0;
      this.customAudio.play().catch(() => {});
    } else {
      this._startSynth();
    }
    if (!this.muted) this._fadeMasterTo(0.72, 0.9);
  }

  triggerEyeOpenChime() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [698.46, 880.0, 1046.5, 1396.91];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.036 - idx * 0.006, t0 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.8);
      osc.connect(gain);
      gain.connect(this.reverbNode);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 2.9);
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      this._fadeMasterTo(this.muted ? 0.0001 : 0.72, 0.35);
    }
    return this.muted;
  }

  isMuted() {
    return this.muted;
  }

  dispose() {
    this._stopSynthTimers();
    this.activeOscillators.forEach((osc) => {
      try {
        osc.stop();
      } catch {
        // already stopped
      }
    });
    this.activeOscillators.clear();
    if (this.customAudio) {
      this.customAudio.pause();
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
    }
  }
}
