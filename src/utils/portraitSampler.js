/**
 * @fileoverview Muestreo por importancia (Importance Sampling) del retrato.
 * Combina alfa, magnitud de bordes Sobel y las regiones morfológicas de
 * `face-regions.json` para concentrar mayor detalle y menor tamaño de pétalo
 * en ojos, cejas, nariz, labios y dije de cristal, ordenando de atrás hacia
 * adelante para mezcla alfa sin artefactos.
 */

import * as THREE from 'three';
import {
  ASSETS,
  INTERIOR_FLOWER_HEXES,
  SCENE_LAYOUT,
  sampleHeartSurface
} from '../config.js';

function createSeededRandom(seed = 20261204) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

function inBox(u, v, box) {
  return (
    box &&
    u >= box.x &&
    u <= box.x + box.w &&
    v >= box.y &&
    v <= box.y + box.h
  );
}

function configurePortraitTexture(img) {
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Loads the pre-processed portrait textures and morphological JSON, computes
 * edge + importance-weighted density maps, and generates back-to-front sorted
 * particle attributes for PetalPortrait.
 */
export async function loadAndSamplePortrait(particleCount) {
  const [openImg, closedImg, depthImg, regions] = await Promise.all([
    loadImage(ASSETS.portraitOpen),
    loadImage(ASSETS.portraitClosed),
    loadImage(ASSETS.portraitDepth),
    fetch(ASSETS.faceRegions).then((res) => {
      if (!res.ok) throw new Error(`Failed to load ${ASSETS.faceRegions}`);
      return res.json();
    })
  ]);

  const size = regions.imageSize || 512;

  const openCanvas = document.createElement('canvas');
  openCanvas.width = size;
  openCanvas.height = size;
  const openCtx = openCanvas.getContext('2d', { willReadFrequently: true });
  openCtx.drawImage(openImg, 0, 0, size, size);
  const openData = openCtx.getImageData(0, 0, size, size).data;

  const depthCanvas = document.createElement('canvas');
  depthCanvas.width = size;
  depthCanvas.height = size;
  const depthCtx = depthCanvas.getContext('2d', { willReadFrequently: true });
  depthCtx.drawImage(depthImg, 0, 0, size, size);
  const depthData = depthCtx.getImageData(0, 0, size, size).data;

  const totalPixels = size * size;
  const luma = new Float32Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const o = i * 4;
    luma[i] =
      (0.299 * openData[o] + 0.587 * openData[o + 1] + 0.114 * openData[o + 2]) / 255;
  }

  // Build importance weight & petal-size multiplier grids
  const weights = new Float32Array(totalPixels);
  const sizeScales = new Float32Array(totalPixels);
  const regionTags = new Uint8Array(totalPixels); // 0=torso, 1=hair, 2=face, 3=eyes, 4=pendant
  const cdf = new Float64Array(totalPixels);
  let sumWeights = 0;

  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const alpha = openData[idx * 4 + 3] / 255;
      if (alpha < 0.08) {
        weights[idx] = 0;
        cdf[idx] = sumWeights;
        continue;
      }

      const u = (x + 0.5) / size;

      // Sobel edge magnitude for crisp hair curls, eyes, lips, and crystal pendant
      const xl = Math.max(0, x - 1);
      const xr = Math.min(size - 1, x + 1);
      const yu = Math.max(0, y - 1);
      const yd = Math.min(size - 1, y + 1);
      const gx =
        -luma[yu * size + xl] +
        luma[yu * size + xr] -
        2 * luma[y * size + xl] +
        2 * luma[y * size + xr] -
        luma[yd * size + xl] +
        luma[yd * size + xr];
      const gy =
        -luma[yu * size + xl] -
        2 * luma[yu * size + x] -
        luma[yu * size + xr] +
        luma[yd * size + xl] +
        2 * luma[yd * size + x] +
        luma[yd * size + xr];
      const edge = Math.min(1.0, Math.hypot(gx, gy) * 1.45);

      let regionWeight = 0.9;
      let petalScale = 1.18;
      let tag = v < 0.68 ? 1 : 0; // hair vs torso baseline

      const fo = regions.faceOval;
      const inFaceEllipse =
        fo &&
        ((u - fo.cx) / (fo.w * 0.5)) ** 2 + ((v - fo.cy) / (fo.h * 0.5)) ** 2 <= 1.0;
      if (inFaceEllipse && luma[idx] > 0.22) {
        regionWeight = Math.max(regionWeight, 1.55);
        petalScale = Math.min(petalScale, 0.82);
        tag = 2;
      }
      if (inBox(u, v, regions.nose) || inBox(u, v, regions.leftEyebrow) || inBox(u, v, regions.rightEyebrow)) {
        regionWeight = Math.max(regionWeight, 2.15);
        petalScale = Math.min(petalScale, 0.72);
        tag = 2;
      }
      if (inBox(u, v, regions.pendant)) {
        regionWeight = Math.max(regionWeight, 2.55);
        petalScale = Math.min(petalScale, 0.64);
        tag = 4;
      }
      if (inBox(u, v, regions.lips)) {
        regionWeight = Math.max(regionWeight, 3.0);
        petalScale = Math.min(petalScale, 0.62);
        tag = 2;
      }
      if (inBox(u, v, regions.leftEye) || inBox(u, v, regions.rightEye)) {
        regionWeight = Math.max(regionWeight, 3.7);
        petalScale = Math.min(petalScale, 0.55);
        tag = 3;
      }

      // Soft lift for dark curls so her silhouette remains lush against the night sky
      const w = Math.pow(alpha, 0.85) * (regionWeight + edge * 0.68);
      weights[idx] = w;
      sizeScales[idx] = petalScale;
      regionTags[idx] = tag;
      sumWeights += w;
      cdf[idx] = sumWeights;
    }
  }

  const rand = createSeededRandom(20261204);
  const whiteColor = new THREE.Color('#fff5fa');
  const interiorPalette = INTERIOR_FLOWER_HEXES.map((hex) => new THREE.Color(hex));

  const [cx, cy, cz] = SCENE_LAYOUT.portraitCenter;
  const pSize = SCENE_LAYOUT.portraitSize;

  // Collect particles first so we can sort strictly back-to-front by Z & layer
  const rawParticles = new Array(particleCount);

  for (let i = 0; i < particleCount; i++) {
    const r = rand() * sumWeights;
    // Binary search CDF
    let lo = 0;
    let hi = totalPixels - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cdf[mid] < r) lo = mid + 1;
      else hi = mid;
    }

    const px = lo % size;
    const py = Math.floor(lo / size);
    const jitterX = (rand() - 0.5) * 0.9;
    const jitterY = (rand() - 0.5) * 0.9;
    const u = Math.min(0.999, Math.max(0.001, (px + 0.5 + jitterX) / size));
    const vTop = Math.min(0.999, Math.max(0.001, (py + 0.5 + jitterY) / size));
    const uvY = 1.0 - vTop; // Three.js UV origin is bottom-left

    const depthVal = depthData[lo * 4] / 255;
    const tag = regionTags[lo];
    const baseScale = sizeScales[lo];

    // Map into 3D portrait plane with smooth Z relief
    const tx = cx + (u - 0.5) * pSize;
    const ty = cy + (0.5 - vTop) * pSize;
    const layerOffset = tag === 3 ? 0.08 : tag === 4 ? 0.06 : tag === 2 ? 0.03 : 0.0;
    const tz = cz + (depthVal - 0.45) * 0.85 + layerOffset;

    // Sample starting location from the exact HeartGarden geometry
    const startSample = sampleHeartSurface(rand, 0.25);
    let gardenColor;
    if (startSample.isBorder) {
      gardenColor = whiteColor;
    } else {
      const cIdx = Math.floor(rand() * interiorPalette.length);
      gardenColor = interiorPalette[cIdx];
    }

    const delay =
      (1.0 - startSample.radiusFactor) * 0.20 +
      (vTop * 0.14) +
      rand() * 0.18;
    const helixArm = rand() < 0.5 ? 1.0 : -1.0;
    const randomAngle = rand() * Math.PI * 2;
    const petalSize = baseScale * (0.86 + rand() * 0.28);

    rawParticles[i] = {
      startX: startSample.x,
      startY: startSample.y + 0.22,
      startZ: startSample.z,
      tx,
      ty,
      tz,
      u,
      uvY,
      petalSize,
      delay: Math.min(delay, 0.46),
      helixArm,
      randomAngle,
      tag,
      gr: gardenColor.r,
      gg: gardenColor.g,
      gb: gardenColor.b,
      sortKey: tz + (tag === 3 ? 0.06 : tag === 4 ? 0.04 : 0.0)
    };
  }

  // Sort back-to-front so NormalBlending + depthWrite: false layers eyes & lips cleanly
  rawParticles.sort((a, b) => a.sortKey - b.sortKey);

  const positions = new Float32Array(particleCount * 3);
  const startPositions = new Float32Array(particleCount * 3);
  const targetPositions = new Float32Array(particleCount * 3);
  const uvs = new Float32Array(particleCount * 2);
  const sizes = new Float32Array(particleCount);
  const seeds = new Float32Array(particleCount * 4);
  const gardenColors = new Float32Array(particleCount * 3);

  for (let i = 0; i < particleCount; i++) {
    const p = rawParticles[i];
    const i3 = i * 3;
    const i2 = i * 2;
    const i4 = i * 4;

    positions[i3] = p.tx;
    positions[i3 + 1] = p.ty;
    positions[i3 + 2] = p.tz;

    startPositions[i3] = p.startX;
    startPositions[i3 + 1] = p.startY;
    startPositions[i3 + 2] = p.startZ;

    targetPositions[i3] = p.tx;
    targetPositions[i3 + 1] = p.ty;
    targetPositions[i3 + 2] = p.tz;

    uvs[i2] = p.u;
    uvs[i2 + 1] = p.uvY;

    sizes[i] = p.petalSize;

    seeds[i4] = p.delay;
    seeds[i4 + 1] = p.helixArm;
    seeds[i4 + 2] = p.randomAngle;
    seeds[i4 + 3] = p.tag;

    gardenColors[i3] = p.gr;
    gardenColors[i3 + 1] = p.gg;
    gardenColors[i3 + 2] = p.gb;
  }

  return {
    attributes: {
      positions,
      startPositions,
      targetPositions,
      uvs,
      sizes,
      seeds,
      gardenColors
    },
    texOpen: configurePortraitTexture(openImg),
    texClosed: configurePortraitTexture(closedImg),
    regions
  };
}
