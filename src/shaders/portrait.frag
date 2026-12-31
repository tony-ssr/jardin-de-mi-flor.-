uniform sampler2D uPetalTex;
uniform sampler2D uTexOpen;
uniform sampler2D uTexClosed;
uniform float uEyeOpen;
uniform float uColorMix;
uniform float uPortraitOpacity;
uniform float uEyeGlowWave;
uniform vec2 uLeftEyeCenter; // top-down UV y flipped to bottom-left WebGL UV
uniform vec2 uRightEyeCenter;
uniform float uEyeRadius;

varying vec2 vTexUv;
varying vec3 vGardenColor;
varying float vAngle;
varying float vTag;
varying float vProgress;
varying float vTouch;
varying float vTwinkle;

void main() {
  // Rotate gl_PointCoord for varied botanical petal orientation
  vec2 centered = gl_PointCoord - 0.5;
  float c = cos(vAngle);
  float s = sin(vAngle);
  vec2 rotUv = vec2(centered.x * c - centered.y * s, centered.x * s + centered.y * c) + 0.5;

  float petalMask = texture2D(uPetalTex, rotUv).a;
  if (petalMask < 0.05) discard;

  // Textures are SRGBColorSpace -> hardware returns linear RGB in WebGL2
  vec4 openSample = texture2D(uTexOpen, vTexUv);
  vec4 closedSample = texture2D(uTexClosed, vTexUv);

  // Smooth natural crossfade from serene closed eyelids to real open eyes
  vec3 portraitRgb = mix(closedSample.rgb, openSample.rgb, uEyeOpen);

  // Subtle uniform lift so dark curls stay softly visible against #04020a without tag seams
  float luma = dot(portraitRgb, vec3(0.299, 0.587, 0.114));
  float darkMask = 1.0 - smoothstep(0.02, 0.18, luma);
  portraitRgb += vec3(0.010, 0.007, 0.014) * darkMask;

  // Slight warm clarity on face/skin while strictly capping below bloom threshold (1.0)
  float isFaceOrFeature = step(1.5, vTag);
  portraitRgb = mix(portraitRgb, portraitRgb * 1.06, isFaceOrFeature * 0.45);

  // Protect portrait from HDR bloom blowout so skin tones stay crisp & natural
  float outLuma = dot(portraitRgb, vec3(0.2126, 0.7152, 0.0722));
  if (outLuma > 0.88) {
    portraitRgb *= 0.88 / outLuma;
  }

  // Luminous garden color during swirling double-helix vortex (kept rich, no whiteout)
  float vortexRadiance = 0.86;
  vec3 vortexCol = vGardenColor * vortexRadiance;

  // Blend smoothly from swirling flower hues into María Alejandra's real palette
  float localColorMix = smoothstep(0.32, 0.96, vProgress) * uColorMix;
  vec3 col = mix(vortexCol, portraitRgb, localColorMix);

  // Subtle pearlescent shimmer rings radiating from both eyes at 14.3s
  if (uEyeGlowWave > 0.001 && uEyeGlowWave < 0.999) {
    float waveR = uEyeRadius * (0.4 + uEyeGlowWave * 5.2);
    float dL = abs(length(vTexUv - uLeftEyeCenter) - waveR);
    float dR = abs(length(vTexUv - uRightEyeCenter) - waveR);
    float ring = exp(-min(dL, dR) * min(dL, dR) / 0.00075);
    float waveEnv = sin(uEyeGlowWave * 3.14159265);
    col += vec3(0.95, 0.78, 0.65) * ring * waveEnv * 0.42;
  }

  // Delicate sparkle on the crystal pendant (regionTag == 4)
  if (vTag > 3.5) {
    col += vec3(0.35, 0.42, 0.55) * pow(vTwinkle, 4.0) * 0.38 * localColorMix;
  }

  // Interactive touch creates a soft warm rosy glint along repelled petals
  col += vec3(0.55, 0.24, 0.40) * vTouch * 0.55;

  // Silky oval/top vignette feather so top hair edge floats organically in the night sky
  float topFeather = smoothstep(1.0, 0.84, vTexUv.y);
  float sideTopCorner = smoothstep(0.62, 0.28, length((vTexUv - vec2(0.5, 0.50)) * vec2(1.06, 0.98)));
  float edgeFeather = mix(1.0, topFeather * mix(0.65, 1.0, sideTopCorner), localColorMix);

  // During flight petals stay solid; once settled they obey photo edge alpha cleanly
  float imgAlpha = mix(1.0, openSample.a * edgeFeather, localColorMix);
  float alpha = petalMask * imgAlpha * uPortraitOpacity;
  if (alpha < 0.02) discard;

  gl_FragColor = vec4(col, alpha);
}
