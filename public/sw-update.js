// Se suma al service worker: cuando hay una versión nueva, recarga las pestañas que quedaron con la anterior.
let replacing = false
self.addEventListener('install', () => {
  replacing = !!self.registration.active
  self.skipWaiting()
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim()
      if (!replacing) return
      const pages = await self.clients.matchAll({ type: 'window' })
      // Sin esperar la recarga: necesita que esta activación ya haya terminado.
      pages.forEach((page) => page.navigate(page.url).catch(() => {}))
    })(),
  )
})
