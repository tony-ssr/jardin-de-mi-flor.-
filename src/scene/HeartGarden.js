/**
 * @fileoverview Jardín de Corazón multi-especie (Rosas, Tulipanes y Lirios).
 *
 * Renderiza tres `InstancedMesh` independientes (solo 3 draw calls):
 *  - **Perímetro exterior (25%)**: Rosas ivory/perladas y Lirios Casa Blanca
 *    delineando el corazón luminoso bajo la luna.
 *  - **Tres claros botánicos protagónicos** a lo largo del recorrido guiado:
 *      1. Claro de los Lirios   (-3.8, -0.4)
 *      2. Valle de los Tulipanes ( 0.0,  3.2)
 *      3. Santuario de las Rosas ( 3.8, -0.4)
 *  - **Corredor despejado de cámara**: evita que tallos o pétalos atraviesen
 *    la lente durante los planos cercanos del recorrido.
 */

import * as THREE from 'three';
import { PALETTE, SCENE_LAYOUT, sampleHeartSurface } from '../config.js';
import { createGlowTexture } from '../utils/textures.js';
import {
  buildLilyGeometry,
  buildRoseGeometry,
  buildTulipGeometry
} from './flowerGeometries.js';
import flowerVert from '../shaders/flower.vert?raw';
import flowerFrag from '../shaders/flower.frag?raw';

/** Generador pseudoaleatorio determinista (LCG). */
function createSeededRandom(seed = 20260107) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Comprueba si un punto está demasiado cerca de alguna estación del sendero de cámara.
 * @param {number} x Coordenada X.
 * @param {number} z Coordenada Z.
 * @returns {boolean} True si invade el corredor despejado.
 */
function insideCameraCorridor(x, z) {
  const pts = SCENE_LAYOUT.cameraClearPoints;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz < p.r * p.r) return true;
  }
  return false;
}

/**
 * Crea la silueta oscura aterciopelada del prado nocturno en forma de corazón
 * para que todos los tallos nazcan visualmente de la tierra iluminada por la luna.
 */
function buildHeartMeadowDisc() {
  const shape = new THREE.Shape();
  const steps = 72;
  const s = SCENE_LAYOUT.heartScale * 1.05;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const sn = Math.sin(t);
    const x = 16 * sn * sn * sn * s;
    // Shape se rota -90° sobre X, así que Y positivo corresponde a -Z
    const y =
      (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) *
        s +
      SCENE_LAYOUT.heartZOffset;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const geo = new THREE.ShapeGeometry(shape, 12);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#090512'),
    transparent: true,
    opacity: 0.92,
    depthWrite: true
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.y = -0.025;
  return mesh;
}

export class HeartGarden {
  /**
   * @param {{ roses: number, tulips: number, lilies: number }} speciesCounts
   */
  constructor(speciesCounts) {
    this.group = new THREE.Group();
    const rand = createSeededRandom(20260107); // Fecha de aniversario: 7 ene 2026

    // Uniforms compartidos entre las tres especies para sincronizar animación y ripple
    this.sharedUniforms = {
      uTime: { value: 0 },
      uIntroBloom: { value: 0.36 },
      uBloomProgress: { value: 0 },
      uRippleRadius: { value: -5.0 },
      uRippleStrength: { value: 0.0 },
      uGardenVisibility: { value: 1.0 }
    };

    // Retrocompatibilidad directa con main.js (`heartGarden.uniforms`)
    this.uniforms = this.sharedUniforms;

    this.meshes = [];

    const speciesSpecs = [
      {
        key: 'roses',
        speciesId: 0.0,
        headHeight: 0.50,
        count: speciesCounts.roses,
        geometry: buildRoseGeometry(),
        grove: SCENE_LAYOUT.groves.roses,
        borderColor: new THREE.Color(PALETTE.white),
        palette: [
          new THREE.Color('#d91e5b'), // carmesí terciopelo
          new THREE.Color('#ff4d8d'), // rosa intenso
          new THREE.Color('#ff8fb8'), // rubor pastel
          new THREE.Color('#ffe8f0')  // marfil romántico
        ]
      },
      {
        key: 'tulips',
        speciesId: 1.0,
        headHeight: 0.54,
        count: speciesCounts.tulips,
        geometry: buildTulipGeometry(),
        grove: SCENE_LAYOUT.groves.tulips,
        borderColor: new THREE.Color('#fff1dc'),
        palette: [
          new THREE.Color('#ffd166'), // ámbar dorado
          new THREE.Color('#ff6f61'), // coral atardecer
          new THREE.Color('#c77dff'), // lavanda real
          new THREE.Color('#ff5da2')  // fucsia vibrante
        ]
      },
      {
        key: 'lilies',
        speciesId: 2.0,
        headHeight: 0.56,
        count: speciesCounts.lilies,
        geometry: buildLilyGeometry(),
        grove: SCENE_LAYOUT.groves.lilies,
        borderColor: new THREE.Color(PALETTE.lilyWhite),
        palette: [
          new THREE.Color('#fff6fb'), // Casa Blanca luminoso
          new THREE.Color('#ff96c2'), // Stargazer rubor
          new THREE.Color('#f7d1ff'), // lirio orquídea suave
          new THREE.Color('#ffe6f0')  // perla rosada
        ]
      }
    ];

    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const centerZ = -SCENE_LAYOUT.heartZOffset;

    for (const spec of speciesSpecs) {
      const material = new THREE.ShaderMaterial({
        vertexShader: flowerVert,
        fragmentShader: flowerFrag,
        uniforms: {
          ...this.sharedUniforms,
          uSpecies: { value: spec.speciesId },
          uHeadHeight: { value: spec.headHeight }
        },
        side: THREE.DoubleSide
      });

      const mesh = new THREE.InstancedMesh(spec.geometry, material, spec.count);
      mesh.frustumCulled = false;

      const colors = new Float32Array(spec.count * 3);
      const seeds = new Float32Array(spec.count * 4);

      const heroTarget = Math.min(72, Math.floor(spec.count * 0.14));
      const borderTarget =
        spec.key === 'tulips'
          ? Math.floor(spec.count * 0.08)
          : Math.floor(spec.count * 0.28);

      for (let i = 0; i < spec.count; i++) {
        let x = 0;
        let y = 0;
        let z = 0;
        let isBorder = false;
        let distNorm = 0.5;
        let scale = 1.0;

        if (i < heroTarget) {
          // Claro protagónico de la especie (ejemplares grandes y expresivos para el recorrido)
          let attempts = 0;
          do {
            const ang = rand() * Math.PI * 2;
            const r = Math.sqrt(rand()) * spec.grove.radius;
            x = spec.grove.x + Math.cos(ang) * r;
            z = spec.grove.z + Math.sin(ang) * r;
            attempts++;
          } while (insideCameraCorridor(x, z) && attempts < 12);

          y = 0.09 * Math.sin(x * 0.48) * Math.cos(z * 0.48);
          distNorm = 0.35 + rand() * 0.35;
          scale = 1.18 + rand() * 0.32;
        } else {
          const wantBorder = i < heroTarget + borderTarget;
          let sample;
          let attempts = 0;
          do {
            sample = sampleHeartSurface(rand, wantBorder ? 1.0 : 0.0);
            attempts++;
          } while (!wantBorder && insideCameraCorridor(sample.x, sample.z) && attempts < 10);

          x = sample.x;
          y = sample.y;
          z = sample.z;
          isBorder = wantBorder;
          distNorm = sample.radiusFactor;
          scale = isBorder ? 0.96 + rand() * 0.24 : 0.80 + rand() * 0.38;

          // Re-muestrea suavemente si cae en el núcleo exacto de otro claro vecino
          // sin empujar jamás flores fuera del contorno del corazón.
          if (!isBorder) {
            let cleanAttempts = 0;
            while (cleanAttempts < 6) {
              let inOtherCore = false;
              for (const other of speciesSpecs) {
                if (other.key === spec.key) continue;
                const dx = x - other.grove.x;
                const dz = z - other.grove.z;
                if (dx * dx + dz * dz < (other.grove.radius * 0.52) ** 2) {
                  inOtherCore = true;
                  break;
                }
              }
              if (!inOtherCore) break;
              sample = sampleHeartSurface(rand, 0.0);
              if (!insideCameraCorridor(sample.x, sample.z)) {
                x = sample.x;
                y = sample.y;
                z = sample.z;
                distNorm = sample.radiusFactor;
              }
              cleanAttempts++;
            }
          }
        }

        dummy.position.set(x, y, z);
        dummy.rotation.set(
          (rand() - 0.5) * 0.14,
          rand() * Math.PI * 2,
          (rand() - 0.5) * 0.14
        );
        dummy.scale.setScalar(1.0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        // Asignación cromática orgánica
        if (isBorder) {
          tmpCol.copy(spec.borderColor);
          tmpCol.offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.03);
        } else {
          const idxA = Math.floor(rand() * spec.palette.length);
          const idxB = (idxA + 1) % spec.palette.length;
          tmpCol.copy(spec.palette[idxA]).lerp(spec.palette[idxB], rand() * 0.65);
          tmpCol.multiplyScalar(0.88 + rand() * 0.24);
        }

        const i3 = i * 3;
        colors[i3] = tmpCol.r;
        colors[i3 + 1] = tmpCol.g;
        colors[i3 + 2] = tmpCol.b;

        const i4 = i * 4;
        seeds[i4] = rand() * Math.PI * 2;
        seeds[i4 + 1] = distNorm;
        seeds[i4 + 2] = scale;
        seeds[i4 + 3] = isBorder ? 1.0 : 0.0;
      }

      spec.geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
      spec.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
      mesh.instanceMatrix.needsUpdate = true;

      this.meshes.push(mesh);
      this.group.add(mesh);
    }

    // Suelo de prado oscuro aterciopelado + halo sutil bajo el corazón
    this.meadow = buildHeartMeadowDisc();
    this.group.add(this.meadow);

    const auraTex = createGlowTexture(256);
    const auraGeo = new THREE.PlaneGeometry(30, 26);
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
    auraMesh.position.set(0, -0.09, -1.0);
    this.group.add(auraMesh);
  }

  /**
   * Actualiza el tiempo de animación del viento y la opacidad ambiental del prado.
   * @param {number} time Tiempo transcurrido en segundos.
   */
  update(time) {
    this.sharedUniforms.uTime.value = time;
    const vis = this.sharedUniforms.uGardenVisibility.value;
    this.auraMat.opacity = 0.14 + 0.28 * vis;
    this.meadow.material.opacity = 0.18 + 0.74 * vis;
  }

  /** Libera geometrías, materiales y texturas de GPU. */
  dispose() {
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.material.dispose();
    }
    this.meadow.geometry.dispose();
    this.meadow.material.dispose();
    this.auraMat.map.dispose();
    this.auraMat.dispose();
  }
}
