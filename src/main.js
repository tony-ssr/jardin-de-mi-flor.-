/**
 * @fileoverview Orquestador principal de Jardín de mi Flor (v2).
 *
 * Coordina los módulos 3D (`HeartGarden`, `Hummingbird`, `ButterflySwarm`,
 * `NightSky`, `FallingPetals` y `PetalPortrait`), la línea de tiempo GSAP
 * en 5 etapas sincronizada con `public/assets/musica.mp3`, los subtítulos del
 * recorrido por Lirios / Tulipanes / Rosas, la carta de amor de Antony Salcedo
 * ("tu colibrí") para María Alejandra ("mi Florcita hermosa"), el parpadeo
 * natural, la interactividad táctil y el panel `?debug=true`.
 */

import './styles/main.css';
import * as THREE from 'three';
import gsap from 'gsap';
import {
  COPY,
  COUNTS,
  SCENE_LAYOUT,
  TIMINGS,
  TOUR_CAPTIONS,
  detectMobile
} from './config.js';
import { createScene } from './scene/createScene.js';
import { HeartGarden } from './scene/HeartGarden.js';
import { NightSky } from './scene/NightSky.js';
import { ButterflySwarm } from './scene/ButterflySwarm.js';
import { Hummingbird } from './scene/Hummingbird.js';
import { FallingPetals } from './scene/FallingPetals.js';
import { PetalPortrait } from './scene/PetalPortrait.js';
import { AudioManager } from './utils/audioManager.js';
import { LetterScene2D } from './utils/letterScene2D.js';

const isMobile = detectMobile();
const counts = isMobile ? COUNTS.mobile : COUNTS.desktop;

// Referencias DOM
const canvas = document.getElementById('scene-canvas');
const welcomeScreen = document.getElementById('welcome-screen');
const welcomeEyebrow = document.getElementById('welcome-eyebrow');
const welcomeTitle = document.getElementById('welcome-title');
const welcomeSubtitle = document.getElementById('welcome-subtitle');
const enterBtn = document.getElementById('enter-btn');
const enterBtnLabel = enterBtn.querySelector('.enter-btn-label');
const loadingHint = document.getElementById('loading-hint');

const tourCaption = document.getElementById('tour-caption');
const tourCaptionLabel = document.getElementById('tour-caption-label');
const tourCaptionVerse = document.getElementById('tour-caption-verse');

const epilogue = document.getElementById('epilogue');
const epilogueQuote = document.getElementById('epilogue-quote');
const epilogueSignature = document.getElementById('epilogue-signature');

const hudControls = document.getElementById('hud-controls');
const btnReplay = document.getElementById('btn-replay');
const btnAudio = document.getElementById('btn-audio');
const iconAudioOn = document.getElementById('icon-audio-on');
const iconAudioOff = document.getElementById('icon-audio-off');
const btnLetter = document.getElementById('btn-letter');
const letterModal = document.getElementById('letter-modal');
const letterBackdrop = document.getElementById('letter-backdrop');
const letterCard = document.getElementById('letter-card');
const letterScroll = document.getElementById('letter-scroll');
const letterShimmer = document.getElementById('letter-shimmer');
const letterPetalsCanvas = document.getElementById('letter-petals-canvas');
const letterBirdCanvas = document.getElementById('letter-bird-canvas');
const btnCloseLetter = document.getElementById('btn-close-letter');
const letterEyebrow = document.getElementById('letter-eyebrow');
const letterTitle = document.getElementById('letter-title');
const letterBody = document.getElementById('letter-body');
const letterClosing = document.getElementById('letter-closing');
const letterSignature = document.getElementById('letter-signature');
const letterDateNote = document.getElementById('letter-date-note');

// Hidratar todos los textos desde `src/config.js`
welcomeEyebrow.textContent = COPY.welcomeEyebrow;
welcomeTitle.textContent = COPY.welcomeTitle;
welcomeSubtitle.textContent = COPY.welcomeSubtitle;
enterBtnLabel.textContent = COPY.enterButton;
epilogueQuote.textContent = COPY.epilogueQuote;
epilogueSignature.textContent = COPY.epilogueSignature;
letterEyebrow.textContent = COPY.letterEyebrow;
letterTitle.textContent = COPY.letterTitle;
letterBody.innerHTML = COPY.letterParagraphs.map((p) => `<p>${p}</p>`).join('');
letterClosing.textContent = COPY.letterClosing;
letterSignature.textContent = COPY.letterSignature;
letterDateNote.textContent = COPY.letterDateNote;

// Inicialización del mundo 3D, escena botánica 2D de la carta y audio
const env = createScene(canvas, isMobile);
const nightSky = new NightSky(counts.stars);
const heartGarden = new HeartGarden({
  roses: counts.roses,
  tulips: counts.tulips,
  lilies: counts.lilies
});
const butterflySwarm = new ButterflySwarm(counts.butterflies, counts.fireflies);
const hummingbird = new Hummingbird();
const fallingPetals = new FallingPetals(counts.fallingPetals);
const petalPortrait = new PetalPortrait(counts.portraitPetals, isMobile);
const audioManager = new AudioManager();
const letterScene = new LetterScene2D({
  petalsCanvas: letterPetalsCanvas,
  birdCanvas: letterBirdCanvas,
  cardElement: letterCard
});

env.scene.add(nightSky.group);
env.scene.add(heartGarden.group);
env.scene.add(fallingPetals.group);
env.scene.add(butterflySwarm.group);
env.scene.add(hummingbird.group);
env.scene.add(petalPortrait.group);

const initialDpr = env.getPixelRatio();
nightSky.setPixelRatio(initialDpr);
butterflySwarm.setPixelRatio(initialDpr);
petalPortrait.setPixelRatio(initialDpr);

// Rig de cámara híbrido (orbital en vista aérea -> cartesiano en recorrido y retrato)
const camRig = {
  orbitAngle: 0,
  orbitRadius: 21.5,
  camY: 27.0,
  lookX: 0,
  lookY: 0.2,
  lookZ: -0.6,
  useDirectPos: 0,
  directX: 0,
  directY: 2.3,
  directZ: 15.0
};

/** Calcula la distancia Z óptima del retrato para escritorio y móvil vertical. */
function getPortraitCameraZ() {
  const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
  if (aspect < 0.62) return 16.0;
  if (aspect < 0.9) return 14.8;
  return 13.4;
}

const camDirectVec = new THREE.Vector3();
const camOrbitVec = new THREE.Vector3();

function applyCameraRig() {
  camOrbitVec.set(
    Math.sin(camRig.orbitAngle) * camRig.orbitRadius,
    camRig.camY,
    -1.0 + Math.cos(camRig.orbitAngle) * camRig.orbitRadius
  );
  camDirectVec.set(camRig.directX, camRig.directY, camRig.directZ);

  env.camera.position.lerpVectors(camOrbitVec, camDirectVec, camRig.useDirectPos);
  env.camera.lookAt(camRig.lookX, camRig.lookY, camRig.lookZ);
}

// Estado global de reproducción e interactividad
const state = {
  phase: 'welcome', // 'welcome' | 'playing' | 'interactive'
  started: false,
  eyeChimePlayed: false,
  blinking: false,
  nextBlinkTimer: 0,
  activeCaptionId: null
};

function setEpilogueVisible(visible) {
  epilogue.classList.toggle('is-visible', visible);
  hudControls.classList.toggle('is-visible', visible);
}

/** Muestra el subtítulo poético correspondiente al claro botánico actual. */
function updateTourCaption(timelineSec) {
  if (!state.started) {
    if (state.activeCaptionId !== null) {
      state.activeCaptionId = null;
      tourCaption.classList.remove('is-visible');
    }
    return;
  }

  const found = TOUR_CAPTIONS.find(
    (c) => timelineSec >= c.start && timelineSec <= c.end
  );
  if (!found) {
    if (state.activeCaptionId !== null) {
      state.activeCaptionId = null;
      tourCaption.classList.remove('is-visible');
    }
    return;
  }

  if (state.activeCaptionId !== found.id) {
    state.activeCaptionId = found.id;
    tourCaptionLabel.textContent = found.label;
    tourCaptionVerse.textContent = found.verse;
    tourCaption.classList.add('is-visible');
  }
}

function scheduleNextBlink() {
  state.nextBlinkTimer = 5.0 + Math.random() * 2.2;
}

function triggerNaturalBlink() {
  if (state.blinking || state.phase !== 'interactive') return;
  state.blinking = true;
  const tl = gsap.timeline({
    onComplete: () => {
      state.blinking = false;
      scheduleNextBlink();
    }
  });
  tl.to(petalPortrait.uniforms.uEyeOpen, {
    value: 0,
    duration: 0.14,
    ease: 'power2.in'
  });
  tl.to(petalPortrait.uniforms.uEyeOpen, {
    value: 1,
    duration: 0.22,
    delay: 0.06,
    ease: 'power2.out'
  });
}

// =========================================================================
// Línea de tiempo maestra GSAP (0.0s -> 28.5s) sincronizada con la música
// =========================================================================
const masterTimeline = gsap.timeline({ paused: true });

function buildMasterTimeline() {
  masterTimeline.clear();

  const [pcx, pcy, pcz] = SCENE_LAYOUT.portraitCenter;
  const { groves, moonPosition } = SCENE_LAYOUT;
  const [mx, my, mz] = moonPosition;
  const portraitCamZ = getPortraitCameraZ();

  // Estado inicial limpio
  camRig.orbitAngle = 0;
  camRig.orbitRadius = 21.5;
  camRig.camY = 26.5;
  camRig.lookX = 0;
  camRig.lookY = 0.2;
  camRig.lookZ = -0.6;
  camRig.useDirectPos = 0;
  camRig.directX = -6.8;
  camRig.directY = 2.3;
  camRig.directZ = 4.4;

  heartGarden.uniforms.uIntroBloom.value = 0.0;
  heartGarden.uniforms.uBloomProgress.value = 0.0;
  heartGarden.uniforms.uRippleRadius.value = -3.0;
  heartGarden.uniforms.uRippleStrength.value = 0.0;
  heartGarden.uniforms.uGardenVisibility.value = 1.0;

  nightSky.moonUniforms.uMoonDim.value = 1.0;
  butterflySwarm.state.flightPhase = 0;
  butterflySwarm.state.riseProgress = 0;
  hummingbird.state.stage = 0;
  fallingPetals.uniforms.uOpacity.value = 0.0;

  petalPortrait.uniforms.uVortexProgress.value = 0;
  petalPortrait.uniforms.uSettleAmount.value = 0;
  petalPortrait.uniforms.uPortraitOpacity.value = 0;
  petalPortrait.uniforms.uColorMix.value = 0;
  petalPortrait.uniforms.uEyeOpen.value = 0;
  petalPortrait.uniforms.uEyeGlowWave.value = 0;

  // ===== ETAPA 1 (0.0s – 4.2s): Despertar aéreo del Corazón de Flores =====
  camRig.orbitAngle = -0.32;
  masterTimeline.to(
    camRig,
    {
      orbitAngle: 0.24,
      orbitRadius: 17.6,
      camY: 13.8,
      lookY: 0.45,
      lookZ: 1.4,
      duration: TIMINGS.act1AerialEnd,
      ease: 'power2.inOut'
    },
    TIMINGS.act1Start
  );

  masterTimeline.to(
    heartGarden.uniforms.uBloomProgress,
    { value: 1.0, duration: 4.8, ease: 'power2.out' },
    0.15
  );

  masterTimeline.fromTo(
    heartGarden.uniforms.uRippleRadius,
    { value: 0.0 },
    { value: 10.6, duration: 3.1, ease: 'power1.out' },
    1.5
  );
  masterTimeline.fromTo(
    heartGarden.uniforms.uRippleStrength,
    { value: 0.0 },
    { value: 1.0, duration: 0.55, ease: 'power2.out' },
    1.5
  );
  masterTimeline.to(
    heartGarden.uniforms.uRippleStrength,
    { value: 0.0, duration: 1.0, ease: 'power2.in' },
    3.6
  );

  // ===== ETAPA 2A (4.2s – 8.2s): Recorrido — Claro de los Lirios =====
  masterTimeline.to(
    camRig,
    {
      useDirectPos: 1,
      directX: -6.8,
      directY: 2.3,
      directZ: 4.4,
      lookX: groves.lilies.x,
      lookY: 0.62,
      lookZ: groves.lilies.z,
      duration: 1.35,
      ease: 'power2.inOut'
    },
    TIMINGS.tourLiliesStart
  );
  masterTimeline.to(
    camRig,
    {
      directX: -4.6,
      directY: 1.28,
      directZ: 2.3,
      lookX: groves.lilies.x + 0.1,
      lookY: 0.60,
      lookZ: groves.lilies.z,
      duration: 2.65,
      ease: 'power1.inOut'
    },
    TIMINGS.tourLiliesStart + 1.35
  );
  masterTimeline.to(
    hummingbird.state,
    { stage: 1.0, duration: 1.6, ease: 'power2.inOut' },
    TIMINGS.tourLiliesStart + 0.1
  );

  // ===== ETAPA 2B (8.2s – 12.2s): Recorrido — Valle de los Tulipanes =====
  masterTimeline.to(
    camRig,
    {
      directX: -1.8,
      directY: 1.35,
      directZ: 5.9,
      lookX: groves.tulips.x,
      lookY: 0.56,
      lookZ: groves.tulips.z,
      duration: 1.45,
      ease: 'power2.inOut'
    },
    TIMINGS.tourTulipsStart
  );
  masterTimeline.to(
    camRig,
    {
      directX: 1.5,
      directY: 1.18,
      directZ: 5.5,
      lookX: groves.tulips.x,
      lookY: 0.56,
      lookZ: groves.tulips.z,
      duration: 2.55,
      ease: 'power1.inOut'
    },
    TIMINGS.tourTulipsStart + 1.45
  );
  masterTimeline.to(
    hummingbird.state,
    { stage: 2.0, duration: 1.6, ease: 'power2.inOut' },
    TIMINGS.tourTulipsStart + 0.1
  );

  // ===== ETAPA 2C (12.2s – 16.2s): Recorrido — Santuario de las Rosas =====
  masterTimeline.to(
    camRig,
    {
      directX: 4.6,
      directY: 1.28,
      directZ: 2.4,
      lookX: groves.roses.x,
      lookY: 0.55,
      lookZ: groves.roses.z,
      duration: 1.45,
      ease: 'power2.inOut'
    },
    TIMINGS.tourRosesStart
  );
  masterTimeline.to(
    camRig,
    {
      directX: 6.1,
      directY: 1.38,
      directZ: 1.4,
      lookX: groves.roses.x,
      lookY: 0.55,
      lookZ: groves.roses.z,
      duration: 2.55,
      ease: 'power1.inOut'
    },
    TIMINGS.tourRosesStart + 1.45
  );
  masterTimeline.to(
    hummingbird.state,
    { stage: 3.0, duration: 1.6, ease: 'power2.inOut' },
    TIMINGS.tourRosesStart + 0.1
  );

  // ===== ETAPA 3 (16.2s – 18.6s): Cielo Nocturno, Luna, Mariposas y Colibrí =====
  masterTimeline.to(
    camRig,
    {
      directX: 0.0,
      directY: 2.4,
      directZ: 15.5,
      lookX: mx * 0.48,
      lookY: my * 0.44,
      lookZ: mz * 0.25,
      duration: TIMINGS.act2End - TIMINGS.act2Start,
      ease: 'power2.inOut'
    },
    TIMINGS.act2Start
  );

  masterTimeline.fromTo(
    butterflySwarm.state,
    { flightPhase: 0.0, riseProgress: 0.0 },
    {
      flightPhase: 1.0,
      riseProgress: 0.35,
      duration: 2.1,
      ease: 'power2.inOut',
      immediateRender: false
    },
    TIMINGS.act2Start - 0.15
  );
  masterTimeline.to(
    hummingbird.state,
    { stage: 4.0, duration: 2.2, ease: 'power2.inOut' },
    TIMINGS.act2Start
  );

  // ===== ETAPA 4 (18.5s – 23.0s): Vórtice Ascendente de Pétalos =====
  masterTimeline.set(
    petalPortrait.uniforms.uPortraitOpacity,
    { value: 1.0 },
    TIMINGS.act3Start
  );

  masterTimeline.to(
    petalPortrait.uniforms.uVortexProgress,
    {
      value: 1.0,
      duration: TIMINGS.act3End - TIMINGS.act3Start,
      ease: 'power2.inOut'
    },
    TIMINGS.act3Start
  );

  masterTimeline.to(
    petalPortrait.uniforms.uColorMix,
    { value: 1.0, duration: 2.8, ease: 'power2.inOut' },
    TIMINGS.act3Start + 1.55
  );

  masterTimeline.to(
    heartGarden.uniforms.uGardenVisibility,
    { value: 0.20, duration: 3.0, ease: 'power2.out' },
    TIMINGS.act3Start + 0.35
  );

  masterTimeline.to(
    butterflySwarm.state,
    { flightPhase: 2.0, riseProgress: 0.78, duration: 3.4, ease: 'power1.inOut' },
    TIMINGS.act3Start + 0.1
  );

  // Ascenso suave de cámara siguiendo la doble hélice hacia el retrato
  masterTimeline.to(
    camRig,
    {
      directX: pcx,
      directY: pcy - 0.2,
      directZ: portraitCamZ + 1.6,
      lookX: pcx,
      lookY: pcy - 0.25,
      lookZ: pcz,
      duration: 4.3,
      ease: 'power2.inOut'
    },
    TIMINGS.act3Start + 0.1
  );

  // ===== ETAPA 5 (23.0s – 28.5s+): Retrato Vivo, Pétalos Cayendo y Carta =====
  masterTimeline.to(
    camRig,
    { directZ: portraitCamZ, duration: 1.5, ease: 'power2.out' },
    TIMINGS.act4Start
  );

  masterTimeline.to(
    petalPortrait.uniforms.uSettleAmount,
    { value: 1.0, duration: 1.4, ease: 'power2.out' },
    TIMINGS.act4Start - 0.2
  );

  masterTimeline.to(
    nightSky.moonUniforms.uMoonDim,
    { value: 0.72, duration: 1.6, ease: 'power2.out' },
    TIMINGS.act4Start
  );

  masterTimeline.to(
    butterflySwarm.state,
    { flightPhase: 3.0, riseProgress: 1.0, duration: 1.8, ease: 'power2.out' },
    TIMINGS.act3End - 0.85
  );

  masterTimeline.to(
    hummingbird.state,
    { stage: 5.0, duration: 2.4, ease: 'power2.out' },
    TIMINGS.act3End - 0.6
  );

  // Lluvia continua de pétalos de rosa, tulipán y lirio detrás del retrato
  masterTimeline.to(
    fallingPetals.uniforms.uOpacity,
    { value: 1.0, duration: 2.0, ease: 'power2.out' },
    TIMINGS.act4Start - 0.5
  );

  // Apertura mágica de ojos (25.4s) sincronizada con la cadencia musical
  masterTimeline.to(
    petalPortrait.uniforms.uEyeOpen,
    {
      value: 1.0,
      duration: 0.9,
      ease: 'power2.inOut',
      onStart: () => {
        if (!state.eyeChimePlayed && state.phase === 'playing') {
          state.eyeChimePlayed = true;
          audioManager.triggerEyeOpenChime();
        }
      }
    },
    TIMINGS.eyeOpenTime
  );

  masterTimeline.fromTo(
    petalPortrait.uniforms.uEyeGlowWave,
    { value: 0.0 },
    { value: 1.0, duration: 1.8, ease: 'power1.out' },
    TIMINGS.eyeOpenTime
  );

  // Aparición del epílogo y controles (26.0s)
  masterTimeline.call(
    () => {
      if (state.started) setEpilogueVisible(true);
    },
    [],
    TIMINGS.dedicationTime
  );

  // Activación de repulsión elástica interactiva y parpadeos naturales
  masterTimeline.call(
    () => {
      if (state.started) {
        state.phase = 'interactive';
        petalPortrait.interactivityEnabled = true;
        canvas.classList.add('is-interactive');
        scheduleNextBlink();
      }
    },
    [],
    TIMINGS.dedicationTime + 0.8
  );

  masterTimeline.to({}, { duration: 0.1 }, TIMINGS.timelineEnd);
}

buildMasterTimeline();

// Encuadre inicial sereno en la pantalla de bienvenida
function applyWelcomeView() {
  camRig.orbitAngle = 0.25;
  camRig.orbitRadius = 19.2;
  camRig.camY = 14.5;
  camRig.lookX = 0;
  camRig.lookY = -0.2;
  camRig.lookZ = -0.8;
  camRig.useDirectPos = 0;
  heartGarden.uniforms.uIntroBloom.value = 0.48;
  heartGarden.uniforms.uBloomProgress.value = 0.0;
  heartGarden.uniforms.uGardenVisibility.value = 0.94;
  petalPortrait.uniforms.uPortraitOpacity.value = 0.0;
  fallingPetals.uniforms.uOpacity.value = 0.0;
  applyCameraRig();
}
applyWelcomeView();

function startExperience() {
  if (!petalPortrait.ready) return;
  audioManager.start();
  state.started = true;
  state.phase = 'playing';
  state.eyeChimePlayed = false;
  state.blinking = false;
  state.activeCaptionId = null;
  tourCaption.classList.remove('is-visible');
  petalPortrait.interactivityEnabled = false;
  petalPortrait.resetInteraction();
  canvas.classList.remove('is-interactive');
  setEpilogueVisible(false);
  welcomeScreen.classList.add('is-hidden');

  buildMasterTimeline();
  masterTimeline.restart(true);
}

function replayExperience() {
  if (!petalPortrait.ready) return;
  closeLetterModal(true);
  state.started = true;
  state.phase = 'playing';
  state.eyeChimePlayed = false;
  state.blinking = false;
  state.activeCaptionId = null;
  tourCaption.classList.remove('is-visible');
  petalPortrait.interactivityEnabled = false;
  petalPortrait.resetInteraction();
  canvas.classList.remove('is-interactive');
  setEpilogueVisible(false);

  audioManager.restart();
  buildMasterTimeline();
  masterTimeline.restart(true);
}

function updateAudioIcon() {
  const muted = audioManager.isMuted();
  iconAudioOn.hidden = muted;
  iconAudioOff.hidden = !muted;
  btnAudio.setAttribute('aria-pressed', String(muted));
  btnAudio.setAttribute('aria-label', muted ? 'Activar audio' : 'Silenciar audio');
}

/** Controla la coreografía GSAP de despliegue y plegado de la carta botánica. */
let letterTimeline = null;
let letterClosingInProgress = false;

function getLetterRevealTargets() {
  const targets = [];
  const crest = letterCard.querySelector('.letter-crest');
  const ornament = letterCard.querySelector('.letter-ornament');
  const footer = letterCard.querySelector('.letter-footer');
  if (crest) targets.push(crest);
  if (letterEyebrow) targets.push(letterEyebrow);
  if (letterTitle) targets.push(letterTitle);
  if (ornament) targets.push(ornament);
  letterBody.querySelectorAll('p').forEach((p) => targets.push(p));
  if (footer) targets.push(footer);
  return targets;
}

function openLetterModal() {
  if (letterModal.classList.contains('is-open') && !letterClosingInProgress) return;
  if (letterTimeline) {
    letterTimeline.kill();
    letterTimeline = null;
  }

  letterClosingInProgress = false;
  letterScroll.scrollTop = 0;
  audioManager.triggerLetterChord();

  letterModal.classList.add('is-open');
  letterModal.setAttribute('aria-hidden', 'false');
  letterScene.open();

  const innerItems = getLetterRevealTargets();
  gsap.set(letterBackdrop, { opacity: 0 });
  gsap.set(letterCard, { rotateX: -20, scale: 0.86, y: 28, opacity: 0 });
  gsap.set(letterShimmer, { xPercent: -120, opacity: 0 });
  gsap.set(innerItems, { opacity: 0, y: 12 });

  letterTimeline = gsap.timeline({
    onComplete: () => {
      letterTimeline = null;
    }
  });

  letterTimeline.to(letterBackdrop, {
    opacity: 1,
    duration: 0.42,
    ease: 'power2.out'
  }, 0);

  letterTimeline.to(letterCard, {
    rotateX: 0,
    scale: 1,
    y: 0,
    opacity: 1,
    duration: 0.78,
    ease: 'back.out(1.18)'
  }, 0.04);

  letterTimeline.fromTo(
    letterShimmer,
    { xPercent: -120, opacity: 0 },
    { xPercent: 140, opacity: 0.9, duration: 0.92, ease: 'power2.inOut' },
    0.22
  );
  letterTimeline.to(letterShimmer, { opacity: 0, duration: 0.25 }, 0.92);

  letterTimeline.to(innerItems, {
    opacity: 1,
    y: 0,
    duration: 0.56,
    stagger: 0.065,
    ease: 'power2.out'
  }, 0.18);
}

function closeLetterModal(immediate = false) {
  if (letterTimeline) {
    letterTimeline.kill();
    letterTimeline = null;
  }

  const innerItems = getLetterRevealTargets();

  if (immediate) {
    letterClosingInProgress = false;
    letterModal.classList.remove('is-open');
    letterModal.setAttribute('aria-hidden', 'true');
    letterScene.stop();
    gsap.set([letterBackdrop, letterCard, letterShimmer, ...innerItems], {
      clearProps: 'opacity,transform'
    });
    return;
  }

  if (!letterModal.classList.contains('is-open') || letterClosingInProgress) return;
  letterClosingInProgress = true;
  audioManager.triggerLetterCloseChime();
  letterScene.startClose();

  letterTimeline = gsap.timeline({
    onComplete: () => {
      letterClosingInProgress = false;
      letterTimeline = null;
      letterModal.classList.remove('is-open');
      letterModal.setAttribute('aria-hidden', 'true');
      letterScene.stop();
      gsap.set([letterBackdrop, letterCard, letterShimmer, ...innerItems], {
        clearProps: 'opacity,transform'
      });
    }
  });

  letterTimeline.to(letterCard, {
    rotateX: 14,
    scale: 0.9,
    y: 20,
    opacity: 0,
    duration: 0.46,
    ease: 'power2.in'
  }, 0);

  letterTimeline.to(letterBackdrop, {
    opacity: 0,
    duration: 0.48,
    ease: 'power2.in'
  }, 0.04);
}

// Eventos de interfaz
enterBtn.addEventListener('click', startExperience);
btnReplay.addEventListener('click', replayExperience);
btnAudio.addEventListener('click', () => {
  audioManager.toggleMute();
  updateAudioIcon();
});
btnLetter.addEventListener('click', openLetterModal);
btnCloseLetter.addEventListener('click', () => closeLetterModal(false));
letterBackdrop.addEventListener('click', () => closeLetterModal(false));

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && letterModal.classList.contains('is-open')) {
    closeLetterModal(false);
  }
});

// Interactividad táctil / cursor para el retrato vivo
let isPointerDown = false;
canvas.addEventListener('pointermove', (e) => {
  petalPortrait.setPointer(e.clientX, e.clientY, env.camera, true);
});
canvas.addEventListener('pointerdown', (e) => {
  isPointerDown = true;
  petalPortrait.setPointer(e.clientX, e.clientY, env.camera, true);
});
canvas.addEventListener('pointerup', () => {
  isPointerDown = false;
  petalPortrait.clearPointer();
});
canvas.addEventListener('pointerleave', () => {
  if (!isPointerDown) petalPortrait.clearPointer();
});

if (typeof window.DeviceOrientationEvent !== 'undefined' && isMobile) {
  window.addEventListener(
    'deviceorientation',
    (e) => {
      if (state.phase === 'interactive') {
        petalPortrait.setGyro(e.beta, e.gamma);
      }
    },
    { passive: true }
  );
}

window.addEventListener('resize', () => {
  const dpr = env.resize(window.innerWidth, window.innerHeight);
  nightSky.setPixelRatio(dpr);
  butterflySwarm.setPixelRatio(dpr);
  petalPortrait.setPixelRatio(dpr);
  if (state.phase === 'interactive') {
    camRig.directZ = getPortraitCameraZ();
  }
});

// Helper determinista para inspección con `lil-gui` y verificación automatizada
let elapsed = 0;
function seekTo(seconds) {
  const t = THREE.MathUtils.clamp(seconds, 0, TIMINGS.timelineEnd);
  state.started = true;
  state.blinking = false;
  welcomeScreen.classList.add('is-hidden');
  buildMasterTimeline();
  masterTimeline.pause(t, true);

  // Sincronizar fauna usando `elapsed` para evitar saltos bruscos en el siguiente frame
  butterflySwarm.update(elapsed, true);
  hummingbird.update(elapsed, true);
  fallingPetals.update(elapsed);

  updateTourCaption(t);
  petalPortrait.interactivityEnabled = t >= TIMINGS.dedicationTime;
  setEpilogueVisible(t >= TIMINGS.dedicationTime);
  state.phase = t >= TIMINGS.dedicationTime + 0.8 ? 'interactive' : 'playing';
  canvas.classList.toggle('is-interactive', petalPortrait.interactivityEnabled);
  applyCameraRig();
  env.render();
}

window.__JARDIN__ = {
  seek: seekTo,
  start: startExperience,
  replay: replayExperience,
  openLetter: openLetterModal,
  closeLetter: closeLetterModal,
  getState: () => ({
    phase: state.phase,
    ready: petalPortrait.ready,
    time: masterTimeline.time(),
    flightPhase: butterflySwarm.state.flightPhase,
    hummingbirdStage: hummingbird.state.stage,
    fallingOpacity: fallingPetals.uniforms.uOpacity.value,
    eyeOpen: petalPortrait.uniforms.uEyeOpen.value,
    vortexProgress: petalPortrait.uniforms.uVortexProgress.value,
    colorMix: petalPortrait.uniforms.uColorMix.value,
    audioMode: audioManager.mode,
    muted: audioManager.isMuted(),
    activeCaption: state.activeCaptionId,
    epilogueVisible: epilogue.classList.contains('is-visible')
  })
};

// Panel de diagnóstico opcional (?debug=true) cargado bajo demanda
const params = new URLSearchParams(window.location.search);
let debugFps = null;
if (params.get('debug') === 'true') {
  import('lil-gui')
    .then(({ default: GUI }) => {
      const gui = new GUI({ title: 'Jardín Debug' });
      const ctrl = {
        time: 0,
        fps: '60',
        bloomIntensity: env.bloomEffect.intensity,
        bloomThreshold: env.bloomEffect.luminanceMaterial.threshold,
        pointScale: petalPortrait.uniforms.uPointScale.value,
        eyeOpen: 0
      };
      debugFps = (val) => {
        ctrl.fps = `${Math.round(val)}`;
      };

      const tCtrl = gui
        .add(ctrl, 'time', 0, TIMINGS.timelineEnd, 0.05)
        .name('Timeline (s)')
        .onChange((v) => seekTo(v));

      const jump = (sec) => () => {
        ctrl.time = sec;
        tCtrl.updateDisplay();
        seekTo(sec);
      };

      gui.add({ s: jump(2.6) }, 's').name('Corazón Aéreo');
      gui.add({ s: jump(6.2) }, 's').name('Tour: Lirios');
      gui.add({ s: jump(10.2) }, 's').name('Tour: Tulipanes');
      gui.add({ s: jump(14.2) }, 's').name('Tour: Rosas');
      gui.add({ s: jump(17.4) }, 's').name('Luna y Mariposas');
      gui.add({ s: jump(20.6) }, 's').name('Vórtice');
      gui.add({ s: jump(24.0) }, 's').name('Retrato: Cerrados');
      gui.add({ s: jump(27.2) }, 's').name('Retrato + Pétalos');

      const bFolder = gui.addFolder('Post-Procesado');
      bFolder.add(ctrl, 'bloomIntensity', 0, 2.2, 0.05).onChange((v) => {
        env.bloomEffect.intensity = v;
      });
      bFolder.add(ctrl, 'bloomThreshold', 0.2, 2.0, 0.02).onChange((v) => {
        env.bloomEffect.luminanceMaterial.threshold = v;
      });

      const pFolder = gui.addFolder('Retrato');
      pFolder.add(ctrl, 'pointScale', 6, 30, 0.5).onChange((v) => {
        petalPortrait.uniforms.uPointScale.value = v;
      });
      pFolder.add(ctrl, 'eyeOpen', 0, 1, 0.02).onChange((v) => {
        petalPortrait.uniforms.uEyeOpen.value = v;
      });

      gui.add(ctrl, 'fps').name('FPS').listen();
    })
    .catch((err) => console.error('Debug GUI failed:', err));
}

// Bucle principal de renderizado (sin THREE.Clock para cero advertencias)
let lastTime = performance.now();
let fpsFrames = 0;
let fpsAccum = 0;

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min((now - lastTime) * 0.001, 0.05);
  lastTime = now;
  elapsed += dt;

  if (debugFps) {
    fpsFrames += 1;
    fpsAccum += dt;
    if (fpsAccum >= 0.5) {
      debugFps(fpsFrames / fpsAccum);
      fpsFrames = 0;
      fpsAccum = 0;
    }
  }

  // Deriva serena del jardín en la pantalla de bienvenida
  if (state.phase === 'welcome') {
    camRig.orbitAngle = 0.25 + Math.sin(elapsed * 0.14) * 0.20;
    camRig.camY = 14.5 + Math.sin(elapsed * 0.28) * 0.45;
  }

  // Actualización sincronizada de subtítulos del recorrido guiado
  if (state.started && state.phase === 'playing') {
    updateTourCaption(masterTimeline.time());
  }

  // Parpadeos naturales periódicos en el Acto final
  if (state.phase === 'interactive' && !state.blinking) {
    state.nextBlinkTimer -= dt;
    if (state.nextBlinkTimer <= 0) {
      triggerNaturalBlink();
    }
  }

  applyCameraRig();
  heartGarden.update(elapsed);
  nightSky.update(elapsed);
  butterflySwarm.update(elapsed);
  hummingbird.update(elapsed);
  fallingPetals.update(elapsed);
  petalPortrait.update(elapsed, dt);

  env.render();
}
animate();

// Carga asíncrona y muestreo inteligente del retrato
petalPortrait
  .init()
  .then(() => {
    enterBtn.disabled = false;
    loadingHint.classList.add('is-done');
  })
  .catch((err) => {
    console.error('Error cargando el retrato:', err);
    loadingHint.textContent = 'No se pudo cargar el retrato. Recarga la página.';
    loadingHint.classList.remove('is-done');
  });
