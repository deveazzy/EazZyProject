import {
  api,
  initTheme,
  initGlobalEvents,
  state,
  navigate,
  runCleanup,
  renderIcons,
  closeModal,
  scrollToHash,
  t,
  toast,
  isAdminRole,
  resetSeoMeta,
  ensureVendor,
  initServerStatusMonitor,
} from "./core.js?v=20270102c";
import { installSoundUnlock } from "./notifications.js?v=20270102c";

let publicModulePromise = null;
let dashboardModulePromise = null;
let chatModulePromise = null;
let chatModule = null;
function loadPublicModule() {
  return publicModulePromise || (publicModulePromise = import("./pages-public.js?v=20270102c"));
}
function loadDashboardModule() {
  return dashboardModulePromise || (dashboardModulePromise = import("./pages-dashboard.js?v=20270102c"));
}
function ensureChatModule() {
  return chatModulePromise || (chatModulePromise = import("./chat-widget.js?v=20270102c").then((mod) => {
    chatModule = mod;
    return mod;
  }));
}

initTheme();
initGlobalEvents();
installSoundUnlock();
document.documentElement.lang = state.lang;

const root = document.getElementById("app");
let renderSeq = 0;
let renderedKey = null;

function parseRoute() {
  const path = location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/") return { name: "landing" };
  if (path === "/donasi") return { name: "donation" };
  if (path === "/masuk") return { name: "login" };
  if (path === "/daftar") return { name: "register" };
  if (path === "/reset-password") return { name: "reset-password" };
  if (path === "/lacak") return { name: "track" };
  const storeMatch = path.match(/^\/toko\/([^/]+)$/);
  if (storeMatch) return { name: "store", params: { slug: decodeURIComponent(storeMatch[1]) } };
  if (path === "/app") return { name: "app", view: null };
  if (path.startsWith("/app/")) {
    const rest = path.slice(5).split("/").filter(Boolean);
    let view = rest[0] || null;
    if (view === "admin") {
      if (rest[1] === "toko") view = "admin-toko";
      else if (rest[1] === "pesanan") view = "admin-pesanan";
      else if (rest[1] === "owner" || rest[1] === "pengguna") view = "admin-pengguna";
      else if (rest[1] === "log") view = "admin-log";
      else view = "admin";
    }
    return { name: "app", view };
  }
  return { name: "notfound" };
}

async function render() {
  const seq = ++renderSeq;
  closeModal();
  runCleanup();
  if (chatModule) chatModule.cleanupPublicChat();
  const route = parseRoute();
  state.route = route;

  if (state.user && (route.name === "login" || route.name === "register")) {
    navigate(isAdminRole(state.user.role) ? "/app/admin" : "/app/ringkasan", { replace: true });
    return;
  }

  if (route.name === "app" && !state.user) {
    navigate(`/masuk?next=${encodeURIComponent(location.pathname + location.search)}`, { replace: true });
    return;
  }

  renderedKey = location.pathname + location.search;
  resetSeoMeta();
  root.innerHTML = `<div class="page-loader"><div class="spinner"></div></div>`;
  try {
    if (route.name === "app") {
      const [mod] = await Promise.all([
        loadDashboardModule(),
        ensureVendor("luxon").catch(() => null),
      ]);
      await mod.renderApp(root, route);
    } else {
      const mod = await loadPublicModule();
      if (route.name === "landing") await mod.renderLanding(root, route);
      else if (route.name === "donation") await mod.renderDonation(root);
      else if (route.name === "login") await mod.renderLogin(root, route);
      else if (route.name === "register") await mod.renderRegister(root, route);
      else if (route.name === "reset-password") await mod.renderResetPassword(root, route);
      else if (route.name === "store") await mod.renderStorefront(root, route);
      else if (route.name === "track") await mod.renderTrack(root, route);
      else await mod.renderNotFound(root);
    }
    if (seq !== renderSeq) return;
    initServerStatusMonitor();
    if (route.name === "app") {
      if (chatModule) chatModule.cleanupPublicChat();
    } else {
      ensureChatModule().then((mod) => {
        if (seq !== renderSeq) return;
        mod.initPublicChat(route);
      }).catch((err) => console.warn("[chat]", err));
    }
  } catch (err) {
    if (seq !== renderSeq) return;
    toast(err?.message || t("Terjadi kesalahan"), "error");
    root.innerHTML = `<div class="container" style="padding:4rem 1rem;text-align:center">
      <div class="feature-icon" style="margin:0 auto 1rem">${'<i data-lucide="alert-triangle"></i>'}</div>
      <h1>${t("Terjadi kesalahan")}</h1>
      <p class="muted">${String(err?.message || "")}</p>
      <a class="btn btn-primary" href="/">${t("Kembali ke Beranda")}</a>
    </div>`;
    renderIcons(root);
  }
}

window.addEventListener("popstate", () => {
  const key = location.pathname + location.search;
  if (renderedKey === key) {
    if (location.hash) scrollToHash(location.hash);
    return;
  }
  render();
});
window.addEventListener("eaz:languagechange", () => {
  document.documentElement.lang = state.lang;
  render();
});

function waitForPageLoad() {
  if (document.readyState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    window.addEventListener("load", resolve, { once: true });
    setTimeout(resolve, 4000);
  });
}

(async function boot() {
  const route = parseRoute();
  const mePromise = api("/auth/me").then((data) => data).catch(() => null);
  const preloadPromise = route.name === "app"
    ? Promise.all([loadDashboardModule(), ensureVendor("luxon").catch(() => null)])
    : Promise.all([loadPublicModule().catch(() => null), ensureChatModule().catch(() => null)]);
  const [data] = await Promise.all([mePromise, preloadPromise.catch(() => null), waitForPageLoad()]);
  if (data) {
    state.user = data.user;
    state.store = data.store;
  } else {
    state.user = null;
    state.store = null;
  }
  await render();
})();
