import { api, t, toast, state } from "./core.js?v=20270102c";
import { loadNotificationSettings, notifyIncoming } from "./notifications.js?v=20270102c";

let configCache = null;
let configPromise = null;
let firebasePromise = null;
let cachedMessaging = null;
let onMessageBound = false;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-eaz-script="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === "1") return resolve();
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Gagal memuat modul notifikasi")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.eazScript = src;
    script.addEventListener("load", () => { script.dataset.loaded = "1"; resolve(); }, { once: true });
    script.addEventListener("error", () => reject(new Error("Gagal memuat modul notifikasi")), { once: true });
    document.head.appendChild(script);
  });
}

export async function getPushConfig(force = false) {
  if (!force && configCache) return configCache;
  if (!force && configPromise) return configPromise;
  configPromise = api("/push/config")
    .then((data) => {
      configCache = {
        enabled: Boolean(data?.enabled && data?.config),
        server_enabled: Boolean(data?.server_enabled),
        config: data?.config || null,
      };
      return configCache;
    })
    .catch(() => {
      configCache = { enabled: false, server_enabled: false, config: null };
      return configCache;
    })
    .finally(() => { configPromise = null; });
  return configPromise;
}

function pushStorageKey(visitorToken) {
  return visitorToken ? `eaz-push-visitor-${visitorToken}` : "eaz-push-user";
}

export function isPushSupported() {
  return typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator;
}

export async function getPushUiState({ visitorToken = null } = {}) {
  const info = await getPushConfig();
  const permission = isPushSupported() ? Notification.permission : "unsupported";
  const stored = Boolean(localStorage.getItem(pushStorageKey(visitorToken)));
  return {
    supported: isPushSupported(),
    configured: info.enabled,
    serverEnabled: info.server_enabled,
    permission,
    active: info.enabled && permission === "granted" && stored,
  };
}

async function ensureFirebase(webConfig) {
  if (firebasePromise) return firebasePromise;
  firebasePromise = (async () => {
    await loadScript("/assets/vendor/firebase/firebase-app-compat.js");
    await loadScript("/assets/vendor/firebase/firebase-messaging-compat.js");
    if (!window.firebase || typeof window.firebase.messaging !== "function") {
      throw new Error("Modul Firebase tidak tersedia");
    }
    if (!window.firebase.apps || !window.firebase.apps.length) {
      window.firebase.initializeApp(webConfig);
    }
    return window.firebase.messaging();
  })().catch((err) => {
    firebasePromise = null;
    throw err;
  });
  return firebasePromise;
}

async function ensureServiceWorker() {
  if (!("serviceWorker" in navigator)) throw new Error("Browser tidak mendukung service worker");
  const reg = await navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: "/" });
  try { await navigator.serviceWorker.ready; } catch {}
  return reg;
}

function pushNotificationKind(data) {
  const type = String(data?.type || "");
  if (type === "new_order" || type === "order_event" || type === "payment_proof") return "order";
  return "chat";
}

async function dispatchForeground(payload) {
  const notification = payload?.notification || {};
  const data = payload?.data || {};
  const audience = data.audience === "visitor" ? "visitor" : "user";
  const kind = pushNotificationKind(data);
  if (audience === "user" && state.user) {
    try { await loadNotificationSettings(); } catch {}
  }
  const fallbackTitle = kind === "order" ? t("Pesanan baru") : t("Notifikasi baru");
  const title = t(notification.title || fallbackTitle);
  const body = notification.body || "";
  const dedupeKey = kind === "order" && data.order_number
    ? `order:${data.order_number}`
    : (data.conversation_id ? `push-chat:${data.conversation_id}:${body}` : null);
  const handled = notifyIncoming({
    kind,
    audience,
    title,
    body,
    timeout: 6500,
    dedupeKey,
  });
  window.dispatchEvent(new CustomEvent("eaz:push", { detail: { notification, data, handled } }));
}

async function bindForeground(messaging) {
  if (onMessageBound) return;
  onMessageBound = true;
  try {
    messaging.onMessage((payload) => dispatchForeground(payload));
  } catch {}
  try {
    if (typeof messaging.onTokenRefresh === "function") {
      messaging.onTokenRefresh(async () => {
        try {
          const info = await getPushConfig();
          if (!info.enabled || !info.config) return;
          const token = await messaging.getToken({ vapidKey: info.config.vapidKey });
          if (!token) return;
          const visitorToken = localStorage.getItem("eaz-chat-visitor-token");
          const activeVisitor = visitorToken ? Boolean(localStorage.getItem(pushStorageKey(visitorToken))) : false;
          const activeUser = Boolean(localStorage.getItem(pushStorageKey(null)));
          if (activeVisitor && visitorToken) {
            await api("/public/push/register", { method: "POST", body: { token, visitor_token: visitorToken, platform: "web" } });
            localStorage.setItem(pushStorageKey(visitorToken), token);
          }
          if (activeUser) {
            await api("/push/register", { method: "POST", body: { token, platform: "web" } });
            localStorage.setItem(pushStorageKey(null), token);
          }
        } catch {}
      });
    }
  } catch {}
}

export async function enablePush({ visitorToken = null } = {}) {
  const info = await getPushConfig(true);
  if (!info.enabled || !info.config) throw new Error(t("Notifikasi belum dikonfigurasi"));
  if (!isPushSupported()) throw new Error(t("Browser tidak mendukung notifikasi"));
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error(t("Izin notifikasi ditolak"));
  const reg = await ensureServiceWorker();
  const messaging = await ensureFirebase(info.config);
  cachedMessaging = messaging;
  const token = await messaging.getToken({ vapidKey: info.config.vapidKey, serviceWorkerRegistration: reg });
  if (!token) throw new Error(t("Token notifikasi tidak tersedia"));
  if (visitorToken) {
    await api("/public/push/register", { method: "POST", body: { token, visitor_token: visitorToken, platform: "web" } });
  } else {
    await api("/push/register", { method: "POST", body: { token, platform: "web" } });
  }
  localStorage.setItem(pushStorageKey(visitorToken), token);
  if (visitorToken) localStorage.setItem("eaz-chat-visitor-token", visitorToken);
  await bindForeground(messaging);
  try { reg.active?.postMessage({ type: "eaz-fcm-init" }); } catch {}
  return token;
}

export async function disablePush({ visitorToken = null } = {}) {
  let token = localStorage.getItem(pushStorageKey(visitorToken));
  if (!token) {
    const info = await getPushConfig();
    if (info.enabled && info.config && isPushSupported() && Notification.permission === "granted") {
      try {
        const messaging = await ensureFirebase(info.config);
        token = await messaging.getToken({ vapidKey: info.config.vapidKey });
      } catch {}
    }
  }
  if (token) {
    if (visitorToken) {
      await api("/public/push/unregister", { method: "POST", body: { token, visitor_token: visitorToken } });
    } else {
      await api("/push/unregister", { method: "POST", body: { token } });
    }
    if (cachedMessaging && typeof cachedMessaging.deleteToken === "function") {
      try { await cachedMessaging.deleteToken(); } catch {}
    }
  }
  localStorage.removeItem(pushStorageKey(visitorToken));
  return true;
}

export function pushToggleHtml({ visitorToken = null, compact = false } = {}) {
  return `<div class="push-toggle ${compact ? "push-toggle--compact" : ""}" data-push-toggle data-visitor-token="${visitorToken ? "1" : "0"}">
    <div class="push-toggle-info">
      <strong>${t("Notifikasi Push")}</strong>
      <span class="small muted" data-push-status>${t("Memeriksa status notifikasi...")}</span>
    </div>
    <button type="button" class="btn btn-secondary btn-sm" data-push-action disabled>${t("Memuat...")}</button>
  </div>`;
}

export function bindPushToggle(scope, { visitorToken = null } = {}) {
  const wrap = scope.querySelector("[data-push-toggle]");
  if (!wrap) return;
  const status = wrap.querySelector("[data-push-status]");
  const btn = wrap.querySelector("[data-push-action]");
  let busy = false;
  const render = async () => {
    const st = await getPushUiState({ visitorToken });
    if (!wrap.isConnected) return;
    if (!st.configured) {
      status.textContent = t("Notifikasi belum dikonfigurasi pada server.");
      btn.textContent = t("Aktifkan Notifikasi");
      btn.disabled = true;
      btn.dataset.active = "0";
      return;
    }
    if (!st.supported) {
      status.textContent = t("Browser ini tidak mendukung notifikasi push.");
      btn.textContent = t("Tidak Didukung");
      btn.disabled = true;
      return;
    }
    if (st.active) {
      status.textContent = t("Notifikasi aktif di perangkat ini.");
      btn.textContent = t("Nonaktifkan Notifikasi");
      btn.disabled = false;
      btn.dataset.active = "1";
    } else {
      status.textContent = st.permission === "denied"
        ? t("Izin notifikasi diblokir. Aktifkan dari pengaturan browser.")
        : t("Aktifkan untuk menerima pesan baru saat aplikasi tertutup.");
      btn.textContent = t("Aktifkan Notifikasi");
      btn.disabled = st.permission === "denied";
      btn.dataset.active = "0";
    }
  };
  btn.addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    const wasActive = btn.dataset.active === "1";
    const old = btn.textContent;
    btn.disabled = true;
    btn.textContent = t("Memproses...");
    try {
      if (wasActive) {
        await disablePush({ visitorToken });
        toast(t("Notifikasi dinonaktifkan"), "success");
      } else {
        await enablePush({ visitorToken });
        toast(t("Notifikasi diaktifkan"), "success");
      }
    } catch (err) {
      toast(err?.message || t("Gagal mengatur notifikasi"), "error");
    } finally {
      busy = false;
      btn.textContent = old;
      btn.disabled = false;
      await render();
    }
  });
  render();
  const onPush = () => render();
  window.addEventListener("eaz:push", onPush);
  return () => window.removeEventListener("eaz:push", onPush);
}
