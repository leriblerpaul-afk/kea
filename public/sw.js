/* Service worker de Tandem (web) : l'app s'ouvre même sans réseau.
 * - Pages : réseau d'abord (pour recevoir les mises à jour), copie en cache si hors ligne.
 * - Fichiers de l'app (noms avec empreinte) : cache d'abord.
 * - Supabase et les photos (autres domaines) : jamais interceptés. */
const CACHE = 'tandem-v3';
const SHELL = ['/', '/manifest.webmanifest', '/sqljs/sql-wasm.js', '/sqljs/sql-wasm.wasm', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      Promise.race([fetch(req), timeout(4000)])
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/', copy));
          return res;
        })
        .catch(() => caches.match('/')),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});

/* Rappels envoyés par le serveur (Web Push) : affichés même app fermée. */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Tandem', body: event.data ? event.data.text() : '' };
  }
  const med = data.med || null;
  event.waitUntil(
    self.registration.showNotification(data.title || 'Tandem', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.tag || undefined,
      data: { url: data.url || '/calendrier', med },
      // Médicaments : reste affichée jusqu'à une réponse (navigateurs qui le permettent ; pas l'iPhone).
      ...(med
        ? {
            requireInteraction: true,
            renotify: true,
            actions: [
              { action: 'taken', title: '✅ Pris' },
              { action: 'skipped', title: 'Pas pris' },
            ],
          }
        : {}),
    }),
  );
});

/* Toucher la notification ouvre Tandem sur l'événement (ou la prise de médicaments). */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const med = event.notification.data && event.notification.data.med;
  if (med && (event.action === 'taken' || event.action === 'skipped')) {
    event.waitUntil(
      fetch(med.answer, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dose: med.id, token: med.token, taken: event.action === 'taken' }),
      }).catch(() => {}),
    );
    return;
  }
  const url = (event.notification.data && event.notification.data.url) || '/calendrier';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          client.navigate(url).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
