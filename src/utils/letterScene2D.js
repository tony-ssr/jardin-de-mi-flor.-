/**
 * @fileoverview Escena botánica 2D dedicada a la ventana de la carta de amor.
 *
 * Renderiza dos capas ligeras sobre Canvas 2D de alta densidad (Retina DPR):
 *  - `petalsCanvas` (detrás de `.letter-card`): lluvia suave de pétalos de rosa,
 *    tulipán y lirio con volteo pseudo-3D, destellos dorados flotantes y una
 *    ráfaga festiva de pétalos que florece desde el centro al desplegar la carta.
 *  - `birdCanvas` (encima de `.letter-card`, `pointer-events: none`): unos pocos
 *    pétalos periféricos fuera del área de lectura y el colibrí iridiscente de
 *    Antony Salcedo merodeando entre el ramo superior, las esquinas florales y
 *    el sello de lacre, dejando una estela sutil de néctar dorado y rosa.
 *
 * Cuando el modal está cerrado se detiene por completo el `requestAnimationFrame`
 * para mantener un consumo nulo (0 % CPU) durante la experiencia WebGL principal.
 */

/** Paletas cromáticas fieles a las tres flores del jardín. */
const PETAL_PALETTES = {
  rose: ['#e63972', '#ff8fab', '#fff5fa'],
  tulip: ['#ffd166', '#ff6f61', '#c77dff'],
  lily: ['#fff0f7', '#ffe2ef', '#fff8fc']
};

const PETAL_TYPES = ['rose', 'tulip', 'lily'];

/**
 * Interpolación cúbica suave para desplazamientos orgánicos.
 * @param {number} t Valor normalizado en `[0, 1]`.
 * @returns {number}
 */
function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Restringe un número dentro del intervalo `[min, max]`.
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export class LetterScene2D {
  /**
   * @param {{
   *   petalsCanvas: HTMLCanvasElement,
   *   birdCanvas: HTMLCanvasElement,
   *   cardElement: HTMLElement
   * }} options Referencias DOM del modal de la carta.
   */
  constructor({ petalsCanvas, birdCanvas, cardElement }) {
    this.petalsCanvas = petalsCanvas;
    this.birdCanvas = birdCanvas;
    this.cardElement = cardElement;

    this.petalsCtx = petalsCanvas ? petalsCanvas.getContext('2d') : null;
    this.birdCtx = birdCanvas ? birdCanvas.getContext('2d') : null;

    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    this.rafId = null;
    this.running = false;
    this.closing = false;
    this.lastFrameTime = 0;
    this.elapsed = 0;
    this.globalAlpha = 0;

    /** @type {Array<object>} Pétalos principales detrás de la carta. */
    this.bgPetals = [];
    /** @type {Array<object>} Pétalos periféricos suaves por delante de los márgenes. */
    this.fgPetals = [];
    /** @type {Array<object>} Pétalos de celebración disparados al abrir. */
    this.burstPetals = [];
    /** @type {Array<object>} Motas luminosas doradas flotando. */
    this.fireflies = [];
    /** @type {Array<object>} Estela de destellos del colibrí. */
    this.sparkles = [];

    // Estado cinemático del colibrí merodeando la carta
    this.bird = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      facing: 1, // 1 = mirando hacia la derecha, -1 = mirando hacia la izquierda
      pitch: 0,
      wingPhase: 0,
      waypointIndex: 0,
      waypointTimer: 0,
      startX: 0,
      startY: 0,
      targetX: 0,
      targetY: 0,
      flightDuration: 1.15,
      flightProgress: 1,
      sparkleAccum: 0,
      exiting: false,
      exitStartX: 0,
      exitStartY: 0,
      exitTimer: 0,
      initialized: false
    };

    this._boundResize = () => this.resize();
    this._boundTick = (now) => this._tick(now);

    this.resize();
    this._seedParticles();
  }

  /** Actualiza dimensiones lógicas y escala Retina DPR en ambos canvas. */
  resize() {
    this.width = Math.max(window.innerWidth, 1);
    this.height = Math.max(window.innerHeight, 1);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    [this.petalsCanvas, this.birdCanvas].forEach((canvas) => {
      if (!canvas) return;
      canvas.width = Math.floor(this.width * this.dpr);
      canvas.height = Math.floor(this.height * this.dpr);
      canvas.style.width = `${this.width}px`;
      canvas.style.height = `${this.height}px`;
    });

    if (this.petalsCtx) this.petalsCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.birdCtx) this.birdCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /** Crea una partícula de pétalo con especie, color y dinámica 3D aleatoria. */
  _createPetal(isForeground = false) {
    const type = PETAL_TYPES[Math.floor(Math.random() * PETAL_TYPES.length)];
    const palette = PETAL_PALETTES[type];
    const color = palette[Math.floor(Math.random() * palette.length)];

    return {
      type,
      color,
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      size: isForeground
        ? 6.5 + Math.random() * 5.0
        : 7.5 + Math.random() * 8.5,
      speedY: isForeground
        ? 22 + Math.random() * 20
        : 18 + Math.random() * 26,
      speedX: (Math.random() - 0.5) * 14,
      swayAmp: 14 + Math.random() * 24,
      swayFreq: 0.7 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 1.5,
      tilt: Math.random() * Math.PI * 2,
      tiltSpeed: 0.9 + Math.random() * 1.6,
      alpha: isForeground
        ? 0.42 + Math.random() * 0.28
        : 0.50 + Math.random() * 0.36
    };
  }

  /** Inicializa las capas permanentes de pétalos y motas doradas. */
  _seedParticles() {
    this.bgPetals = Array.from({ length: 52 }, () => this._createPetal(false));
    this.fgPetals = Array.from({ length: 9 }, (_, i) => {
      const p = this._createPetal(true);
      // Ubica inicialmente los pétalos delanteros en las bandas laterales
      const leftSide = i % 2 === 0;
      p.x = leftSide
        ? Math.random() * Math.max(this.width * 0.12, 24)
        : this.width - Math.random() * Math.max(this.width * 0.12, 24);
      return p;
    });
    this.fireflies = Array.from({ length: 18 }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      radius: 1.2 + Math.random() * 2.1,
      speedX: (Math.random() - 0.5) * 10,
      speedY: -5 - Math.random() * 9,
      phase: Math.random() * Math.PI * 2,
      twinkleSpeed: 1.4 + Math.random() * 2.2
    }));
  }

  /** Dispara 24 pétalos radiales detrás de la tarjeta al momento de abrirla. */
  burstFromCenter() {
    const rect = this._getCardRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.46;
    this.burstPetals = [];

    for (let i = 0; i < 24; i++) {
      const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.32;
      const speed = 110 + Math.random() * 190;
      const type = PETAL_TYPES[i % PETAL_TYPES.length];
      const palette = PETAL_PALETTES[type];
      this.burstPetals.push({
        type,
        color: palette[Math.floor(Math.random() * palette.length)],
        x: cx + Math.cos(angle) * 28,
        y: cy + Math.sin(angle) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 8 + Math.random() * 7.5,
        rotation: angle,
        rotSpeed: (Math.random() - 0.5) * 4.2,
        tilt: Math.random() * Math.PI * 2,
        tiltSpeed: 2.2 + Math.random() * 2.8,
        life: 0,
        maxLife: 1.7 + Math.random() * 1.1
      });
    }
  }

  /**
   * Lee la caja actual de `.letter-card` con respaldo razonable si aún no se midió.
   * @returns {DOMRect|{left:number,top:number,right:number,bottom:number,width:number,height:number}}
   */
  _getCardRect() {
    if (this.cardElement) {
      const rect = this.cardElement.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) return rect;
    }
    const w = Math.min(this.width - 36, 640);
    const h = Math.min(this.height * 0.8, 620);
    return {
      left: (this.width - w) * 0.5,
      top: (this.height - h) * 0.5,
      right: (this.width + w) * 0.5,
      bottom: (this.height + h) * 0.5,
      width: w,
      height: h
    };
  }

  /**
   * Calcula los 6 puntos de visita del colibrí bordeando el perímetro exterior
   * (sobre el ramo superior, esquinas florales y borde inferior junto al sello)
   * sin cruzar nunca el cuerpo del texto aunque haya scroll activo.
   * @param {DOMRect|object} rect Caja actual de `.letter-card`.
   * @returns {Array<{x:number,y:number,lookX:number,lookY:number}>}
   */
  _getWaypoints(rect) {
    const narrow = rect.width < 460;
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;

    const raw = [
      // 1. Sobre el marco superior, apuntando con ternura al ramo de lirio, rosa y tulipán
      {
        x: rect.left + rect.width * (narrow ? 0.30 : 0.34),
        y: rect.top - (narrow ? 10 : 12),
        lookX: cx,
        lookY: rect.top + 30
      },
      // 2. Esquina floral superior derecha exterior
      {
        x: rect.right + (narrow ? -2 : 24),
        y: rect.top + (narrow ? 4 : 36),
        lookX: rect.right - 60,
        lookY: rect.top + 36
      },
      // 3. Borde derecho medio (fuera del bloque de texto)
      {
        x: rect.right + (narrow ? -2 : 34),
        y: rect.top + rect.height * 0.48,
        lookX: cx,
        lookY: cy
      },
      // 4. Borde inferior derecho junto al sello de lacre
      {
        x: rect.right + (narrow ? -26 : 16),
        y: rect.bottom + (narrow ? 12 : -18),
        lookX: rect.right - 88,
        lookY: rect.bottom - 48
      },
      // 5. Esquina floral inferior izquierda exterior
      {
        x: rect.left + (narrow ? 28 : -22),
        y: rect.bottom + (narrow ? 12 : -22),
        lookX: rect.left + 84,
        lookY: rect.bottom - 52
      },
      // 6. Borde izquierdo superior exterior
      {
        x: rect.left - (narrow ? -2 : 30),
        y: rect.top + (narrow ? 6 : 64),
        lookX: rect.left + 72,
        lookY: rect.top + 52
      }
    ];

    return raw.map((pt) => ({
      ...pt,
      x: clamp(pt.x, 26, this.width - 26),
      y: clamp(pt.y, 26, this.height - 26)
    }));
  }

  /** Inicia o reactiva el bucle de animación al abrir la carta. */
  open() {
    this.resize();
    this.closing = false;
    this.bird.exiting = false;
    this.bird.exitTimer = 0;
    this.bird.waypointIndex = 0;
    this.bird.waypointTimer = 0;
    this.sparkles = [];
    this.globalAlpha = 1;

    const rect = this._getCardRect();
    const waypoints = this._getWaypoints(rect);
    const first = waypoints[0];

    // Arranca muy cerca del ramo superior para que el colibrí salude de inmediato
    this.bird.x = clamp(first.x - 42, 18, this.width - 18);
    this.bird.y = clamp(first.y - 26, 18, this.height - 18);
    this.bird.startX = this.bird.x;
    this.bird.startY = this.bird.y;
    this.bird.targetX = first.x;
    this.bird.targetY = first.y;
    this.bird.flightProgress = 0;
    this.bird.flightDuration = 0.72;
    this.bird.facing = 1;
    this.bird.pitch = 0.08;
    this.bird.initialized = true;

    this.burstFromCenter();

    if (!this.running) {
      this.running = true;
      this.lastFrameTime = performance.now();
      window.addEventListener('resize', this._boundResize);
      this.rafId = requestAnimationFrame(this._boundTick);
    }
  }

  /** Ordena al colibrí emprender el vuelo de despedida con destellos al cerrar. */
  startClose() {
    if (!this.running || this.closing) return;
    this.closing = true;
    this.bird.exiting = true;
    this.bird.exitStartX = this.bird.x;
    this.bird.exitStartY = this.bird.y;
    this.bird.exitTimer = 0;
    this.bird.facing = 1;

    // Ráfaga breve de chispas doradas de despedida
    for (let i = 0; i < 10; i++) {
      this.sparkles.push({
        x: this.bird.x + (Math.random() - 0.5) * 14,
        y: this.bird.y + (Math.random() - 0.5) * 12,
        vx: -20 + Math.random() * 55,
        vy: -30 + Math.random() * 45,
        size: 1.8 + Math.random() * 2.4,
        color: i % 2 === 0 ? '#ffd166' : '#ff8fab',
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35
      });
    }
  }

  /** Detiene definitivamente el renderizado y limpia ambos lienzos. */
  stop() {
    this.running = false;
    this.closing = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this._boundResize);
    if (this.petalsCtx) {
      this.petalsCtx.clearRect(0, 0, this.width, this.height);
    }
    if (this.birdCtx) {
      this.birdCtx.clearRect(0, 0, this.width, this.height);
    }
  }

  /** Ciclo principal sincronizado con `requestAnimationFrame`. */
  _tick(now) {
    if (!this.running) return;
    const dt = Math.min((now - this.lastFrameTime) * 0.001, 0.05);
    this.lastFrameTime = now;
    this.elapsed += dt;

    if (this.closing) {
      this.globalAlpha = Math.max(0, this.globalAlpha - dt * 2.2);
    } else {
      this.globalAlpha = Math.min(1, this.globalAlpha + dt * 3.5);
    }

    const rect = this._getCardRect();
    this._updateParticles(dt, rect);
    this._updateBird(dt, rect);
    this._renderBackground();
    this._renderForeground();

    this.rafId = requestAnimationFrame(this._boundTick);
  }

  /** Actualiza pétalos de fondo, pétalos periféricos, ráfaga, luciérnagas y estela. */
  _updateParticles(dt, rect) {
    for (const p of this.bgPetals) {
      p.y += p.speedY * dt;
      p.x += (p.speedX + Math.sin(this.elapsed * p.swayFreq + p.phase) * p.swayAmp * 0.45) * dt;
      p.rotation += p.rotSpeed * dt;
      p.tilt += p.tiltSpeed * dt;

      if (p.y > this.height + 28) {
        p.y = -24 - Math.random() * 40;
        p.x = Math.random() * this.width;
      }
      if (p.x < -30) p.x = this.width + 24;
      if (p.x > this.width + 30) p.x = -24;
    }

    // Mantiene los pétalos frontales estrictamente fuera del bloque central de texto
    const leftGuard = rect.left + 12;
    const rightGuard = rect.right - 12;
    for (const p of this.fgPetals) {
      p.y += p.speedY * dt;
      p.x += (p.speedX * 0.4 + Math.sin(this.elapsed * p.swayFreq + p.phase) * 10) * dt;
      p.rotation += p.rotSpeed * dt;
      p.tilt += p.tiltSpeed * dt;

      if (p.x > leftGuard && p.x < rightGuard) {
        const distLeft = p.x - leftGuard;
        const distRight = rightGuard - p.x;
        p.x = distLeft <= distRight ? Math.max(8, leftGuard - 8) : Math.min(this.width - 8, rightGuard + 8);
      }

      if (p.y > this.height + 24) {
        p.y = -22 - Math.random() * 32;
        const spawnLeft = Math.random() < 0.5;
        if (spawnLeft && leftGuard > 14) {
          p.x = Math.random() * leftGuard;
        } else if (this.width - rightGuard > 14) {
          p.x = rightGuard + Math.random() * (this.width - rightGuard);
        } else {
          p.x = spawnLeft ? 10 : this.width - 10;
        }
      }
    }

    for (let i = this.burstPetals.length - 1; i >= 0; i--) {
      const p = this.burstPetals[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.burstPetals.splice(i, 1);
        continue;
      }
      // Arrastre aéreo y gravedad delicada
      p.vx *= Math.pow(0.28, dt);
      p.vy = p.vy * Math.pow(0.35, dt) + 38 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.rotSpeed * dt;
      p.tilt += p.tiltSpeed * dt;
    }

    for (const f of this.fireflies) {
      f.x += (f.speedX + Math.sin(this.elapsed * 0.7 + f.phase) * 8) * dt;
      f.y += f.speedY * dt;
      if (f.y < -12) {
        f.y = this.height + 12;
        f.x = Math.random() * this.width;
      }
      if (f.x < -12) f.x = this.width + 12;
      if (f.x > this.width + 12) f.x = -12;
    }

    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.sparkles.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 12 * dt;
    }
  }

  /** Actualiza la trayectoria viva del colibrí bordeando los ornamentos. */
  _updateBird(dt, rect) {
    const b = this.bird;
    b.wingPhase += dt * 52; // Aleteo rápido realista de colibrí

    if (b.exiting) {
      b.exitTimer += dt;
      const p = clamp(b.exitTimer / 0.52, 0, 1);
      const eased = p * p;
      b.x = b.exitStartX + (this.width + 110 - b.exitStartX) * eased;
      b.y = b.exitStartY + (-95 - b.exitStartY) * eased;
      b.pitch = -0.45;
      b.facing = 1;
      this._emitSparkles(dt, 0.02);
      return;
    }

    const waypoints = this._getWaypoints(rect);
    const current = waypoints[b.waypointIndex % waypoints.length];

    // Mantiene sincronizado el destino si la ventana cambia de tamaño o se desplaza
    b.targetX = current.x;
    b.targetY = current.y;

    b.waypointTimer += dt;
    if (b.waypointTimer >= 2.6) {
      b.waypointTimer = 0;
      b.waypointIndex = (b.waypointIndex + 1) % waypoints.length;
      const next = waypoints[b.waypointIndex];
      b.startX = b.x;
      b.startY = b.y;
      b.targetX = next.x;
      b.targetY = next.y;
      b.flightProgress = 0;
      b.flightDuration = 0.92 + Math.random() * 0.25;
    }

    const activeTarget = waypoints[b.waypointIndex % waypoints.length];
    if (b.flightProgress < 1) {
      b.flightProgress = Math.min(1, b.flightProgress + dt / b.flightDuration);
      const e = easeInOutCubic(b.flightProgress);
      const arcLift = Math.sin(b.flightProgress * Math.PI) * -22;
      const nextX = b.startX + (activeTarget.x - b.startX) * e;
      const nextY = b.startY + (activeTarget.y - b.startY) * e + arcLift;
      b.vx = (nextX - b.x) / Math.max(dt, 0.001);
      b.vy = (nextY - b.y) / Math.max(dt, 0.001);
      b.x = nextX;
      b.y = nextY;

      // Orienta el pico hacia la dirección de desplazamiento mientras vuela
      if (Math.abs(b.vx) > 8) {
        b.facing = b.vx >= 0 ? 1 : -1;
      }
      b.pitch = clamp(b.vy * 0.0012, -0.35, 0.35);
    } else {
      // Flotación dulce (hover) frente al adorno floral o sello de lacre
      const hoverX = activeTarget.x + Math.sin(this.elapsed * 2.1) * 4.5;
      const hoverY = activeTarget.y + Math.sin(this.elapsed * 4.2) * 5.2;
      b.vx = (hoverX - b.x) * 4;
      b.vy = (hoverY - b.y) * 4;
      b.x = hoverX;
      b.y = hoverY;

      // Apunta el pico con cariño hacia el interior de la carta
      const lookDx = activeTarget.lookX - b.x;
      b.facing = lookDx >= 0 ? 1 : -1;
      b.pitch = -0.06 + Math.sin(this.elapsed * 2.6) * 0.06;
    }

    this._emitSparkles(dt, b.flightProgress < 1 ? 0.035 : 0.11);
  }

  /** Emite pequeñas chispas de néctar dorado y rosa desde el vuelo del colibrí. */
  _emitSparkles(dt, interval) {
    this.bird.sparkleAccum += dt;
    while (this.bird.sparkleAccum >= interval) {
      this.bird.sparkleAccum -= interval;
      if (this.sparkles.length > 42) this.sparkles.shift();
      this.sparkles.push({
        x: this.bird.x - this.bird.facing * (8 + Math.random() * 10),
        y: this.bird.y + (Math.random() - 0.5) * 10,
        vx: -this.bird.facing * (6 + Math.random() * 14),
        vy: -8 + Math.random() * 18,
        size: 1.4 + Math.random() * 1.9,
        color: Math.random() < 0.55 ? '#ffd166' : '#ff8fab',
        life: 0,
        maxLife: 0.55 + Math.random() * 0.45
      });
    }
  }

  /** Renderiza la capa trasera: motas doradas, pétalos cayendo y ráfaga inicial. */
  _renderBackground() {
    const ctx = this.petalsCtx;
    if (!ctx) return;

    ctx.clearRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.globalAlpha = this.globalAlpha;

    // Luciérnagas suaves detrás de la tarjeta
    for (const f of this.fireflies) {
      const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.elapsed * f.twinkleSpeed + f.phase));
      const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 4.2);
      grad.addColorStop(0, `rgba(255, 224, 138, ${0.85 * pulse})`);
      grad.addColorStop(0.35, `rgba(255, 209, 102, ${0.28 * pulse})`);
      grad.addColorStop(1, 'rgba(255, 209, 102, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius * 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of this.bgPetals) {
      this._drawPetal(ctx, p, p.alpha);
    }

    for (const p of this.burstPetals) {
      const fade = 1 - p.life / p.maxLife;
      this._drawPetal(ctx, p, clamp(fade * 1.15, 0, 1) * 0.92);
    }

    ctx.restore();
  }

  /** Renderiza la capa frontal: pétalos en los márgenes, estela y colibrí iridiscente. */
  _renderForeground() {
    const ctx = this.birdCtx;
    if (!ctx) return;

    ctx.clearRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.globalAlpha = this.globalAlpha;

    // Pétalos frontales estrictamente fuera del texto
    for (const p of this.fgPetals) {
      this._drawPetal(ctx, p, p.alpha);
    }

    // Estela de néctar dorado y rosa
    for (const s of this.sparkles) {
      const a = 1 - s.life / s.maxLife;
      ctx.save();
      ctx.globalAlpha = this.globalAlpha * a * 0.9;
      ctx.fillStyle = s.color;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (this.bird.initialized) {
      this._drawHummingbird(ctx);
    }

    ctx.restore();
  }

  /**
   * Dibuja un pétalo botánico diferenciado según especie (rosa, tulipán o lirio).
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} p Estado del pétalo.
   * @param {number} alpha Opacidad actual.
   */
  _drawPetal(ctx, p, alpha) {
    const scaleY = 0.45 + 0.55 * Math.abs(Math.cos(p.tilt));
    const s = p.size;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    ctx.scale(1, scaleY);
    ctx.globalAlpha *= alpha;

    ctx.fillStyle = p.color;
    ctx.beginPath();

    if (p.type === 'rose') {
      // Pétalo redondeado de rosa con sutil hendidura en forma de corazón
      ctx.moveTo(0, s * 0.85);
      ctx.bezierCurveTo(-s * 1.05, s * 0.25, -s * 0.95, -s * 0.78, -s * 0.16, -s * 0.72);
      ctx.quadraticCurveTo(0, -s * 0.54, s * 0.16, -s * 0.72);
      ctx.bezierCurveTo(s * 0.95, -s * 0.78, s * 1.05, s * 0.25, 0, s * 0.85);
    } else if (p.type === 'tulip') {
      // Pétalo ovoide satinado de tulipán
      ctx.moveTo(0, s * 0.98);
      ctx.bezierCurveTo(-s * 0.72, s * 0.42, -s * 0.66, -s * 0.58, 0, -s * 0.98);
      ctx.bezierCurveTo(s * 0.66, -s * 0.58, s * 0.72, s * 0.42, 0, s * 0.98);
    } else {
      // Pétalo ahusado de lirio blanco-rosado con pequeñas motas carmesí
      ctx.moveTo(0, s * 1.15);
      ctx.bezierCurveTo(-s * 0.48, s * 0.42, -s * 0.44, -s * 0.48, 0, -s * 1.18);
      ctx.bezierCurveTo(s * 0.44, -s * 0.48, s * 0.48, s * 0.42, 0, s * 1.15);
    }

    ctx.closePath();
    ctx.fill();

    // Sombra suave y brillo sedoso en el nervio central
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.12, s * 0.22, s * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (p.type === 'lily') {
      ctx.fillStyle = 'rgba(198, 42, 98, 0.52)';
      ctx.beginPath();
      ctx.arc(-s * 0.08, s * 0.22, s * 0.075, 0, Math.PI * 2);
      ctx.arc(s * 0.11, s * 0.06, s * 0.065, 0, Math.PI * 2);
      ctx.arc(-s * 0.03, -s * 0.14, s * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Ilustra al colibrí iridiscente de Antony Salcedo con doble barrido de alas
   * en figura-8, garganta rubí brillante, plumaje esmeralda-turquesa y pico fino.
   * @param {CanvasRenderingContext2D} ctx
   */
  _drawHummingbird(ctx) {
    const b = this.bird;
    const isNarrow = this.width < 480;
    const birdScale = isNarrow ? 0.82 : 1.02;
    const wingBeat = Math.sin(b.wingPhase);
    const wingAngleBack = -0.55 + wingBeat * 0.62;
    const wingAngleFront = -0.35 - wingBeat * 0.78;

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(b.facing * birdScale, birdScale);
    ctx.rotate(b.pitch);

    // Aura sutil esmeralda-dorada alrededor del colibrí
    const halo = ctx.createRadialGradient(0, -2, 2, 0, -2, 34);
    halo.addColorStop(0, 'rgba(114, 230, 255, 0.26)');
    halo.addColorStop(0.55, 'rgba(255, 209, 102, 0.10)');
    halo.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, -2, 34, 0, Math.PI * 2);
    ctx.fill();

    // Cola en abanico esmeralda-zafiro
    ctx.save();
    const tailGrad = ctx.createLinearGradient(-10, 6, -32, 20);
    tailGrad.addColorStop(0, '#0f9e8e');
    tailGrad.addColorStop(0.65, '#195d8c');
    tailGrad.addColorStop(1, '#102247');
    ctx.fillStyle = tailGrad;
    ctx.beginPath();
    ctx.moveTo(-10, 4);
    ctx.lineTo(-30, 12);
    ctx.lineTo(-27, 17);
    ctx.lineTo(-10, 8);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.lineTo(-25, 21);
    ctx.lineTo(-21, 24);
    ctx.lineTo(-7, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Ala trasera translúcida (desenfoque de movimiento)
    ctx.save();
    ctx.translate(-3, -2);
    ctx.rotate(wingAngleBack);
    ctx.fillStyle = 'rgba(72, 224, 212, 0.28)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-12, -16, -24, -26, -31, -23);
    ctx.bezierCurveTo(-24, -10, -14, 0, -2, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Cuerpo principal iridiscente (esmeralda a turquesa y vientre nacarado)
    const bodyGrad = ctx.createLinearGradient(-14, -6, 14, 10);
    bodyGrad.addColorStop(0, '#0c7c71');
    bodyGrad.addColorStop(0.45, '#18d1b5');
    bodyGrad.addColorStop(0.8, '#1fa6c4');
    bodyGrad.addColorStop(1, '#dffcf6');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(10, -5);
    ctx.bezierCurveTo(6, -12, -4, -10, -12, 4);
    ctx.bezierCurveTo(-8, 11, 2, 11, 9, 4);
    ctx.bezierCurveTo(13, 1, 13, -2, 10, -5);
    ctx.closePath();
    ctx.fill();

    // Reflejo dorsal dorado-esmeralda
    ctx.fillStyle = 'rgba(255, 232, 148, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-2, -3, 8, 3, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // Gorjal rubí-rosa brillante en la garganta
    const gorgetGrad = ctx.createRadialGradient(9.5, -1.5, 0.8, 9.5, -0.5, 7.5);
    gorgetGrad.addColorStop(0, '#ff8fb8');
    gorgetGrad.addColorStop(0.45, '#e82468');
    gorgetGrad.addColorStop(1, 'rgba(130, 12, 58, 0.15)');
    ctx.fillStyle = gorgetGrad;
    ctx.beginPath();
    ctx.ellipse(8.2, -0.6, 5.2, 4.1, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Cabeza redondeada iridiscente
    const headGrad = ctx.createRadialGradient(11, -7.5, 1, 10.5, -6, 7.2);
    headGrad.addColorStop(0, '#36f1cd');
    headGrad.addColorStop(0.65, '#12a08c');
    headGrad.addColorStop(1, '#094f55');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(10.5, -6.2, 5.4, 0, Math.PI * 2);
    ctx.fill();

    // Pico largo y fino tipo aguja
    ctx.strokeStyle = '#1b1624';
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(15.2, -6.2);
    ctx.lineTo(31.5, -7.8);
    ctx.stroke();

    // Brillo superior sutil del pico
    ctx.strokeStyle = 'rgba(255, 245, 250, 0.48)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(16, -6.7);
    ctx.lineTo(29.5, -8.1);
    ctx.stroke();

    // Ojo oscuro con chispa de luz blanca
    ctx.fillStyle = '#09070d';
    ctx.beginPath();
    ctx.arc(12.2, -6.9, 1.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff5fa';
    ctx.beginPath();
    ctx.arc(12.7, -7.4, 0.55, 0, Math.PI * 2);
    ctx.fill();

    // Ala delantera (estela suave + pluma principal definida)
    ctx.save();
    ctx.translate(-1, -1.5);
    ctx.rotate(wingAngleFront);

    // Trazo de desenfoque por velocidad
    ctx.fillStyle = 'rgba(148, 242, 238, 0.24)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-9, -22, -23, -32, -33, -24);
    ctx.bezierCurveTo(-24, -10, -14, 1, -2, 3);
    ctx.closePath();
    ctx.fill();

    // Pluma delantera definida con borde nacarado
    const wingGrad = ctx.createLinearGradient(0, 0, -28, -22);
    wingGrad.addColorStop(0, 'rgba(30, 206, 186, 0.9)');
    wingGrad.addColorStop(0.55, 'rgba(114, 230, 255, 0.62)');
    wingGrad.addColorStop(1, 'rgba(255, 245, 250, 0.34)');
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(1, 0);
    ctx.bezierCurveTo(-6, -15, -18, -27, -28, -25);
    ctx.bezierCurveTo(-21, -12, -12, -1, 0, 3);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 245, 250, 0.5)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(1, 0);
    ctx.quadraticCurveTo(-13, -15, -27.5, -24.5);
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }
}
