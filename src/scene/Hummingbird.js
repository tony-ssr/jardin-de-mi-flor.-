/**
 * @fileoverview Colibrí 3D iridiscente ("Tu Colibrí" — Antony Salcedo).
 *
 * Acompaña el recorrido visitando con dulzura los tres claros del jardín
 * (Lirios → Tulipanes → Rosas), guía el ascenso hacia la luna junto a las
 * mariposas y finalmente flota suavemente en el halo superior izquierdo
 * cuidando el retrato de María Alejandra sin cubrir nunca su rostro.
 */

import * as THREE from 'three';
import { SCENE_LAYOUT } from '../config.js';

const HUMMINGBIRD_VERT = /* glsl */ `
attribute float aPart; // 0: cuerpo, 1: garganta rubí, 2: pico, 3: cola, 4: ala izq, 5: ala der

uniform float uTime;

varying float vPart;
varying vec3 vNormal;
varying vec3 vViewPos;
varying vec2 vUv;

void main() {
  vec3 pos = position;
  vec3 norm = normal;

  // Aleteo en figura-8 a alta frecuencia característico del colibrí (~8.5 Hz visual)
  if (aPart > 3.5) {
    float side = aPart < 4.5 ? -1.0 : 1.0;
    float wingT = uTime * 54.0;
    float flap = sin(wingT);
    float sweep = cos(wingT) * 0.24;

    float wingX = abs(pos.x);
    float ang = flap * 0.92;
    float c = cos(ang);
    float s = sin(ang);

    float ny = wingX * s + pos.y;
    float nx = wingX * c;
    pos.x = side * nx;
    pos.y = ny;
    pos.z += sweep * wingX * 1.4;

    float nny = norm.x * side * s + norm.y * c;
    float nnx = norm.x * side * c - norm.y * s;
    norm = normalize(vec3(nnx * side, nny, norm.z));
  }

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;

  vPart = aPart;
  vNormal = normalize(normalMatrix * norm);
  vViewPos = -mv.xyz;
  vUv = uv;
}
`;

const HUMMINGBIRD_FRAG = /* glsl */ `
uniform float uTime;
uniform float uOpacity;

varying float vPart;
varying vec3 vNormal;
varying vec3 vViewPos;
varying vec2 vUv;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewPos);
  if (!gl_FrontFacing) N = -N;

  float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.2);
  vec3 keyDir = normalize(vec3(0.35, 0.85, 0.45));
  float diff = clamp(dot(N, keyDir), 0.0, 1.0);

  vec3 col = vec3(0.05, 0.62, 0.44);
  float alpha = uOpacity;

  if (vPart < 0.5) {
    // Plumaje esmeralda-turquesa iridiscente
    vec3 emerald = vec3(0.06, 0.72, 0.48);
    vec3 teal = vec3(0.08, 0.64, 0.92);
    vec3 goldRim = vec3(0.88, 0.96, 0.35);
    col = mix(emerald, teal, fresnel * 0.85) * (0.58 + 0.58 * diff) + goldRim * fresnel * 0.42;
  } else if (vPart < 1.5) {
    // Gorjal (garganta) rubí-rosa iridiscente muy luminoso
    vec3 ruby = vec3(1.15, 0.14, 0.48);
    vec3 magenta = vec3(1.22, 0.32, 0.76);
    float pulse = 0.88 + 0.18 * sin(uTime * 3.4);
    col = mix(ruby, magenta, fresnel) * (0.68 + 0.55 * diff) * pulse;
  } else if (vPart < 2.5) {
    // Pico fino oscuro
    col = vec3(0.08, 0.07, 0.10);
  } else if (vPart < 3.5) {
    // Cola en abanico verde-zafiro
    col = mix(vec3(0.05, 0.25, 0.46), vec3(0.14, 0.66, 0.78), vUv.y) * (0.58 + 0.45 * diff);
  } else {
    // Alas veloces translúcidas con borde luminoso azul-dorado
    vec3 wingInner = vec3(0.22, 0.75, 0.82);
    vec3 wingTip = vec3(0.95, 0.90, 1.0);
    col = mix(wingInner, wingTip, smoothstep(0.35, 1.0, vUv.x)) * 1.15;
    // Desenfoque translúcido de alta velocidad
    alpha *= mix(0.38, 0.76, 1.0 - vUv.x * 0.55);
  }

  gl_FragColor = vec4(col, alpha);
}
`;

/**
 * Construye una malla 3D estilizada y suave del colibrí (~116 triángulos).
 * El pico apunta hacia `+Z` para facilitar el alineado con `lookAt`.
 */
function buildHummingbirdGeometry() {
  const positions = [];
  const uvs = [];
  const parts = [];

  const pushTri = (a, b, c, ua, ub, uc, part) => {
    positions.push(...a, ...b, ...c);
    uvs.push(...ua, ...ub, ...uc);
    parts.push(part, part, part);
  };

  // 1. Torso y cabeza fusiformes (revolución de perfil aerodinámico)
  const segs = 10;
  const profile = [
    { z: -0.22, r: 0.012, y: -0.02 },
    { z: -0.10, r: 0.068, y: 0.00 },
    { z: 0.04, r: 0.088, y: 0.015 },
    { z: 0.16, r: 0.072, y: 0.055 },
    { z: 0.25, r: 0.056, y: 0.095 },
    { z: 0.31, r: 0.022, y: 0.105 }
  ];

  for (let j = 0; j < profile.length - 1; j++) {
    const p0 = profile[j];
    const p1 = profile[j + 1];
    for (let i = 0; i < segs; i++) {
      const th0 = (i / segs) * Math.PI * 2;
      const th1 = ((i + 1) / segs) * Math.PI * 2;
      const v00 = [Math.cos(th0) * p0.r, p0.y + Math.sin(th0) * p0.r * 0.92, p0.z];
      const v10 = [Math.cos(th1) * p0.r, p0.y + Math.sin(th1) * p0.r * 0.92, p0.z];
      const v11 = [Math.cos(th1) * p1.r, p1.y + Math.sin(th1) * p1.r * 0.92, p1.z];
      const v01 = [Math.cos(th0) * p1.r, p1.y + Math.sin(th0) * p1.r * 0.92, p1.z];

      // Garganta inferior delantera marcada como gorjal rubí (part = 1.0)
      const midSin = Math.sin((th0 + th1) * 0.5);
      const isGorget = j >= 2 && j <= 3 && midSin < 0.05;
      const part = isGorget ? 1.0 : 0.0;
      const u0 = i / segs;
      const u1 = (i + 1) / segs;
      const vy0 = j / (profile.length - 1);
      const vy1 = (j + 1) / (profile.length - 1);

      pushTri(v00, v10, v11, [u0, vy0], [u1, vy0], [u1, vy1], part);
      pushTri(v00, v11, v01, [u0, vy0], [u1, vy1], [u0, vy1], part);
    }
  }

  // 2. Pico largo en aguja (+Z)
  const billBaseZ = 0.295;
  const billTip = [0, 0.095, 0.56];
  for (let i = 0; i < 4; i++) {
    const a0 = (i / 4) * Math.PI * 2;
    const a1 = ((i + 1) / 4) * Math.PI * 2;
    pushTri(
      [Math.cos(a0) * 0.015, 0.105 + Math.sin(a0) * 0.015, billBaseZ],
      [Math.cos(a1) * 0.015, 0.105 + Math.sin(a1) * 0.015, billBaseZ],
      billTip,
      [0, 0],
      [1, 0],
      [0.5, 1],
      2.0
    );
  }

  // 3. Cola en abanico de 5 plumas (-Z)
  for (let f = -2; f <= 2; f++) {
    const ang = f * 0.20;
    const tx = Math.sin(ang) * 0.28;
    const tz = -0.20 - Math.cos(ang) * 0.28;
    pushTri(
      [f * 0.012, -0.01, -0.18],
      [tx - 0.025, -0.055, tz],
      [tx + 0.025, -0.055, tz],
      [0.5, 0.0],
      [0.0, 1.0],
      [1.0, 1.0],
      3.0
    );
  }

  // 4. Alas en sable curvado (izquierda: 4.0, derecha: 5.0)
  for (const side of [-1, 1]) {
    const pId = side < 0 ? 4.0 : 5.0;
    pushTri(
      [side * 0.055, 0.05, 0.08],
      [side * 0.26, 0.06, -0.04],
      [side * 0.14, 0.02, -0.10],
      [0.0, 0.7],
      [0.65, 0.8],
      [0.45, 0.2],
      pId
    );
    pushTri(
      [side * 0.26, 0.06, -0.04],
      [side * 0.44, 0.04, -0.15],
      [side * 0.14, 0.02, -0.10],
      [0.65, 0.8],
      [1.0, 0.95],
      [0.45, 0.2],
      pId
    );
    pushTri(
      [side * 0.055, 0.05, 0.08],
      [side * 0.14, 0.02, -0.10],
      [side * 0.045, 0.01, -0.08],
      [0.0, 0.7],
      [0.45, 0.2],
      [0.05, 0.15],
      pId
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 1));
  geo.computeVertexNormals();
  return geo;
}

export class Hummingbird {
  constructor() {
    this.group = new THREE.Group();
    this.uniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0.96 }
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: HUMMINGBIRD_VERT,
      fragmentShader: HUMMINGBIRD_FRAG,
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: true
    });

    this.mesh = new THREE.Mesh(buildHummingbirdGeometry(), material);
    this.mesh.scale.setScalar(0.88);
    this.mesh.renderOrder = 2;
    this.group.add(this.mesh);

    // Progreso de historia controlado por GSAP (0=intro, 1=lirios, 2=tulipanes, 3=rosas, 4=luna, 5=retrato)
    this.state = { stage: 0 };
    this._pos = new THREE.Vector3(0, 1.8, 0.5);
    this._look = new THREE.Vector3(0, 0.6, -1.0);
    this._targetPos = new THREE.Vector3();
    this._targetLook = new THREE.Vector3();
    this.mesh.position.copy(this._pos);
  }

  /**
   * Calcula la posición y punto de mira según la etapa actual del recorrido.
   * @param {number} time Tiempo global de animación.
   * @param {boolean} [snap=false] Si es true, posiciona al instante sin inercia.
   */
  update(time, snap = false) {
    this.uniforms.uTime.value = time;

    const st = this.state.stage;
    const { groves, portraitCenter } = SCENE_LAYOUT;
    const [pcx, pcy, pcz] = portraitCenter;

    // Puntos de parada poéticos sobre cada claro floral
    const pIntro = [-1.4, 2.2, 2.2];
    const pLily = [groves.lilies.x + 0.55, 1.18, groves.lilies.z + 0.65];
    const pTulip = [groves.tulips.x - 0.35, 1.15, groves.tulips.z + 0.72];
    const pRose = [groves.roses.x - 0.42, 1.12, groves.roses.z + 0.68];
    const pMoon = [2.2, 8.6, -4.5];
    // Halo superior izquierdo fuera del rostro de María Alejandra
    const pPortrait = [pcx - 4.7, pcy + 2.3, pcz - 0.8];

    const lIntro = [0, 0.5, -0.5];
    const lLily = [groves.lilies.x, 0.62, groves.lilies.z];
    const lTulip = [groves.tulips.x, 0.58, groves.tulips.z];
    const lRose = [groves.roses.x, 0.56, groves.roses.z];
    const lMoon = SCENE_LAYOUT.moonPosition;
    const lPortrait = [pcx - 1.2, pcy + 0.4, pcz];

    const stops = [pIntro, pLily, pTulip, pRose, pMoon, pPortrait];
    const looks = [lIntro, lLily, lTulip, lRose, lMoon, lPortrait];

    const idx = Math.min(stops.length - 2, Math.max(0, Math.floor(st)));
    const frac = Math.min(1, Math.max(0, st - idx));
    const ease = frac * frac * (3 - 2 * frac);

    const a = stops[idx];
    const b = stops[idx + 1];
    const la = looks[idx];
    const lb = looks[idx + 1];

    // Vuelo sutil suspendido en el aire con respiración orgánica
    const bobX = Math.sin(time * 2.1) * 0.16;
    const bobY = Math.sin(time * 3.8) * 0.10;
    const bobZ = Math.cos(time * 1.9) * 0.14;

    this._targetPos.set(
      THREE.MathUtils.lerp(a[0], b[0], ease) + bobX,
      THREE.MathUtils.lerp(a[1], b[1], ease) + bobY,
      THREE.MathUtils.lerp(a[2], b[2], ease) + bobZ
    );
    this._targetLook.set(
      THREE.MathUtils.lerp(la[0], lb[0], ease),
      THREE.MathUtils.lerp(la[1], lb[1], ease),
      THREE.MathUtils.lerp(la[2], lb[2], ease)
    );

    const alpha = snap ? 1.0 : 0.09;
    this._pos.lerp(this._targetPos, alpha);
    this._look.lerp(this._targetLook, alpha);

    this.mesh.position.copy(this._pos);
    this.mesh.lookAt(this._look);
    // Inclinación viva al flotar
    this.mesh.rotateX(Math.sin(time * 2.4) * 0.06);
  }

  /** Libera la geometría y el material en GPU. */
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
