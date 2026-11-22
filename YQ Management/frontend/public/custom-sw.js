// Qmova Native Web Push & Service Worker Notification Handler
/* eslint-disable no-restricted-globals */

self.addEventListener('push', (event) => {
  if (!event.data) return;

  try {
    const data = event.data.json();
    const title = data.title || 'Qmova Queue Alert';
    const options = {
      body: data.body || "It's your turn now!",
      icon: data.icon || '/icons/icon-192.png',
      badge: data.badge || '/icons/badge-72.png',
      vibrate: [200, 100, 200, 100, 200],
      data: {
        ticketUrl: data.ticketUrl || '/',
        ticketDisplayId: data.ticketDisplayId,
        stageName: data.stageName,
      },
      tag: data.ticketDisplayId ? `ticket-${data.ticketDisplayId}` : 'queue-alert',
      renotify: true,
      requireInteraction: true,
    };

    event.waitUntil(self.registration.showNotification(title, options));
  } catch (err) {
    // If not JSON, show plain text
    const text = event.data.text();
    event.waitUntil(
      self.registration.showNotification('Qmova Queue Alert', {
        body: text,
        icon: '/icons/icon-192.png',
      }),
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl = event.notification.data?.ticketUrl || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Focus existing tab if open to this URL
      for (const client of clientList) {
        if (client.url.includes(targetUrl) && 'focus' in client) {
          return client.focus();
        }
      }
      // Otherwise open new window
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    }),
  );
});

