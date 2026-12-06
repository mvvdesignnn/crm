const scope = self.registration.scope
const cachePrefix = `crm-offline:${scope}:`
const cacheName = `${cachePrefix}__CRM_REVISION__`
const shell = new URL('./index.html', scope).href
const assets = new Set(__CRM_ASSETS__.map((file) => new URL(file, scope).href))

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll(Array.from(assets, (url) => new Request(url, { cache: 'reload' }))),
  ))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys
      .filter((key) => key.startsWith(cachePrefix) && key !== cacheName)
      .map((key) => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return

  const isHome = request.mode === 'navigate' && (
    new URL(request.url).pathname === new URL(scope).pathname ||
    new URL(request.url).pathname === new URL(shell).pathname
  )
  const url = isHome ? shell : request.url
  if (!assets.has(url)) return
  event.respondWith(caches.open(cacheName).then(async (cache) =>
    (await cache.match(url)) ?? fetch(request),
  ))
})
