// Shows booking alerts. Nothing else: no "fetch" handler, so no page or file is ever kept or changed by it.
// https://developer.mozilla.org/docs/Web/API/ServiceWorkerRegistration/showNotification
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data.json() } catch { /* still show something: browsers require a visible alert for each push */ }
  e.waitUntil(self.registration.showNotification(d.title || 'Avasara', {
    body: d.body || 'Open Avasara to see your bookings.', tag: d.tag,
    renotify: !!d.tag, // a second change to one booking must make a sound again; true without a tag is an error
    icon: 'brand/avasara-round-192.png', data: { url: d.url || '/app/bookings' },
  }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data.url, self.location.origin)
  // A new window, never a reload of an open one: the host may be in the middle of editing.
  if (url.origin === self.location.origin) e.waitUntil(self.clients.openWindow(url.href))
})
