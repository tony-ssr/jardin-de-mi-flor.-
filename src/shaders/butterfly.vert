attribute vec3 aColor;
attribute vec4 aSeed; // x: flapPhase, y: flapFreq, z: glow, w: size
attribute float aWingSide; // -1 left, 0 body, +1 right

uniform float uTime;

varying vec2 vUv;
varying vec3 vColor;
varying float vSide;
varying float vGlow;
varying float vFlap;

void main() {
  vec3 pos = position;
  float flapAngle = sin(uTime * aSeed.y + aSeed.x);

  // Rotate left/right wings around the central spine (x = 0)
  if (abs(aWingSide) > 0.5) {
    float wingRad = abs(pos.x);
    float signedAngle = flapAngle * 1.06;
    float c = cos(signedAngle);
    float s = sin(signedAngle);

    // Subtle bend near outer wing tip for organic silk motion
    float tipLag = wingRad * 0.35 * cos(uTime * aSeed.y + aSeed.x);
    float effectiveAngle = signedAngle + tipLag * 0.22;
    c = cos(effectiveAngle);
    s = sin(effectiveAngle);

    float newX = wingRad * c;
    float newY = wingRad * s + pos.y;
    pos.x = sign(aWingSide) * newX;
    pos.y = newY;
  } else {
    // Gentle counter-bob on slender body
    pos.y -= flapAngle * 0.035;
  }

  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  vUv = uv;
  vColor = aColor;
  vSide = aWingSide;
  vGlow = aSeed.z;
  vFlap = 0.5 + 0.5 * flapAngle;
}
