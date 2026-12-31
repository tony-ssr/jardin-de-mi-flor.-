/**
 * @fileoverview Bóveda celeste nocturna con gradiente estelar, campo de
 * estrellas titilantes asincrónicas, luna llena con mares lunares procedurales
 * y corona atmosférica aditiva.
 */

import * as THREE from 'three';
import { PALETTE, SCENE_LAYOUT } from '../config.js';
import { createGlowTexture } from '../utils/textures.js';

function createSeededRandom(seed = 771122) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SKY_VERT = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uHorizon;
uniform vec3 uZenith;
varying vec3 vWorldDir;

void main() {
  float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
  float grad = smoothstep(0.32, 0.92, h);
  vec3 col = mix(uHorizon, uZenith, grad);

  // Subtle soft nebula band drifting behind the upper sky
  float band = sin(vWorldDir.x * 3.1 + vWorldDir.y * 4.5) * cos(vWorldDir.z * 2.2 - vWorldDir.x * 1.9);
  float nebula = smoothstep(0.35, 0.85, h) * smoothstep(-0.2, 0.9, band);
  col += vec3(0.022, 0.008, 0.036) * nebula;

  gl_FragColor = vec4(col, 1.0);
}
`;

const STARS_VERT = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute float aSpeed;
attribute vec3 aColor;

uniform float uTime;
uniform float uPixelRatio;

varying vec3 vColor;
varying float vTwinkle;

void main() {
  float tw = 0.55 + 0.45 * sin(uTime * aSpeed + aPhase);
  float sparkle = pow(max(0.0, sin(uTime * aSpeed * 0.73 + aPhase * 1.7)), 6.0);
  vTwinkle = tw + sparkle * 0.65;
  vColor = aColor;

  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * (0.82 + 0.45 * tw) * uPixelRatio, 1.0, 9.0);
}
`;

const STARS_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vTwinkle;

void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float falloff = pow(1.0 - r, 2.2);
  // Peaks slightly above 1.0 HDR so brightest stars twinkle softly with bloom
  gl_FragColor = vec4(vColor * (0.55 + 0.85 * vTwinkle), falloff * min(vTwinkle, 1.0));
}
`;

const MOON_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const MOON_FRAG = /* glsl */ `
uniform float uMoonDim;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

void main() {
  float maria = fbm(vUv * 5.2 + vec2(1.7, 3.1));
  float fine = fbm(vUv * 14.0 + vec2(4.2, 0.8));
  float surface = mix(0.76, 1.04, smoothstep(0.32, 0.72, maria)) - 0.08 * (1.0 - fine);

  float rim = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
  float limb = pow(rim, 0.35);

  vec3 ivory = vec3(1.0, 0.96, 0.90);
  vec3 cool = vec3(0.84, 0.87, 1.0);
  vec3 moonCol = mix(cool, ivory, 0.65) * surface * limb;

  // Modulated by uMoonDim (1.28 HDR in Act 2/3 -> softened ~0.68 in Act 4)
  float intensity = 1.28 * uMoonDim;
  gl_FragColor = vec4(moonCol * intensity, 1.0);
}
`;

export class NightSky {
  constructor(starCount = 4000) {
    this.group = new THREE.Group();
    const rand = createSeededRandom(4042026);

    // 1. Sky Dome
    const domeGeo = new THREE.SphereGeometry(120, 32, 24);
    const domeMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        uHorizon: { value: new THREE.Color(PALETTE.bg) },
        uZenith: { value: new THREE.Color(PALETTE.skyZenith) }
      },
      side: THREE.BackSide,
      depthWrite: false
    });
    this.dome = new THREE.Mesh(domeGeo, domeMat);
    this.group.add(this.dome);

    // 2. 4,000 Twinkling Starfield Dome
    const starPositions = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    const starPhases = new Float32Array(starCount);
    const starSpeeds = new Float32Array(starCount);
    const starColors = new Float32Array(starCount * 3);

    const starPalette = [
      new THREE.Color('#fff5fa'),
      new THREE.Color('#ffe8c2'),
      new THREE.Color('#c8e4ff'),
      new THREE.Color('#e4c8ff')
    ];

    for (let i = 0; i < starCount; i++) {
      // Distribute across upper sphere & horizon backdrop
      const radius = 62 + rand() * 38;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(1 - rand() * 1.48); // covers zenith well below horizon
      const sinPhi = Math.sin(phi);

      const i3 = i * 3;
      starPositions[i3] = radius * sinPhi * Math.cos(theta);
      starPositions[i3 + 1] = radius * Math.cos(phi) + 8.0;
      starPositions[i3 + 2] = radius * sinPhi * Math.sin(theta);

      const mag = rand();
      starSizes[i] = mag > 0.94 ? 3.8 + rand() * 2.2 : 1.1 + rand() * 2.0;
      starPhases[i] = rand() * Math.PI * 2;
      starSpeeds[i] = 0.8 + rand() * 2.6;

      const c = starPalette[Math.floor(rand() * starPalette.length)];
      starColors[i3] = c.r;
      starColors[i3 + 1] = c.g;
      starColors[i3 + 2] = c.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
    starGeo.setAttribute('aSpeed', new THREE.BufferAttribute(starSpeeds, 1));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));

    this.starUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 }
    };

    const starMat = new THREE.ShaderMaterial({
      vertexShader: STARS_VERT,
      fragmentShader: STARS_FRAG,
      uniforms: this.starUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.stars = new THREE.Points(starGeo, starMat);
    this.stars.frustumCulled = false;
    this.group.add(this.stars);

    // 3. Full Moon with procedural lunar maria + atmospheric corona
    const [mx, my, mz] = SCENE_LAYOUT.moonPosition;
    const moonGeo = new THREE.SphereGeometry(SCENE_LAYOUT.moonRadius, 48, 36);
    this.moonUniforms = {
      uMoonDim: { value: 1.0 }
    };
    const moonMat = new THREE.ShaderMaterial({
      vertexShader: MOON_VERT,
      fragmentShader: MOON_FRAG,
      uniforms: this.moonUniforms,
      fog: false
    });
    this.moon = new THREE.Mesh(moonGeo, moonMat);
    this.moon.position.set(mx, my, mz);
    this.group.add(this.moon);

    const coronaTex = createGlowTexture(256);
    this.coronaMat = new THREE.SpriteMaterial({
      map: coronaTex,
      color: new THREE.Color('#dbe3ff'),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    });
    this.corona = new THREE.Sprite(this.coronaMat);
    this.corona.position.set(mx, my, mz - 0.8);
    this.corona.scale.set(SCENE_LAYOUT.moonRadius * 4.6, SCENE_LAYOUT.moonRadius * 4.6, 1);
    this.group.add(this.corona);
  }

  setPixelRatio(dpr) {
    this.starUniforms.uPixelRatio.value = dpr;
  }

  update(time) {
    this.starUniforms.uTime.value = time;
    this.coronaMat.opacity = 0.10 + 0.14 * this.moonUniforms.uMoonDim.value;
  }

  dispose() {
    this.dome.geometry.dispose();
    this.dome.material.dispose();
    this.stars.geometry.dispose();
    this.stars.material.dispose();
    this.moon.geometry.dispose();
    this.moon.material.dispose();
    this.coronaMat.map.dispose();
    this.coronaMat.dispose();
  }
}
