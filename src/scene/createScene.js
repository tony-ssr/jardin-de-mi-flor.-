/**
 * @fileoverview Inicializa el WebGLRenderer, la cámara perspectiva, la escena
 * nocturna y el pipeline de post-procesado HDR con `pmndrs/postprocessing`
 * (Bloom selectivo `mipmapBlur`, viñeta cinematográfica y tone mapping
 * ACES Filmic).
 */

import * as THREE from 'three';
import {
  BlendFunction,
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect
} from 'postprocessing';
import { PALETTE } from '../config.js';

export function createScene(canvas, isMobile) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
    stencil: false,
    depth: true
  });

  const maxDpr = isMobile ? 1.5 : 2.0;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.bg);
  scene.fog = new THREE.FogExp2(PALETTE.bg, 0.0085);

  const camera = new THREE.PerspectiveCamera(
    isMobile ? 54 : 44,
    window.innerWidth / Math.max(window.innerHeight, 1),
    0.1,
    180
  );
  camera.position.set(0, 25, 19);
  camera.lookAt(0, 0, -1.0);

  const isWebGL2 = renderer.capabilities.isWebGL2;
  const composer = new EffectComposer(renderer, {
    frameBufferType: isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType,
    multisampling: isMobile || !isWebGL2 ? 0 : 4
  });

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomEffect = new BloomEffect({
    mipmapBlur: true,
    luminanceThreshold: 1.08,
    luminanceSmoothing: 0.22,
    intensity: 0.44,
    radius: 0.58,
    blendFunction: BlendFunction.ADD
  });

  const vignetteEffect = new VignetteEffect({
    eskil: false,
    offset: 0.28,
    darkness: 0.5
  });

  const toneMappingEffect = new ToneMappingEffect({
    mode: ToneMappingMode.ACES_FILMIC
  });

  const effectPass = new EffectPass(
    camera,
    bloomEffect,
    vignetteEffect,
    toneMappingEffect
  );
  composer.addPass(effectPass);

  function resize(width = window.innerWidth, height = window.innerHeight) {
    const safeH = Math.max(height, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, safeH, false);
    camera.aspect = width / safeH;
    // Slightly widen FOV on narrow portrait viewports so heart & portrait breathe
    camera.fov = width < 768 ? (width / safeH < 0.6 ? 56 : 50) : 44;
    camera.updateProjectionMatrix();
    composer.setSize(width, safeH);
    return dpr;
  }

  function render() {
    composer.render();
  }

  function dispose() {
    composer.dispose();
    renderer.dispose();
  }

  return {
    renderer,
    scene,
    camera,
    composer,
    bloomEffect,
    vignetteEffect,
    toneMappingEffect,
    resize,
    render,
    dispose,
    getPixelRatio: () => renderer.getPixelRatio()
  };
}
