// Shows alerts from the watcher, also when no Airlock page is open.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let alert = {}
  try {
    alert = event.data.json()
  } catch {
    // Browsers require a notification for every push, so show a plain one.
  }
  event.waitUntil(
    self.registration.showNotification(alert.title || 'Airlock has an alert for you', {
      body: alert.body || 'Open Airlock to see what is waiting.',
      icon: '/icon-192.png',
      requireInteraction: true, // it may be about money leaving, so it should not vanish by itself
      data: { owner: alert.owner, payment: alert.payment },
      // Like the Telegram buttons: each opens the guardian page, and nothing happens without a press there.
      actions:
        alert.payment !== undefined
          ? [
              { action: 'cancel', title: 'Cancel it' },
              { action: 'approve', title: 'Approve' },
            ]
          : [],
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const { owner, payment } = event.notification.data || {}
  const target = owner && payment !== undefined && event.action ? `/${payment}/${event.action}` : ''
  const page = `${self.registration.scope}#/guardian${owner ? `/${owner}${target}` : ''}`
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((open) => {
      const same = open.find((client) => client.url === page)
      return same ? same.focus() : self.clients.openWindow(page)
    }),
  )
})
