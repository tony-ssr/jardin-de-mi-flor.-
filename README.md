# 🌸 Jardín de mi Flor · Para María Alejandra

> *Regalo digital de Fin de Año (**31 de diciembre de 2026**) hecho con todo mi amor por **Antony Salcedo** (*tu colibrí*) para **María Alejandra** (*mi Florcita hermosa*), celebrando nuestra historia desde el **7 de enero de 2026** rumbo a nuestro primer año juntos el **7 de enero de 2027**.*

![Demo en Vivo](https://img.shields.io/badge/Live-GitHub%20Pages-ff5da2?style=for-the-badge&logo=github)
![Three.js](https://img.shields.io/badge/Three.js-0.188-black?style=for-the-badge&logo=threedotjs)
![Vite](https://img.shields.io/badge/Vite-6.4-646cff?style=for-the-badge&logo=vite&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-3.15-88ce02?style=for-the-badge)
![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-ffd166?style=for-the-badge)

🔗 **Ver experiencia en vivo:** [https://tony-ssr.github.io/jardin-de-mi-flor.-/](https://tony-ssr.github.io/jardin-de-mi-flor.-/)

---

## ✨ ¿Qué hace especial a esta experiencia?

- 🌹 **Tres especies botánicas 3D realistas** esculpidas por código (con tallos, hojas, cáliz, sépalos y sombreado *moonlit* + *subsurface scattering* en GLSL): **Rosas** en espiral áurea de 15 pétalos, **Tulipanes** de copa ovoide satinada y **Lirios** en trompeta-estrella con motas carmesí y estambres con polen.
- 🐦 **Un colibrí 3D iridiscente (*tu colibrí*)** con plumaje esmeralda-turquesa, gorjal rubí y aleteo en figura-8 que guía el recorrido de flor en flor hasta acompañar tu retrato.
- 🦋 **Enjambre de mariposas 3D y luciérnagas doradas** con aleteo en GPU que despegan hacia la luna llena y forman un halo alrededor del retrato sin cubrir nunca el rostro.
- 🌧️ **Lluvia continua de pétalos 3D** de rosa, tulipán y lirio cayendo suavemente detrás de tu foto y tu mensaje de amor.
- 🎶 **Música romántica original compuesta y sincronizada** (`public/assets/musica.mp3`, 68 s en bucle estéreo sin cortes): piano felt, arpa de concierto, violonchelo, cuerdas legato y celesta cristalina justo cuando abres los ojos.
- 💌 **Carta de amor animada y decorada** con marcos botánicos, ramo en la cabecera, sello de lacre (`M ♥ A`), despliegue 3D tipo cuento al abrir y cerrar, lluvia de pétalos de fondo y tu colibrí merodeando por los bordes.
- ⚡ **Arquitectura 100 % frontend (Zero-Backend)** compatible simultáneamente con **GitHub Pages** y **Vercel**.

---

## 🎬 Recorrido Cinematográfico (5 Etapas)

| Etapa | Tiempo | Escena Visual | Música Sincronizada |
| :--- | :--- | :--- | :--- |
| **0 · Bienvenida** | Pre-escena | Emblema de colibrí y flor, jardín respirando en penumbra y botón *"Recorrer tu jardín"*. | Precarga silenciosa del audio (desbloqueo tras clic). |
| **1 · Corazón Aéreo** | `0.0s a 4.2s` | Vista orbital descendente sobre el corazón de rosas, tulipanes y lirios abriéndose con onda radial luminosa. | Armónicos de arpa, celesta y piano felt en `Fmaj9`. |
| **2 · Recorrido Guiado** | `4.2s a 16.2s` | Paseo cercano guiado por tu colibrí:<br>• **I · Sendero de los Lirios** (`4.2s a 8.2s`)<br>• **II · Valle de los Tulipanes** (`8.2s a 12.2s`)<br>• **III · Santuario de las Rosas** (`12.2s a 16.2s`) | Melodía íntima de piano felt → entra violonchelo en tulipanes → florecen cuerdas legato en rosas. |
| **3 · Luna y Fauna** | `16.2s a 18.6s` | Inclinación hacia 4,200 estrellas y la luna llena mientras despegan las mariposas y el colibrí. | Crescendo etéreo de cuerdas y celesta. |
| **4 · Vórtice** | `18.5s a 23.0s` | Miles de pétalos despegan del corazón formando una doble hélice con *curl noise* rumbo al cielo. | Glissando ascendente mágico de arpa y celesta. |
| **5 · Retrato Vivo** | `23.0s a 28.5s+` | Tu retrato en pétalos (ojos cerrados → apertura a `25.4s` con onda brillante, parpadeos naturales e interactividad elástica), pétalos cayendo atrás, epílogo y acceso a la **Carta de amor**. | Clímax `Fmaj9`, destello cristalino a `25.4s` y nocturno infinito en loop sereno para leer la carta. |

---

## 🏗️ Arquitectura Modular

```text
jardin-de-mi-flor.-/
├── .github/workflows/
│   └── deploy.yml                # 🚀 CI/CD automático para GitHub Pages
├── public/assets/
│   ├── florcita-open.png         # 🖼️ Retrato segmentado 512×512 RGBA (ojos abiertos)
│   ├── florcita-closed.png       # 😌 Variante sintetizada con párpados cerrados
│   ├── florcita-depth.png        # 🗺️ Mapa suave de profundidad 3D (relieve Z)
│   ├── face-regions.json         # 🎯 Coordenadas morfológicas y pesos de muestreo
│   └── musica.mp3                # 🎵 Soundtrack romántico original en loop (128 kbps)
├── scripts/
│   ├── requirements.txt          # 🐍 Dependencias de imagen y audio
│   ├── prepare_portrait.py       # ✂️ Pipeline BiRefNet + MediaPipe FaceLandmarker
│   └── compose_music.py          # 🎼 Compositor estéreo (piano felt, arpa, cuerdas, celesta)
├── src/
│   ├── config.js                 # ⚙️ Tiempos, paleta, bosques florales y textos
│   ├── main.js                   # 🎬 Orquestador principal GSAP, cámara, UI y debug
│   ├── scene/
│   │   ├── createScene.js        # 💡 WebGLRenderer + pmndrs selective Bloom + ACESFilmic
│   │   ├── flowerGeometries.js   # 🌹 Constructores 3D de Rosas, Tulipanes y Lirios
│   │   ├── HeartGarden.js        # 💖 3 InstancedMesh (3 draw calls) + claros protagónicos
│   │   ├── Hummingbird.js        # 🐦 Colibrí 3D iridiscente con aleteo en figura-8
│   │   ├── ButterflySwarm.js     # 🦋 Mariposas 3D biplanares y luciérnagas doradas
│   │   ├── FallingPetals.js      # 🌧️ Lluvia de pétalos 3D detrás del retrato
│   │   ├── NightSky.js           # 🌙 Domo estelar, 4,200 estrellas y luna llena
│   │   └── PetalPortrait.js      # ✨ Nube de pétalos interactiva con parpadeo vivo
│   ├── shaders/                  # 🎨 Shaders GLSL (.vert / .frag) modulares
│   ├── utils/
│   │   ├── audioManager.js       # 🔊 Reproductor AudioBuffer sin cortes + respaldo synth
│   │   ├── letterScene2D.js      # 🌺 Pétalos cayendo y colibrí merodeando la carta (Canvas 2D)
│   │   ├── portraitSampler.js    # 📊 Muestreo por importancia con Sobel y z-sorting
│   │   └── textures.js           # 🖌️ Texturas procedurales de pétalo, brillo y toque
│   └── styles/
│       └── main.css              # 🎨 Estética nocturna editorial responsiva
├── IMG-20261204-WA0355~2.jpg     # 💾 Fotografía original intacta (backup)
├── index.html
├── package.json
├── vite.config.js                # 🌐 base: './' + detección __HAS_CUSTOM_AUDIO__
├── vercel.json                   # ▲ Configuración lista para Vercel
├── LICENSE                       # 📜 Licencia MIT con dedicatoria
└── README.md
```

---

## 💻 Desarrollo Local

```bash
# 1. Instalar dependencias frontend
npm install

# 2. Iniciar servidor de desarrollo
npm run dev

# 3. Compilar para producción y previsualizar
npm run build
npm run preview
```

### 🐞 Panel de Diagnóstico (`?debug=true`)
Agrega `?debug=true` a la URL para habilitar el panel `lil-gui` (cargado bajo demanda con *code-splitting*) con saltos rápidos a cada etapa (*Corazón Aéreo*, *Lirios*, *Tulipanes*, *Rosas*, *Luna*, *Vórtice*, *Retrato*), controles de *bloom*, escala de pétalos y lectura de FPS en vivo.

---

## 🎛️ Personalización y Pipelines

- **Textos, tiempos, colores y cantidades**: edita únicamente [`src/config.js`](src/config.js).
- **Regenerar el retrato procesado** (sin modificar `IMG-20261204-WA0355~2.jpg`):
  ```bash
  pip install -r scripts/requirements.txt
  npm run prepare:portrait
  ```
- **Regenerar o sustituir la música romántica**:
  ```bash
  npm run prepare:music
  ```
  También puedes reemplazar directamente `public/assets/musica.mp3` por tu canción favorita y volver a compilar. Si se elimina el archivo, la app evita errores `404` y usa automáticamente un sintetizador ambiental con Web Audio API.

---

## 🚀 Despliegue Dual (GitHub Pages + Vercel)

### GitHub Pages (automático)
Cada `git push` a `main` dispara `.github/workflows/deploy.yml`, compila `./dist` y publica en:
`https://tony-ssr.github.io/jardin-de-mi-flor.-/`

### Vercel
Importa `tony-ssr/jardin-de-mi-flor.-` en Vercel. El archivo [`vercel.json`](vercel.json) ya configura Vite (`npm run build` → `dist`) y caché inmutable para `/assets/*`.

---

## 📜 Licencia y Dedicatoria

Distribuido bajo licencia **MIT**. Consulta [`LICENSE`](LICENSE).

> *Hecho con todo el amor del mundo por **Antony Salcedo (tu colibrí)** para **María Alejandra (mi Florcita hermosa)**. Te amo hoy, mañana y siempre.*