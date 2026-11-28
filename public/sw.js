// Minimal service worker - just enough to satisfy "installable PWA" criteria
// (a registered SW with a fetch handler) and to let notifications created
// from the page bring the app back into focus when tapped.
// This does NOT do offline caching - every request just passes through to
// the network as normal, so the app always shows live/fresh data.

// Firebase Cloud Messaging - handles push notifications when the app is
// fully closed or the tab isn't visible (the client-side Notification()
// calls elsewhere in this app only work while a tab is at least open, even
// if backgrounded - this is the piece that reaches a closed browser/PWA).
// Service workers can't import the app's own ES module bundle, so this
// loads the compat build directly and duplicates the (non-secret, already
// public in the client bundle) Firebase config values - see src/firebase.js.
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyBANW_Yo7F8nABCb37Iz4oa5Iq7sxIp9bs",
  authDomain: "baristime-app.firebaseapp.com",
  projectId: "baristime-app",
  storageBucket: "baristime-app.firebasestorage.app",
  messagingSenderId: "556603681748",
  appId: "1:556603681748:web:b3f5f2829cb4ac94dd4441",
});

const messaging = firebase.messaging();

// Same tag scheme used by the client-side Notification() calls (see
// notifyNewEvent / the notifications-list effect in App.jsx) - if the tab
// happens to be open-but-backgrounded, BOTH paths could fire for the same
// event; using the identical tag makes the browser replace/dedupe instead
// of showing it twice.
messaging.onBackgroundMessage((payload) => {
  const data = payload.data || {};
  self.registration.showNotification(data.title || "BarisTime", {
    body: data.body || "",
    icon: "/logo.png",
    tag: data.tag || "baristime-push",
  });
});

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Only intercept SAME-ORIGIN requests (our own app's files/API calls).
  // Cross-origin requests (Google Maps/Places, Firestore, etc.) are left
  // completely untouched - not calling respondWith() lets the browser
  // handle them natively, exactly as if this service worker didn't exist
  // for that request. Re-issuing cross-origin fetches through the SW (the
  // old behavior here) could fail for requests with specific headers/modes
  // that don't survive being re-fetched from the SW's own context - which
  // silently broke the Google Places widget.
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) {
    return;
  }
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
