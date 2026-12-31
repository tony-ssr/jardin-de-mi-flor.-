attribute vec3 aStartPos;
attribute vec3 aTargetPos;
attribute vec2 aTexUv;
attribute float aSize;
attribute vec4 aSeed; // x: delay, y: helixArm (-1/+1), z: randomAngle, w: regionTag
attribute vec3 aGardenColor;

uniform float uTime;
uniform float uPixelRatio;
uniform float uVortexProgress;
uniform float uSettleAmount;
uniform float uPointScale;
uniform float uPortraitOpacity;
uniform vec2 uPortraitCenterXY;
uniform float uPortraitSize;
uniform sampler2D uTouchTex;
uniform float uTouchStrength;

varying vec2 vTexUv;
varying vec3 vGardenColor;
varying float vAngle;
varying float vTag;
varying float vProgress;
varying float vTouch;
varying float vTwinkle;

// Lightweight smooth 3D trigonometric curl-inspired turbulence field
vec3 smoothCurl(vec3 p, float t) {
  float s1 = sin(p.y * 0.52 + t * 1.15);
  float c1 = cos(p.z * 0.48 - t * 0.95);
  float s2 = sin(p.z * 0.56 + t * 1.05);
  float c2 = cos(p.x * 0.50 + t * 1.25);
  float s3 = sin(p.x * 0.46 - t * 1.10);
  float c3 = cos(p.y * 0.54 + t * 0.85);
  return vec3(
    (s1 - c1) * 0.65,
    (s2 - c2) * 0.35,
    (s3 - c3) * 0.65
  );
}

void main() {
  float delay = aSeed.x;
  float helixArm = aSeed.y;
  float randAngle = aSeed.z;
  float tag = aSeed.w;

  // Staggered smooth flight from heart garden -> double helix -> portrait target
  float p = smoothstep(delay, delay + 0.54, uVortexProgress);
  // Ease in-out cubic for silky lift-off and landing
  float ease = p < 0.5 ? 4.0 * p * p * p : 1.0 - pow(-2.0 * p + 2.0, 3.0) * 0.5;

  // Base vertical S-curve interpolation
  vec3 pos = mix(aStartPos, aTargetPos, ease);

  // Double-helix spiral envelope peaking mid-flight and collapsing cleanly to 0 at landing
  float arch = sin(p * 3.14159265);
  float swirlRadius = arch * arch * 2.95;
  float spiralAngle = (helixArm > 0.0 ? 0.0 : 3.14159265) + helixArm * ease * 8.2 + uTime * 0.42 * arch + (randAngle - 3.14159) * 0.28;
  pos.x = mix(pos.x, cos(spiralAngle) * swirlRadius, arch * 0.85);
  pos.z = mix(pos.z, -2.0 + sin(spiralAngle) * swirlRadius * 0.72, arch * 0.85);
  pos.y += arch * 1.35;

  // Analytical curl turbulence during vortex flight
  vec3 curl = smoothCurl(pos + vec3(randAngle * 0.6, 0.0, randAngle * 0.4), uTime);
  pos += curl * (arch * 1.45);

  // Living organic micro-motion once portrait settles
  float breathe = sin(uTime * 1.35) * 0.04;
  float isHair = step(0.5, tag) * step(tag, 1.5);
  float isTorso = step(tag, 0.5);

  // Chest/torso gentle breathing rise
  pos.y += breathe * (0.35 + 0.65 * isTorso);
  pos.z += sin(uTime * 1.35 - 0.6) * 0.035 * (0.4 + 0.6 * isTorso);

  // Subtle nocturnal breeze through dark curly hair strands
  float hairWaveX = sin(uTime * 1.6 + aTargetPos.y * 1.4 + randAngle) * 0.045;
  float hairWaveZ = cos(uTime * 1.3 + aTargetPos.x * 1.6 + randAngle) * 0.035;
  pos.x += hairWaveX * isHair * uSettleAmount;
  pos.z += hairWaveZ * isHair * uSettleAmount;

  // Silk Z ripple across settled portrait
  float waveZ = sin(aTargetPos.x * 0.85 + uTime * 1.05) * cos(aTargetPos.y * 0.75 + uTime * 0.82) * 0.025;
  pos.z += waveZ * uSettleAmount;

  // Interactive touch/pointer repulsion field mapped onto portrait plane
  vec2 portraitUv = (aTargetPos.xy - uPortraitCenterXY) / uPortraitSize + 0.5;
  vec3 touchSample = texture2D(uTouchTex, clamp(portraitUv, 0.0, 1.0)).rgb;
  float touchForce = touchSample.r * uTouchStrength * uSettleAmount;
  if (touchForce > 0.002) {
    vec2 pushDir = (touchSample.gb - 0.5) * 2.0;
    vec2 dirVec = vec2(cos(randAngle), sin(randAngle)) + pushDir * 1.6;
    vec2 radial = dirVec / max(length(dirVec), 0.001);
    pos.xy += radial * touchForce * 0.58;
    pos.z += touchForce * 0.88;
  }

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // Delicate fluttering petals during flight -> crisp velvety mosaic at landing
  float vortexScale = mix(0.54, 1.0, smoothstep(0.52, 0.98, p));
  float distAtten = 16.5 / max(-mvPosition.z, 2.0);
  gl_PointSize = clamp(aSize * uPointScale * vortexScale * uPixelRatio * distAtten, 2.0, 26.0);

  vTexUv = aTexUv;
  vGardenColor = aGardenColor;
  vAngle = randAngle + (1.0 - ease) * helixArm * 5.2 + sin(uTime * 0.9 + randAngle) * 0.14 * uSettleAmount;
  vTag = tag;
  vProgress = ease;
  vTouch = touchForce;
  vTwinkle = 0.5 + 0.5 * sin(uTime * 3.1 + randAngle * 5.0);
}
