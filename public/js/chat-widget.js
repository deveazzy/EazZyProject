import {
  api,
  t,
  esc,
  icon,
  renderIcons,
  toast,
  formatDate,
  validateForm,
  state,
} from "./core.js?v=20270102c";
import { pushToggleHtml, bindPushToggle } from "./push-client.js?v=20270102c";
import {
  getVisitorNotifyPrefs,
  notifyIncoming,
  playNotificationSound,
  saveVisitorNotifyPrefs,
} from "./notifications.js?v=20270102c";

const VISITOR_TOKEN_KEY = "eaz-chat-visitor-token";
const VISITOR_PROFILE_KEY = "eaz-chat-visitor-profile";

let active = null;

function makeVisitorToken() {
  try {
    if (window.crypto && window.crypto.getRandomValues) {
      const bytes = new Uint8Array(18);
      window.crypto.getRandomValues(bytes);
      const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
      return `v_${hex}`;
    }
  } catch {}
  return `v_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export function getVisitorToken() {
  try {
    let token = localStorage.getItem(VISITOR_TOKEN_KEY);
    if (!token || !/^[A-Za-z0-9_-]{8,80}$/.test(token)) {
      token = makeVisitorToken();
      localStorage.setItem(VISITOR_TOKEN_KEY, token);
    }
    return token;
  } catch {
    return makeVisitorToken();
  }
}

function getVisitorProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem(VISITOR_PROFILE_KEY) || "{}");
    return {
      name: String(raw?.name || "").trim().slice(0, 160),
      contact: String(raw?.contact || "").trim().slice(0, 255),
    };
  } catch {
    return { name: "", contact: "" };
  }
}

function saveVisitorProfile(profile) {
  try {
    localStorage.setItem(VISITOR_PROFILE_KEY, JSON.stringify({
      name: String(profile?.name || "").trim().slice(0, 160),
      contact: String(profile?.contact || "").trim().slice(0, 255),
    }));
  } catch {}
}

export function detectChatContext() {
  const path = location.pathname.replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(location.search);
  const storeMatch = path.match(/^\/toko\/([^/]+)$/);
  if (storeMatch) {
    let slug = storeMatch[1];
    try { slug = decodeURIComponent(slug); } catch {}
    return { store_slug: slug, order_query: null };
  }
  if (path === "/lacak") {
    const q = String(params.get("q") || "").trim();
    return { store_slug: null, order_query: q || null };
  }
  return { store_slug: null, order_query: null };
}

function contextQuery(ctx) {
  const params = new URLSearchParams();
  if (ctx.store_slug) params.set("store_slug", ctx.store_slug);
  if (ctx.order_query) params.set("order_query", ctx.order_query);
  return params;
}

function formatChatTime(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const locale = state.lang === "en" ? "en-US" : "id-ID";
  try {
    return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(d);
  } catch {
    return formatDate(value, true);
  }
}

function targetTitle(target) {
  if (target?.scope === "store" && target.store?.name) return target.store.name;
  return "EazZy Apps";
}

function targetSubtitle(target) {
  if (target?.scope === "store") return t("Chat Toko");
  return t("Chat Platform");
}

function badgeText(count) {
  const n = Number(count || 0);
  if (n <= 0) return "";
  return n > 99 ? "99+" : String(n);
}

export function cleanupPublicChat() {
  if (!active) return;
  try { active.destroy(); } catch {}
  active = null;
}

export function initPublicChat(route) {
  cleanupPublicChat();
  if (!route || route.name === "app") return null;

  const token = getVisitorToken();
  const root = document.createElement("div");
  root.id = "eaz-chat-root";
  document.body.appendChild(root);

  const ctrl = {
    destroyed: false,
    token,
    context: detectChatContext(),
    target: null,
    conversation: null,
    messages: [],
    totalUnread: 0,
    seenIds: new Set(),
    drawerOpen: false,
    loaded: false,
    loading: false,
    pollTimer: null,
    cleanupFns: [],
    profile: getVisitorProfile(),
    profileOpen: false,
    autoOpen: new URLSearchParams(location.search).get("chat") === "1",
  };

  root.innerHTML = `
    <button type="button" class="chat-fab" id="eaz-chat-fab" aria-label="${esc(t("Buka chat"))}" aria-expanded="false" aria-controls="eaz-chat-drawer">
      ${icon("message-circle", "h-5 w-5")}
      <span class="chat-fab-label">${esc(t("Chat"))}</span>
      <span class="chat-fab-count hidden" id="eaz-chat-count">0</span>
    </button>
    <div class="chat-drawer-backdrop hidden" id="eaz-chat-backdrop"></div>
    <aside class="chat-drawer hidden" id="eaz-chat-drawer" role="dialog" aria-modal="true" aria-labelledby="eaz-chat-title">
      <header class="chat-drawer-head">
        <div class="chat-drawer-title-wrap">
          <div class="chat-avatar" id="eaz-chat-avatar">${icon("messages-square", "h-5 w-5")}</div>
          <div class="min-w-0">
            <h3 id="eaz-chat-title">EazZy Apps</h3>
            <div class="chat-drawer-sub" id="eaz-chat-subtitle">${esc(t("Chat Platform"))}</div>
          </div>
        </div>
        <button type="button" class="icon-btn" id="eaz-chat-close" aria-label="${esc(t("Tutup"))}">${icon("x")}</button>
      </header>
      <div class="chat-context-bar" id="eaz-chat-context"></div>
      <div class="chat-messages" id="eaz-chat-messages" aria-live="polite"></div>
      <div class="chat-drawer-foot">
        <form id="eaz-chat-form" class="chat-form" novalidate>
          <div class="chat-identity hidden" id="eaz-chat-identity">
            <span class="small muted" id="eaz-chat-identity-text"></span>
            <button type="button" class="chat-link-btn" id="eaz-chat-edit-profile">${esc(t("Ubah"))}</button>
          </div>
          <div class="chat-profile-fields" id="eaz-chat-profile-fields">
            <div class="field">
              <label class="label" for="eaz-chat-name">${esc(t("Nama"))} *</label>
              <input class="input" id="eaz-chat-name" name="visitor_name" required minlength="2" maxlength="160" data-label="${esc(t("Nama"))}" placeholder="${esc(t("Nama Anda"))}" autocomplete="name" value="${esc(ctrl.profile.name)}">
            </div>
            <div class="field">
              <label class="label" for="eaz-chat-contact">${esc(t("Kontak (opsional)"))}</label>
              <input class="input" id="eaz-chat-contact" name="visitor_contact" maxlength="255" placeholder="${esc(t("Nomor telepon atau email (opsional)"))}" autocomplete="email" value="${esc(ctrl.profile.contact)}">
            </div>
          </div>
          <div class="field chat-message-field">
            <label class="label" for="eaz-chat-message">${esc(t("Pesan"))} *</label>
            <textarea class="textarea" id="eaz-chat-message" name="message" rows="2" required maxlength="2000" data-label="${esc(t("Pesan"))}" placeholder="${esc(t("Tulis pesan..."))}"></textarea>
            <div class="chat-message-meta"><span class="tiny muted" id="eaz-chat-counter">0/2000</span></div>
          </div>
          <button type="submit" class="btn btn-primary chat-send-btn" id="eaz-chat-send">${icon("send", "h-4 w-4")} <span>${esc(t("Kirim"))}</span></button>
        </form>
        <div class="chat-notify-prefs" id="eaz-chat-notify-prefs">
          <label class="chat-notify-option"><input type="checkbox" class="checkbox" id="eaz-visitor-notify-enabled"> <span>${esc(t("Notifikasi chat"))}</span></label>
          <label class="chat-notify-option"><input type="checkbox" class="checkbox" id="eaz-visitor-sound-enabled"> <span>${esc(t("Suara notifikasi"))}</span></label>
        </div>
        <div class="chat-push-slot" id="eaz-chat-push-slot">${pushToggleHtml({ visitorToken: true, compact: true })}</div>
      </div>
    </aside>`;

  const fab = root.querySelector("#eaz-chat-fab");
  const countEl = root.querySelector("#eaz-chat-count");
  const backdrop = root.querySelector("#eaz-chat-backdrop");
  const drawer = root.querySelector("#eaz-chat-drawer");
  const messagesEl = root.querySelector("#eaz-chat-messages");
  const form = root.querySelector("#eaz-chat-form");
  const nameInput = root.querySelector("#eaz-chat-name");
  const contactInput = root.querySelector("#eaz-chat-contact");
  const messageInput = root.querySelector("#eaz-chat-message");
  const sendBtn = root.querySelector("#eaz-chat-send");
  const counterEl = root.querySelector("#eaz-chat-counter");
  const identityEl = root.querySelector("#eaz-chat-identity");
  const identityText = root.querySelector("#eaz-chat-identity-text");
  const profileFields = root.querySelector("#eaz-chat-profile-fields");

  // Hindari tumpang tindih dengan FAB keranjang di halaman toko.
  if (document.querySelector("#cart-fab")) root.classList.add("has-cart-fab");
  renderIcons(root);

  const pushCleanup = bindPushToggle(root.querySelector("#eaz-chat-push-slot"), { visitorToken: ctrl.token });
  if (typeof pushCleanup === "function") ctrl.cleanupFns.push(pushCleanup);

  const visitorNotifyInput = root.querySelector("#eaz-visitor-notify-enabled");
  const visitorSoundInput = root.querySelector("#eaz-visitor-sound-enabled");
  const syncVisitorNotifyUi = () => {
    const prefs = getVisitorNotifyPrefs();
    if (visitorNotifyInput) visitorNotifyInput.checked = prefs.enabled;
    if (visitorSoundInput) visitorSoundInput.checked = prefs.sound_enabled;
  };
  syncVisitorNotifyUi();
  visitorNotifyInput?.addEventListener("change", () => {
    saveVisitorNotifyPrefs({ enabled: visitorNotifyInput.checked });
    syncVisitorNotifyUi();
    toast(t("Pengaturan notifikasi chat disimpan"), "success", 2000);
  });
  visitorSoundInput?.addEventListener("change", () => {
    const prefs = saveVisitorNotifyPrefs({ sound_enabled: visitorSoundInput.checked });
    syncVisitorNotifyUi();
    if (prefs.sound_enabled) playNotificationSound("chat");
    toast(t("Pengaturan notifikasi chat disimpan"), "success", 2000);
  });

  const hasConversation = () => Boolean(ctrl.conversation);

  const syncIdentity = () => {
    if (ctrl.profile.name) {
      identityText.textContent = t("Mengirim sebagai {name}", { name: ctrl.profile.name });
      identityEl.classList.remove("hidden");
      if (!ctrl.profileOpen) profileFields.classList.add("hidden");
      else profileFields.classList.remove("hidden");
    } else {
      ctrl.profileOpen = true;
      identityEl.classList.add("hidden");
      profileFields.classList.remove("hidden");
    }
  };

  const setBadge = (count) => {
    const text = badgeText(count);
    countEl.textContent = text || "0";
    countEl.classList.toggle("hidden", !text);
  };

  const renderHeader = () => {
    const target = ctrl.target || { scope: "platform", store: null, order_number: null };
    root.querySelector("#eaz-chat-title").textContent = targetTitle(target);
    root.querySelector("#eaz-chat-subtitle").textContent = targetSubtitle(target);
    const contextEl = root.querySelector("#eaz-chat-context");
    const chips = [];
    if (target.scope === "store" && target.store) {
      chips.push(`<span class="chat-context-chip">${icon("store", "h-3.5 w-3.5")} <span>${esc(t("Chat dengan Toko"))}</span></span>`);
    } else {
      chips.push(`<span class="chat-context-chip">${icon("life-buoy", "h-3.5 w-3.5")} <span>${esc(t("Chat dengan Platform"))}</span></span>`);
    }
    if (target.order_number) {
      chips.push(`<span class="chat-context-chip">${icon("package-search", "h-3.5 w-3.5")} <span>${esc(t("Pesanan"))}: <strong>${esc(target.order_number)}</strong></span></span>`);
    }
    contextEl.innerHTML = chips.join("");
    const avatar = root.querySelector("#eaz-chat-avatar");
    if (target.scope === "store" && target.store?.logo_url) {
      avatar.innerHTML = `<img src="${esc(target.store.logo_url)}" alt="">`;
    } else {
      avatar.innerHTML = icon(target.scope === "store" ? "store" : "messages-square", "h-5 w-5");
      renderIcons(avatar);
    }
  };

  const renderMessages = ({ scroll = false } = {}) => {
    if (!ctrl.loaded) {
      messagesEl.innerHTML = `<div class="chat-empty"><div class="spinner"></div><span class="small muted">${esc(t("Memuat percakapan..."))}</span></div>`;
      return;
    }
    if (!ctrl.messages.length) {
      messagesEl.innerHTML = `<div class="chat-empty">
        ${icon("message-square-dots", "h-10 w-10")}
        <div class="strong">${esc(t("Belum ada pesan"))}</div>
        <p class="small muted" style="margin:0">${esc(t("Mulai percakapan dengan mengirim pesan. Tim kami akan membalas secepatnya."))}</p>
      </div>`;
      return;
    }
    const html = ctrl.messages.map((m) => {
      const mine = m.sender_type === "visitor";
      if (m.sender_type === "system") {
        return `<div class="chat-msg-system">${esc(m.body)}</div>`;
      }
      const name = m.sender_name || (mine ? (ctrl.profile.name || t("Anda")) : targetTitle(ctrl.target));
      return `<div class="chat-msg ${mine ? "is-visitor" : "is-staff"}">
        <div class="chat-bubble">
          <div class="chat-msg-meta"><span class="chat-msg-name">${esc(mine ? t("Anda") : name)}</span><span>${esc(formatChatTime(m.created_at))}</span></div>
          <div class="chat-msg-body">${esc(m.body)}</div>
        </div>
      </div>`;
    }).join("");
    messagesEl.innerHTML = html;
    if (scroll) {
      requestAnimationFrame(() => { messagesEl.scrollTop = messagesEl.scrollHeight; });
    }
  };

  const updateUi = ({ scroll = false } = {}) => {
    setBadge(ctrl.totalUnread);
    renderHeader();
    if (ctrl.drawerOpen) renderMessages({ scroll });
  };

  const markVisitorRead = async () => {
    if (!ctrl.conversation?.id) return;
    const unreadBefore = Number(ctrl.conversation?.unread_count || 0);
    try {
      await api("/public/chat/read", {
        method: "POST",
        body: { visitor_token: ctrl.token, conversation_id: ctrl.conversation.id },
      });
      if (ctrl.destroyed) return;
      if (ctrl.conversation) ctrl.conversation.unread_count = 0;
      ctrl.totalUnread = Math.max(0, Number(ctrl.totalUnread || 0) - unreadBefore);
      setBadge(ctrl.totalUnread);
    } catch {}
  };

  const refresh = async ({ notify = true, force = false } = {}) => {
    if (ctrl.destroyed) return;
    if (ctrl.loading && !force) return;
    ctrl.loading = true;
    try {
      const params = contextQuery(ctrl.context);
      params.set("visitor_token", ctrl.token);
      const data = await api(`/public/chat/context?${params.toString()}`);
      if (ctrl.destroyed) return;
      const firstLoad = !ctrl.loaded;
      const prevConversationId = ctrl.conversation?.id || null;
      ctrl.target = data.target || { scope: "platform", store: null, order_number: null };
      ctrl.conversation = data.conversation || null;
      ctrl.messages = Array.isArray(data.messages) ? data.messages : [];
      ctrl.totalUnread = Number(data.total_unread || 0);
      const newMessages = [];
      for (const m of ctrl.messages) {
        if (!ctrl.seenIds.has(m.id)) {
          if (!firstLoad) newMessages.push(m);
          ctrl.seenIds.add(m.id);
        }
      }
      ctrl.loaded = true;
      if (notify && newMessages.length) {
        const incoming = newMessages.filter((m) => m.sender_type === "staff" || m.sender_type === "system");
        if (incoming.length) {
          const latest = incoming[incoming.length - 1];
          const title = latest.sender_type === "system"
            ? t("Notifikasi baru")
            : t("Pesan dari {name}", { name: latest.sender_name || targetTitle(ctrl.target) });
          const bodyText = incoming.length > 1 ? `${latest.body} (+${incoming.length - 1})` : latest.body;
          notifyIncoming({
            kind: "chat",
            audience: "visitor",
            title,
            body: bodyText,
            timeout: 6500,
            dedupeKey: `visitor-chat:${latest.id}`,
          });
        }
      }
      if (ctrl.drawerOpen) {
        const changed = firstLoad || prevConversationId !== (ctrl.conversation?.id || null);
        renderMessages({ scroll: changed || newMessages.length > 0 });
      }
      renderHeader();
      setBadge(ctrl.totalUnread);
      if (ctrl.drawerOpen && ctrl.conversation && Number(ctrl.conversation.unread_count || 0) > 0) {
        await markVisitorRead();
      }
      if (firstLoad && ctrl.autoOpen) {
        ctrl.autoOpen = false;
        openDrawer();
      }
    } catch (err) {
      if (ctrl.destroyed) return;
      if (!ctrl.loaded) {
        ctrl.loaded = true;
        ctrl.target = ctrl.target || { scope: "platform", store: null, order_number: null };
        renderHeader();
        if (ctrl.drawerOpen) {
          messagesEl.innerHTML = `<div class="chat-empty">${icon("alert-triangle", "h-10 w-10")}<div class="strong">${esc(t("Gagal memuat chat"))}</div><span class="small muted">${esc(err?.message || "")}</span><button type="button" class="btn btn-secondary btn-sm" id="eaz-chat-retry">${esc(t("Coba Lagi"))}</button></div>`;
          renderIcons(messagesEl);
          messagesEl.querySelector("#eaz-chat-retry")?.addEventListener("click", () => { ctrl.loaded = false; ctrl.messages = []; renderMessages(); refresh({ notify: false, force: true }); });
        }
      }
    } finally {
      ctrl.loading = false;
    }
  };

  function openDrawer() {
    if (ctrl.drawerOpen) return;
    ctrl.drawerOpen = true;
    drawer.classList.remove("hidden");
    backdrop.classList.remove("hidden");
    fab.setAttribute("aria-expanded", "true");
    syncIdentity();
    renderHeader();
    renderMessages({ scroll: true });
    if (ctrl.loaded && !ctrl.messages.length) {
      setTimeout(() => messageInput?.focus({ preventScroll: true }), 80);
    }
    if (ctrl.conversation && Number(ctrl.conversation.unread_count || 0) > 0) {
      markVisitorRead();
    }
  }

  function closeDrawer() {
    if (!ctrl.drawerOpen) return;
    ctrl.drawerOpen = false;
    drawer.classList.add("hidden");
    backdrop.classList.add("hidden");
    fab.setAttribute("aria-expanded", "false");
    fab.focus({ preventScroll: true });
  }

  fab.addEventListener("click", openDrawer);
  root.querySelector("#eaz-chat-close").addEventListener("click", closeDrawer);
  backdrop.addEventListener("click", closeDrawer);
  const onKeydown = (e) => {
    if (e.key === "Escape" && ctrl.drawerOpen) closeDrawer();
  };
  document.addEventListener("keydown", onKeydown);
  ctrl.cleanupFns.push(() => document.removeEventListener("keydown", onKeydown));

  root.querySelector("#eaz-chat-edit-profile").addEventListener("click", () => {
    ctrl.profileOpen = true;
    profileFields.classList.remove("hidden");
    identityEl.classList.add("hidden");
    nameInput?.focus({ preventScroll: true });
  });

  messageInput.addEventListener("input", () => {
    if (counterEl) counterEl.textContent = `${messageInput.value.length}/2000`;
  });
  messageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (nameInput && profileFields.classList.contains("hidden") && !ctrl.profile.name) {
      profileFields.classList.remove("hidden");
    }
    if (!validateForm(form)) return;
    const message = String(messageInput.value || "").trim();
    if (!message) {
      toast(t("Pesan wajib diisi"), "error");
      return;
    }
    if (message.length > 2000) {
      toast(t("Pesan maksimal 2000 karakter"), "error");
      return;
    }
    const nameValue = profileFields.classList.contains("hidden")
      ? ctrl.profile.name
      : String(nameInput.value || "").trim();
    const contactValue = profileFields.classList.contains("hidden")
      ? ctrl.profile.contact
      : String(contactInput.value || "").trim();
    if (!nameValue) {
      profileFields.classList.remove("hidden");
      toast(t("Nama wajib diisi"), "error");
      nameInput?.focus();
      return;
    }
    const btnLabel = sendBtn.querySelector("span");
    sendBtn.disabled = true;
    if (btnLabel) btnLabel.textContent = t("Mengirim...");
    try {
      const payload = {
        visitor_token: ctrl.token,
        store_slug: ctrl.context.store_slug || null,
        order_query: ctrl.context.order_query || null,
        visitor_name: nameValue,
        visitor_contact: contactValue || null,
        message,
      };
      const res = await api("/public/chat/messages", { method: "POST", body: payload });
      if (ctrl.destroyed) return;
      ctrl.profile = { name: nameValue, contact: contactValue };
      saveVisitorProfile(ctrl.profile);
      ctrl.profileOpen = false;
      messageInput.value = "";
      if (counterEl) counterEl.textContent = "0/2000";
      syncIdentity();
      if (res.target) ctrl.target = res.target;
      if (res.conversation) ctrl.conversation = res.conversation;
      if (res.message) {
        ctrl.messages.push(res.message);
        ctrl.seenIds.add(res.message.id);
      }
      renderHeader();
      renderMessages({ scroll: true });
      toast(t("Pesan terkirim"), "success", 1800);
      refresh({ notify: false, force: true });
    } catch (err) {
      if (ctrl.destroyed) return;
      toast(err?.message || t("Gagal mengirim pesan"), "error");
    } finally {
      if (!ctrl.destroyed) {
        sendBtn.disabled = false;
        if (btnLabel) btnLabel.textContent = t("Kirim");
      }
    }
  });

  const onContextChange = () => {
    if (ctrl.destroyed) return;
    ctrl.context = detectChatContext();
    ctrl.loaded = false;
    if (ctrl.drawerOpen) renderMessages();
    refresh({ notify: true, force: true });
  };
  window.addEventListener("eaz:contextchange", onContextChange);
  ctrl.cleanupFns.push(() => window.removeEventListener("eaz:contextchange", onContextChange));

  const onPush = () => { if (!ctrl.destroyed) refresh({ notify: false, force: true }); };
  window.addEventListener("eaz:push", onPush);
  ctrl.cleanupFns.push(() => window.removeEventListener("eaz:push", onPush));

  const onVisibility = () => {
    if (!ctrl.destroyed && document.visibilityState === "visible") refresh({ notify: true, force: true });
  };
  document.addEventListener("visibilitychange", onVisibility);
  ctrl.cleanupFns.push(() => document.removeEventListener("visibilitychange", onVisibility));

  ctrl.sync = () => { ctrl.context = detectChatContext(); refresh({ notify: false, force: true }); };

  renderHeader();
  renderMessages();
  refresh({ notify: false, force: true });

  ctrl.pollTimer = setInterval(() => {
    if (ctrl.destroyed) return;
    if (document.visibilityState === "hidden") return;
    refresh({ notify: true });
  }, 6000);
  ctrl.cleanupFns.push(() => clearInterval(ctrl.pollTimer));

  ctrl.destroy = () => {
    if (ctrl.destroyed) return;
    ctrl.destroyed = true;
    clearInterval(ctrl.pollTimer);
    for (const fn of ctrl.cleanupFns) {
      try { fn(); } catch {}
    }
    root.remove();
  };

  active = ctrl;
  return ctrl;
}
