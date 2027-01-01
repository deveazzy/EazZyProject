/* EazZy Apps — Firebase Cloud Messaging service worker (background push) */
/* Konfigurasi diambil dari /api/push/config; saat FCM belum diaktifkan SW hanya idle. */
importScripts("/assets/vendor/firebase/firebase-app-compat.js");
importScripts("/assets/vendor/firebase/firebase-messaging-compat.js");

let fcmReady = null;
let bgHandlerBound = false;

async function ensureMessaging() {
  if (fcmReady) return fcmReady;
  fcmReady = (async () => {
    try {
      const res = await fetch("/api/push/config", { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || !data.enabled || !data.config) return null;
      if (!self.firebase || !self.firebase.messaging) return null;
      if (!self.firebase.apps || !self.firebase.apps.length) {
        self.firebase.initializeApp(data.config);
      }
      const messaging = self.firebase.messaging();
      if (!bgHandlerBound) {
        bgHandlerBound = true;
        messaging.onBackgroundMessage((payload) => {
          const notification = payload.notification || {};
          const dataPayload = payload.data || {};
          const link = dataPayload.link || notification.click_action || "/";
          const options = {
            body: notification.body || "",
            icon: "/assets/images/logo-512.png?v=20270102c",
            badge: "/assets/images/favicon-32x32.png?v=20270102c",
            data: { ...dataPayload, link },
            vibrate: [100, 50, 100],
            silent: dataPayload.sound === "0",
          };
          if (dataPayload.conversation_id) options.tag = `chat-${dataPayload.conversation_id}`;
          if (dataPayload.order_number) options.tag = `order-${dataPayload.order_number}`;
          return self.registration.showNotification(notification.title || "EazZy Apps", options);
        });
      }
      return messaging;
    } catch (err) {
      fcmReady = null;
      return null;
    }
  })();
  return fcmReady;
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim().then(() => ensureMessaging()));
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "eaz-fcm-init") {
    fcmReady = null;
    event.waitUntil ? event.waitUntil(ensureMessaging()) : ensureMessaging();
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawLink = (event.notification.data && event.notification.data.link) || "/";
  event.waitUntil((async () => {
    let url;
    try { url = new URL(rawLink, self.location.origin).href; } catch { url = self.location.origin + "/"; }
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (client.url === url && "focus" in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(url);
    return null;
  })());
});

ensureMessaging();
