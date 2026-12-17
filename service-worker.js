// Aposento Alto — Service Worker (PWA Offline Shell)
const CACHE_NAME = 'aposento-alto-v2.2';

const STATIC_ASSETS = [
  './',
  './index.html',
  './oracao.html',
  './jornadas.html',
  './diario.html',
  './comunidade.html',
  './semeadores.html',
  './style.css',
  './script.js',
  './manifest.json',
  './favicon.svg',
  './images/icon-192.png',
  './images/icon-512.png',
  './images/logo_leao_header.png',
  './images/hero_sunrise_mountains.jpg',
  './images/nature_path_light.jpg',
  './images/devotional_bible_morning.jpg',
  './images/person_gratitude_nature.jpg',
  './images/og_share.jpg',
  './images/biblia_naa_preta.jpg',
  './images/biblia_nvi_anotacoes.jpg',
  './images/livro_cristianismo_puro.jpg',
  './images/livro_mananciais_deserto.jpg',
  './images/livro_presenca_deus.jpg'
];

// Instalação do Service Worker & Cache de Ativos Resiliente
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const asset of STATIC_ASSETS) {
        try {
          await cache.add(asset);
        } catch (err) {
          console.warn('PWA cache notice:', asset, err);
        }
      }
    }).then(() => self.skipWaiting())
  );
});

// Ativação e Limpeza de Caches Antigos
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Estratégia de Busca: Stale-While-Revalidate com Fallback
self.addEventListener('fetch', (event) => {
  // Ignora requisições que não são GET ou arquivos de streaming de áudio
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // Áudio streaming / range requests passam direto
  if (url.pathname.endsWith('.mp3')) return;

  // Requisições locais (mesma origem)
  if (url.origin === location.origin) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        const fetchPromise = fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          }
          return networkResponse;
        }).catch(() => cachedResponse);

        return cachedResponse || fetchPromise;
      })
    );
  }
});
