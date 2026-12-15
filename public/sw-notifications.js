// Service Worker push notification and background alert handler
// Imported into the Workbox-generated service worker via importScripts.

let scheduledAlerts = [];

async function checkAndFireDueBackgroundAlerts() {
  if (!scheduledAlerts.length) return;
  const nowMs = Date.now();

  for (const alert of scheduledAlerts) {
    const fireMs = new Date(alert.fireAt).getTime();
    if (!alert.fired && !Number.isNaN(fireMs) && fireMs <= nowMs) {
      alert.fired = true;
      await self.registration.showNotification(alert.title, {
        body: alert.body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: `myday-${alert.source}-${alert.sourceId}-${alert.notificationId}`,
        vibrate: [200, 100, 200],
        requireInteraction: true,
        data: {
          url: '/',
          reminderId: alert.sourceId,
          source: alert.source,
        },
        actions:
          alert.source === 'class'
            ? [{ action: 'open', title: 'Open Timetable' }]
            : [
                { action: 'snooze', title: 'Postpone 5m' },
                { action: 'done', title: 'Mark Done' },
              ],
      });
    }
  }
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SYNC_SCHEDULED_ALERTS' && Array.isArray(data.alerts)) {
    scheduledAlerts = data.alerts;
  } else if (data.type === 'CHECK_DUE_ALERTS') {
    event.waitUntil(checkAndFireDueBackgroundAlerts());
  } else if (data.type === 'SCHEDULE_DELAYED_TEST') {
    const delayMs = Math.min(Math.max(Number(data.delayMs) || 5000, 1000), 60000);
    event.waitUntil(
      new Promise((resolve) => {
        setTimeout(() => {
          self.registration
            .showNotification(data.title || 'My Day Background Alert', {
              body:
                data.body ||
                'Your scheduled background local notification fired on time.',
              icon: '/pwa-192x192.png',
              badge: '/pwa-192x192.png',
              tag: 'myday-delayed-test',
              vibrate: [200, 100, 200],
              requireInteraction: true,
              data: { url: '/', source: 'reminder' },
            })
            .finally(resolve);
        }, delayMs);
      })
    );
  }
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'myday-background-alerts') {
    event.waitUntil(checkAndFireDueBackgroundAlerts());
  }
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'My Day Reminder',
    body: 'You have an upcoming reminder.',
    tag: 'my-day-push',
    data: { url: '/' },
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: payload.tag || 'my-day-reminder',
      vibrate: [200, 100, 200],
      requireInteraction: true,
      data: payload.data || { url: '/' },
      actions: [
        { action: 'snooze', title: 'Postpone 5m' },
        { action: 'done', title: 'Mark Done' },
      ],
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const action = event.action;
  const data = notification.data || {};
  notification.close();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      if (action === 'snooze' || action === 'done') {
        for (const client of clientList) {
          client.postMessage({
            type: 'NOTIFICATION_ACTION',
            action,
            reminderId: data.reminderId,
            source: data.source,
          });
        }
      }

      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }

      if (self.clients.openWindow) {
        const targetUrl = data.url || '/';
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
