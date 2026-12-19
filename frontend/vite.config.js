import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons.svg', 'data/maharashtra-districts.geojson'],
      manifest: {
        name: 'CropGuard',
        short_name: 'CropGuard',
        description:
          'Offline-first crop health monitoring and disease reporting for farmers and agriculture officers.',
        theme_color: '#166534',
        background_color: '#f8faf8',
        display: 'standalone',
        start_url: '/farmer',
        icons: [
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        clientsClaim: true,
        skipWaiting: true,
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png,geojson,onnx,wasm,json}'],
        maximumFileSizeToCacheInBytes: 35 * 1024 * 1024,
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-charts', test: /node_modules[\\/](recharts|d3-)/ },
            { name: 'vendor-maps', test: /node_modules[\\/](leaflet|react-leaflet)/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
  },
})
