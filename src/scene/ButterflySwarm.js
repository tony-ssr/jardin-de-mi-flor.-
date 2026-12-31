/**
 * @fileoverview Enjambre de mariposas 3D biplanares con aleteo en vertex shader
 * y sistema de luciérnagas doradas. Transita por 4 fases (`meadow`, `takeoff`,
 * `vortex` y `frame`) respetando siempre una zona de exclusión alrededor del
 * rostro de María Alejandra.
 */

import * as THREE from 'three';
import { PALETTE, SCENE_LAYOUT, sampleHeartSurface } from '../config.js';
import { createGlowTexture } from '../utils/textures.js';
import butterflyVert from '../shaders/butterfly.vert?raw';
import butterflyFrag from '../shaders/butterfly.frag?raw';

function createSeededRandom(seed = 550912) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Biplanar 3D butterfly geometry: slender body + sculpted forewing & hindwing
 * on left (-1) and right (+1) sides.
 */
function buildButterflyGeometry() {
  const positions = [];
  const uvs = [];
  const wingSides = [];

  const pushTri = (a, b, c, ua, ub, uc, side) => {
    positions.push(...a, ...b, ...c);
    uvs.push(...ua, ...ub, ...uc);
    wingSides.push(side, side, side);
  };

  // Slender central body along Z axis (two small diamond triangles)
  pushTri([0, 0.01, -0.14], [-0.018, 0, 0.0], [0.018, 0, 0.0], [0.5, 0], [0, 0.5], [1, 0.5], 0);
  pushTri([0, 0.01, 0.14], [0.018, 0, 0.0], [-0.018, 0, 0.0], [0.5, 1], [1, 0.5], [0, 0.5], 0);

  // Left & Right wings (forewing + hindwing each)
  for (const side of [-1, 1]) {
    // Forewing (swept forward-outward)
    pushTri(
      [side * 0.01, 0, 0.02],
      [side * 0.24, 0.02, -0.14],
      [side * 0.28, 0.01, 0.08],
      [0.0, 0.5],
      [0.95, 0.92],
      [1.0, 0.45],
      side
    );
    pushTri(
      [side * 0.01, 0, 0.02],
      [side * 0.28, 0.01, 0.08],
      [side * 0.14, 0.0, 0.09],
      [0.0, 0.5],
      [1.0, 0.45],
      [0.55, 0.38],
      side
    );
    // Hindwing (softer scalloped lower lobe)
    pushTri(
      [side * 0.01, 0, 0.04],
      [side * 0.16, 0.0, 0.08],
      [side * 0.15, -0.01, 0.20],
      [0.0, 0.38],
      [0.65, 0.36],
      [0.82, 0.08],
      side
    );
    pushTri(
      [side * 0.01, 0, 0.04],
      [side * 0.15, -0.01, 0.20],
      [side * 0.04, 0.0, 0.17],
      [0.0, 0.38],
      [0.82, 0.08],
      [0.25, 0.05],
      side
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aWingSide', new THREE.Float32BufferAttribute(wingSides, 1));
  geo.computeVertexNormals();
  return geo;
}

const FIREFLY_VERT = /* glsl */ `
attribute float aSize;
attribute float aPhase;
uniform float uTime;
uniform float uPixelRatio;
varying float vPulse;

void main() {
  float pulse = 0.45 + 0.55 * sin(uTime * 2.4 + aPhase);
  vPulse = pulse;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * (0.78 + 0.52 * pulse) * uPixelRatio * (18.0 / max(-mv.z, 2.0)), 2.0, 26.0);
}
`;

const FIREFLY_FRAG = /* glsl */ `
uniform sampler2D uGlowTex;
uniform vec3 uColor;
varying float vPulse;

void main() {
  float g = texture2D(uGlowTex, gl_PointCoord).a;
  if (g < 0.02) discard;
  // Golden HDR firefly radiance (~2.0) for warm selective bloom
  gl_FragColor = vec4(uColor * (1.25 + 0.95 * vPulse), g * (0.45 + 0.55 * vPulse));
}
`;

export class ButterflySwarm {
  constructor(butterflyCount = 220, fireflyCount = 240) {
    this.butterflyCount = butterflyCount;
    this.fireflyCount = fireflyCount;
    this.group = new THREE.Group();

    const rand = createSeededRandom(314159);
    const geometry = buildButterflyGeometry();

    const bPalette = [
      new THREE.Color(PALETTE.rose),
      new THREE.Color(PALETTE.amber),
      new THREE.Color(PALETTE.lavender),
      new THREE.Color(PALETTE.cyan),
      new THREE.Color(PALETTE.white)
    ];

    const colors = new Float32Array(butterflyCount * 3);
    const seeds = new Float32Array(butterflyCount * 4);

    this.agents = [];
    this.uniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0.95 }
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: butterflyVert,
      fragmentShader: butterflyFrag,
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false
    });

    this.mesh = new THREE.InstancedMesh(geometry, material, butterflyCount);
    this.mesh.frustumCulled = false;

    const [pcx, pcy, pcz] = SCENE_LAYOUT.portraitCenter;

    for (let i = 0; i < butterflyCount; i++) {
      const origin = sampleHeartSurface(rand, 0.35);
      const col = bPalette[Math.floor(rand() * bPalette.length)];
      const i3 = i * 3;
      colors[i3] = col.r;
      colors[i3 + 1] = col.g;
      colors[i3 + 2] = col.b;

      const i4 = i * 4;
      const flapPhase = rand() * Math.PI * 2;
      const flapFreq = 12.0 + rand() * 8.5;
      const glow = rand();
      const size = 0.50 + rand() * 0.42;
      seeds[i4] = flapPhase;
      seeds[i4 + 1] = flapFreq;
      seeds[i4 + 2] = glow;
      seeds[i4 + 3] = size;

      const orbitAngle = rand() * Math.PI * 2;
      const orbitDir = rand() < 0.5 ? 1 : -1;
      const haloScale = SCENE_LAYOUT.portraitSize;

      this.agents.push({
        baseX: origin.x,
        baseY: origin.y + 1.35 + rand() * 1.45,
        baseZ: origin.z,
        orbitAngle,
        orbitDir,
        orbitSpeed: 0.22 + rand() * 0.34,
        takeoffDelay: rand() * 0.85,
        takeoffSpeed: 1.0 + rand() * 0.65,
        helixRadius: 2.2 + rand() * 5.8,
        // Spacious elliptical frame well outside face & curly hair silhouette
        frameRadiusX: haloScale * (0.76 + rand() * 0.44),
        frameRadiusY: haloScale * (0.66 + rand() * 0.34),
        // Orbit behind portrait plane so butterflies frame rather than obscure
        frameDepth: pcz - 2.4 + rand() * 1.6,
        bobPhase: rand() * Math.PI * 2,
        bobFreq: 1.2 + rand() * 1.6,
        size,
        pos: new THREE.Vector3(origin.x, origin.y + 0.6, origin.z),
        prevPos: new THREE.Vector3(origin.x, origin.y + 0.6, origin.z)
      });
    }

    geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    this.group.add(this.mesh);

    // Golden Fireflies rising with butterflies & framing the nocturnal scene
    const ffPositions = new Float32Array(fireflyCount * 3);
    const ffSizes = new Float32Array(fireflyCount);
    const ffPhases = new Float32Array(fireflyCount);
    this.fireflyAgents = [];

    for (let i = 0; i < fireflyCount; i++) {
      const origin = sampleHeartSurface(rand, 0.28);
      const baseH = 0.4 + rand() * 4.5;
      const i3 = i * 3;
      ffPositions[i3] = origin.x * (0.85 + rand() * 0.5);
      ffPositions[i3 + 1] = baseH;
      ffPositions[i3 + 2] = origin.z * (0.85 + rand() * 0.5);

      ffSizes[i] = 1.6 + rand() * 2.5;
      ffPhases[i] = rand() * Math.PI * 2;

      this.fireflyAgents.push({
        baseX: ffPositions[i3],
        baseY: baseH,
        baseZ: ffPositions[i3 + 2],
        frameAngle: rand() * Math.PI * 2,
        frameSpeed: (0.14 + rand() * 0.22) * (rand() < 0.5 ? 1 : -1),
        frameRx: SCENE_LAYOUT.portraitSize * (0.72 + rand() * 0.58),
        frameRy: SCENE_LAYOUT.portraitSize * (0.60 + rand() * 0.48),
        frameZ: pcz - 2.8 + rand() * 2.4,
        driftPhase: rand() * Math.PI * 2,
        driftSpeed: 0.4 + rand() * 0.75
      });
    }

    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPositions, 3));
    ffGeo.setAttribute('aSize', new THREE.BufferAttribute(ffSizes, 1));
    ffGeo.setAttribute('aPhase', new THREE.BufferAttribute(ffPhases, 1));

    this.fireflyUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uGlowTex: { value: createGlowTexture(64) },
      uColor: { value: new THREE.Color(PALETTE.amber) }
    };

    const ffMat = new THREE.ShaderMaterial({
      vertexShader: FIREFLY_VERT,
      fragmentShader: FIREFLY_FRAG,
      uniforms: this.fireflyUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.mesh.renderOrder = 1;
    this.fireflies = new THREE.Points(ffGeo, ffMat);
    this.fireflies.frustumCulled = false;
    this.fireflies.renderOrder = 1;
    this.group.add(this.fireflies);

    this._dummy = new THREE.Object3D();
    this._target = new THREE.Vector3();
    this._look = new THREE.Vector3();
    this._portraitCenter = new THREE.Vector3(pcx, pcy, pcz);

    // Phase parameter driven smoothly by GSAP timeline: 0=meadow, 1=takeoff, 2=vortex, 3=frame portrait
    this.state = { flightPhase: 0, riseProgress: 0 };
  }

  setPixelRatio(dpr) {
    this.fireflyUniforms.uPixelRatio.value = dpr;
  }

  update(time, snap = false) {
    this.uniforms.uTime.value = time;
    this.fireflyUniforms.uTime.value = time;

    const flight = this.state.flightPhase; // 0..3
    const pcx = this._portraitCenter.x;
    const pcy = this._portraitCenter.y;
    const pcz = this._portraitCenter.z;

    const takeoffT = THREE.MathUtils.clamp(flight, 0, 1);
    const vortexT = THREE.MathUtils.clamp(flight - 1, 0, 1);
    const frameT = THREE.MathUtils.clamp(flight - 2, 0, 1);
    const lerpAlpha = snap ? 1.0 : 0.14;

    for (let i = 0; i < this.butterflyCount; i++) {
      const a = this.agents[i];
      a.prevPos.copy(a.pos);

      // 1. Hovering gently across the heart garden
      const idleX = a.baseX + Math.sin(time * a.bobFreq * 0.65 + a.bobPhase) * 0.55;
      const idleY = a.baseY + Math.sin(time * a.bobFreq + a.bobPhase) * 0.35;
      const idleZ = a.baseZ + Math.cos(time * a.bobFreq * 0.55 + a.bobPhase) * 0.55;

      // 2. Helical skyward surge in Act 2
      const delayFactor = THREE.MathUtils.clamp((takeoffT * 1.65 - a.takeoffDelay * 0.6), 0, 1);
      const liftEase = delayFactor * delayFactor * (3 - 2 * delayFactor);
      const helixTheta = a.orbitAngle + a.orbitDir * time * (a.orbitSpeed + 0.55);
      const flyX = Math.cos(helixTheta) * a.helixRadius * (0.65 + 0.35 * liftEase);
      const flyY = idleY + liftEase * (4.6 + a.takeoffSpeed * 3.8);
      const flyZ = Math.sin(helixTheta) * a.helixRadius * 0.72 - liftEase * 1.8;

      // 3. Swirling around the rising petal vortex in Act 3
      const vTheta = a.orbitAngle + a.orbitDir * time * (a.orbitSpeed + 0.85);
      const vorX = Math.cos(vTheta) * (4.2 + (a.helixRadius - 2.2) * 0.55);
      const vorY = 4.0 + liftEase * 10.5 + Math.sin(time * 0.8 + a.bobPhase) * 2.5;
      const vorZ = -2.2 + Math.sin(vTheta) * 3.2;

      // 4. Gracefully framing the outer border of María Alejandra's portrait (never crossing her face!)
      const fTheta = a.orbitAngle + a.orbitDir * time * a.orbitSpeed * 0.55;
      const frmX = pcx + Math.cos(fTheta) * a.frameRadiusX;
      const frmY = pcy + Math.sin(fTheta) * a.frameRadiusY;
      const frmZ = a.frameDepth + Math.sin(time * 0.9 + a.bobPhase) * 0.45;

      this._target.set(
        THREE.MathUtils.lerp(idleX, flyX, liftEase),
        THREE.MathUtils.lerp(idleY, flyY, liftEase),
        THREE.MathUtils.lerp(idleZ, flyZ, liftEase)
      );
      if (vortexT > 0.001) {
        this._target.x = THREE.MathUtils.lerp(this._target.x, vorX, vortexT);
        this._target.y = THREE.MathUtils.lerp(this._target.y, vorY, vortexT);
        this._target.z = THREE.MathUtils.lerp(this._target.z, vorZ, vortexT);
      }
      if (frameT > 0.001) {
        const fe = frameT * frameT * (3 - 2 * frameT);
        this._target.x = THREE.MathUtils.lerp(this._target.x, frmX, fe);
        this._target.y = THREE.MathUtils.lerp(this._target.y, frmY, fe);
        this._target.z = THREE.MathUtils.lerp(this._target.z, frmZ, fe);
      }

      a.pos.lerp(this._target, lerpAlpha);

      // Enforce elliptical portrait keep-out cylinder so butterflies never cross her face
      if (frameT > 0.35) {
        const kx = (a.pos.x - pcx) / 4.2;
        const ky = (a.pos.y - pcy) / 3.9;
        const kd = Math.hypot(kx, ky);
        if (kd < 1.0) {
          const inv = kd > 0.0001 ? 1.0 / kd : 1.0;
          a.pos.x = pcx + (kd > 0.0001 ? kx * inv : Math.cos(fTheta)) * 4.2;
          a.pos.y = pcy + (kd > 0.0001 ? ky * inv : Math.sin(fTheta)) * 3.9;
        }
      }

      this._dummy.position.copy(a.pos);
      this._look.copy(a.prevPos).sub(a.pos);
      if (this._look.lengthSq() > 0.00001) {
        this._look.add(a.pos);
        this._dummy.lookAt(this._look);
      } else {
        this._dummy.rotation.set(0, fTheta, 0);
      }
      this._dummy.scale.setScalar(a.size);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
    }

    this.mesh.instanceMatrix.needsUpdate = true;

    // Update golden fireflies brownian drift + gentle ascent around portrait
    const posAttr = this.fireflies.geometry.getAttribute('position');
    const arr = posAttr.array;
    const rise = THREE.MathUtils.clamp(this.state.riseProgress, 0, 1);
    const re = rise * rise * (3 - 2 * rise);

    for (let i = 0; i < this.fireflyCount; i++) {
      const f = this.fireflyAgents[i];
      const i3 = i * 3;
      const gX = f.baseX + Math.sin(time * f.driftSpeed + f.driftPhase) * 0.85;
      const gY = f.baseY + Math.cos(time * f.driftSpeed * 0.8 + f.driftPhase) * 0.55;
      const gZ = f.baseZ + Math.sin(time * f.driftSpeed * 0.65 - f.driftPhase) * 0.85;

      const angle = f.frameAngle + time * f.frameSpeed;
      const fX = pcx + Math.cos(angle) * f.frameRx;
      const fY = pcy + Math.sin(angle) * f.frameRy + Math.sin(time * 0.7 + f.driftPhase) * 0.4;
      const fZ = f.frameZ + Math.cos(time * 0.5 + f.driftPhase) * 0.6;

      arr[i3] = THREE.MathUtils.lerp(gX, fX, re);
      arr[i3 + 1] = THREE.MathUtils.lerp(gY, fY, re);
      arr[i3 + 2] = THREE.MathUtils.lerp(gZ, fZ, re);
    }
    posAttr.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.fireflies.geometry.dispose();
    this.fireflies.material.dispose();
    this.fireflyUniforms.uGlowTex.value.dispose();
  }
}
