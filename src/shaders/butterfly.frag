uniform float uOpacity;

varying vec2 vUv;
varying vec3 vColor;
varying float vSide;
varying float vGlow;
varying float vFlap;

void main() {
  if (abs(vSide) < 0.5) {
    // Slender warm-obsidian body
    gl_FragColor = vec4(vec3(0.08, 0.04, 0.07), uOpacity);
    return;
  }

  float distEdge = clamp(vUv.x, 0.0, 1.0);
  // Subtle organic wing vein pattern
  float veinA = abs(sin((vUv.y * 8.5 + vUv.x * 2.2) * 3.14159));
  float veinB = abs(sin((vUv.y * 4.2 - vUv.x * 3.6) * 3.14159));
  float veins = smoothstep(0.04, 0.22, veinA) * smoothstep(0.03, 0.18, veinB);

  // Jewel-toned inner wing transitioning to luminous pearl rim highlight
  vec3 innerTone = vColor * (0.68 + 0.42 * vFlap);
  vec3 rimTone = mix(vColor, vec3(1.0, 0.94, 0.96), 0.55) * (1.12 + 0.26 * vGlow);
  vec3 col = mix(innerTone, rimTone, smoothstep(0.45, 0.95, distEdge));

  // Delicate dark lace framing along wing margin
  col *= mix(0.65, 1.0, veins);
  float edgeMask = 1.0 - smoothstep(0.94, 1.0, distEdge) * 0.25;

  gl_FragColor = vec4(col * edgeMask, uOpacity * 0.94);
}
