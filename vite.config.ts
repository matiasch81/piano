import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// La página publicada solo puede cargar archivos propios y no puede mandar datos a otros servidores.
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')
const securityPolicy = (): Plugin => ({
  name: 'security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
  ],
})

// "single" genera un solo HTML con todo adentro. El build normal genera la PWA instalable.
export default defineConfig(({ mode }) => {
  const single = mode === 'single'
  return {
    base: './',
    publicDir: single ? false : 'public',
    build: { outDir: single ? 'dist-single' : 'dist', minify: !single },
    plugins: [
      react(),
      !single && securityPolicy(),
      single
        ? viteSingleFile()
        : VitePWA({
            registerType: 'autoUpdate',
            injectRegister: 'script',
            workbox: {
              globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3}'],
              globIgnores: ['sw-update.js'],
              importScripts: ['sw-update.js'],
            },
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
