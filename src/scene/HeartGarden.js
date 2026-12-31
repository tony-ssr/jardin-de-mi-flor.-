import * as THREE from 'three';
import { INTERIOR_FLOWER_HEXES, PALETTE, sampleHeartSurface } from '../config.js';
import { createGlowTexture } from '../utils/textures.js';
import flowerVert from '../shaders/flower.vert?raw';
import flowerFrag from '../shaders/flower.frag?raw';

function createSeededRandom(seed = 19980412) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds a single stylized 3D cupped flower geometry (~62 triangles) with
 * raised stamen center, 5 cupped inner petals, and 5 broader outer petals.
 */
function buildFlowerGeometry() {
  const positions = [];
  const parts = [];
  const tips = [];
  const angles = [];

  const pushTri = (a, b, c, part, ta, tb, tc, angle) => {
    positions.push(...a, ...b, ...c);
    parts.push(part, part, part);
    tips.push(ta, tb, tc);
    angles.push(angle, angle, angle);
  };

  // Raised golden stamen dome (8-segment cone fan)
  const coreSegs = 8;
  const coreR = 0.056;
  const coreH = 0.052;
  for (let i = 0; i < coreSegs; i++) {
    const a0 = (i / coreSegs) * Math.PI * 2;
    const a1 = ((i + 1) / coreSegs) * Math.PI * 2;
    pushTri(
      [0, coreH, 0],
      [Math.cos(a1) * coreR, 0.015, Math.sin(a1) * coreR],
      [Math.cos(a0) * coreR, 0.015, Math.sin(a0) * coreR],
      0.0,
      1.0,
      0.3,
      0.3,
      a0
    );
  }

  // Helper to append one cupped botanical petal aligned at angle
  const addPetal = (angle, part, length, halfWidth, cupHeight, yBase) => {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const toWorld = (r, y, t) => [
      ca * r - sa * t,
      yBase + y,
      sa * r + ca * t
    ];

    const baseL = toWorld(0.055, 0.0, -halfWidth * 0.28);
    const baseR = toWorld(0.055, 0.0, halfWidth * 0.28);
    const midL = toWorld(length * 0.56, cupHeight * 0.65, -halfWidth);
    const midR = toWorld(length * 0.56, cupHeight * 0.65, halfWidth);
    const midC = toWorld(length * 0.56, cupHeight * 0.12, 0.0);
    const tip = toWorld(length, cupHeight * 0.92, 0.0);

    // 4 cupped triangles per petal (54 tris total with 10 petals + 8 core = 48 tris)
    pushTri(baseL, midC, midL, part, 0.0, 0.55, 0.58, angle);
    pushTri(baseL, baseR, midC, part, 0.0, 0.0, 0.55, angle);
    pushTri(baseR, midR, midC, part, 0.0, 0.58, 0.55, angle);
    pushTri(midL, midC, tip, part, 0.58, 0.55, 1.0, angle);
    pushTri(midC, midR, tip, part, 0.55, 0.58, 1.0, angle);
  };

  // 5 cupped inner petals
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + 0.12;
    addPetal(angle, 1.0, 0.24, 0.105, 0.11, 0.025);
  }

  // 5 broader outer petals rotated half-step
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + Math.PI / 5 + 0.12;
    addPetal(angle, 2.0, 0.34, 0.145, 0.095, 0.0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 1));
  geo.setAttribute('aPetalTip', new THREE.Float32BufferAttribute(tips, 1));
  geo.setAttribute('aPetalAngle', new THREE.Float32BufferAttribute(angles, 1));
  geo.computeVertexNormals();
  return geo;
}

export class HeartGarden {
  constructor(count) {
    this.count = count;
    this.group = new THREE.Group();

    const rand = createSeededRandom(20261204);
    const geometry = buildFlowerGeometry();

    const colors = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4);

    const whiteCol = new THREE.Color(PALETTE.white);
    const interiorCols = INTERIOR_FLOWER_HEXES.map((hex) => new THREE.Color(hex));
    const tmpCol = new THREE.Color();

    this.uniforms = {
      uTime: { value: 0 },
      uIntroBloom: { value: 0.36 },
      uBloomProgress: { value: 0 },
      uRippleRadius: { value: -5.0 },
      uRippleStrength: { value: 0.0 },
      uGardenVisibility: { value: 1.0 }
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: flowerVert,
      fragmentShader: flowerFrag,
      uniforms: this.uniforms,
      side: THREE.DoubleSide
    });

    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;

    const dummy = new THREE.Object3D();

    for (let i = 0; i < count; i++) {
      const sample = sampleHeartSurface(rand, 0.25);

      dummy.position.set(sample.x, sample.y, sample.z);
      dummy.rotation.set(
        (rand() - 0.5) * 0.22,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.22
      );
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);

      if (sample.isBorder) {
        tmpCol.copy(whiteCol);
        // Very subtle pearl warmth variation
        tmpCol.offsetHSL((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.04);
      } else {
        // Harmonious radial color blending across interior cardioid
        const tAngle = ((sample.t / (Math.PI * 2)) * interiorCols.length + rand() * 0.85) % interiorCols.length;
        const cA = interiorCols[Math.floor(tAngle)];
        const cB = interiorCols[(Math.floor(tAngle) + 1) % interiorCols.length];
        tmpCol.copy(cA).lerp(cB, tAngle - Math.floor(tAngle));
        // Slight luminous variety
        tmpCol.multiplyScalar(0.88 + rand() * 0.28);
      }

      const i3 = i * 3;
      colors[i3] = tmpCol.r;
      colors[i3 + 1] = tmpCol.g;
      colors[i3 + 2] = tmpCol.b;

      const i4 = i * 4;
      seeds[i4] = rand() * Math.PI * 2; // phase
      seeds[i4 + 1] = sample.radiusFactor; // distNorm
      seeds[i4 + 2] = sample.isBorder ? 0.82 + rand() * 0.24 : 0.72 + rand() * 0.36; // scale
      seeds[i4 + 3] = sample.isBorder ? 1.0 : 0.0; // isBorder
    }

    geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    this.mesh.instanceMatrix.needsUpdate = true;

    this.group.add(this.mesh);

    // Subtle dark nocturnal meadow aura underneath the heart flowers
    const auraTex = createGlowTexture(256);
    const auraGeo = new THREE.PlaneGeometry(24, 22);
    this.auraMat = new THREE.MeshBasicMaterial({
      map: auraTex,
      color: new THREE.Color('#2a0d38'),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
    auraMesh.rotation.x = -Math.PI * 0.5;
    auraMesh.position.set(0, -0.08, -1.0);
    this.group.add(auraMesh);
  }

  update(time) {
    this.uniforms.uTime.value = time;
    this.auraMat.opacity = 0.16 + 0.28 * this.uniforms.uGardenVisibility.value;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.auraMat.map.dispose();
    this.auraMat.dispose();
  }
}
