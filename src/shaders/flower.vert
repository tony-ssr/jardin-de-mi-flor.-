attribute vec3 aColor;
attribute vec4 aSeed; // x: phase, y: distNorm (0..1), z: scale, w: isBorder (0..1)
attribute float aPart; // 0: stamen center, 1: inner petal, 2: outer petal
attribute float aPetalTip; // 0: base, 1: tip
attribute float aPetalAngle;

uniform float uTime;
uniform float uIntroBloom;
uniform float uBloomProgress;
uniform float uRippleRadius;
uniform float uRippleStrength;
uniform float uGardenVisibility;

varying vec3 vColor;
varying float vPart;
varying float vTip;
varying float vRipple;
varying float vIsBorder;
varying float vLocalBloom;
varying vec3 vNormal;

void main() {
  float phase = aSeed.x;
  float distNorm = aSeed.y;
  float baseScale = aSeed.z;
  float isBorder = aSeed.w;

  // Radial staggered bloom activation across the heart
  float startAt = distNorm * 0.62 + (phase / 6.2831853) * 0.12;
  float actBloom = smoothstep(startAt, startAt + 0.34, uBloomProgress);
  // Subtle pre-scene breathing bud
  float breathe = 0.055 * sin(uTime * 1.15 + phase);
  float localBloom = clamp(max(uIntroBloom + breathe, actBloom), 0.08, 1.0);

  // Extract instance world origin from column 3 of instanceMatrix
  vec3 worldOrigin = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec2 heartCenter = vec2(0.0, -1.0);
  float radialDist = length(worldOrigin.xz - heartCenter);

  // Luminous radial ripple wave sweeping from center outward
  float rippleDelta = abs(radialDist - uRippleRadius);
  float ripple = exp(-rippleDelta * rippleDelta / 1.35) * uRippleStrength;

  // Transform petal unfolding around its base
  vec3 pos = position;
  vec3 norm = normal;

  if (aPart > 0.5) {
    // Open petals outward from upright bud toward lush cupped blossom
    float targetTilt = aPart < 1.5 ? 0.52 : 0.92;
    float closedTilt = aPart < 1.5 ? -0.45 : -0.25;
    float tilt = mix(closedTilt, targetTilt, localBloom) + ripple * 0.18;

    float c = cos(tilt);
    float s = sin(tilt);
    float rad = length(pos.xz);
    vec2 dir = rad > 0.0001 ? pos.xz / rad : vec2(cos(aPetalAngle), sin(aPetalAngle));

    float newY = pos.y * c - rad * s;
    float newR = pos.y * s + rad * c;
    pos.x = dir.x * newR;
    pos.z = dir.y * newR;
    pos.y = newY;

    // Slight gentle axial twist as flower unfolds
    float twist = (1.0 - localBloom) * 0.45 * (aPart < 1.5 ? 1.0 : -1.0);
    float tc = cos(twist);
    float ts = sin(twist);
    pos.xz = mat2(tc, -ts, ts, tc) * pos.xz;

    float nRad = dot(norm.xz, dir);
    float nY = norm.y * c - nRad * s;
    float nR = norm.y * s + nRad * c;
    norm = normalize(vec3(dir.x * nR, nY, dir.y * nR));
  }

  // Overall flower scale blooms smoothly from bud up to full size
  float flowerScale = baseScale * mix(0.28, 1.0, smoothstep(0.0, 1.0, localBloom));
  flowerScale *= mix(0.62, 1.0, uGardenVisibility);
  pos *= flowerScale;

  // Gentle lift when shockwave passes
  pos.y += ripple * 0.22;

  // Organic multi-wave wind sway (stronger on petal tips)
  float windPhase = uTime * 1.45 + worldOrigin.x * 0.55 + worldOrigin.z * 0.48 + phase * 0.35;
  float swayAmt = (0.045 + 0.055 * aPetalTip) * (0.55 + 0.45 * localBloom);
  pos.x += sin(windPhase) * swayAmt;
  pos.z += cos(windPhase * 0.83 + 1.1) * swayAmt * 0.72;

  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  vColor = aColor;
  vPart = aPart;
  vTip = aPetalTip;
  vRipple = ripple;
  vIsBorder = isBorder;
  vLocalBloom = localBloom;
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * norm);
}
