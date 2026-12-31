/**
 * Fragment shader botánico en espacio lineal HDR para Rosas, Tulipanes y Lirios.
 *
 * Incluye:
 *  - Iluminación de luna + rebote cálido inferior de luciérnagas.
 *  - Subsurface scattering (SSS) suave y oclusión ambiental en la garganta floral.
 *  - Micro-texturas procedurales por especie:
 *      • Rosa (0): brillo aterciopelado Fresnel en bordes y profundidad interna.
 *      • Tulipán (1): estrías satinadas longitudinales y base dorada de néctar.
 *      • Lirio (2): nervadura central luminosa, garganta ruborizada y motas carmesí
 *        estilo Stargazer junto con anteras de polen ámbar/óxido.
 */

uniform float uGardenVisibility;
uniform float uSpecies; // 0: Rosa, 1: Tulipán, 2: Lirio

varying vec3 vColor;
varying float vPart;
varying vec2 vPetalUv;
varying float vRipple;
varying float vIsBorder;
varying float vLocalBloom;
varying vec3 vNormal;
varying vec3 vViewPos;

/** Ruido determinista compacto para las motas naturales de los lirios. */
float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewPos);
  // Orientar la normal hacia la cámara para superficies de pétalos de doble cara
  if (!gl_FrontFacing) N = -N;

  vec3 moonDir = normalize(vec3(0.32, 0.88, 0.36));
  float diff = clamp(dot(N, moonDir), 0.0, 1.0);
  float hemi = 0.50 + 0.50 * N.y;
  float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.8);
  // Subsurface scattering cálido cuando la luz atraviesa pétalos finos
  float sss = pow(clamp(dot(-moonDir, V), 0.0, 1.0), 2.2) * 0.42;

  vec3 finalColor;

  if (vPart < 0.8) {
    // Tallos (0.0), cáliz y hojas (0.5) en verde esmeralda/salvia nocturno
    float isLeaf = step(0.25, vPart);
    vec3 stemCol = vec3(0.032, 0.095, 0.048);
    vec3 leafCol = vec3(0.048, 0.148, 0.068);
    // Nervadura central suave en las hojas
    float midrib = exp(-pow(abs(vPetalUv.x - 0.5) * 8.0, 2.0)) * 0.045;
    vec3 foliage = mix(stemCol, leafCol + vec3(0.015, midrib, 0.01), isLeaf);
    finalColor = foliage * (0.52 + 0.62 * hemi + 0.35 * diff) + vec3(0.03, 0.07, 0.04) * fresnel;
  } else if (vPart > 3.5) {
    // Estambres y anteras de polen ámbar/oxidado (muy visibles en lirios)
    vec3 pollen = mix(vec3(0.88, 0.64, 0.18), vec3(0.95, 0.34, 0.08), smoothstep(0.65, 1.0, vPetalUv.y));
    finalColor = pollen * (0.85 + 0.35 * diff + vRipple * 0.25);
  } else {
    float v = clamp(vPetalUv.y, 0.0, 1.0);
    float uCenter = abs(vPetalUv.x - 0.5) * 2.0;
    // Oclusión ambiental suave en el corazón de la corola
    float ao = smoothstep(0.0, 0.44, v);
    vec3 col = vColor;
    float sheenAmt = 0.20;

    if (uSpecies < 0.5) {
      // ROSA: saturación profunda en el centro y brillo aterciopelado en el borde
      col = mix(col * 0.48, col * 1.12, smoothstep(0.15, 0.88, v));
      sheenAmt = 0.34;
    } else if (uSpecies < 1.5) {
      // TULIPÁN: estrías satinadas longitudinales y base cálida de néctar dorado
      float striation = 0.92 + 0.08 * sin(vPetalUv.x * 46.0);
      vec3 nectarBase = vec3(1.0, 0.72, 0.22) * 0.88;
      col = mix(nectarBase, col * striation, smoothstep(0.08, 0.32, v));
      col *= mix(0.72, 1.08, v);
      sheenAmt = 0.26;
    } else {
      // LIRIO: garganta verde-rosada, nervadura central luminosa y motas Stargazer
      vec3 throat = vec3(0.55, 0.78, 0.34);
      col = mix(throat, col, smoothstep(0.0, 0.22, v));
      float midrib = exp(-uCenter * uCenter * 18.0) * 0.20;
      col += mix(vec3(0.16, 0.14, 0.18), col * 0.28, 0.4) * midrib;

      // Motas carmesí finas en la garganta interna (más marcadas en lirios no blancos)
      vec2 speckUv = floor(vec2(vPetalUv.x * 22.0, v * 34.0));
      float speck = step(0.86, hash21(speckUv)) * (1.0 - smoothstep(0.18, 0.58, v)) * (1.0 - uCenter * 0.55);
      col = mix(col, vec3(0.45, 0.03, 0.16), speck * (vIsBorder > 0.5 ? 0.14 : 0.62));
      sheenAmt = 0.22;
    }

    float shade = mix(0.42, 1.02, ao) * (0.56 + 0.34 * hemi + 0.32 * diff);
    finalColor = col * shade + col * (sss + fresnel * sheenAmt);

    // Borde exterior blanco perlado besando el umbral HDR para delinear el corazón
    if (vIsBorder > 0.5) {
      float borderGlow = mix(0.68, 1.04, vLocalBloom) * (0.72 + 0.30 * diff + 0.18 * v);
      finalColor = vColor * borderGlow;
    }
  }

  // Onda luminosa cálida dorada-rosada al florecer
  vec3 rippleTint = mix(vec3(1.0, 0.78, 0.42), vec3(1.0, 0.52, 0.78), vPetalUv.y);
  finalColor += rippleTint * vRipple * 0.34;

  // Atenuación elegante durante el vórtice y el retrato final
  finalColor *= mix(0.16, 1.0, uGardenVisibility);

  gl_FragColor = vec4(finalColor, 1.0);
}
