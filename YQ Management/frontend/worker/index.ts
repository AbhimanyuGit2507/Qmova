// Custom Service Worker logic compiled by @ducanh2912/next-pwa
/* eslint-disable no-restricted-globals */

self.addEventListener('push', (event: any) => {
  if (!event.data) return;

  try {
    const data = event.data.json();
    const title = data.title || 'Qmova Queue Alert';
    const options: any = {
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

    event.waitUntil((self as any).registration.showNotification(title, options));
  } catch {
    const text = event.data.text();
    event.waitUntil(
      (self as any).registration.showNotification('Qmova Queue Alert', {
        body: text,
        icon: '/icons/icon-192.png',
      }),
    );
  }
});

self.addEventListener('notificationclick', (event: any) => {
  event.notification.close();

  const targetUrl = event.notification.data?.ticketUrl || '/';

  event.waitUntil(
    (self as any).clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList: any[]) => {
      for (const client of clientList) {
        if (client.url.includes(targetUrl) && 'focus' in client) {
          return client.focus();
        }
      }
      if ((self as any).clients.openWindow) {
        return (self as any).clients.openWindow(targetUrl);
      }
    }),
  );
});

