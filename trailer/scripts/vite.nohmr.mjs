import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

export default defineConfig({
  root: path.join(ROOT, 'client'),
  base: './',
  envDir: ROOT,
  plugins: [tailwindcss()],
  resolve: { alias: { '@shared': path.join(ROOT, 'shared') } },
  server: {
    port: 5175,
    strictPort: true,
    host: '127.0.0.1',
    open: false,
    hmr: false,
    watch: { ignored: ['**/*'] },
    fs: { allow: [ROOT] },
  },
});
