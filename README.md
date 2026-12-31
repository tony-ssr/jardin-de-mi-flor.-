# Jardín de mi Flor — Para María Alejandra

Experiencia web interactiva 3D en WebGL creada como obsequio digital para **María Alejandra ("Mi Florcita")**. Un jardín floral nocturno en forma de corazón florece bajo las estrellas, despierta un enjambre de mariposas y luciérnagas hacia la luna llena y eleva miles de pétalos en un vórtice que se recompone en su retrato vivo.

---

## Experiencia en 4 Actos

1. **Pantalla de bienvenida** — El jardín respira en penumbra bajo la luz de la luna con tipografía romántica (*Cormorant Garamond*) y el botón *"Entrar a tu jardín"* para desbloquear el audio y comenzar la coreografía.
2. **Acto 1 (`0.0s – 6.2s`) — Jardín de Corazón y Florescencias** — Hasta 4,200 flores 3D instanciadas (`InstancedMesh`) dispuestas en ecuación paramétrica de corazón con borde blanco luminoso e interior multicolor. Florescencia radial animada en GPU, onda luminosa (`ripple`) y descenso orbital en espiral (`turns: 1`).
3. **Acto 2 (`6.2s – 7.5s`) — Cielo Nocturno, Luna y Mariposas 3D** — La cámara se inclina hacia 4,000 estrellas titilantes y la luna llena mientras despega un enjambre de mariposas 3D biplanares con aleteo en vertex shader junto a luciérnagas doradas.
4. **Acto 3 (`7.5s – 11.6s`) — Vórtice Ascendente** — Miles de pétalos despegan del corazón formando una doble hélice con ruido de rotación (*curl noise*) hacia el cielo, interpolando su color hacia el retrato real.
5. **Acto 4 (`11.6s – 18.0s+`) — Retrato Vivo en Pétalos y Dedicatoria** — Entre 7,200 (móvil) y 11,000 (escritorio) pétalos forman el retrato de María Alejandra con relieve 3D en Z. Primero aparece con los ojos suavemente cerrados y a los `14.3s` los abre con una onda de resplandor, manteniendo parpadeos naturales periódicos, respiración suave e interactividad elástica al tacto o cursor.

---

## Desarrollo Local

```bash
npm install
npm run dev
```

Para abrir el panel de diagnóstico interactivo (`lil-gui`) con selector de línea de tiempo, saltos por acto, controles de bloom, escala de pétalos y FPS en vivo, añade `?debug=true` a la URL:

```
http://localhost:5173/?debug=true
```

---

## Personalización Rápida

### Agregar música personalizada (`musica.mp3`)
1. Coloca tu archivo de audio en:
   ```
   public/assets/musica.mp3
   ```
2. Vuelve a compilar o desplegar (`npm run build` / push a `main`).

Si `public/assets/musica.mp3` **no existe**, el proyecto no hace ninguna petición HTTP (evitando errores 404 en consola) y activa automáticamente un sintetizador ambiental romántico con Web Audio API (acordes mayores suaves, destellos armónicos y reverberación).

### Ajustar tiempos, paleta, cantidades y textos
Todo se centraliza en [`src/config.js`](src/config.js):
- `TIMINGS`: duración y puntos clave de cada acto (`act1End`, `eyeOpenTime`, `dedicationTime`, etc.).
- `PALETTE`: colores del cielo nocturno, flores, luciérnagas y luz estelar.
- `COUNTS`: densidad de flores, estrellas, mariposas, luciérnagas y pétalos para escritorio y móvil.
- `COPY`: títulos, subtítulos, epílogo y los párrafos de la carta en el modal de **Dedicatoria**.

---

## Pipeline de Pre-procesado del Retrato

El archivo original `IMG-20261204-WA0355~2.jpg` permanece intacto en la raíz del repositorio como respaldo. Para regenerar las texturas optimizadas en `public/assets/`:

```bash
pip install -r scripts/requirements.txt
python3 scripts/prepare_portrait.py
```

Salidas generadas:
- `public/assets/florcita-open.png` (512×512 RGBA, recorte con `birefnet-portrait` + alpha matting + descontaminación de bordes y desvanecimiento inferior suave).
- `public/assets/florcita-closed.png` (512×512 RGBA, párpados cerrados sintetizados a partir de landmarks de MediaPipe).
- `public/assets/florcita-depth.png` (512×512 escala de grises, mapa de profundidad suave para relieve 3D en Z).
- `public/assets/face-regions.json` (coordenadas normalizadas y pesos de muestreo por importancia para ojos, cejas, nariz, labios y dije de cristal).

---

## Despliegue Dual (Sin Backend)

La app es 100% estática (`vite.config.js` usa `base: './'`) para evitar conflictos de rutas con el slug `jardin-de-mi-flor.-`.

### Compilación y vista previa de producción
```bash
npm run build
npm run preview
```

### GitHub Pages (CI/CD automático)
Incluye `.github/workflows/deploy.yml`:
1. En GitHub, ve a **Settings → Pages → Build and deployment → Source**.
2. Selecciona **GitHub Actions**.
3. Cada push a `main` compila y publica `./dist` automáticamente.

### Vercel
Incluye `vercel.json` preconfigurado para Vite con caché inmutable en `/assets/*`:
1. Importa el repositorio `tony-ssr/jardin-de-mi-flor.-` en Vercel.
2. Vercel detectará Vite automáticamente (`npm run build` → `dist`) y publicará el sitio estático sin configuración adicional.