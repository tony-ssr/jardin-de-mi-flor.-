/**
 * @fileoverview Constructores procedurales de geometrías botánicas 3D realistas.
 *
 * Exporta tres especies florales esculpidas con mallas suavizadas (`computeVertexNormals`)
 * y atributos compartidos para que los shaders GLSL (`flower.vert` / `flower.frag`)
 * animen la apertura de capullos, el balanceo del tallo y el sombreado específico
 * de cada especie en apenas **3 draw calls instanciados**:
 *
 *  - `buildRoseGeometry()`  → Rosa espiral de 15 pétalos en 3 coronas (ángulo áureo)
 *  - `buildTulipGeometry()` → Tulipán de copa ovoide con 6 tépalos y 2 hojas anchas
 *  - `buildLilyGeometry()`  → Lirio trompeta-estrella con 6 tépalos recurvados y estambres
 *
 * Convención del atributo `aPart`:
 *  - `0.0`: Tallo y cáliz/sépalos
 *  - `0.5`: Hojas verdes
 *  - `1.0`: Pétalos interiores
 *  - `2.0`: Pétalos medios
 *  - `3.0`: Pétalos exteriores
 *  - `4.0`: Estambres / anteras de polen
 */

import * as THREE from 'three';

/** Ángulo áureo (137.5077°) para filotaxis natural en las rosas. */
const GOLDEN_ANGLE = 2.399963229728653;

/**
 * Crea un acumulador ligero de triángulos con atributos botánicos.
 */
function createMeshBuilder() {
  const positions = [];
  const parts = [];
  const petalUvs = [];
  const petalAngles = [];

  function pushVertex(pos, part, u, v, angle) {
    positions.push(pos[0], pos[1], pos[2]);
    parts.push(part);
    petalUvs.push(u, v);
    petalAngles.push(angle);
  }

  function pushTri(a, b, c, part, ua, ub, uc, angle) {
    pushVertex(a, part, ua[0], ua[1], angle);
    pushVertex(b, part, ub[0], ub[1], angle);
    pushVertex(c, part, uc[0], uc[1], angle);
  }

  function pushQuad(p00, p10, p11, p01, part, u0, u1, v0, v1, angle) {
    pushTri(p00, p10, p11, part, [u0, v0], [u1, v0], [u1, v1], angle);
    pushTri(p00, p11, p01, part, [u0, v0], [u1, v1], [u0, v1], angle);
  }

  /**
   * Construye un tallo cilíndrico esbelto con ligera curvatura orgánica.
   */
  function addStem(height, rBottom, rTop, segs = 4, bendX = 0.018, bendZ = 0.012) {
    const rings = 2;
    const grid = [];
    for (let j = 0; j <= rings; j++) {
      const v = j / rings;
      const y = v * height;
      const r = rBottom + (rTop - rBottom) * v;
      const ox = Math.sin(v * Math.PI * 0.85) * bendX;
      const oz = Math.sin(v * Math.PI * 0.85) * bendZ;
      const row = [];
      for (let i = 0; i <= segs; i++) {
        const th = (i / segs) * Math.PI * 2;
        row.push([ox + Math.cos(th) * r, y, oz + Math.sin(th) * r]);
      }
      grid.push(row);
    }

    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < segs; i++) {
        const u0 = i / segs;
        const u1 = (i + 1) / segs;
        const v0 = j / rings;
        const v1 = (j + 1) / rings;
        pushQuad(
          grid[j][i],
          grid[j][i + 1],
          grid[j + 1][i + 1],
          grid[j + 1][i],
          0.0,
          u0,
          u1,
          v0,
          v1,
          0.0
        );
      }
    }
  }

  /**
   * Añade una malla paramétrica doblemente curvada (pétalo, tépalo u hoja)
   * orientada alrededor del eje vertical con ángulo `angle`.
   */
  function addSurface(nu, nv, part, angle, evalFn) {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const grid = [];
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const row = [];
      for (let i = 0; i <= nu; i++) {
        const u = i / nu; // 0..1 transversal (0.5 centro)
        const local = evalFn(u, v); // [r, y, tangent]
        const r = local[0];
        const y = local[1];
        const t = local[2];
        row.push([ca * r - sa * t, y, sa * r + ca * t]);
      }
      grid.push(row);
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const u0 = i / nu;
        const u1 = (i + 1) / nu;
        const v0 = j / nv;
        const v1 = (j + 1) / nv;
        pushQuad(
          grid[j][i],
          grid[j][i + 1],
          grid[j + 1][i + 1],
          grid[j + 1][i],
          part,
          u0,
          u1,
          v0,
          v1,
          angle
        );
      }
    }
  }

  function build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 1));
    geo.setAttribute('aPetalUv', new THREE.Float32BufferAttribute(petalUvs, 2));
    geo.setAttribute('aPetalAngle', new THREE.Float32BufferAttribute(petalAngles, 1));
    geo.computeVertexNormals();
    return geo;
  }

  return { addStem, addSurface, pushTri, build };
}

/**
 * Construye una **Rosa realista** (`headHeight = 0.50`).
 * Combina tallo curvo, receptáculo, 5 sépalos recurvados, 2 hojas arqueadas y
 * 15 pétalos en espiral áurea divididos en 3 coronas (centro cerrado, copa media
 * y borde exterior aterciopelado ligeramente reflexo).
 *
 * @returns {THREE.BufferGeometry}
 */
export function buildRoseGeometry() {
  const headH = 0.50;
  const mb = createMeshBuilder();

  mb.addStem(headH, 0.017, 0.014, 4, 0.014, 0.010);

  // Receptáculo / cáliz redondeado bajo la corola
  mb.addSurface(4, 2, 0.0, 0.0, (u, v) => {
    const th = u * Math.PI * 2;
    const rad = 0.014 + Math.sin(v * Math.PI * 0.85) * 0.036;
    const y = headH - 0.048 + v * 0.056;
    return [Math.cos(th) * rad, y, Math.sin(th) * rad];
  });

  // 5 sépalos verdes puntiagudos alrededor de la base
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + 0.25;
    mb.addSurface(2, 2, 0.0, angle, (u, v) => {
      const s = u * 2 - 1;
      const halfW = 0.024 * Math.sin((1 - v * 0.92) * Math.PI * 0.6);
      const r = 0.032 + v * 0.135;
      const y = headH - 0.025 + Math.sin(v * Math.PI * 0.65) * 0.028 - v * v * 0.055;
      return [r, y, s * halfW];
    });
  }

  // 2 hojas arqueadas de rosal
  const roseLeaves = [
    { angle: 0.7, yBase: 0.18, len: 0.24, width: 0.072 },
    { angle: 3.65, yBase: 0.30, len: 0.21, width: 0.065 }
  ];
  for (const lf of roseLeaves) {
    mb.addSurface(2, 3, 0.5, lf.angle, (u, v) => {
      const s = u * 2 - 1;
      const profile = Math.sin(Math.pow(v, 0.72) * Math.PI);
      const r = 0.015 + v * lf.len;
      const y = lf.yBase + Math.sin(v * Math.PI * 0.72) * 0.065 - v * v * 0.075 + Math.abs(s) * 0.012;
      return [r, y, s * lf.width * profile];
    });
  }

  // Corona 1: 4 pétalos interiores en espiral apretada (centro clásico de rosa)
  for (let i = 0; i < 4; i++) {
    const angle = i * GOLDEN_ANGLE;
    const baseR = 0.028 + i * 0.008;
    const pH = 0.145 + i * 0.008;
    mb.addSurface(3, 3, 1.0, angle, (u, v) => {
      const s = u * 2 - 1;
      const widthEnv = Math.sin(Math.pow(v, 0.58) * Math.PI * 0.88) * 0.095 + 0.018 * (1 - v);
      const cup = (1 - s * s) * Math.sin(v * Math.PI) * 0.028;
      // Enrosque superior sutil hacia afuera
      const flare = Math.pow(v, 2.0) * 0.042 - Math.pow(v, 3.2) * 0.018;
      const r = baseR + flare + cup * 0.65;
      const y = headH - 0.01 + v * pH - (s * s) * 0.014 * v;
      return [r, y, s * widthEnv];
    });
  }

  // Corona 2: 5 pétalos medios profundamente acopados
  for (let i = 0; i < 5; i++) {
    const angle = (i + 4) * GOLDEN_ANGLE;
    const baseR = 0.056 + i * 0.006;
    const pH = 0.172 + (i % 2) * 0.012;
    mb.addSurface(3, 3, 2.0, angle, (u, v) => {
      const s = u * 2 - 1;
      const widthEnv = Math.sin(Math.pow(v, 0.52) * Math.PI * 0.9) * 0.135 + 0.02 * (1 - v);
      const cup = (1 - s * s) * Math.sin(v * Math.PI * 0.95) * 0.038;
      // Borde enrollado característico de la rosa
      const curl = Math.pow(Math.max(0, v - 0.55) / 0.45, 2.0) * 0.055;
      const r = baseR + v * 0.068 + curl + cup * 0.4;
      const y = headH - 0.014 + v * pH - Math.pow(Math.max(0, v - 0.72), 2.0) * 0.14 - (s * s) * 0.018 * v;
      return [r, y, s * widthEnv];
    });
  }

  // Corona 3: 6 pétalos exteriores amplios y aterciopelados (borde reflexo)
  for (let i = 0; i < 6; i++) {
    const angle = (i + 9) * GOLDEN_ANGLE;
    const baseR = 0.082 + (i % 3) * 0.008;
    const pH = 0.185 + (i % 2) * 0.014;
    mb.addSurface(3, 3, 3.0, angle, (u, v) => {
      const s = u * 2 - 1;
      const widthEnv = Math.sin(Math.pow(v, 0.48) * Math.PI * 0.92) * 0.168 + 0.024 * (1 - v);
      const wave = Math.sin(u * Math.PI * 2) * 0.008 * v;
      const curlOut = Math.pow(v, 1.8) * 0.145;
      const r = baseR + curlOut + (1 - s * s) * 0.024;
      const y = headH - 0.022 + v * pH - Math.pow(Math.max(0, v - 0.52), 2.0) * 0.28 + wave;
      return [r, y, s * widthEnv];
    });
  }

  return mb.build();
}

/**
 * Construye un **Tulipán realista** (`headHeight = 0.54`).
 * Destaca por su cáliz ovoide cerrado-acopado de 6 tépalos sedosos (3 interiores
 * y 3 exteriores alternos) y 2 hojas anchas y acanaladas que abrazan el tallo.
 *
 * @returns {THREE.BufferGeometry}
 */
export function buildTulipGeometry() {
  const headH = 0.54;
  const mb = createMeshBuilder();

  mb.addStem(headH, 0.020, 0.017, 4, 0.012, -0.010);

  // 2 hojas anchas acanaladas en V que envuelven desde la base del tallo
  const tulipLeaves = [
    { angle: 0.4, len: 0.19, height: 0.46, width: 0.095 },
    { angle: 3.55, len: 0.16, height: 0.40, width: 0.088 }
  ];
  for (const lf of tulipLeaves) {
    mb.addSurface(2, 4, 0.5, lf.angle, (u, v) => {
      const s = u * 2 - 1;
      const widthEnv = Math.sin(Math.pow(v, 0.55) * Math.PI) * lf.width + 0.022 * (1 - v);
      const channel = Math.abs(s) * 0.024 * (1 - v * 0.35); // sección en V
      const r = 0.020 + Math.pow(v, 1.35) * lf.len + channel * 0.4;
      const y = 0.02 + v * lf.height - Math.pow(Math.max(0, v - 0.65), 2.0) * 0.26;
      return [r, y, s * widthEnv];
    });
  }

  // 3 tépalos interiores (copa ovoide ligeramente más estrecha)
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    mb.addSurface(3, 4, 1.0, angle, (u, v) => {
      const s = u * 2 - 1;
      const widthEnv = Math.sin(Math.pow(v, 0.62) * Math.PI) * 0.115 + 0.018 * (1 - v);
      // Perfil de copa tulipán: se hincha a v≈0.36 y se cierra suavemente hacia el ápice
      const belly = Math.sin(v * Math.PI * 0.88) * 0.098;
      const cupClose = Math.pow(v, 2.2) * 0.028;
      const r = 0.022 + belly - cupClose + (1 - s * s) * 0.022 * Math.sin(v * Math.PI);
      const y = headH - 0.01 + v * 0.255;
      return [r, y, s * widthEnv];
    });
  }

  // 3 tépalos exteriores desplazados 60° (borde un poco más abierto y amplio)
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + Math.PI / 3;
    mb.addSurface(3, 4, 2.0, angle, (u, v) => {
      const s = u * 2 - 1;
      const widthEnv = Math.sin(Math.pow(v, 0.58) * Math.PI) * 0.128 + 0.020 * (1 - v);
      const belly = Math.sin(v * Math.PI * 0.84) * 0.118;
      const flare = Math.pow(Math.max(0, v - 0.72), 2.0) * 0.12;
      const r = 0.028 + belly + flare + (1 - s * s) * 0.025 * Math.sin(v * Math.PI);
      const y = headH - 0.014 + v * 0.248;
      return [r, y, s * widthEnv];
    });
  }

  // 3 estambres dorados discretos en el corazón de la copa
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    mb.addSurface(1, 2, 4.0, a, (u, v) => {
      const s = u * 2 - 1;
      const r = 0.012 + v * 0.026;
      const y = headH + v * 0.135;
      return [r, y, s * 0.012];
    });
  }

  return mb.build();
}

/**
 * Construye un **Lirio realista** (`headHeight = 0.56`).
 * Presenta 4 hojas lanceoladas en verticilo, 6 tépalos largos tipo trompeta-estrella
 * claramente recurvados hacia afuera y 6 estambres curvos prominentes rematados
 * por anteras en forma de T cargadas de polen ámbar/oxidado.
 *
 * @returns {THREE.BufferGeometry}
 */
export function buildLilyGeometry() {
  const headH = 0.56;
  const mb = createMeshBuilder();

  mb.addStem(headH, 0.017, 0.014, 4, -0.014, 0.014);

  // 4 hojas lanceoladas verticiladas a lo largo del tallo
  for (let i = 0; i < 4; i++) {
    const angle = i * 1.62 + 0.3;
    const yBase = 0.14 + i * 0.075;
    const len = 0.24 - i * 0.02;
    mb.addSurface(2, 3, 0.5, angle, (u, v) => {
      const s = u * 2 - 1;
      const widthEnv = Math.sin(Math.pow(v, 0.55) * Math.PI) * 0.042;
      const r = 0.016 + v * len;
      const y = yBase + Math.sin(v * Math.PI * 0.65) * 0.055 - v * v * 0.085;
      return [r, y, s * widthEnv];
    });
  }

  // 6 tépalos lanceolados en trompeta-estrella recurvada (3 internos + 3 externos)
  for (let i = 0; i < 6; i++) {
    const isOuter = i % 2 === 1;
    const angle = (i / 6) * Math.PI * 2;
    const part = isOuter ? 3.0 : 2.0;
    const maxW = isOuter ? 0.095 : 0.112;
    const length = isOuter ? 0.34 : 0.32;

    mb.addSurface(3, 4, part, angle, (u, v) => {
      const s = u * 2 - 1;
      // Pétalo lanceolado puntiagudo con ligera ondulación en el borde
      const widthEnv = Math.sin(Math.pow(v, 0.66) * Math.PI) * maxW;
      const ruffle = Math.sin(v * Math.PI * 3.0) * 0.008 * Math.abs(s);
      // Embudo inicial (0..0.5) + curvatura elegante en estrella hacia afuera/abajo
      const r = 0.020 + Math.pow(v, 1.45) * length;
      const y =
        headH +
        Math.sin(v * Math.PI * 0.62) * 0.21 -
        Math.pow(Math.max(0, v - 0.50) / 0.50, 2.0) * 0.145 +
        (1 - s * s) * 0.018 +
        ruffle;
      return [r, y, s * widthEnv];
    });
  }

  // 6 estambres prominentes curvados con anteras en T de polen cálido
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.26;
    // Filamento esbelto curvo
    mb.addSurface(1, 2, 4.0, angle, (u, v) => {
      const s = u * 2 - 1;
      const r = 0.010 + Math.pow(v, 1.35) * 0.135;
      const y = headH + 0.01 + Math.sin(v * Math.PI * 0.6) * 0.205;
      return [r, y, s * 0.006];
    });

    // Antera en forma de T al final del filamento (inconfundible en lirios)
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const tipR = 0.145;
    const tipY = headH + 0.205;
    const cx = ca * tipR;
    const cz = sa * tipR;
    const tx = -sa * 0.032;
    const tz = ca * 0.032;
    mb.pushTri(
      [cx - tx, tipY - 0.010, cz - tz],
      [cx + tx, tipY + 0.010, cz + tz],
      [cx, tipY + 0.022, cz],
      4.0,
      [0.0, 0.9],
      [1.0, 0.9],
      [0.5, 1.0],
      angle
    );
  }

  return mb.build();
}
