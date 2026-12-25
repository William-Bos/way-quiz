// Guarda o app para abrir na hora, mesmo com internet ruim. As perguntas vêm sempre do servidor.
const CACHE = 'way-quiz-1'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icone.svg'])))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n)))),
  )
  self.clients.claim()
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  const guardar = async () => {
    const resposta = await fetch(e.request)
    if (resposta.ok) (await caches.open(CACHE)).put(e.request, resposta.clone())
    return resposta
  }
  // Arquivos com hash no nome nunca mudam; o resto tenta a rede primeiro.
  if (url.pathname.startsWith('/assets/')) e.respondWith(caches.match(e.request).then((r) => r ?? guardar()))
  else e.respondWith(guardar().catch(async () => (await caches.match(e.request)) ?? caches.match('/')))
})
