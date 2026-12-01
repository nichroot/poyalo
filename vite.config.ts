import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

function poyaloSwPrecachePlugin(): Plugin {
  return {
    name: 'poyalo-sw-precache',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(process.cwd(), 'dist');
      const assetsDir = path.join(distDir, 'assets');
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(swPath) || !fs.existsSync(assetsDir)) return;

      const assetFiles = fs
        .readdirSync(assetsDir)
        .filter((f) => f.endsWith('.js') || f.endsWith('.css'))
        .map((f) => `/assets/${f}`);

      const swContent = fs.readFileSync(swPath, 'utf-8');
      const updated = swContent.replace(
        'const BUILD_ASSETS = []; // __POYALO_BUILD_ASSETS__',
        `const BUILD_ASSETS = ${JSON.stringify(assetFiles)};`
      );
      fs.writeFileSync(swPath, updated, 'utf-8');
    }
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), poyaloSwPrecachePlugin()],
  server: {
    port: 5173,
    host: true
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          vendor: ['react', 'react-dom', 'lucide-react', 'suncalc', 'canvas-confetti']
        }
      }
    }
  }
});
