export function detectMobile() {
  if (typeof window === 'undefined') return false;
  const smallViewport = window.innerWidth < 768;
  const mobileUA = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(
    navigator.userAgent || ''
  );
  return smallViewport || mobileUA;
}

export const PALETTE = {
  bg: '#04020a',
  rose: '#ff5da2',
  amber: '#ffd166',
  lavender: '#c77dff',
  coral: '#ff758f',
  cyan: '#72e6ff',
  white: '#fff5fa',
  stamen: '#ffcf6b',
  skyZenith: '#100926'
};

export const TIMINGS = {
  act1Start: 0.0,
  act1End: 6.2,
  act2Start: 6.2,
  act2End: 7.5,
  act3Start: 7.48,
  act3End: 11.6,
  act4Start: 11.6,
  eyeOpenTime: 14.3,
  dedicationTime: 14.8,
  timelineEnd: 18.0
};

export const COUNTS = {
  desktop: {
    flowers: 4200,
    stars: 4000,
    butterflies: 220,
    fireflies: 240,
    portraitPetals: 11000
  },
  mobile: {
    flowers: 3600,
    stars: 4000,
    butterflies: 180,
    fireflies: 150,
    portraitPetals: 7200
  }
};

export const SCENE_LAYOUT = {
  heartScale: 0.42,
  heartZOffset: 1.0,
  portraitCenter: [0, 14.8, -2.0],
  portraitSize: 7.0,
  moonPosition: [8.8, 22.0, -38.0],
  moonRadius: 3.9
};

export const ASSETS = {
  portraitOpen: './assets/florcita-open.png',
  portraitClosed: './assets/florcita-closed.png',
  portraitDepth: './assets/florcita-depth.png',
  faceRegions: './assets/face-regions.json',
  customAudio: './assets/musica.mp3'
};

export const COPY = {
  welcomeTitle: 'Para María Alejandra',
  welcomeSubtitle: 'Mi Florcita — un jardín entero hecho para ti',
  enterButton: 'Entrar a tu jardín',
  epilogueQuote: 'Cada flor me llevó hasta ti',
  epilogueSignature: 'María Alejandra · Mi Florcita',
  letterTitle: 'Para mi Florcita',
  letterParagraphs: [
    'En medio de la noche imaginé un pequeño universo solo para ti: miles de flores abiertas bajo la luna, luciérnagas encendiendo el silencio y mariposas llevando un deseo hacia el cielo.',
    'Pero incluso entre todas las flores del jardín, cada pétalo terminó buscando tu mirada, tu sonrisa serena y esa luz tan tuya que lo transforma todo.',
    'Gracias por existir con tanta dulzura y por dejarme florecer a tu lado. Este jardín siempre será tuyo, María Alejandra.'
  ],
  letterSignature: 'Con todo mi amor, siempre.'
};

export const INTERIOR_FLOWER_HEXES = [
  PALETTE.rose,
  PALETTE.amber,
  PALETTE.lavender,
  PALETTE.coral,
  PALETTE.cyan
];

/**
 * Shared parametric heart generator used by both HeartGarden and portraitSampler
 * so vortex petals lift off from the exact geometry of the heart garden.
 */
export function evaluateHeartCurve(t) {
  const s = Math.sin(t);
  const x = 16 * s * s * s;
  const z = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
  return {
    x: x * SCENE_LAYOUT.heartScale,
    z: z * SCENE_LAYOUT.heartScale - SCENE_LAYOUT.heartZOffset
  };
}

/**
 * Deterministic-friendly point sampler on the parametric heart surface.
 */
export function sampleHeartSurface(rand, borderFraction = 0.25) {
  const isBorder = rand() < borderFraction;
  const t = rand() * Math.PI * 2;
  const edge = evaluateHeartCurve(t);

  let radiusFactor;
  if (isBorder) {
    // Tight dense pearl-white luminous outline
    radiusFactor = 0.94 + rand() * 0.085;
  } else {
    // Uniform area fill inside heart cardioid
    radiusFactor = Math.sqrt(rand()) * 0.93;
  }

  const centerZ = -SCENE_LAYOUT.heartZOffset;
  const x = edge.x * radiusFactor;
  const z = centerZ + (edge.z - centerZ) * radiusFactor;
  // Subtle organic rolling elevation across the meadow
  const y =
    0.08 * Math.sin(x * 0.55) * Math.cos(z * 0.55) +
    (isBorder ? 0.06 : 0.02 * (1 - radiusFactor));

  return { x, y, z, isBorder, radiusFactor, t };
}
