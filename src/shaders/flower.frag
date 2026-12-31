uniform float uGardenVisibility;

varying vec3 vColor;
varying float vPart;
varying float vTip;
varying float vRipple;
varying float vIsBorder;
varying float vLocalBloom;
varying vec3 vNormal;

void main() {
  // Moonlight key direction from above-right-back + soft frontal fill
  vec3 lightDir = normalize(vec3(0.25, 0.92, 0.35));
  float diff = clamp(dot(normalize(vNormal), lightDir), 0.0, 1.0);
  float hemi = 0.55 + 0.45 * vNormal.y;

  // Linear warm amber stamen glow
  vec3 stamenColor = vec3(1.0, 0.62, 0.12);
  vec3 finalColor;

  if (vPart < 0.5) {
    // Glowing gynoecium core kissing the bloom threshold cleanly
    float coreGlow = mix(0.68, 1.15, vLocalBloom) + vRipple * 0.28;
    finalColor = stamenColor * coreGlow;
  } else {
    // Velvety saturated petal gradient: deep base, luminous rim-lit tip
    float petalShade = mix(0.36, 0.92, vTip) * (0.58 + 0.34 * hemi + 0.22 * diff);
    vec3 tipTint = mix(vColor * 0.72, vColor * 1.08, vTip);
    finalColor = tipTint * petalShade;

    // Outer perimeter flowers glow softly pearl-white with crisp petal separation
    if (vIsBorder > 0.5) {
      float borderShade = mix(0.58, 1.04, vTip) * (0.72 + 0.28 * diff);
      float borderGlow = mix(0.66, 1.02, vLocalBloom);
      finalColor = vColor * borderGlow * borderShade;
    }

    // Gentle warm translucency at petal heart
    finalColor += vec3(0.14, 0.08, 0.10) * (1.0 - vTip) * vLocalBloom * 0.32;
  }

  // Graceful golden-rose radial shockwave without whiteout
  vec3 rippleTint = mix(vec3(1.0, 0.78, 0.42), vec3(1.0, 0.48, 0.76), vTip);
  finalColor += rippleTint * vRipple * 0.38;

  // Dim gently during Acts 3/4 so the rising vortex & portrait command focus
  finalColor *= mix(0.16, 1.0, uGardenVisibility);

  gl_FragColor = vec4(finalColor, 1.0);
}
