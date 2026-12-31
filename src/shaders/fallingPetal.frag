/**
 * Fragment shader sedoso para los pétalos de rosa, tulipán y lirio que caen
 * detrás del retrato y el mensaje de amor.
 */

uniform float uOpacity;

varying vec3 vColor;
varying vec2 vUv;
varying float vFade;
varying float vKind;

void main() {
  // Silueta orgánica suavizada según la especie del pétalo
  vec2 centered = vUv - vec2(0.5, 0.5);
  float xScale = vKind > 1.5 ? 2.45 : (vKind > 0.5 ? 2.15 : 1.92);
  float yScale = 1.95;
  float dist = length(vec2(centered.x * xScale, centered.y * yScale));
  if (dist > 1.0) discard;

  float edgeSoft = 1.0 - smoothstep(0.68, 1.0, dist);
  float grad = mix(0.68, 1.12, vUv.y);
  // Sutil brillo de luna sin sobreexponer ni distraer del rostro
  vec3 col = vColor * grad * (vKind > 1.5 ? 1.02 : 0.92);
  float alpha = edgeSoft * vFade * uOpacity * 0.86;
  if (alpha < 0.02) discard;

  gl_FragColor = vec4(col, alpha);
}
