/**
 * @fileoverview Generadores procedurales de texturas Canvas2D: silueta suave
 * de pétalo de rosa, resplandor gaussiano y textura de estela táctil
 * interactiva (inspirada en Bruno Imbrizi).
 */

import * as THREE from 'three';

/**
 * Procedural soft botanical rose petal alpha/shading texture (128x128).
 * Rounded heart-notched apex, gently tapered base, delicate silk translucency.
 */
export function createPetalTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size * 0.5, size * 0.5);

  const r = size * 0.43;

  // Soft petal contour: tapered bottom, plump lobes, gentle center notch
  ctx.beginPath();
  ctx.moveTo(0, r * 0.88);
  ctx.bezierCurveTo(-r * 0.72, r * 0.62, -r * 1.02, -r * 0.08, -r * 0.68, -r * 0.66);
  ctx.bezierCurveTo(-r * 0.44, -r * 0.98, -r * 0.14, -r * 0.90, 0, -r * 0.72);
  ctx.bezierCurveTo(r * 0.14, -r * 0.90, r * 0.44, -r * 0.98, r * 0.68, -r * 0.66);
  ctx.bezierCurveTo(r * 1.02, -r * 0.08, r * 0.72, r * 0.62, 0, r * 0.88);
  ctx.closePath();

  // Radial silk translucency: crisp bright core, softly feathered margin
  const grad = ctx.createRadialGradient(0, r * 0.06, r * 0.05, 0, 0, r * 0.96);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.58, 'rgba(255, 255, 255, 0.96)');
  grad.addColorStop(0.84, 'rgba(250, 248, 255, 0.72)');
  grad.addColorStop(1.0, 'rgba(245, 240, 255, 0.0)');

  ctx.filter = 'blur(1.4px)';
  ctx.fillStyle = grad;
  ctx.fill();

  // Subtle central botanical vein highlight
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-atop';
  const veinGrad = ctx.createLinearGradient(0, r * 0.75, 0, -r * 0.65);
  veinGrad.addColorStop(0.0, 'rgba(225, 215, 230, 0.18)');
  veinGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.16)');
  veinGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.strokeStyle = veinGrad;
  ctx.lineWidth = size * 0.024;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.72);
  ctx.lineTo(0, -r * 0.56);
  ctx.stroke();

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Smooth Gaussian radial glow texture for fireflies, stars, and moon corona.
 */
export function createGlowTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size * 0.5;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.18, 'rgba(255, 250, 240, 0.85)');
  grad.addColorStop(0.45, 'rgba(255, 235, 225, 0.25)');
  grad.addColorStop(0.75, 'rgba(255, 220, 230, 0.05)');
  grad.addColorStop(1.0, 'rgba(255, 220, 230, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Interactive decaying touch-trail canvas texture (inspired by Bruno Imbrizi's
 * interactive-particles). Red channel encodes repulsion intensity, G/B encode
 * pointer movement direction mapped to [0, 1].
 */
export function createTouchTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(0, 128, 128)';
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;

  const maxAge = 0.85;
  const radius = size * 0.14;
  const trail = [];
  let lastPoint = null;
  let dirty = false;

  function addTouch(u, v) {
    if (u < -0.1 || u > 1.1 || v < -0.1 || v > 1.1) return;
    let dx = 0;
    let dy = 0;
    let force = 0.55;
    if (lastPoint) {
      dx = u - lastPoint.x;
      dy = v - lastPoint.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.0005) {
        dx /= dist;
        dy /= dist;
      }
      force = Math.min(1.0, 0.45 + dist * 9.0);
    }
    lastPoint = { x: u, y: v };
    trail.push({ x: u, y: v, age: 0, force, dx, dy });
    if (trail.length > 48) trail.shift();
    dirty = true;
  }

  function clearLast() {
    lastPoint = null;
  }

  function update(dt) {
    if (!dirty && trail.length === 0) return;

    ctx.fillStyle = 'rgb(0, 128, 128)';
    ctx.fillRect(0, 0, size, size);

    for (let i = trail.length - 1; i >= 0; i--) {
      const p = trail[i];
      p.age += dt;
      if (p.age >= maxAge) {
        trail.splice(i, 1);
      }
    }

    for (let i = 0; i < trail.length; i++) {
      const p = trail[i];
      const life = 1.0 - p.age / maxAge;
      const intensity = Math.sin(Math.min(life * Math.PI * 0.85, Math.PI)) * p.force;
      const cx = p.x * size;
      // Flip Y so canvas top corresponds to UV v=1
      const cy = (1.0 - p.y) * size;
      const r = radius * (0.65 + 0.55 * (1.0 - life));

      const rCh = Math.round(Math.min(255, intensity * 255));
      const gCh = Math.round(Math.max(0, Math.min(255, 128 + p.dx * 120)));
      const bCh = Math.round(Math.max(0, Math.min(255, 128 + p.dy * 120)));

      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0.0, `rgba(${rCh}, ${gCh}, ${bCh}, ${0.85 * intensity})`);
      grad.addColorStop(0.55, `rgba(${rCh}, ${gCh}, ${bCh}, ${0.35 * intensity})`);
      grad.addColorStop(1.0, `rgba(0, 128, 128, 0.0)`);

      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
    texture.needsUpdate = true;
    dirty = trail.length > 0;
  }

  function reset() {
    trail.length = 0;
    lastPoint = null;
    dirty = false;
    ctx.fillStyle = 'rgb(0, 128, 128)';
    ctx.fillRect(0, 0, size, size);
    texture.needsUpdate = true;
  }

  return { texture, addTouch, clearLast, update, reset };
}
