import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// "single" genera un solo HTML con todo adentro. El build normal genera la PWA instalable.
export default defineConfig(({ mode }) => {
  const single = mode === 'single'
  return {
    base: './',
    publicDir: single ? false : 'public',
    build: { outDir: single ? 'dist-single' : 'dist', minify: !single },
    plugins: [
      react(),
      single
        ? viteSingleFile()
        : VitePWA({
            registerType: 'autoUpdate',
            injectRegister: 'script',
            workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
            manifest: {
              name: 'Inversiones de acordes',
              short_name: 'Inversiones',
              description: 'Flashcards para aprender las inversiones de los acordes en el piano',
              lang: 'es',
              start_url: './',
              display: 'fullscreen',
              orientation: 'landscape',
              background_color: '#1c1423',
              theme_color: '#1c1423',
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
          }),
    ],
  }
})
