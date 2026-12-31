/**
 * Vertex shader para la lluvia continua de pétalos 3D detrás del retrato.
 *
 * Todos los cálculos aerodinámicos corren en GPU: caída gravitatoria con
 * envoltura vertical cíclica, deriva pendular por la brisa nocturna y rotación
 * suave en 3D imitando pétalos reales cayendo en cámara lenta.
 */

attribute vec3 aColor;
attribute vec4 aSeed; // x: fase, y: velocidad caída, z: escala, w: tipo (0 rosa, 1 tulipán, 2 lirio)
attribute vec3 aOrigin; // x, yOffset, z

uniform float uTime;

varying vec3 vColor;
varying vec2 vUv;
varying float vFade;
varying float vKind;

/** Construye una matriz de rotación alrededor de eje Y y X. */
mat3 rotYX(float ay, float ax) {
  float cy = cos(ay), sy = sin(ay);
  float cx = cos(ax), sx = sin(ax);
  return mat3(
    cy, sy * sx, sy * cx,
    0.0, cx, -sx,
    -sy, cy * sx, cy * cx
  );
}

void main() {
  float phase = aSeed.x;
  float fallSpeed = aSeed.y;
  float pScale = aSeed.z;
  float kind = aSeed.w;

  // Rango vertical detrás del retrato (5.5 -> 24.5)
  float spanY = 19.0;
  float topY = 24.5;
  float travel = mod(aOrigin.y + uTime * fallSpeed, spanY);
  float worldY = topY - travel;

  // Deriva lateral tipo péndulo suave con la brisa
  float swayX = sin(uTime * (0.55 + fallSpeed * 0.25) + phase) * 1.35;
  float swayZ = cos(uTime * (0.42 + fallSpeed * 0.18) + phase * 1.3) * 0.65;

  // Rotación aérea orgánica (tumble) de pétalo liviano
  float angY = phase + uTime * (0.65 + fallSpeed * 0.35);
  float angX = sin(uTime * (0.9 + fallSpeed * 0.3) + phase) * 0.85 + uTime * 0.28;
  vec3 localPos = rotYX(angY, angX) * (position * pScale);

  vec3 worldPos = vec3(aOrigin.x + swayX, worldY, aOrigin.z + swayZ) + localPos;

  // Aparición y desaparición suave en bordes superior e inferior
  float normY = travel / spanY;
  vFade = smoothstep(0.0, 0.14, normY) * (1.0 - smoothstep(0.84, 1.0, normY));

  vColor = aColor;
  vUv = uv;
  vKind = kind;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
}
