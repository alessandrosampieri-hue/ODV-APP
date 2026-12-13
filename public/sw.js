// Service worker minimo: rende l'app installabile. Niente cache dei dati (sempre aggiornati).
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {})
