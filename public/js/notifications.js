/* EazZy Apps notification preferences, in-app alerts, and notification sound */
import { api, toast, state } from "./core.js?v=20270102c";

export const DEFAULT_USER_NOTIFY_SETTINGS = Object.freeze({
  chat_enabled: true,
  order_enabled: true,
  sound_enabled: true,
});

const VISITOR_PREF_KEY = "eaz-chat-notify-prefs";

let settingsPromise = null;
let settingsUserId = null;
let audioCtx = null;
let unlockInstalled = false;
const recentKeys = new Map();

export function normalizeUserNotifySettings(raw) {
  const data = raw && typeof raw === "object" ? raw : {};
  return {
    chat_enabled: typeof data.chat_enabled === "boolean" ? data.chat_enabled : true,
    order_enabled: typeof data.order_enabled === "boolean" ? data.order_enabled : true,
    sound_enabled: typeof data.sound_enabled === "boolean" ? data.sound_enabled : true,
  };
}

export function currentUserNotifySettings() {
  if (state.notificationSettings) return normalizeUserNotifySettings(state.notificationSettings);
  if (state.user?.notification_settings) return normalizeUserNotifySettings(state.user.notification_settings);
  return { ...DEFAULT_USER_NOTIFY_SETTINGS };
}

export async function loadNotificationSettings(force = false) {
  const userId = state.user?.id || null;
  if (!userId) return { ...DEFAULT_USER_NOTIFY_SETTINGS };
  if (!force && state.notificationSettings && settingsUserId === userId) {
    return normalizeUserNotifySettings(state.notificationSettings);
  }
  if (!force && settingsPromise && settingsUserId === userId) return settingsPromise;
  settingsUserId = userId;
  settingsPromise = api("/notifications/settings")
    .then((data) => {
      const settings = normalizeUserNotifySettings(data?.settings);
      state.notificationSettings = settings;
      state.notificationCapabilities = data?.capabilities || { chat: true, orders: true };
      if (state.user) state.user.notification_settings = settings;
      return settings;
    })
    .catch(() => {
      const fallback = normalizeUserNotifySettings(
        state.user?.notification_settings || state.notificationSettings
      );
      state.notificationSettings = fallback;
      return fallback;
    })
    .finally(() => { settingsPromise = null; });
  return settingsPromise;
}

export async function saveNotificationSettings(patch) {
  const data = await api("/notifications/settings", { method: "PUT", body: patch });
  const settings = normalizeUserNotifySettings(data?.settings);
  state.notificationSettings = settings;
  if (data?.capabilities) state.notificationCapabilities = data.capabilities;
  if (state.user) state.user.notification_settings = settings;
  settingsUserId = state.user?.id || settingsUserId;
  return settings;
}

export function resetNotificationSettingsCache() {
  state.notificationSettings = null;
  state.notificationCapabilities = null;
  settingsPromise = null;
  settingsUserId = null;
  recentKeys.clear();
}

/* ---------- Visitor (local, anonymous) preferences ---------- */

function normalizeVisitorPrefs(raw) {
  const data = raw && typeof raw === "object" ? raw : {};
  return {
    enabled: data.enabled !== false,
    sound_enabled: data.sound_enabled !== false,
  };
}

export function getVisitorNotifyPrefs() {
  try {
    return normalizeVisitorPrefs(JSON.parse(localStorage.getItem(VISITOR_PREF_KEY) || "{}"));
  } catch {
    return normalizeVisitorPrefs(null);
  }
}

export function saveVisitorNotifyPrefs(patch = {}) {
  const current = getVisitorNotifyPrefs();
  const next = normalizeVisitorPrefs({
    ...current,
    ...(typeof patch.enabled === "boolean" ? { enabled: patch.enabled } : {}),
    ...(typeof patch.sound_enabled === "boolean" ? { sound_enabled: patch.sound_enabled } : {}),
  });
  try { localStorage.setItem(VISITOR_PREF_KEY, JSON.stringify(next)); } catch {}
  return next;
}

export function isNotifyEnabled(kind = "chat", audience = "user") {
  if (audience === "visitor") return getVisitorNotifyPrefs().enabled;
  const settings = currentUserNotifySettings();
  if (kind === "order") return settings.order_enabled;
  return settings.chat_enabled;
}

export function isSoundEnabledFor(audience = "user") {
  if (audience === "visitor") return getVisitorNotifyPrefs().sound_enabled;
  return currentUserNotifySettings().sound_enabled;
}

/* ---------- Sound synthesis (Web Audio, no external asset) ---------- */

function getAudioContext() {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try { audioCtx = new Ctx(); } catch { audioCtx = null; }
  }
  return audioCtx;
}

function unlockAudio() {
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    try { ctx.resume().catch(() => {}); } catch {}
  }
}

export function installSoundUnlock() {
  if (unlockInstalled || typeof document === "undefined") return;
  unlockInstalled = true;
  const handler = () => unlockAudio();
  for (const evt of ["pointerdown", "click", "keydown", "touchstart"]) {
    document.addEventListener(evt, handler, { capture: true, passive: true });
  }
}

export function playNotificationSound(kind = "chat") {
  let supported = false;
  try {
    const ctx = getAudioContext();
    if (ctx) {
      supported = true;
      if (ctx.state === "suspended") {
        try { ctx.resume().catch(() => {}); } catch {}
      }
      const master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
      const notes = kind === "order" ? [659.25, 830.61, 1046.5] : [880, 1174.66];
      const step = kind === "order" ? 0.11 : 0.13;
      const start = ctx.currentTime + 0.01;
      notes.forEach((freq, index) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === "order" ? "triangle" : "sine";
        const at = start + index * step;
        osc.frequency.setValueAtTime(freq, at);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.22, at + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + step + 0.18);
        osc.connect(gain);
        gain.connect(master);
        osc.start(at);
        osc.stop(at + step + 0.22);
      });
      setTimeout(() => {
        try { master.disconnect(); } catch {}
      }, 1200);
    }
  } catch {
    supported = false;
  }
  try {
    window.dispatchEvent(new CustomEvent("eaz:sound", { detail: { kind, supported } }));
  } catch {}
  return supported;
}

export function playTestSound(kind = "chat") {
  return playNotificationSound(kind);
}

function isDuplicate(key) {
  if (!key) return false;
  const now = Date.now();
  const prev = recentKeys.get(key);
  if (prev && now - prev < 8000) return true;
  recentKeys.set(key, now);
  if (recentKeys.size > 200) {
    for (const [k, ts] of recentKeys) {
      if (now - ts > 30000) recentKeys.delete(k);
    }
  }
  return false;
}

export function notifyIncoming({
  kind = "chat",
  audience = "user",
  title = "",
  body = "",
  timeout = 6000,
  dedupeKey = null,
  toastType = "info",
} = {}) {
  if (!isNotifyEnabled(kind, audience)) return false;
  if (dedupeKey && isDuplicate(dedupeKey)) return false;
  const text = title && body ? `${title} — ${body}` : (title || body);
  if (text) toast(text, toastType, timeout);
  if (isSoundEnabledFor(audience)) playNotificationSound(kind);
  return true;
}

