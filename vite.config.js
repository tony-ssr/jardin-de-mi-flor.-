import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const hasCustomAudio = fs.existsSync(path.resolve(__dirname, 'public/assets/musica.mp3'));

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
