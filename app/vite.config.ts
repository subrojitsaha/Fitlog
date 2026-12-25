import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Served from GitHub Pages at /fitlog/. Relative paths so it works under any repo name.
export default defineConfig({
  base: './',
  build: { outDir: '../docs', emptyOutDir: true },
  worker: { format: 'es' },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon-2.png'],
      manifest: {
        name: 'Fitlog',
        short_name: 'Fitlog',
        description: 'Personal food, macro and step tracker',
        theme_color: '#0A0810',
        background_color: '#0A0810',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-mask-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,json}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        // The label reader is 20 MB, so it is fetched by the first scan and kept from then on.
        runtimeCaching: [{ urlPattern: /\/ocr\/.+\.onnx$|\.wasm$/, handler: 'CacheFirst', options: { cacheName: 'label-reader', cacheableResponse: { statuses: [200] } } }],
      },
    }),
  ],
})
