'use strict';
// Reçoit les notifications quand le site est fermé. Il ne garde aucune page en mémoire.
self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => e.waitUntil((async () => {
  let d; try { d = e.data.json(); } catch { d = { titre: 'Link', texte: 'Du nouveau dans tes projets.', ou: '/projets', cle: 'link' }; }
  const u = new URL(d.ou, self.location.origin).href, l = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); if (l.some(c => c.focused && c.url === u)) return; // déjà sous ses yeux
  await self.registration.showNotification(d.titre, { body: d.texte, tag: d.cle, renotify: true, icon: '/icone-192.png', badge: '/icone-badge.png', data: u });
})()));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil((async () => {
  const l = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }), c = l.find(c => c.url.split('#')[0] === e.notification.data.split('#')[0]) || l[0];
  if (c) { await c.focus().catch(() => {}); if (await c.navigate(e.notification.data).catch(() => null)) return; } await self.clients.openWindow(e.notification.data);
})()); });
