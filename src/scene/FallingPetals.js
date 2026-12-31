/**
 * @fileoverview Lluvia de pétalos 3D flotando y cayendo tras el retrato final.
 *
 * Incluye pétalos curvados de las tres especies del jardín (Rosas aterciopeladas,
 * Tulipanes satinados y Lirios luminosos). El 80% cae suavemente en el cielo
 * estrellado **detrás** de María Alejandra (`z ∈ [-13.5, -3.6]`) y el 20% por
 * los flancos exteriores izquierdo y derecho para enmarcar el mensaje de amor
 * sin cruzar nunca frente a su rostro.
 */

import * as THREE from 'three';
import { PALETTE } from '../config.js';
import fallingPetalVert from '../shaders/fallingPetal.vert?raw';
import fallingPetalFrag from '../shaders/fallingPetal.frag?raw';

function createSeededRandom(seed = 20270107) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Construye un pétalo 3D ligeramente acopado (12 triángulos). */
function buildCurvedPetalGeometry() {
  const geo = new THREE.PlaneGeometry(0.32, 0.42, 3, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const curveZ = -1.6 * (x * x) + 0.9 * (y * y);
    pos.setZ(i, curveZ);
  }
  geo.computeVertexNormals();
  return geo;
}

export class FallingPetals {
  /**
   * @param {number} count Cantidad de pétalos (320 escritorio / 200 móvil).
   */
  constructor(count = 320) {
    this.count = count;
    this.group = new THREE.Group();

    const rand = createSeededRandom(20270107); // Primer aniversario: 7 ene 2027
    const geometry = buildCurvedPetalGeometry();

    const colors = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4);
    const origins = new Float32Array(count * 3);

    const petalPalette = [
      // Rosas
      new THREE.Color('#ff4d8d'),
      new THREE.Color('#d91e5b'),
      new THREE.Color('#ff92ba'),
      // Tulipanes
      new THREE.Color(PALETTE.amber),
      new THREE.Color(PALETTE.tulipCoral),
      new THREE.Color(PALETTE.lavender),
      // Lirios
      new THREE.Color(PALETTE.lilyWhite),
      new THREE.Color(PALETTE.lilyBlush)
    ];

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      const kind = i % 3; // 0 rosa, 1 tulipán, 2 lirio

      let ox;
      let oz;
      if (rand() < 0.80) {
        // Fondo amplio detrás del retrato y frente a la bóveda celeste
        ox = (rand() - 0.5) * 26.0;
        oz = -3.8 - rand() * 9.8;
      } else {
        // Flancos izquierdo y derecho lejanos del rostro
        const side = rand() < 0.5 ? -1 : 1;
        ox = side * (5.2 + rand() * 6.5);
        oz = -3.0 + rand() * 2.4;
      }
      origins[i3] = ox;
      origins[i3 + 1] = rand() * 19.0; // offset vertical inicial
      origins[i3 + 2] = oz;

      const c =
        kind === 0
          ? petalPalette[Math.floor(rand() * 3)]
          : kind === 1
            ? petalPalette[3 + Math.floor(rand() * 3)]
            : petalPalette[6 + Math.floor(rand() * 2)];
      colors[i3] = c.r;
      colors[i3 + 1] = c.g;
      colors[i3 + 2] = c.b;

      seeds[i4] = rand() * Math.PI * 2;
      seeds[i4 + 1] = 0.72 + rand() * 0.92; // velocidad lenta y soñadora
      seeds[i4 + 2] = 0.72 + rand() * 0.95; // escala
      seeds[i4 + 3] = kind;
    }

    geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    geometry.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(origins, 3));

    this.uniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0.0 }
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: fallingPetalVert,
      fragmentShader: fallingPetalFrag,
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false
    });

    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 0; // detrás de mariposas (1) y retrato (3)

    const identity = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      this.mesh.setMatrixAt(i, identity);
    }
    this.mesh.instanceMatrix.needsUpdate = true;

    this.group.add(this.mesh);
  }

  /**
   * Actualiza el reloj del shader de deriva aérea.
   * @param {number} time Tiempo global en segundos.
   */
  update(time) {
    this.uniforms.uTime.value = time;
  }

  /** Libera geometría y material en GPU. */
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
