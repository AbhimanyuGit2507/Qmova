// Custom Service Worker logic compiled by @ducanh2912/next-pwa
/* eslint-disable no-restricted-globals */

// The app's tsconfig loads the DOM lib, which clashes with the "webworker" one,
// so only the service-worker parts used here are described.
interface PushEventLike extends Event {
  data: { json(): Record<string, string | undefined>; text(): string } | null;
  waitUntil(p: Promise<unknown>): void;
}
interface ClickEventLike extends Event {
  notification: Notification;
  waitUntil(p: Promise<unknown>): void;
}
interface WindowClientLike {
  url: string;
  focus?: () => Promise<unknown>;
}
const sw = self as unknown as {
  registration: ServiceWorkerRegistration;
  clients: {
    matchAll(o: { type: string; includeUncontrolled: boolean }): Promise<WindowClientLike[]>;
    openWindow?: (url: string) => Promise<unknown>;
  };
  addEventListener(type: 'push', fn: (event: PushEventLike) => void): void;
  addEventListener(type: 'notificationclick', fn: (event: ClickEventLike) => void): void;
};

sw.addEventListener('push', (event) => {
  if (!event.data) return;

  try {
    const data = event.data.json();
    const title = data.title || 'Qmova Queue Alert';
    const options: NotificationOptions & { vibrate: number[]; renotify: boolean } = {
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

    event.waitUntil(sw.registration.showNotification(title, options));
  } catch {
    const text = event.data?.text();
    event.waitUntil(
      sw.registration.showNotification('Qmova Queue Alert', {
        body: text,
        icon: '/icons/icon-192.png',
      }),
    );
  }
});

sw.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl = event.notification.data?.ticketUrl || '/';

  event.waitUntil(
    sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(targetUrl) && client.focus) {
          return client.focus();
        }
      }
      if (sw.clients.openWindow) {
        return sw.clients.openWindow(targetUrl);
      }
    }),
  );
});

