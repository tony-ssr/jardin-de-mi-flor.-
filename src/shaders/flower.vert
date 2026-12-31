/**
 * Vertex shader para el jardín botánico instanciado (Rosas, Tulipanes y Lirios).
 *
 * Responsabilidades:
 *  - Florecimiento radial escalonado (`uBloomProgress`) articulando cada pétalo
 *    alrededor de la unión con el tallo (`0, uHeadHeight, 0`).
 *  - Respeta la silueta distintiva de cada especie (`uSpecies`: 0=Rosa, 1=Tulipán, 2=Lirio).
 *  - Balanceo en voladizo (`pos.y * pos.y`) para que los tallos permanezcan anclados
 *    al prado nocturno mientras las corolas se mecen suavemente con la brisa.
 *  - Onda radial de luz (`uRippleRadius` / `uRippleStrength`).
 */

attribute vec3 aColor;
attribute vec4 aSeed; // x: fase, y: distNorm (0..1), z: escala, w: esBorde (0..1)
attribute float aPart; // 0: tallo/cáliz, 0.5: hoja, 1..3: pétalos, 4: estambres
attribute vec2 aPetalUv;
attribute float aPetalAngle;

uniform float uTime;
uniform float uIntroBloom;
uniform float uBloomProgress;
uniform float uRippleRadius;
uniform float uRippleStrength;
uniform float uGardenVisibility;
uniform float uSpecies; // 0: Rosa, 1: Tulipán, 2: Lirio
uniform float uHeadHeight;

varying vec3 vColor;
varying float vPart;
varying vec2 vPetalUv;
varying float vRipple;
varying float vIsBorder;
varying float vLocalBloom;
varying vec3 vNormal;
varying vec3 vViewPos;

void main() {
  float phase = aSeed.x;
  float distNorm = aSeed.y;
  float baseScale = aSeed.z;
  float isBorder = aSeed.w;

  // Activación radial de la floración desde el corazón hacia afuera
  float startAt = distNorm * 0.52 + (phase / 6.2831853) * 0.14;
  float actBloom = smoothstep(startAt, startAt + 0.36, uBloomProgress);
  float breathe = 0.045 * sin(uTime * 1.15 + phase);
  float localBloom = clamp(max(uIntroBloom + breathe, actBloom), 0.14, 1.0);

  // Origen mundial de la instancia
  vec3 worldOrigin = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float radialDist = length(worldOrigin.xz - vec2(0.0, -1.0));
  float rippleDelta = abs(radialDist - uRippleRadius);
  float ripple = exp(-rippleDelta * rippleDelta / 1.8) * uRippleStrength;

  vec3 pos = position;
  vec3 norm = normal;

  // Articulación realista de pétalos alrededor del receptáculo floral (0, uHeadHeight, 0)
  if (aPart >= 0.9 && aPart < 3.6) {
    vec3 pivot = vec3(0.0, uHeadHeight, 0.0);
    vec3 rel = pos - pivot;

    // Ángulo de apertura específico según especie y corona
    float closedAngle = -0.34;
    float openAngle = 0.04;
    if (uSpecies < 0.5) {
      // Rosa: el centro permanece más recogido y las coronas exteriores se abren más
      closedAngle = aPart < 1.5 ? -0.18 : -0.36;
      openAngle = aPart < 1.5 ? 0.02 : (aPart < 2.5 ? 0.10 : 0.24);
    } else if (uSpecies < 1.5) {
      // Tulipán: mantiene su copa elegante y contenida al abrir
      closedAngle = -0.24;
      openAngle = aPart < 1.5 ? 0.0 : 0.08;
    } else {
      // Lirio: se despliega ampliamente en trompeta-estrella
      closedAngle = -0.32;
      openAngle = aPart < 2.5 ? 0.08 : 0.16;
    }

    float tilt = mix(closedAngle, openAngle, localBloom) + ripple * 0.08;
    float c = cos(tilt);
    float s = sin(tilt);
    vec2 dir = vec2(cos(aPetalAngle), sin(aPetalAngle));
    float rad = dot(rel.xz, dir);
    float tanComp = dot(rel.xz, vec2(-dir.y, dir.x));

    float newY = rel.y * c - rad * s;
    float newR = rel.y * s + rad * c;
    rel.xz = dir * newR + vec2(-dir.y, dir.x) * tanComp;
    rel.y = newY;
    pos = pivot + rel;

    // Rotar también la normal para iluminación coherente
    float nRad = dot(norm.xz, dir);
    float nTan = dot(norm.xz, vec2(-dir.y, dir.x));
    float nY = norm.y * c - nRad * s;
    float nR = norm.y * s + nRad * c;
    norm = normalize(vec3(dir.x * nR - dir.y * nTan, nY, dir.y * nR + dir.x * nTan));
  }

  // Crecimiento suave de la flor manteniendo el tallo anclado al suelo (y = 0)
  float growth = baseScale * mix(0.45, 1.0, smoothstep(0.0, 0.9, localBloom));
  growth *= mix(0.76, 1.0, uGardenVisibility);
  pos *= growth;

  // Balanceo orgánico en voladizo (más fuerte en lo alto, nulo en la raíz)
  float windPhase = uTime * 1.35 + worldOrigin.x * 0.42 + worldOrigin.z * 0.38 + phase * 0.4;
  float hFactor = clamp(pos.y * pos.y, 0.0, 1.15);
  pos.x += sin(windPhase) * 0.09 * hFactor;
  pos.z += cos(windPhase * 0.81 + 1.2) * 0.07 * hFactor;
  pos.y += ripple * 0.14 * clamp(pos.y, 0.0, 1.0);

  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  vColor = aColor;
  vPart = aPart;
  vPetalUv = aPetalUv;
  vRipple = ripple;
  vIsBorder = isBorder;
  vLocalBloom = localBloom;
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * norm);
  vViewPos = -mvPosition.xyz;
}
