import { defineConfig } from 'c:/Users/kdy02/문서/GitHub/Stardew-Valley/node_modules/vite/dist/node/index.js';
import tailwindcss from 'c:/Users/kdy02/문서/GitHub/Stardew-Valley/node_modules/@tailwindcss/vite/dist/index.mjs';
import path from 'node:path';

const ROOT = 'c:/Users/kdy02/문서/GitHub/Stardew-Valley';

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
