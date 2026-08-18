// Minimal service worker - just enough to satisfy "installable PWA" criteria
// (a registered SW with a fetch handler) and to let notifications created
// from the page bring the app back into focus when tapped.
// This does NOT do offline caching - every request just passes through to
// the network as normal, so the app always shows live/fresh data.

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Passthrough - required for Chrome's installability check, but we don't
  // want to cache/serve stale app data, so just let the network handle it.
  event.respondWith(fetch(event.request));
});

// If code on the page ever creates a notification via the service worker
// registration (navigator.serviceWorker.ready.then(r => r.showNotification))
// instead of `new Notification(...)`, this makes tapping it focus/open the app.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow("/");
    })
  );
});
