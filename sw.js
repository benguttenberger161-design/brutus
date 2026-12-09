// Brutus Service Worker: Offline-Start und Push-Mitteilungen.
const VERSION = '20261208234758';
const CACHE = 'brutus-' + VERSION;
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('brutus-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Eigene Dateien: erst Netz (damit Updates sofort ankommen), sonst Cache. Fremde Adressen (Open Food Facts, Push-Server) nicht anfassen.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!own && !fonts) return;
  if (fonts) {
    e.respondWith(caches.open(CACHE).then(async c => (await c.match(req)) || fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; })));
    return;
  }
  e.respondWith(
    fetch(req).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return r;
    }).catch(async () => (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))
  );
});

// Push: immer eine Mitteilung zeigen (iOS beendet sonst das Abo)
self.addEventListener('push', e => {
  let m = { title: 'Brutus', body: 'Zeit fürs Tracking.' };
  try { if (e.data) m = { ...m, ...e.data.json() }; } catch { try { m.body = e.data.text(); } catch { /* egal */ } }
  e.waitUntil(self.registration.showNotification(m.title || 'Brutus', {
    body: m.body,
    tag: m.tag || undefined,
    icon: './icon-192.png',
    badge: './icon-192.png',
    data: { url: m.url || './' },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if (c.url.startsWith(self.registration.scope) && 'focus' in c) return c.focus(); }
    return self.clients.openWindow(target);
  })());
});
