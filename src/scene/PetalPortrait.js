/**
 * @fileoverview Retrato volumétrico vivo ensamblado con pétalos en WebGL.
 * Administra las texturas open/closed, el vórtice en doble hélice, el parpadeo
 * natural, la onda de resplandor ocular y la repulsión elástica con cursor,
 * tacto o giroscopio.
 */

import * as THREE from 'three';
import { SCENE_LAYOUT } from '../config.js';
import { createPetalTexture, createTouchTexture } from '../utils/textures.js';
import { loadAndSamplePortrait } from '../utils/portraitSampler.js';
import portraitVert from '../shaders/portrait.vert?raw';
import portraitFrag from '../shaders/portrait.frag?raw';

export class PetalPortrait {
  constructor(particleCount, isMobile) {
    this.particleCount = particleCount;
    this.isMobile = isMobile;
    this.group = new THREE.Group();
    this.touch = createTouchTexture(128);
    this.petalTex = createPetalTexture(128);
    this.points = null;
    this.ready = false;

    const [pcx, pcy, pcz] = SCENE_LAYOUT.portraitCenter;
    this.portraitCenter = new THREE.Vector3(pcx, pcy, pcz);
    this.hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -pcz);
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.hitPoint = new THREE.Vector3();

    this.parallaxTarget = { x: 0, y: 0 };
    this.parallaxCurrent = { x: 0, y: 0 };
    this.interactivityEnabled = false;

    this.uniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uVortexProgress: { value: 0 },
      uSettleAmount: { value: 0 },
      uPointScale: { value: isMobile ? 15.0 : 14.0 },
      uPortraitOpacity: { value: 0 },
      uColorMix: { value: 0 },
      uEyeOpen: { value: 0 },
      uEyeGlowWave: { value: 0 },
      uLeftEyeCenter: { value: new THREE.Vector2(0.58, 0.7) },
      uRightEyeCenter: { value: new THREE.Vector2(0.42, 0.7) },
      uEyeRadius: { value: 0.08 },
      uPortraitCenterXY: { value: new THREE.Vector2(pcx, pcy) },
      uPortraitSize: { value: SCENE_LAYOUT.portraitSize },
      uTouchTex: { value: this.touch.texture },
      uTouchStrength: { value: 1.0 },
      uPetalTex: { value: this.petalTex },
      uTexOpen: { value: null },
      uTexClosed: { value: null }
    };
  }

  async init() {
    const sampled = await loadAndSamplePortrait(this.particleCount);
    const { attributes, texOpen, texClosed, regions } = sampled;

    this.texOpen = texOpen;
    this.texClosed = texClosed;
    this.regions = regions;

    this.uniforms.uTexOpen.value = texOpen;
    this.uniforms.uTexClosed.value = texClosed;

    if (regions?.eyeCenters) {
      const rEye = regions.eyeCenters.right;
      const lEye = regions.eyeCenters.left;
      this.uniforms.uRightEyeCenter.value.set(rEye.x, 1.0 - rEye.y);
      this.uniforms.uLeftEyeCenter.value.set(lEye.x, 1.0 - lEye.y);
      this.uniforms.uEyeRadius.value = Math.max(rEye.r, lEye.r);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(attributes.positions, 3));
    geometry.setAttribute('aStartPos', new THREE.BufferAttribute(attributes.startPositions, 3));
    geometry.setAttribute('aTargetPos', new THREE.BufferAttribute(attributes.targetPositions, 3));
    geometry.setAttribute('aTexUv', new THREE.BufferAttribute(attributes.uvs, 2));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(attributes.sizes, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(attributes.seeds, 4));
    geometry.setAttribute('aGardenColor', new THREE.BufferAttribute(attributes.gardenColors, 3));

    const material = new THREE.ShaderMaterial({
      vertexShader: portraitVert,
      fragmentShader: portraitFrag,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });

    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    this.group.add(this.points);

    // Pivot rotation subtly around portrait center for parallax
    this.group.position.copy(this.portraitCenter);
    this.points.position.copy(this.portraitCenter).negate();

    this.ready = true;
    return this;
  }

  setPixelRatio(dpr) {
    this.uniforms.uPixelRatio.value = dpr;
  }

  setPointer(clientX, clientY, camera, isDraggingOrHover = true) {
    const nx = (clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    const ny = -(clientY / Math.max(window.innerHeight, 1)) * 2 + 1;

    this.parallaxTarget.x = THREE.MathUtils.clamp(-ny * 0.06, -0.06, 0.06);
    this.parallaxTarget.y = THREE.MathUtils.clamp(nx * 0.1, -0.1, 0.1);

    if (!this.interactivityEnabled || !isDraggingOrHover) return;

    this.ndc.set(nx, ny);
    this.raycaster.setFromCamera(this.ndc, camera);
    const hit = this.raycaster.ray.intersectPlane(this.hitPlane, this.hitPoint);
    if (hit) {
      const u = (hit.x - this.portraitCenter.x) / SCENE_LAYOUT.portraitSize + 0.5;
      const v = (hit.y - this.portraitCenter.y) / SCENE_LAYOUT.portraitSize + 0.5;
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
        this.touch.addTouch(u, v);
      }
    }
  }

  setGyro(beta, gamma) {
    if (beta == null || gamma == null) return;
    const nx = THREE.MathUtils.clamp(gamma / 30, -1, 1);
    const ny = THREE.MathUtils.clamp((beta - 45) / 30, -1, 1);
    this.parallaxTarget.y = nx * 0.095;
    this.parallaxTarget.x = ny * 0.055;
  }

  clearPointer() {
    this.touch.clearLast();
  }

  resetInteraction() {
    this.touch.reset();
    this.parallaxTarget.x = 0;
    this.parallaxTarget.y = 0;
    this.parallaxCurrent.x = 0;
    this.parallaxCurrent.y = 0;
    this.group.rotation.set(0, 0, 0);
  }

  update(time, dt) {
    this.uniforms.uTime.value = time;
    this.touch.update(dt);

    const active = this.interactivityEnabled ? 1 : 0;
    const tx = active ? this.parallaxTarget.x : 0;
    const ty = active ? this.parallaxTarget.y : 0;
    this.parallaxCurrent.x = THREE.MathUtils.lerp(this.parallaxCurrent.x, tx, 0.06);
    this.parallaxCurrent.y = THREE.MathUtils.lerp(this.parallaxCurrent.y, ty, 0.06);
    this.group.rotation.x = this.parallaxCurrent.x;
    this.group.rotation.y = this.parallaxCurrent.y;
  }

  dispose() {
    if (this.points) {
      this.points.geometry.dispose();
      this.points.material.dispose();
    }
    this.petalTex.dispose();
    this.touch.texture.dispose();
    if (this.texOpen) this.texOpen.dispose();
    if (this.texClosed) this.texClosed.dispose();
  }
}
