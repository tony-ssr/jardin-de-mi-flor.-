/**
 * @fileoverview Gestor de audio sincronizado con la coreografía de Jardín de mi Flor.
 *
 * Estrategia de producción:
 *  - Pre-carga `./assets/musica.mp3` en segundo plano (cuando existe en build)
 *    usando `fetch()` + `AudioContext.decodeAudioData()` para evitar problemas
 *    de volumen/CORS en iOS Safari y Android Chrome, además de permitir reinicios
 *    instantáneos y un loop estéreo sin cortes.
 *  - Si el archivo no existe en tiempo de compilación (`__HAS_CUSTOM_AUDIO__`),
 *    no lanza ninguna petición HTTP (cero errores 404 en consola) y activa un
 *    sintetizador romántico ambiental con Web Audio API.
 *  - Incluye capas expresivas interactivas: `triggerEyeOpenChime()` (destello
 *    celesta a los 25.4s) y `triggerLetterChord()` (acorde cálido de arpa al
 *    abrir la carta de amor).
 */

import { ASSETS } from '../config.js';

/* global __HAS_CUSTOM_AUDIO__ */

/** Progresión romántica de respaldo en Fa mayor / Re menor (Hz). */
const CHORD_PROGRESSION = [
  [174.61, 220.0, 261.63, 329.63, 349.23], // Fmaj7
  [164.81, 196.0, 246.94, 293.66, 392.0],  // Cmaj7/E
  [146.83, 220.0, 261.63, 329.63, 349.23], // Dm9
  [116.54, 174.61, 220.0, 293.66, 349.23]  // Bbmaj7
];

const SPARKLE_NOTES = [523.25, 659.25, 698.46, 783.99, 880.0, 1046.5];

export class AudioManager {
  constructor() {
    /** @type {AudioContext|null} */
    this.ctx = null;
    /** @type {GainNode|null} */
    this.masterGain = null;
    /** @type {ConvolverNode|null} */
    this.reverbNode = null;
    /** @type {ArrayBuffer|null} */
    this.rawAudioData = null;
    /** @type {AudioBuffer|null} */
    this.decodedBuffer = null;
    /** @type {AudioBufferSourceNode|null} */
    this.bufferSource = null;
    /** @type {Promise<void>|null} */
    this.prefetchPromise = null;

    /** @type {'custom' | 'synth' | 'none'} */
    this.mode = 'none';
    this.muted = false;
    this.started = false;
    this.chordIndex = 0;
    this.chordTimer = null;
    this.sparkleTimer = null;
    this.activeOscillators = new Set();

    // Inicia descarga silenciosa en paralelo mientras se muestrea el retrato
    this.preload();
  }

  /**
   * Indica si el soundtrack MP3 existía al compilar el proyecto.
   * @returns {boolean}
   */
  _hasCustomAudio() {
    return typeof __HAS_CUSTOM_AUDIO__ !== 'undefined' && Boolean(__HAS_CUSTOM_AUDIO__);
  }

  /**
   * Descarga los bytes de `./assets/musica.mp3` sin crear todavía el AudioContext
   * (respetando las políticas de autoplay de WebKit y Chromium móvil).
   */
  preload() {
    if (!this._hasCustomAudio() || this.prefetchPromise) return;
    this.prefetchPromise = fetch(ASSETS.customAudio)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => {
        if (buf) this.rawAudioData = buf;
      })
      .catch(() => {
        // Degradación elegante hacia el sintetizador Web Audio
        this.rawAudioData = null;
      });
  }

  /**
   * Inicializa o reanuda el contexto Web Audio tras un gesto explícito del usuario.
   * @returns {AudioContext|null}
   */
  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);

      this.reverbNode = this._createReverb(2.9, 2.2);
      const reverbGain = this.ctx.createGain();
      reverbGain.gain.value = 0.36;
      this.reverbNode.connect(reverbGain);
      reverbGain.connect(this.masterGain);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Genera una respuesta al impulso estéreo suave para los destellos interactivos.
   * @param {number} duration Duración en segundos.
   * @param {number} decay Exponente de decaimiento.
   * @returns {ConvolverNode}
   */
  _createReverb(duration, decay) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const impulse = this.ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.5;
      }
    }
    const convolver = this.ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  /**
   * Transición exponencial suave del volumen maestro sin clics.
   * @param {number} value Nivel objetivo (0..1).
   * @param {number} seconds Duración de rampa.
   */
  _fadeMasterTo(value, seconds = 1.0) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const safeVal = Math.max(value, 0.0001);
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);
    this.masterGain.gain.exponentialRampToValueAtTime(safeVal, now + seconds);
  }

  /** Detiene la reproducción actual de buffer si existe. */
  _stopBufferSource() {
    if (this.bufferSource) {
      try {
        this.bufferSource.stop();
        this.bufferSource.disconnect();
      } catch {
        // El nodo ya había finalizado
      }
      this.bufferSource = null;
    }
  }

  /**
   * Inicia la reproducción sincronizada del `AudioBuffer` decodificado en bucle.
   * @returns {boolean} True si arrancó correctamente.
   */
  _playDecodedBuffer() {
    if (!this.ctx || !this.decodedBuffer) return false;
    this._stopSynthTimers();
    this._stopBufferSource();

    const source = this.ctx.createBufferSource();
    source.buffer = this.decodedBuffer;
    source.loop = true;
    source.connect(this.masterGain);
    source.start(0);

    this.bufferSource = source;
    this.mode = 'custom';
    return true;
  }

  /** Decodifica el MP3 pre-descargado y arranca reproducción (o synth de respaldo). */
  async _startCustomOrFallback() {
    if (!this._hasCustomAudio()) {
      this._startSynth();
      return;
    }

    if (this.decodedBuffer) {
      this._playDecodedBuffer();
      return;
    }

    try {
      if (this.prefetchPromise) await this.prefetchPromise;
      if (!this.rawAudioData) {
        this._startSynth();
        return;
      }
      // `slice(0)` evita que decodeAudioData consuma el ArrayBuffer original
      this.decodedBuffer = await this.ctx.decodeAudioData(this.rawAudioData.slice(0));
      if (!this.started) return;
      this._playDecodedBuffer();
    } catch {
      this._startSynth();
    }
  }

  /** Reproduce un acorde cálido en el sintetizador de respaldo. */
  _playChord(freqs) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const duration = 5.4;

    freqs.forEach((freq, i) => {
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

  /** Destello agudo suave de acompañamiento en modo sintetizador. */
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
    this._stopBufferSource();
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

  /** Arranca el audio tras el clic inicial del usuario. */
  start() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.started = true;
    this._fadeMasterTo(this.muted ? 0.0001 : 0.78, 1.15);
    this._startCustomOrFallback();
  }

  /** Reinicia la música exactamente desde el segundo 0 en sincronía con Repetir. */
  restart() {
    if (!this.started) {
      this.start();
      return;
    }
    this._ensureContext();
    if (this.decodedBuffer) {
      this._playDecodedBuffer();
    } else {
      this._startCustomOrFallback();
    }
    if (!this.muted) this._fadeMasterTo(0.78, 0.75);
  }

  /** Capa cristalina sutil cuando María Alejandra abre los ojos (25.4s). */
  triggerEyeOpenChime() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [698.46, 880.0, 1046.5, 1396.91];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.085;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.028 - idx * 0.004, t0 + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.6);
      osc.connect(gain);
      gain.connect(this.reverbNode);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 2.7);
    });
  }

  /** Acorde íntimo de arpa al abrir la carta de amor. */
  triggerLetterChord() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [349.23, 440.0, 523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.07;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.022, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.4);
      osc.connect(gain);
      gain.connect(this.reverbNode);
      osc.start(t0);
      osc.stop(t0 + 2.5);
    });
  }

  /** Susurro suave descendente de arpa al cerrar y despedir al colibrí. */
  triggerLetterCloseChime() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [659.25, 523.25, 440.0];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 1 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.016 - idx * 0.003, t0 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55);
      osc.connect(gain);
      gain.connect(this.reverbNode);
      osc.start(t0);
      osc.stop(t0 + 1.65);
    });
  }

  /** Alterna silencio con rampa suave. */
  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      this._fadeMasterTo(this.muted ? 0.0001 : 0.78, 0.35);
    }
    return this.muted;
  }

  isMuted() {
    return this.muted;
  }

  /** Libera nodos de audio, temporizadores y contexto Web Audio. */
  dispose() {
    this._stopSynthTimers();
    this._stopBufferSource();
    this.activeOscillators.forEach((osc) => {
      try {
        osc.stop();
      } catch {
        // Oscilador ya finalizado
      }
    });
    this.activeOscillators.clear();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
    }
  }
}
