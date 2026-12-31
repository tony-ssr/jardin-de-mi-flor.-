import './styles/main.css';
import * as THREE from 'three';
import gsap from 'gsap';
import {
  COPY,
  COUNTS,
  SCENE_LAYOUT,
  TIMINGS,
  detectMobile
} from './config.js';
import { createScene } from './scene/createScene.js';
import { HeartGarden } from './scene/HeartGarden.js';
import { NightSky } from './scene/NightSky.js';
import { ButterflySwarm } from './scene/ButterflySwarm.js';
import { PetalPortrait } from './scene/PetalPortrait.js';
import { AudioManager } from './utils/audioManager.js';

const isMobile = detectMobile();
const counts = isMobile ? COUNTS.mobile : COUNTS.desktop;

const canvas = document.getElementById('scene-canvas');
const welcomeScreen = document.getElementById('welcome-screen');
const enterBtn = document.getElementById('enter-btn');
const loadingHint = document.getElementById('loading-hint');
const epilogue = document.getElementById('epilogue');
const hudControls = document.getElementById('hud-controls');
const btnReplay = document.getElementById('btn-replay');
const btnAudio = document.getElementById('btn-audio');
const iconAudioOn = document.getElementById('icon-audio-on');
const iconAudioOff = document.getElementById('icon-audio-off');
const btnLetter = document.getElementById('btn-letter');
const letterModal = document.getElementById('letter-modal');
const letterBackdrop = document.getElementById('letter-backdrop');
const btnCloseLetter = document.getElementById('btn-close-letter');
const letterBody = document.getElementById('letter-body');
const letterSignature = document.getElementById('letter-signature');

// Hydrate dedication modal text from config.js
letterBody.innerHTML = COPY.letterParagraphs.map((p) => `<p>${p}</p>`).join('');
letterSignature.textContent = COPY.letterSignature;

// Core 3D world
const env = createScene(canvas, isMobile);
const nightSky = new NightSky(counts.stars);
const heartGarden = new HeartGarden(counts.flowers);
const butterflySwarm = new ButterflySwarm(counts.butterflies, counts.fireflies);
const petalPortrait = new PetalPortrait(counts.portraitPetals, isMobile);
const audioManager = new AudioManager();

env.scene.add(nightSky.group);
env.scene.add(heartGarden.group);
env.scene.add(butterflySwarm.group);
env.scene.add(petalPortrait.group);

const initialDpr = env.getPixelRatio();
nightSky.setPixelRatio(initialDpr);
butterflySwarm.setPixelRatio(initialDpr);
petalPortrait.setPixelRatio(initialDpr);

// Camera rig animated smoothly by GSAP timeline
const camRig = {
  orbitAngle: 0,
  orbitRadius: 19,
  camY: 25,
  lookX: 0,
  lookY: 0,
  lookZ: -1.0,
  useDirectPos: 0,
  directX: 0,
  directY: 14.5,
  directZ: 13.5
};

function getPortraitCameraZ() {
  const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
  // Ensure the full portrait width/height breathes cleanly on narrow portrait screens
  if (aspect < 0.62) return 15.8;
  if (aspect < 0.9) return 14.5;
  return 13.2;
}

const camDirectVec = new THREE.Vector3();
const camOrbitVec = new THREE.Vector3();

function applyCameraRig() {
  // Cylindrical spiral descent coordinates (Act 1)
  camOrbitVec.set(
    Math.sin(camRig.orbitAngle) * camRig.orbitRadius,
    camRig.camY,
    -1.0 + Math.cos(camRig.orbitAngle) * camRig.orbitRadius
  );
  camDirectVec.set(camRig.directX, camRig.directY, camRig.directZ);

  env.camera.position.lerpVectors(camOrbitVec, camDirectVec, camRig.useDirectPos);
  env.camera.lookAt(camRig.lookX, camRig.lookY, camRig.lookZ);
}

// Experience state
const state = {
  phase: 'welcome', // 'welcome' | 'playing' | 'interactive'
  started: false,
  eyeChimePlayed: false,
  blinking: false,
  nextBlinkTimer: 0
};

function setEpilogueVisible(visible) {
  epilogue.classList.toggle('is-visible', visible);
  hudControls.classList.toggle('is-visible', visible);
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

// Build Master GSAP Timeline (0.0s -> 18.0s)
const masterTimeline = gsap.timeline({ paused: true });

function buildMasterTimeline() {
  masterTimeline.clear();

  const [pcx, pcy, pcz] = SCENE_LAYOUT.portraitCenter;
  const portraitCamZ = getPortraitCameraZ();
  const [mx, my, mz] = SCENE_LAYOUT.moonPosition;

  // Reset baseline state
  camRig.orbitAngle = 0;
  camRig.orbitRadius = 17.5;
  camRig.camY = 25.0;
  camRig.lookX = 0;
  camRig.lookY = 0;
  camRig.lookZ = -1.0;
  camRig.useDirectPos = 0;
  camRig.directX = 0;
  camRig.directY = 2.4;
  camRig.directZ = 14.2;

  heartGarden.uniforms.uIntroBloom.value = 0.0;
  heartGarden.uniforms.uBloomProgress.value = 0.0;
  heartGarden.uniforms.uRippleRadius.value = -3.0;
  heartGarden.uniforms.uRippleStrength.value = 0.0;
  heartGarden.uniforms.uGardenVisibility.value = 1.0;

  nightSky.moonUniforms.uMoonDim.value = 1.0;
  butterflySwarm.state.flightPhase = 0;
  butterflySwarm.state.riseProgress = 0;

  petalPortrait.uniforms.uVortexProgress.value = 0;
  petalPortrait.uniforms.uSettleAmount.value = 0;
  petalPortrait.uniforms.uPortraitOpacity.value = 0;
  petalPortrait.uniforms.uColorMix.value = 0;
  petalPortrait.uniforms.uEyeOpen.value = 0;
  petalPortrait.uniforms.uEyeGlowWave.value = 0;

  // ===== ACT 1 (0.0s – 6.2s): Spiral Descent & Blooming Heart Garden =====
  masterTimeline.to(
    camRig,
    {
      orbitAngle: Math.PI * 2, // turns: 1 full graceful spiral
      orbitRadius: 12.8,
      camY: 1.8,
      lookY: 0.4,
      duration: TIMINGS.act1End,
      ease: 'power2.inOut'
    },
    TIMINGS.act1Start
  );

  masterTimeline.to(
    heartGarden.uniforms.uBloomProgress,
    {
      value: 1.0,
      duration: 5.2,
      ease: 'power2.out'
    },
    0.2
  );

  // Luminous radial ripple shockwave across the heart
  masterTimeline.fromTo(
    heartGarden.uniforms.uRippleRadius,
    { value: 0.0 },
    { value: 9.2, duration: 3.1, ease: 'power1.out' },
    2.4
  );
  masterTimeline.fromTo(
    heartGarden.uniforms.uRippleStrength,
    { value: 0.0 },
    { value: 1.0, duration: 0.65, ease: 'power2.out' },
    2.4
  );
  masterTimeline.to(
    heartGarden.uniforms.uRippleStrength,
    { value: 0.0, duration: 1.1, ease: 'power2.in' },
    4.6
  );

  // ===== ACT 2 (6.2s – 7.5s): Tilt to Starry Night, Moon & Butterfly Takeoff =====
  masterTimeline.to(
    camRig,
    {
      lookX: mx * 0.48,
      lookY: my * 0.44,
      lookZ: mz * 0.25,
      camY: 2.35,
      orbitRadius: 13.8,
      duration: TIMINGS.act2End - TIMINGS.act2Start,
      ease: 'power2.inOut'
    },
    TIMINGS.act2Start
  );

  masterTimeline.fromTo(
    butterflySwarm.state,
    { flightPhase: 0.0, riseProgress: 0.0 },
    { flightPhase: 1.0, riseProgress: 0.35, duration: 1.3, ease: 'power2.inOut', immediateRender: false },
    TIMINGS.act2Start - 0.1
  );

  // ===== ACT 3 (7.48s – 11.6s): Ascending Double-Helix Petal Vortex =====
  masterTimeline.set(petalPortrait.uniforms.uPortraitOpacity, { value: 1.0 }, TIMINGS.act3Start);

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
    {
      value: 1.0,
      duration: 2.6,
      ease: 'power2.inOut'
    },
    TIMINGS.act3Start + 1.45
  );

  masterTimeline.to(
    heartGarden.uniforms.uGardenVisibility,
    {
      value: 0.24,
      duration: 2.8,
      ease: 'power2.out'
    },
    TIMINGS.act3Start + 0.4
  );

  masterTimeline.to(
    butterflySwarm.state,
    {
      flightPhase: 2.0,
      riseProgress: 0.78,
      duration: 3.1,
      ease: 'power1.inOut'
    },
    TIMINGS.act3Start + 0.05
  );

  // Camera glides smoothly upward following the double helix toward the portrait
  masterTimeline.to(
    camRig,
    {
      useDirectPos: 1,
      directX: pcx,
      directY: pcy - 0.2,
      directZ: portraitCamZ + 1.6,
      lookX: pcx,
      lookY: pcy - 0.25,
      lookZ: pcz,
      duration: 4.1,
      ease: 'power2.inOut'
    },
    TIMINGS.act3Start + 0.1
  );

  // ===== ACT 4 (11.6s – 18.0s): Living Petal Portrait, Eyes Opening & Dedication =====
  masterTimeline.to(
    camRig,
    {
      directZ: portraitCamZ,
      duration: 1.4,
      ease: 'power2.out'
    },
    TIMINGS.act4Start
  );

  masterTimeline.to(
    petalPortrait.uniforms.uSettleAmount,
    {
      value: 1.0,
      duration: 1.4,
      ease: 'power2.out'
    },
    TIMINGS.act4Start - 0.2
  );

  masterTimeline.to(
    nightSky.moonUniforms.uMoonDim,
    {
      value: 0.72,
      duration: 1.6,
      ease: 'power2.out'
    },
    TIMINGS.act4Start
  );

  masterTimeline.to(
    butterflySwarm.state,
    {
      flightPhase: 3.0,
      riseProgress: 1.0,
      duration: 1.6,
      ease: 'power2.out'
    },
    TIMINGS.act3End - 0.9
  );

  // Gentle eye-opening reveal at 14.3s with pearlescent shimmer wave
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

  // Epilogue dedication & corner controls at 14.8s
  masterTimeline.call(
    () => {
      if (state.started) setEpilogueVisible(true);
    },
    [],
    TIMINGS.dedicationTime
  );

  // Enable full touch/cursor repulsion once settled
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

// Set serene welcome pre-scene frame
function applyWelcomeView() {
  camRig.orbitAngle = 0.25;
  camRig.orbitRadius = 15.8;
  camRig.camY = 12.2;
  camRig.lookX = 0;
  camRig.lookY = -0.2;
  camRig.lookZ = -1.0;
  camRig.useDirectPos = 0;
  heartGarden.uniforms.uIntroBloom.value = 0.42;
  heartGarden.uniforms.uBloomProgress.value = 0.0;
  heartGarden.uniforms.uGardenVisibility.value = 0.92;
  petalPortrait.uniforms.uPortraitOpacity.value = 0.0;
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
  closeLetterModal();
  state.started = true;
  state.phase = 'playing';
  state.eyeChimePlayed = false;
  state.blinking = false;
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

function openLetterModal() {
  letterModal.classList.add('is-open');
  letterModal.setAttribute('aria-hidden', 'false');
}

function closeLetterModal() {
  letterModal.classList.remove('is-open');
  letterModal.setAttribute('aria-hidden', 'true');
}

// UI event bindings
enterBtn.addEventListener('click', startExperience);
btnReplay.addEventListener('click', replayExperience);
btnAudio.addEventListener('click', () => {
  audioManager.toggleMute();
  updateAudioIcon();
});
btnLetter.addEventListener('click', openLetterModal);
btnCloseLetter.addEventListener('click', closeLetterModal);
letterBackdrop.addEventListener('click', closeLetterModal);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && letterModal.classList.contains('is-open')) {
    closeLetterModal();
  }
});

// Pointer & touch interactivity for petal portrait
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

// Resize handling
window.addEventListener('resize', () => {
  const dpr = env.resize(window.innerWidth, window.innerHeight);
  nightSky.setPixelRatio(dpr);
  butterflySwarm.setPixelRatio(dpr);
  petalPortrait.setPixelRatio(dpr);
  if (state.phase === 'interactive') {
    camRig.directZ = getPortraitCameraZ();
  }
});

// Deterministic seek helper for debug GUI & automated verification
function seekTo(seconds) {
  const t = THREE.MathUtils.clamp(seconds, 0, TIMINGS.timelineEnd);
  state.started = true;
  state.blinking = false;
  welcomeScreen.classList.add('is-hidden');
  buildMasterTimeline();
  masterTimeline.pause(t, true);

  // Snap butterflies/fireflies directly using elapsed time so the next animate() frame doesn't jump
  butterflySwarm.update(elapsed, true);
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
    eyeOpen: petalPortrait.uniforms.uEyeOpen.value,
    vortexProgress: petalPortrait.uniforms.uVortexProgress.value,
    colorMix: petalPortrait.uniforms.uColorMix.value,
    audioMode: audioManager.mode,
    muted: audioManager.isMuted(),
    epilogueVisible: epilogue.classList.contains('is-visible')
  })
};

// Optional ?debug=true lil-gui panel (code-split via dynamic import)
const params = new URLSearchParams(window.location.search);
let debugFps = null;
if (params.get('debug') === 'true') {
  import('lil-gui').then(({ default: GUI }) => {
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

    gui.add({ act1: () => { ctrl.time = 3.8; tCtrl.updateDisplay(); seekTo(3.8); } }, 'act1').name('Act 1: Corazón');
    gui.add({ act2: () => { ctrl.time = 6.9; tCtrl.updateDisplay(); seekTo(6.9); } }, 'act2').name('Act 2: Luna');
    gui.add({ act3: () => { ctrl.time = 9.4; tCtrl.updateDisplay(); seekTo(9.4); } }, 'act3').name('Act 3: Vórtice');
    gui.add({ act4c: () => { ctrl.time = 12.8; tCtrl.updateDisplay(); seekTo(12.8); } }, 'act4c').name('Act 4: Ojos cerrados');
    gui.add({ act4o: () => { ctrl.time = 15.6; tCtrl.updateDisplay(); seekTo(15.6); } }, 'act4o').name('Act 4: Ojos abiertos');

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
  }).catch((err) => console.error('Debug GUI failed:', err));
}

// Render loop (using performance.now() instead of deprecated THREE.Clock)
let lastTime = performance.now();
let elapsed = 0;
let fpsFrames = 0;
let fpsAccum = 0;

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min((now - lastTime) * 0.001, 0.05);
  lastTime = now;
  elapsed += dt;

  // FPS sampling for ?debug=true
  if (debugFps) {
    fpsFrames += 1;
    fpsAccum += dt;
    if (fpsAccum >= 0.5) {
      debugFps(fpsFrames / fpsAccum);
      fpsFrames = 0;
      fpsAccum = 0;
    }
  }

  // Pre-scene gentle drifting welcome orbit
  if (state.phase === 'welcome') {
    camRig.orbitAngle = 0.25 + Math.sin(elapsed * 0.14) * 0.22;
    camRig.camY = 12.2 + Math.sin(elapsed * 0.28) * 0.45;
  }

  // Automatic natural blinks in interactive Act 4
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
  petalPortrait.update(elapsed, dt);

  env.render();
}
animate();

// Load and sample portrait assets asynchronously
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
