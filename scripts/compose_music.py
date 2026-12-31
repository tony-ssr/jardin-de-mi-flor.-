#!/usr/bin/env python3
"""Compositor algorítmico de música romántica para Jardín de mi Flor.

Genera `public/assets/musica.mp3` (44.1 kHz, estéreo, 128 kbps, ~68 segundos en
bucle sin cortes) sincronizado con los tiempos cinematográficos de la página:

  •  0.0s –  4.2s  Despertar del Corazón  (armónicos de arpa + celesta + piano suave)
  •  4.2s –  8.2s  Sendero de los Lirios  (melodía íntima de piano felt + arpa)
  •  8.2s – 12.2s  Valle de los Tulipanes (entra violonchelo cálido en contramelodía)
  • 12.2s – 16.2s  Santuario de las Rosas (florece ensamble de cuerdas legato)
  • 16.2s – 18.6s  Luna y Mariposas       (crescendo etéreo de cuerdas y armónicos)
  • 18.5s – 23.0s  Vórtice de Pétalos     (glissando ascendente de arpa y celesta)
  • 23.0s – 28.5s  Retrato de Mi Florcita (clímax tierno y cadencia luminosa a 25.4s)
  • 28.5s – 68.0s  Nocturno para Leer     (loop sereno con crossfade en cruce por cero)

Tonalidad: Fa mayor / Re menor (cálida, luminosa y profundamente romántica).
Tempo aproximado: 72 BPM (pulso expresivo con rubato sutil).
"""

from __future__ import annotations

import math
from pathlib import Path

import lameenc
import numpy as np
from scipy.signal import butter, sosfilt

REPO_ROOT = Path(__file__).resolve().parent.parent
OUTPUT_MP3 = REPO_ROOT / "public" / "assets" / "musica.mp3"

SAMPLE_RATE = 44100
TOTAL_DURATION = 68.0  # segundos (28.5s de coreografía + 39.5s de nocturno)
LOOP_FADE = 3.2        # crossfade suave para bucle infinito sin saltos
N_SAMPLES = int(SAMPLE_RATE * TOTAL_DURATION)

# ---------------------------------------------------------------------------
# Utilidades de teoría musical (Afinación estándar A4 = 440 Hz)
# ---------------------------------------------------------------------------
NOTE_OFFSETS = {
    "C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4,
    "F": 5, "F#": 6, "Gb": 6, "G": 7, "G#": 8, "Ab": 8, "A": 9,
    "A#": 10, "Bb": 10, "B": 11,
}


def note_freq(name: str) -> float:
    """Convierte notación científica (p. ej. 'F4', 'Bb3') a frecuencia en Hz."""
    if len(name) >= 3 and name[1] in ("#", "b"):
        pitch, octave = name[:2], int(name[2:])
    else:
        pitch, octave = name[0], int(name[1:])
    midi = (octave + 1) * 12 + NOTE_OFFSETS[pitch]
    return 440.0 * (2.0 ** ((midi - 69) / 12.0))


def add_stereo(buf_l: np.ndarray, buf_r: np.ndarray, mono: np.ndarray, start_s: float, pan: float = 0.0) -> None:
    """Mezcla una señal mono dentro del búfer estéreo con panorámica equal-power."""
    idx0 = int(round(start_s * SAMPLE_RATE))
    if idx0 >= N_SAMPLES or len(mono) == 0:
        return
    idx1 = min(N_SAMPLES, idx0 + len(mono))
    if idx1 <= idx0:
        return
    angle = (np.clip(pan, -1.0, 1.0) + 1.0) * (math.pi * 0.25)
    gl = math.cos(angle)
    gr = math.sin(angle)
    seg = mono[: idx1 - idx0]
    buf_l[idx0:idx1] += seg * gl
    buf_r[idx0:idx1] += seg * gr


def lowpass(signal: np.ndarray, cutoff_hz: float, order: int = 2) -> np.ndarray:
    """Filtro paso-bajos Butterworth estable para suavizar armónicos."""
    nyq = SAMPLE_RATE * 0.5
    wn = float(np.clip(cutoff_hz / nyq, 0.002, 0.96))
    sos = butter(order, wn, btype="low", output="sos")
    return sosfilt(sos, signal)


# ---------------------------------------------------------------------------
# Instrumentos virtuales (síntesis física y aditiva expresiva)
# ---------------------------------------------------------------------------
def synth_felt_piano(freq: float, duration: float, velocity: float = 0.65) -> np.ndarray:
    """Piano felt íntimo con inarmonicidad de cuerda, martillo suave y pedal."""
    n = int(SAMPLE_RATE * (duration + 1.6))
    t = np.arange(n, dtype=np.float32) / SAMPLE_RATE
    # Leve inarmonicidad física de cuerda de piano
    inharm = 0.00018 * (freq / 261.63) ** 1.2
    decay_base = max(0.8, 3.2 - 0.0022 * freq)

    wave = np.zeros(n, dtype=np.float32)
    harmonics = [
        (1, 1.00, 1.00),
        (2, 0.34, 1.35),
        (3, 0.14, 1.85),
        (4, 0.06, 2.55),
        (5, 0.025, 3.3),
    ]
    for k, amp, dmul in harmonics:
        fk = freq * k * math.sqrt(1.0 + inharm * k * k)
        if fk >= SAMPLE_RATE * 0.44:
            continue
        env_k = np.exp(-t / (decay_base / dmul))
        # Leve batimiento de doble cuerda desafinada (±0.7 cents)
        wave += amp * env_k * (
            0.55 * np.sin(2.0 * math.pi * fk * t)
            + 0.45 * np.sin(2.0 * math.pi * (fk * 1.0009) * t)
        )

    # Ataque de martillo de fieltro (sin clic metálico)
    attack_s = 0.014 + 0.012 * (1.0 - velocity)
    attack = np.clip(t / attack_s, 0.0, 1.0) ** 1.6
    release = np.exp(-np.maximum(0.0, t - duration) / 0.95)
    sig = wave * attack * release * (0.145 * velocity)

    # Filtro dependiente de velocidad (piano felt cálido)
    cutoff = 620.0 + 1850.0 * velocity + freq * 0.85
    return lowpass(sig, cutoff, order=2).astype(np.float32)


def synth_harp_pluck(freq: float, duration: float = 3.2, velocity: float = 0.55) -> np.ndarray:
    """Arpa de concierto sintetizada con Karplus-Strong suavizado."""
    n = int(SAMPLE_RATE * duration)
    period = max(2, int(round(SAMPLE_RATE / max(freq, 40.0))))
    rng = np.random.default_rng(int(freq * 100) % 99991)
    # Excitación cálida (ruido filtrado)
    seed_noise = rng.uniform(-1.0, 1.0, size=period).astype(np.float32)
    seed_noise = lowpass(seed_noise, min(4200.0, max(900.0, freq * 4.2)), order=2)

    # Vectorizado mediante decaimiento por bloques de periodo (rápido y limpio)
    blocks = math.ceil(n / period)
    out = np.zeros(blocks * period, dtype=np.float32)
    cur = seed_noise.copy()
    damp = 0.9965 if freq < 450.0 else 0.9950
    for b in range(blocks):
        out[b * period : (b + 1) * period] = cur
        # Promedio cíclico de 2 puntos (amortiguación de agudos tipo cuerda)
        nxt = 0.5 * (cur + np.roll(cur, 1)) * damp
        cur = nxt

    out = out[:n]
    t = np.arange(n, dtype=np.float32) / SAMPLE_RATE
    # Mezcla sutil con fundamental pura para plenitud de caja de resonancia
    body = np.sin(2.0 * math.pi * freq * t) * np.exp(-t / 1.9) * 0.38
    env = np.clip(t / 0.006, 0.0, 1.0) * np.exp(-t / 2.2)
    return ((out * 0.65 + body) * env * (0.14 * velocity)).astype(np.float32)


def synth_celesta(freq: float, duration: float = 2.6, velocity: float = 0.48) -> np.ndarray:
    """Campana cristalina de celesta para destellos sobre las flores y ojos."""
    n = int(SAMPLE_RATE * duration)
    t = np.arange(n, dtype=np.float32) / SAMPLE_RATE
    # Parciales armónicos + sutil parcial de barra metálica (2.76x muy tenue)
    wave = (
        1.00 * np.sin(2.0 * math.pi * freq * t) * np.exp(-t / 1.55)
        + 0.28 * np.sin(2.0 * math.pi * freq * 2.0 * t) * np.exp(-t / 0.85)
        + 0.12 * np.sin(2.0 * math.pi * freq * 3.0 * t) * np.exp(-t / 0.42)
        + 0.05 * np.sin(2.0 * math.pi * freq * 2.756 * t) * np.exp(-t / 0.22)
    )
    attack = np.clip(t / 0.005, 0.0, 1.0)
    return (wave * attack * (0.095 * velocity)).astype(np.float32)


def synth_strings(freq: float, duration: float, velocity: float = 0.45, vibrato: bool = True) -> np.ndarray:
    """Cuerdas legato (violonchelo/violines) con vibrato expresivo y arco suave."""
    n = int(SAMPLE_RATE * (duration + 1.2))
    t = np.arange(n, dtype=np.float32) / SAMPLE_RATE
    if vibrato:
        vib_depth = 0.0038 * np.clip(t / 1.1, 0.0, 1.0)
        phase_mod = np.cumsum(1.0 + vib_depth * np.sin(2.0 * math.pi * 5.2 * t)) / SAMPLE_RATE
    else:
        phase_mod = t

    # Tres voces ligeramente desafinadas imitando sección de cuerdas
    wave = np.zeros(n, dtype=np.float32)
    for det, w in ((0.9972, 0.32), (1.0000, 0.40), (1.0029, 0.32)):
        base = 2.0 * math.pi * freq * det * phase_mod
        # Suma band-limited tipo sierra cálida
        voice = (
            1.00 * np.sin(base)
            + 0.46 * np.sin(2.0 * base)
            + 0.24 * np.sin(3.0 * base)
            + 0.13 * np.sin(4.0 * base)
            + 0.07 * np.sin(5.0 * base)
        )
        wave += voice * w

    atk = min(1.35, duration * 0.42)
    rel = 1.15
    env = np.clip(t / max(atk, 0.05), 0.0, 1.0) ** 1.4
    env *= np.exp(-np.maximum(0.0, t - duration) / (rel * 0.55))
    # Respiración suave del arco
    swell = 0.88 + 0.12 * np.sin(math.pi * np.clip(t / max(duration, 0.2), 0.0, 1.0))
    sig = wave * env * swell * (0.058 * velocity)
    cutoff = 920.0 + 780.0 * velocity if freq > 220.0 else 580.0 + 360.0 * velocity
    return lowpass(sig, cutoff, order=2).astype(np.float32)


def apply_stereo_reverb(dry_l: np.ndarray, dry_r: np.ndarray, wet: float = 0.34) -> tuple[np.ndarray, np.ndarray]:
    """Reverberación estéreo de sala de concierto mediante convolución FFT."""
    ir_len = int(SAMPLE_RATE * 3.1)
    t = np.arange(ir_len, dtype=np.float32) / SAMPLE_RATE
    rng = np.random.default_rng(20261231)

    def make_ir(seed_offset: int) -> np.ndarray:
        r = np.random.default_rng(20261231 + seed_offset)
        noise = r.standard_normal(ir_len).astype(np.float32)
        env = np.exp(-t / 1.05) * (1.0 - np.exp(-t / 0.028))
        ir = lowpass(noise * env, 3400.0, order=2)
        # Primeras reflexiones tempranas de sala cálida
        for ms, gain in ((18, 0.42), (31, 0.32), (47, 0.26), (68, 0.20), (94, 0.14)):
            idx = int(SAMPLE_RATE * ms * 0.001) + seed_offset * 19
            if idx < ir_len:
                ir[idx] += gain
        ir /= np.sqrt(np.sum(ir * ir)) + 1e-6
        return ir

    ir_l = make_ir(0)
    ir_r = make_ir(7)

    # Convolución FFT rápida y circular-safe
    fft_n = 1 << int(math.ceil(math.log2(len(dry_l) + ir_len)))
    wet_l = np.fft.irfft(np.fft.rfft(dry_l, fft_n) * np.fft.rfft(ir_l, fft_n), fft_n)[: len(dry_l)]
    wet_r = np.fft.irfft(np.fft.rfft(dry_r, fft_n) * np.fft.rfft(ir_r, fft_n), fft_n)[: len(dry_r)]

    # Pequeña difusión cruzada estéreo para amplitud natural
    out_l = dry_l * (1.0 - wet * 0.45) + (wet_l * 0.78 + wet_r * 0.22) * wet
    out_r = dry_r * (1.0 - wet * 0.45) + (wet_r * 0.78 + wet_l * 0.22) * wet
    return out_l.astype(np.float32), out_r.astype(np.float32)


# ---------------------------------------------------------------------------
# Composición musical sincronizada con la coreografía de Jardín de mi Flor
# ---------------------------------------------------------------------------
def compose_score() -> tuple[np.ndarray, np.ndarray]:
    """Escribe la partitura completa de 68 segundos y devuelve (L, R)."""
    buf_l = np.zeros(N_SAMPLES, dtype=np.float32)
    buf_r = np.zeros(N_SAMPLES, dtype=np.float32)

    # Progresiones armónicas cálidas (Fa mayor / Re menor)
    def add_chord_piano(t0: float, dur: float, notes: list[str], vel: float = 0.55, spread: float = 0.055):
        for i, nm in enumerate(notes):
            pan = -0.32 + 0.64 * (i / max(len(notes) - 1, 1))
            add_stereo(buf_l, buf_r, synth_felt_piano(note_freq(nm), dur, vel * (0.95 - 0.04 * i)), t0 + i * spread, pan)

    def add_harp_arp(t0: float, notes: list[str], step: float = 0.26, vel: float = 0.48, dir_pan: float = 1.0):
        for i, nm in enumerate(notes):
            frac = i / max(len(notes) - 1, 1)
            pan = (-0.52 + 1.04 * frac) * dir_pan
            add_stereo(buf_l, buf_r, synth_harp_pluck(note_freq(nm), 3.1, vel * (0.85 + 0.15 * math.sin(frac * math.pi))), t0 + i * step, pan)

    def add_string_pad(t0: float, dur: float, notes: list[str], vel: float = 0.42):
        for i, nm in enumerate(notes):
            pan = -0.55 + 1.10 * (i / max(len(notes) - 1, 1))
            add_stereo(buf_l, buf_r, synth_strings(note_freq(nm), dur, vel, vibrato=(i > 0)), t0, pan)

    # ------------------------------------------------------------------
    # I. Despertar del Corazón (0.0s – 4.2s)
    # ------------------------------------------------------------------
    add_chord_piano(0.05, 4.1, ["F2", "C3", "G3", "A3", "E4"], vel=0.46, spread=0.085)
    add_harp_arp(0.4, ["F3", "A3", "C4", "E4", "G4", "A4", "C5"], step=0.38, vel=0.42)
    for t_c, nm in ((0.2, "C6"), (1.8, "A5"), (3.1, "G5")):
        add_stereo(buf_l, buf_r, synth_celesta(note_freq(nm), 2.8, 0.36), t_c, 0.25 if nm != "A5" else -0.22)
    add_string_pad(0.8, 3.6, ["F3", "C4", "A4"], vel=0.22)

    # ------------------------------------------------------------------
    # II. Sendero de los Lirios (4.2s – 8.2s) — C/E -> Dm11
    # ------------------------------------------------------------------
    add_chord_piano(4.2, 4.0, ["E2", "C3", "G3", "D4"], vel=0.52, spread=0.06)
    add_harp_arp(4.3, ["C4", "E4", "G4", "B4", "C5", "E5"], step=0.32, vel=0.44, dir_pan=-1.0)
    # Melodía lírica de piano felt
    lily_melody = [
        (4.45, "E5", 0.95, 0.62),
        (5.40, "D5", 0.85, 0.56),
        (6.25, "C5", 0.85, 0.58),
        (7.10, "A4", 1.15, 0.54),
    ]
    for t_n, nm, dur, vel in lily_melody:
        add_stereo(buf_l, buf_r, synth_felt_piano(note_freq(nm), dur, vel), t_n, 0.14)
    add_string_pad(4.2, 4.2, ["E3", "C4", "G4"], vel=0.28)
    add_stereo(buf_l, buf_r, synth_celesta(note_freq("E6"), 2.4, 0.28), 4.45, -0.3)

    # ------------------------------------------------------------------
    # III. Valle de los Tulipanes (8.2s – 12.2s) — Dm9 -> Bbmaj7
    # ------------------------------------------------------------------
    add_chord_piano(8.2, 4.0, ["D2", "A2", "F3", "C4", "E4"], vel=0.56, spread=0.055)
    add_harp_arp(8.35, ["D4", "F4", "A4", "C5", "E5", "F5"], step=0.30, vel=0.46)
    tulip_melody = [
        (8.30, "F5", 1.05, 0.66),
        (9.30, "E5", 0.72, 0.60),
        (10.05, "D5", 0.95, 0.62),
        (11.00, "C5", 1.25, 0.58),
    ]
    for t_n, nm, dur, vel in tulip_melody:
        add_stereo(buf_l, buf_r, synth_felt_piano(note_freq(nm), dur, vel), t_n, 0.12)
    # Entra violonchelo solista cálido
    add_stereo(buf_l, buf_r, synth_strings(note_freq("D3"), 2.2, 0.58), 8.2, -0.26)
    add_stereo(buf_l, buf_r, synth_strings(note_freq("F3"), 2.1, 0.56), 10.2, -0.24)
    add_string_pad(8.2, 4.2, ["D3", "A3", "E4", "C5"], vel=0.34)

    # ------------------------------------------------------------------
    # IV. Santuario de las Rosas (12.2s – 16.2s) — Bbmaj7 -> C13sus4
    # ------------------------------------------------------------------
    add_chord_piano(12.2, 2.2, ["Bb1", "F2", "D3", "A3", "C4"], vel=0.60, spread=0.05)
    add_chord_piano(14.3, 2.1, ["C2", "G2", "D3", "F3", "A3"], vel=0.62, spread=0.05)
    add_harp_arp(12.3, ["Bb3", "D4", "F4", "A4", "C5", "D5"], step=0.28, vel=0.48, dir_pan=-1.0)
    add_harp_arp(14.35, ["C4", "F4", "G4", "A4", "D5", "F5"], step=0.26, vel=0.50, dir_pan=1.0)
    rose_melody = [
        (12.30, "D5", 0.90, 0.68),
        (13.20, "F5", 0.95, 0.72),
        (14.20, "G5", 1.05, 0.74),
        (15.25, "A5", 1.05, 0.70),
    ]
    for t_n, nm, dur, vel in rose_melody:
        add_stereo(buf_l, buf_r, synth_felt_piano(note_freq(nm), dur, vel), t_n, 0.10)
    add_string_pad(12.2, 2.2, ["Bb2", "F3", "D4", "A4"], vel=0.44)
    add_string_pad(14.2, 2.2, ["C3", "G3", "D4", "A4"], vel=0.48)

    # ------------------------------------------------------------------
    # V. Cielo Nocturno, Luna, Mariposas y Colibrí (16.2s – 18.6s)
    # ------------------------------------------------------------------
    add_chord_piano(16.2, 2.6, ["A2", "E3", "C4", "G4"], vel=0.58, spread=0.06)
    add_string_pad(16.2, 2.8, ["A2", "E3", "C4", "G4", "C5"], vel=0.52)
    add_stereo(buf_l, buf_r, synth_felt_piano(note_freq("G5"), 1.1, 0.65), 16.3, 0.18)
    add_stereo(buf_l, buf_r, synth_felt_piano(note_freq("E5"), 1.1, 0.60), 17.35, -0.10)
    add_stereo(buf_l, buf_r, synth_celesta(note_freq("C6"), 2.4, 0.44), 16.4, 0.40)
    add_stereo(buf_l, buf_r, synth_celesta(note_freq("E6"), 2.4, 0.40), 17.2, -0.35)

    # ------------------------------------------------------------------
    # VI. Vórtice Ascendente de Pétalos (18.5s – 23.0s)
    # ------------------------------------------------------------------
    add_chord_piano(18.5, 4.6, ["Bb2", "F3", "C4", "D4", "A4"], vel=0.62, spread=0.065)
    add_string_pad(18.5, 2.5, ["Bb2", "F3", "D4", "A4", "F5"], vel=0.56)
    add_string_pad(20.9, 2.3, ["C3", "G3", "D4", "G4", "E5"], vel=0.62)

    # Glissando ascendente mágico de arpa y celesta elevando los pétalos
    gliss_notes = [
        "F3", "G3", "A3", "Bb3", "C4", "D4", "E4", "F4",
        "G4", "A4", "C5", "D5", "E5", "F5", "G5", "A5", "C6", "D6", "F6",
    ]
    for i, nm in enumerate(gliss_notes):
        t_g = 18.6 + i * 0.215
        frac = i / max(len(gliss_notes) - 1, 1)
        pan = -0.68 + 1.36 * frac
        add_stereo(buf_l, buf_r, synth_harp_pluck(note_freq(nm), 3.2, 0.38 + 0.26 * frac), t_g, pan)
        if i % 3 == 0:
            add_stereo(buf_l, buf_r, synth_celesta(note_freq(nm), 2.5, 0.26 + 0.24 * frac), t_g + 0.03, -pan * 0.7)

    # ------------------------------------------------------------------
    # VII. Retrato Vivo de Mi Florcita Hermosa (23.0s – 28.5s)
    # ------------------------------------------------------------------
    # Clímax cálido en Fmaj9
    add_chord_piano(23.0, 5.4, ["F2", "C3", "G3", "A3", "E4", "F4"], vel=0.68, spread=0.075)
    add_string_pad(23.0, 5.5, ["F2", "C3", "A3", "E4", "C5", "G5"], vel=0.62)
    add_stereo(buf_l, buf_r, synth_felt_piano(note_freq("C6"), 2.4, 0.72), 23.15, 0.12)
    add_stereo(buf_l, buf_r, synth_felt_piano(note_freq("A5"), 2.0, 0.66), 24.45, -0.08)

    # Cadencia cristalina exacta al abrir sus ojos (25.4s)
    eye_shimmer = ["F5", "A5", "C6", "E6", "G6"]
    for i, nm in enumerate(eye_shimmer):
        add_stereo(buf_l, buf_r, synth_celesta(note_freq(nm), 3.2, 0.56 - i * 0.05), 25.4 + i * 0.09, -0.35 + i * 0.18)
    add_harp_arp(25.45, ["F4", "A4", "C5", "E5", "G5", "A5"], step=0.22, vel=0.50)

    # ------------------------------------------------------------------
    # VIII. Nocturno Romántico para Leer la Carta (28.5s – 68.0s)
    # ------------------------------------------------------------------
    nocturne_chords = [
        (28.5, 4.9, ["F2", "C3", "G3", "A3", "E4"], ["A4", "C5", "G5"]),
        (33.4, 4.9, ["E2", "B2", "G3", "C4", "D4"], ["G4", "C5", "E5"]),
        (38.3, 4.9, ["D2", "A2", "F3", "C4", "E4"], ["F4", "A4", "D5"]),
        (43.2, 4.9, ["Bb1", "F2", "D3", "A3", "C4"], ["D4", "F4", "A4"]),
        (48.1, 4.9, ["G2", "D3", "Bb3", "F4", "A4"], ["Bb4", "D5", "F5"]),
        (53.0, 4.9, ["C2", "G2", "D3", "F3", "A3"], ["G4", "C5", "D5"]),
        (57.9, 5.0, ["Bb1", "F2", "C3", "D3", "A3"], ["F4", "A4", "C5"]),
        (62.9, 5.1, ["F2", "C3", "G3", "A3", "E4"], ["F4", "A4", "C5"]),
    ]

    melody_phrases = [
        [(0.3, "A5", 1.8), (2.2, "G5", 1.5), (3.6, "F5", 1.4)],
        [(0.4, "E5", 1.9), (2.4, "D5", 1.3), (3.7, "C5", 1.3)],
        [(0.3, "F5", 1.7), (2.0, "E5", 1.4), (3.4, "D5", 1.6)],
        [(0.4, "C5", 1.6), (2.0, "D5", 1.5), (3.5, "A4", 1.5)],
        [(0.3, "Bb4", 1.6), (1.9, "D5", 1.6), (3.5, "F5", 1.5)],
        [(0.4, "E5", 1.8), (2.2, "D5", 1.5), (3.7, "C5", 1.4)],
        [(0.3, "D5", 1.8), (2.1, "C5", 1.5), (3.6, "A4", 1.5)],
        [(0.4, "C5", 2.0), (2.5, "A4", 1.4), (3.9, "G4", 1.3)],
    ]

    for idx, (t0, dur, p_notes, arp_notes) in enumerate(nocturne_chords):
        add_chord_piano(t0, dur, p_notes, vel=0.45, spread=0.075)
        add_harp_arp(t0 + 0.55, arp_notes, step=0.68, vel=0.34, dir_pan=1.0 if idx % 2 == 0 else -1.0)
        add_string_pad(t0, dur + 0.3, [p_notes[0], p_notes[2], p_notes[-1]], vel=0.32)
        for off, nm, mdur in melody_phrases[idx]:
            add_stereo(buf_l, buf_r, synth_felt_piano(note_freq(nm), mdur, 0.50), t0 + off, 0.12)
        if idx % 2 == 0:
            add_stereo(buf_l, buf_r, synth_celesta(note_freq(arp_notes[-1]), 2.6, 0.25), t0 + 2.8, -0.32 if idx % 4 == 0 else 0.32)

    return buf_l, buf_r


def make_seamless_loop(left: np.ndarray, right: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Aplica crossfade suave de cola->cabeza para que el loop sea imperceptible."""
    fade_n = int(SAMPLE_RATE * LOOP_FADE)
    ramp = np.linspace(0.0, 1.0, fade_n, dtype=np.float32)
    win_in = np.sin(ramp * math.pi * 0.5)
    win_out = np.cos(ramp * math.pi * 0.5)

    out_l = left.copy()
    out_r = right.copy()
    # Funde suavemente el final hacia el inicio
    tail_l = out_l[-fade_n:].copy()
    tail_r = out_r[-fade_n:].copy()
    out_l[:fade_n] = out_l[:fade_n] * win_in + tail_l * win_out
    out_r[:fade_n] = out_r[:fade_n] * win_in + tail_r * win_out
    out_l[-fade_n:] *= win_out
    out_r[-fade_n:] *= win_out

    # Limpieza de posibles residuos DC y limitador cálido (tanh)
    out_l -= np.mean(out_l)
    out_r -= np.mean(out_r)
    peak = max(float(np.max(np.abs(out_l))), float(np.max(np.abs(out_r))), 1e-6)
    norm_gain = 0.88 / peak
    out_l = np.tanh(out_l * norm_gain * 1.12) / math.tanh(1.12) * 0.90
    out_r = np.tanh(out_r * norm_gain * 1.12) / math.tanh(1.12) * 0.90
    return out_l.astype(np.float32), out_r.astype(np.float32)


def encode_mp3(left: np.ndarray, right: np.ndarray, out_path: Path) -> None:
    """Codifica estéreo float32 [-1, 1] a MP3 128 kbps usando lameenc."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    pcm_l = np.clip(left * 32767.0, -32768.0, 32767.0).astype(np.int16)
    pcm_r = np.clip(right * 32767.0, -32768.0, 32767.0).astype(np.int16)
    interleaved = np.empty(len(pcm_l) * 2, dtype=np.int16)
    interleaved[0::2] = pcm_l
    interleaved[1::2] = pcm_r

    encoder = lameenc.Encoder()
    encoder.set_bit_rate(128)
    encoder.set_in_sample_rate(SAMPLE_RATE)
    encoder.set_channels(2)
    encoder.set_quality(2)  # alta calidad estéreo

    mp3_bytes = encoder.encode(interleaved.tobytes()) + encoder.flush()
    out_path.write_bytes(mp3_bytes)


def main() -> int:
    print("Componiendo soundtrack romántico para María Alejandra (Jardín de mi Flor)...")
    dry_l, dry_r = compose_score()
    wet_l, wet_r = apply_stereo_reverb(dry_l, dry_r, wet=0.36)
    final_l, final_r = make_seamless_loop(wet_l, wet_r)

    assert np.isfinite(final_l).all() and np.isfinite(final_r).all(), "Se detectaron valores NaN/Inf"
    peak = max(float(np.max(np.abs(final_l))), float(np.max(np.abs(final_r))))
    rms = float(np.sqrt(0.5 * (np.mean(final_l ** 2) + np.mean(final_r ** 2))))

    encode_mp3(final_l, final_r, OUTPUT_MP3)
    size_kb = OUTPUT_MP3.stat().st_size / 1024.0
    print(
        f"Listo: {OUTPUT_MP3} ({size_kb:.1f} KB, {TOTAL_DURATION:.1f}s, "
        f"peak={peak:.3f}, rms={rms:.3f})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
