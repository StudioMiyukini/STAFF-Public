/*
 * @id     staff.ui.service_worker
 * @do     recevoir_notifications_push
 * @role   service
 * @layer  client
 * @human  Staff : service worker des notifications Web Push (permission, question, erreur, budget).
 */
/* Staff — service worker : notifications Web Push (permission demandée, question à l'humain, erreur, budget…). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { titre: e.data ? e.data.text() : 'Staff' }; }
  e.waitUntil(self.registration.showNotification(d.titre || 'Staff', {
    body: d.corps || '', tag: d.tag || 'staff', renotify: true, icon: '/staff-192.png', badge: '/staff-192.png',
    data: { url: d.url || '/admin/staff' }, requireInteraction: d.type === 'permission',
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/admin/staff';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ls) => {
    for (const c of ls) if (c.url.includes('/admin/staff') && 'focus' in c) return c.focus();
    return self.clients.openWindow(url);
  }));
});
