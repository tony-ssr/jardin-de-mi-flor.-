/**
 * @fileoverview Configuración centralizada de Jardín de mi Flor (v2).
 *
 * Agrupa en un solo módulo las paletas cromáticas, los tiempos de la coreografía
 * en 5 etapas (sincronizados con `public/assets/musica.mp3`), las cantidades de
 * geometría para escritorio/móvil, los bosques botánicos (Lirios, Tulipanes y
 * Rosas), los textos románticos de Antony Salcedo para María Alejandra y las
 * funciones paramétricas compartidas del jardín en forma de corazón.
 */

/**
 * Detecta si la experiencia corre en un dispositivo móvil o viewport compacto.
 * @returns {boolean} True en pantallas estrechas o user-agents móviles.
 */
export function detectMobile() {
  if (typeof window === 'undefined') return false;
  const smallViewport = window.innerWidth < 768;
  const mobileUA = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(
    navigator.userAgent || ''
  );
  return smallViewport || mobileUA;
}

/** Paleta nocturna principal del universo 3D y la interfaz editorial. */
export const PALETTE = {
  bg: '#04020a',
  rose: '#ff5da2',
  roseVelvet: '#d92662',
  roseBlush: '#ff8fb8',
  amber: '#ffd166',
  tulipCoral: '#ff6f61',
  lavender: '#c77dff',
  lilyWhite: '#fff5fa',
  lilyBlush: '#ff96c2',
  cyan: '#72e6ff',
  white: '#fff5fa',
  stamen: '#ffcf6b',
  skyZenith: '#100926'
};

/**
 * Línea de tiempo maestra (en segundos), sincronizada compás a compás
 * con la partitura generada por `scripts/compose_music.py`.
 */
export const TIMINGS = {
  act1Start: 0.0,
  act1AerialEnd: 4.2,

  // Recorrido botánico guiado por los tres claros del corazón
  tourLiliesStart: 4.2,
  tourTulipsStart: 8.2,
  tourRosesStart: 12.2,
  tourEnd: 16.2,

  // Cielo nocturno, luna llena, despegue de mariposas y del colibrí
  act2Start: 16.2,
  act2End: 18.6,

  // Vórtice ascendente de pétalos en doble hélice
  act3Start: 18.5,
  act3End: 23.0,

  // Retrato vivo de María Alejandra + pétalos cayendo de fondo + dedicatoria
  act4Start: 23.0,
  eyeOpenTime: 25.4,
  dedicationTime: 26.0,
  timelineEnd: 28.5
};

/** Densidades balanceadas para sostener 60 FPS en escritorio y móviles. */
export const COUNTS = {
  desktop: {
    roses: 840,
    tulips: 880,
    lilies: 840,
    stars: 4200,
    butterflies: 220,
    fireflies: 240,
    fallingPetals: 320,
    portraitPetals: 11000
  },
  mobile: {
    roses: 520,
    tulips: 560,
    lilies: 520,
    stars: 3600,
    butterflies: 160,
    fireflies: 150,
    fallingPetals: 200,
    portraitPetals: 7200
  }
};

/** Coordenadas canónicas del jardín, los claros temáticos, la luna y el retrato. */
export const SCENE_LAYOUT = {
  heartScale: 0.52,
  heartZOffset: 1.0,
  portraitCenter: [0, 15.2, -2.0],
  portraitSize: 7.0,
  moonPosition: [9.0, 22.4, -38.0],
  moonRadius: 3.9,
  groves: {
    lilies: { x: -3.8, z: -0.4, radius: 2.35 },
    tulips: { x: 0.0, z: 3.2, radius: 2.35 },
    roses: { x: 3.8, z: -0.4, radius: 2.35 }
  },
  /** Pequeños claros internos bajo la lente en los planos cercanos sin morder el borde. */
  cameraClearPoints: [
    { x: -4.6, z: 2.3, r: 0.45 },
    { x: 0.0, z: 5.5, r: 0.42 },
    { x: 4.6, z: 2.4, r: 0.45 }
  ]
};

/** Rutas relativas compatibles simultáneamente con GitHub Pages y Vercel. */
export const ASSETS = {
  portraitOpen: './assets/florcita-open.png',
  portraitClosed: './assets/florcita-closed.png',
  portraitDepth: './assets/florcita-depth.png',
  faceRegions: './assets/face-regions.json',
  customAudio: './assets/musica.mp3'
};

/** Subtítulos poéticos mostrados durante cada parada del recorrido botánico. */
export const TOUR_CAPTIONS = [
  {
    id: 'lilies',
    label: 'I · Sendero de los Lirios',
    verse: 'Blancos y serenos, como la paz que siento cuando estoy contigo',
    start: TIMINGS.tourLiliesStart + 0.35,
    end: TIMINGS.tourTulipsStart - 0.35
  },
  {
    id: 'tulips',
    label: 'II · Valle de los Tulipanes',
    verse: 'Llenos de vida, como cada aventura que vivimos juntos este año',
    start: TIMINGS.tourTulipsStart + 0.35,
    end: TIMINGS.tourRosesStart - 0.35
  },
  {
    id: 'roses',
    label: 'III · Santuario de las Rosas',
    verse: 'Suaves y eternas, hechas con todo mi amor para mi Florcita hermosa',
    start: TIMINGS.tourRosesStart + 0.35,
    end: TIMINGS.tourEnd - 0.35
  }
];

/** Textos románticos dedicados por Antony Salcedo ("tu colibrí") a María Alejandra. */
export const COPY = {
  welcomeEyebrow: '31 de diciembre de 2026 · Regalo de Fin de Año',
  welcomeTitle: 'Para María Alejandra',
  welcomeSubtitle:
    'Para mi Florcita hermosa, un jardín entero sembrado con amor por tu colibrí',
  enterButton: 'Recorrer tu jardín',
  epilogueQuote: 'Cada flor de este jardín me llevó hasta ti, mi Florcita hermosa',
  epilogueSignature: 'María Alejandra · Con todo mi amor, Antony Salcedo, tu colibrí',
  letterEyebrow: '31 de diciembre de 2026 · Para despedir este año contigo',
  letterTitle: 'Mi Florcita hermosa, María Alejandra:',
  letterParagraphs: [
    'Hoy que termina este 2026 no quería dejar pasar la noche sin darte este pequeño regalo hecho con todo mi amor. Quise crearte un jardín solo para ti, con lirios, tulipanes, rosas y mariposas que te llevaran poco a poco hasta tu sonrisa, porque así mismo llegaste tú a mi vida: llenándolo todo de luz, de calma y de colores bonitos.',
    'Mirar atrás en este año es pensar en ti en cada recuerdo. Desde aquel 7 de enero de 2026 en que nos hicimos novios hemos vivido una historia demasiado hermosa, y me llena el alma saber que ya este 7 de enero de 2027 vamos a cumplir nuestro primer año de pareja. Qué felicidad tan grande ha sido compartir cada aventura, cada salida, cada risa y cada momento tan bonito a tu lado, pasándola tan bien simplemente por estar juntos.',
    'Pero lo que más valoro de lo nuestro es cómo nos hemos cuidado en todo momento. Durante todo este año estuvimos juntos en las buenas y en las malas, en las alegrías y en las tristezas, cuando aparecieron obstáculos y también cuando celebramos nuestros éxitos. Siempre nos hemos apoyado sin soltarnos, y quiero que tengas la certeza de que así mismo nos vamos a seguir apoyando siempre.',
    'Por eso hoy, desde el fondo de mi corazón, quiero recordarte que te amo muchísimo y que siempre te voy a amar a ti, únicamente a ti. Nunca dudes de eso, mi amor, nunca en la vida, porque tú eres la mujer de mi vida, mi alegría más grande y la persona con quien estoy hoy y con quien quiero estar siempre. Feliz fin de año, mi Florcita hermosa.'
  ],
  letterClosing: 'Con todo mi amor, siempre tuyo,',
  letterSignature: 'Antony Salcedo, tu colibrí',
  letterDateNote: 'Desde el 7 de enero de 2026 y para toda la vida'
};

export const INTERIOR_FLOWER_HEXES = [
  PALETTE.rose,
  PALETTE.amber,
  PALETTE.lavender,
  PALETTE.tulipCoral,
  PALETTE.cyan
];

/**
 * Evalúa un punto sobre la ecuación paramétrica del corazón (cardioide).
 * @param {number} t Ángulo en radianes `[0, 2π]`.
 * @returns {{ x: number, z: number }} Coordenadas en el plano XZ.
 */
export function evaluateHeartCurve(t) {
  const s = Math.sin(t);
  const x = 16 * s * s * s;
  const z = -(
    13 * Math.cos(t) -
    5 * Math.cos(2 * t) -
    2 * Math.cos(3 * t) -
    Math.cos(4 * t)
  );
  return {
    x: x * SCENE_LAYOUT.heartScale,
    z: z * SCENE_LAYOUT.heartScale - SCENE_LAYOUT.heartZOffset
  };
}

/**
 * Muestrea un punto sobre la superficie del corazón, respetando opcionalmente
 * el perímetro exterior blanco y la elevación orgánica del prado.
 * @param {() => number} rand Generador pseudoaleatorio `[0, 1)`.
 * @param {number} [borderFraction=0.25] Proporción destinada al borde luminoso.
 * @returns {{ x: number, y: number, z: number, isBorder: boolean, radiusFactor: number, t: number }}
 */
export function sampleHeartSurface(rand, borderFraction = 0.25) {
  const isBorder = rand() < borderFraction;
  const t = rand() * Math.PI * 2;
  const edge = evaluateHeartCurve(t);

  const radiusFactor = isBorder
    ? 0.94 + rand() * 0.08
    : Math.sqrt(rand()) * 0.93;

  const centerZ = -SCENE_LAYOUT.heartZOffset;
  const x = edge.x * radiusFactor;
  const z = centerZ + (edge.z - centerZ) * radiusFactor;

  // Elevación sutil para darle relieve natural al jardín nocturno
  const y =
    0.09 * Math.sin(x * 0.48) * Math.cos(z * 0.48) +
    (isBorder ? 0.04 : 0.015 * (1 - radiusFactor));

  return { x, y, z, isBorder, radiusFactor, t };
}
