/**
 * @fileoverview Configuración agnóstica de Vite para despliegue dual
 * simultáneo en GitHub Pages (`/jardin-de-mi-flor.-/`) y Vercel (`/`).
 *
 * `base: './'` evita rutas absolutas rotas ante el sufijo `.-` del repositorio.
 * La bandera `__HAS_CUSTOM_AUDIO__` se evalúa en tiempo de compilación para que
 * `AudioManager` nunca genere errores HTTP 404 si `public/assets/musica.mp3`
 * no está presente.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const hasCustomAudio = fs.existsSync(
  path.resolve(__dirname, 'public/assets/musica.mp3')
);

export default defineConfig({
  base: './',
  define: {
    __HAS_CUSTOM_AUDIO__: JSON.stringify(hasCustomAudio)
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    minify: 'esbuild'
  }
});
