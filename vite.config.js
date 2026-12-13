import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  worker: { format: 'es' },
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    // Later milestones: add '**/*.onnx' to globPatterns so models are cached for offline use.
    workbox: { globPatterns: ['**/*.{js,css,html,svg,png,json}'], maximumFileSizeToCacheInBytes: 5e6, runtimeCaching: [{ urlPattern: /\/(ort|mediapipe)\//, handler: 'CacheFirst', options: { cacheName: 'cv-wasm' } }] },
    manifest: {
      name: 'Umpire AI', short_name: 'Umpire AI', display: 'fullscreen', orientation: 'landscape',
      background_color: '#0e1411', theme_color: '#0e1411',
      icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }]
    }
  })]
});
