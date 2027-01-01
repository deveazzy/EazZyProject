import {
  api,
  loadBusinessCategories,
  navigate,
  state,
  t,
  esc,
  rupiah,
  formatRupiahInput,
  parseRupiah,
  formatDate,
  formatFileSize,
  renderIcons,
  toast,
  icon,
  showModal,
  confirmDialog,
  themeButton,
  langSwitch,
  serverStatusBadge,
  officialFooter,
  statusBadge,
  paymentBadge,
  shipBadge,
  promoStatusBadge,
  promoStatusLabel,
  statusLabel,
  orderStatusLabel,
  orderHasPhysicalItems,
  nonPhysicalInfoHtml,
  paymentLabel,
  paymentMethodTypeLabel,
  shipmentLabel,
  roleLabel,
  setButtonLoading,
  emptyState,
  initials,
  ratingStars,
  validateForm,
  validateField,
  setFieldError,
  slugify,
  captureCleanup,
  isAdminRole,
  ensureVendor,
  enhanceTomSelect,
  destroyTomSelect,
  setSelectValue,
  setSelectDisabled,
  setTomSelectOptions,
  attachSearchSuggest,
  cssVar,
  pagerHtml,
  bindPager,
  fetchAllPages,
  enhanceTabulatorTable,
  enhanceHtmlTable,
  bindTabulatorResponsive,
  centerTabulatorColumn,
  responsiveToggleColumn,
  openShareModal,
  renderQrCode,
  applySeoMeta,
} from "./core.js?v=20270102c";
import {
  openTableExport,
  openReportExport,
  openOrderDocumentModal,
  policyFootNotes,
} from "./export.js?v=20270102c";
import { pushToggleHtml, bindPushToggle } from "./push-client.js?v=20270102c";
import {
  currentUserNotifySettings,
  loadNotificationSettings,
  notifyIncoming,
  playTestSound,
  resetNotificationSettingsCache,
  saveNotificationSettings,
} from "./notifications.js?v=20270102c";

const FP_LOCALE_ID = {
  weekdays: {
    shorthand: ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"],
    longhand: ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"],
  },
  months: {
    shorthand: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
    longhand: [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    ],
  },
  firstDayOfWeek: 1,
  rangeSeparator: " hingga ",
  weekAbbreviation: "Mg",
  scrollTitle: "Gulir untuk menambah",
  toggleTitle: "Klik untuk beralih",
  yearAriaLabel: "Tahun",
  monthAriaLabel: "Bulan",
};

/* ---------- Bulk selection helpers ---------- */

function bulkBarHtml() {
  return `<div class="hidden items-center justify-between gap-2" style="flex-wrap:wrap;padding:.7rem 1rem;border-bottom:1px solid var(--border)" data-bulk-bar>
    <span class="small muted" data-bulk-label></span>
    <button type="button" class="btn btn-danger btn-sm" data-bulk-delete disabled>${icon("trash-2")} ${esc(t("Hapus Terpilih"))} <span data-bulk-count></span></button>
  </div>`;
}

function bindBulkSelection(scope, { onDelete, confirmTitle, confirmMessage, confirmText = "Hapus" }) {
  if (!scope) return;
  const bar = scope.querySelector("[data-bulk-bar]");
  if (!bar) return;
  const btn = bar.querySelector("[data-bulk-delete]");
  const label = bar.querySelector("[data-bulk-label]");
  const countEl = bar.querySelector("[data-bulk-count]");
  const boxes = () => Array.from(scope.querySelectorAll("[data-bulk-id]"));
  const selectedIds = () => boxes().filter((cb) => cb.checked).map((cb) => cb.dataset.bulkId);
  const sync = () => {
    const ids = selectedIds();
    const n = ids.length;
    bar.classList.toggle("hidden", n === 0);
    bar.classList.toggle("flex", n > 0);
    if (btn) btn.disabled = n === 0;
    if (countEl) countEl.textContent = n ? `(${n})` : "";
    if (label) label.textContent = n ? t("{n} data dipilih", { n }) : "";
    const list = boxes();
    const all = scope.querySelector("[data-bulk-all]");
    if (all) {
      all.checked = list.length > 0 && n === list.length;
      all.indeterminate = n > 0 && n < list.length;
      all.disabled = list.length === 0;
    }
  };
  scope._ezBulkSync = sync;
  if (!scope._ezBulkDelegated) {
    scope._ezBulkDelegated = true;
    scope.addEventListener("change", (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target.matches("[data-bulk-all]")) {
        boxes().forEach((cb) => { cb.checked = target.checked; });
        scope._ezBulkSync?.();
      } else if (target.matches("[data-bulk-id]")) {
        scope._ezBulkSync?.();
      }
    });
  }
  btn?.addEventListener("click", async () => {
    const ids = selectedIds();
    if (!ids.length) return;
    const message = typeof confirmMessage === "function" ? confirmMessage(ids.length) : confirmMessage;
    const ok = await confirmDialog({
      title: t(confirmTitle),
      message,
      confirmText: t(confirmText),
      danger: true,
    });
    if (!ok) return;
    setButtonLoading(btn, true);
    try {
      await onDelete(ids);
    } catch (err) {
      toast(err.message || t("Terjadi kesalahan"), "error");
      setButtonLoading(btn, false);
      sync();
    }
  });
  sync();
}

function tabTextSorter(get) {
  return (a, b, aRow, bRow) => {
    const av = String(get(aRow?.getData?.() || {}) ?? "");
    const bv = String(get(bRow?.getData?.() || {}) ?? "");
    return av.localeCompare(bv, undefined, { numeric: true, sensitivity: "base" });
  };
}

function tabNumberSorter(get) {
  return (a, b, aRow, bRow) => (Number(get(aRow?.getData?.() || {})) || 0) - (Number(get(bRow?.getData?.() || {})) || 0);
}

function bulkCheckColumn({ canSelect = null } = {}) {
  return {
    title: "",
    field: "_bulk",
    width: 44,
    minWidth: 44,
    headerSort: false,
    responsive: 0,
    hozAlign: "center",
    headerHozAlign: "center",
    titleFormatter: () => `<input class="checkbox" type="checkbox" data-bulk-all aria-label="${esc(t("Pilih semua"))}">`,
    formatter: (cell) => {
      const row = cell.getRow().getData();
      if (typeof canSelect === "function" && !canSelect(row)) return "";
      return `<input class="checkbox" type="checkbox" data-bulk-id="${esc(row.id)}" aria-label="${esc(t("Pilih"))}">`;
    },
  };
}

/* ---------- Vendor dashboard helpers (Luxon, ApexCharts, Tabulator) ---------- */

function formatChartLabel(dateStr, monthly = false) {
  const locale = state.lang === "en" ? "en-US" : "id-ID";
  const L = window.luxon;
  if (L && L.DateTime) {
    const parsed = L.DateTime.fromISO(monthly ? `${String(dateStr).slice(0, 7)}-01` : String(dateStr));
    if (parsed.isValid) {
      try { return parsed.setLocale(locale).toFormat(monthly ? "MMM yy" : "dd MMM"); } catch {}
    }
  }
  const d = new Date(monthly ? `${String(dateStr).slice(0, 7)}-01T00:00:00` : `${String(dateStr)}T00:00:00`);
  return new Intl.DateTimeFormat(locale, monthly ? { month: "short", year: "2-digit" } : { day: "2-digit", month: "short" }).format(d);
}

function salesBarsHtml(bars, { monthly = false } = {}) {
  if (!bars || !bars.length) return emptyState(t("Belum ada penjualan"), "", "bar-chart-3");
  const maxRev = Math.max(1, ...bars.map((b) => Number(b.revenue || 0)));
  return `<div class="bar-chart">${bars.map((b) => {
    const label = formatChartLabel(b.date, monthly);
    const h = Math.max(4, Math.round((Number(b.revenue || 0) / maxRev) * 100));
    return `<div class="bar-col" title="${esc(label)}: ${rupiah(b.revenue)} (${b.orders || 0} ${esc(t("Pesanan"))})"><div class="bar" style="height:${h}%"></div><span class="bar-label">${esc(label)}</span></div>`;
  }).join("")}</div>`;
}

async function mountSalesChart(el, { bars, monthly = false, visible = () => true } = {}) {
  if (!el || !bars || !bars.length) return null;
  const fallbackHtml = el.innerHTML;
  try {
    const ApexCharts = await ensureVendor("apexcharts");
    if (!el.isConnected || !visible()) return null;
    const colors = {
      primary: cssVar("--primary", "#2563eb"),
      text: cssVar("--text-muted", "#64748b"),
      grid: cssVar("--border", "#e2e8f0"),
    };
    const labels = bars.map((b) => formatChartLabel(b.date, monthly));
    const values = bars.map((b) => Number(b.revenue || 0));
    const orders = bars.map((b) => Number(b.orders || 0));
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.innerHTML = "";
    const chart = new ApexCharts(el, {
      chart: {
        type: "area",
        height: 260,
        fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
        toolbar: { show: false },
        zoom: { enabled: false },
        animations: { enabled: !reduced },
      },
      series: [{ name: t("Pendapatan"), data: values }],
      colors: [colors.primary],
      dataLabels: { enabled: false },
      stroke: { curve: "smooth", width: 2.5 },
      fill: { type: "gradient", gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.04, stops: [0, 100] } },
      grid: { borderColor: colors.grid, strokeDashArray: 4, padding: { left: 4, right: 8 } },
      xaxis: {
        categories: labels,
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { colors: colors.text, fontSize: "11px" }, rotate: labels.length > 10 ? -35 : 0, hideOverlappingLabels: true },
      },
      yaxis: {
        labels: {
          style: { colors: colors.text, fontSize: "11px" },
          formatter: (v) => {
            const n = Number(v || 0);
            if (Math.abs(n) >= 1000000) return `${(n / 1000000).toFixed(1)}jt`;
            if (Math.abs(n) >= 1000) return `${Math.round(n / 1000)}rb`;
            return String(Math.round(n));
          },
        },
      },
      tooltip: {
        theme: document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
        y: {
          formatter: (val, opts) => {
            const idx = opts?.dataPointIndex ?? 0;
            return `${rupiah(val)} • ${orders[idx] || 0} ${t("Pesanan")}`;
          },
        },
      },
      markers: { size: 0, hover: { size: 5 } },
      noData: { text: t("Belum ada penjualan") },
    });
    await chart.render();
    if (!el.isConnected || !visible()) {
      try { chart.destroy(); } catch {}
      return null;
    }
    return chart;
  } catch (err) {
    console.warn("[apexcharts]", err);
    if (el.isConnected) el.innerHTML = fallbackHtml;
    return null;
  }
}

/* ---------- Shared helpers ---------- */

async function uploadImageFile(file) {
  const fd = new FormData();
  fd.append("file", file);
  const res = await api("/media/upload", { method: "POST", body: fd });
  return res.media;
}

function imageField(name, label, value = "") {
  return `<div class="field">
    <label class="label">${esc(t(label))}</label>
    <div class="flex gap-1">
      <input class="input" name="${esc(name)}" value="${esc(value || "")}" placeholder="/media/..." data-image-input="${esc(name)}">
      <label class="btn btn-secondary btn-sm" style="margin:0;min-height:42px">
        ${icon("upload")} ${esc(t("Unggah"))}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden data-image-upload="${esc(name)}">
      </label>
    </div>
    <span class="help">${esc(t("Gambar otomatis dikonversi ke WebP di bawah 500 KB."))}</span>
    <div class="image-thumbs" data-image-preview="${esc(name)}">
      ${value ? `<div class="image-thumb"><img src="${esc(value)}" alt=""></div>` : ""}
    </div>
  </div>`;
}

function bindImageFields(scope) {
  scope.querySelectorAll("[data-image-upload]").forEach((input) => {
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      const name = input.dataset.imageUpload;
      const textInput = scope.querySelector(`[data-image-input="${name}"]`);
      const preview = scope.querySelector(`[data-image-preview="${name}"]`);
      try {
        toast(t("Mengunggah gambar..."), "info", 1500);
        const media = await uploadImageFile(file);
        if (textInput) textInput.value = media.url;
        if (preview) preview.innerHTML = `<div class="image-thumb"><img src="${esc(media.url)}" alt=""></div>`;
        toast(t("Gambar berhasil diunggah ({size})", { size: formatFileSize(media.size_bytes) }), "success");
      } catch (err) {
        toast(err.message || t("Gagal mengunggah gambar"), "error");
      } finally {
        input.value = "";
      }
    });
  });
}

function pageHeader(title, desc = "", actions = "", opts = {}) {
  const iconName = opts.icon || "layout-dashboard";
  const badge = opts.badge || "EazZy Apps";
  const homeHref = isAdminRole(state.user?.role) ? "/app/admin" : "/app/ringkasan";
  const chips = (opts.chips || []).map((chip) => {
    if (Array.isArray(chip)) {
      return `<li class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">${icon(chip[0], "h-3.5 w-3.5 text-blue-300")} ${esc(chip[1])}</li>`;
    }
    return `<li class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">${esc(chip)}</li>`;
  }).join("");
  const stats = (opts.stats || []).map((st) => `<div class="ez-db-hero-stat rounded-2xl border border-white/10 bg-white/5 p-4">
      <dt class="text-[0.7rem] font-medium uppercase tracking-wide text-slate-400">${esc(st.label)}</dt>
      <dd class="ez-db-hero-value mt-1.5 text-xl font-extrabold text-white">${esc(st.value)}</dd>
    </div>`).join("");
  return `<header class="ez-db-hero animate__animated animate__fadeIn relative overflow-hidden rounded-[2rem] border border-slate-800/80 bg-slate-950 text-white shadow-2xl shadow-slate-900/15">
    <div class="ez-db-hero-grid pointer-events-none absolute inset-0 opacity-25"></div>
    <div class="ez-db-glow-blue pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full"></div>
    <div class="ez-db-glow-indigo pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full"></div>
    <div class="ez-db-glow-cyan pointer-events-none absolute right-1/3 top-0 h-56 w-56 rounded-full"></div>
    <div class="relative z-10 px-6 py-9 sm:px-10 md:py-12 lg:px-12">
      <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-2 text-xs text-slate-400 sm:text-sm">
        <a href="${homeHref}" class="transition-colors hover:text-white">${esc(t("Aplikasi"))}</a>
        <i data-lucide="chevron-right" class="h-3.5 w-3.5" aria-hidden="true"></i>
        <span class="text-slate-200">${esc(title)}</span>
      </nav>
      <div class="mt-6 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
        <div class="max-w-3xl">
          <p class="inline-flex items-center gap-2 rounded-full border border-blue-400/25 bg-blue-400/10 px-4 py-1.5 text-xs font-medium text-blue-200">
            <span class="flex h-2 w-2 rounded-full bg-blue-400"></span> ${esc(badge)}
          </p>
          <div class="mt-5 flex items-start gap-4">
            <span class="ez-db-hero-icon hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/30 sm:flex">
              ${icon(iconName, "h-7 w-7")}
            </span>
            <div class="min-w-0">
              <h1 class="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
                <span class="ez-db-gradient-text">${esc(title)}</span>
              </h1>
              ${desc ? `<p class="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">${esc(desc)}</p>` : ""}
            </div>
          </div>
          ${chips ? `<ul class="mt-6 flex flex-wrap items-center gap-2 text-xs text-slate-300">${chips}</ul>` : ""}
          ${actions ? `<div class="mt-7 flex flex-wrap gap-3"${opts.actionsId ? ` id="${esc(opts.actionsId)}"` : ""}>${actions}</div>` : ""}
        </div>
        ${stats ? `<dl class="ez-db-hero-stats grid grid-cols-1 gap-3 sm:grid-cols-3 lg:w-[26rem]">${stats}</dl>` : ""}
      </div>
    </div>
  </header>`;
}

function logout() {
  return api("/auth/logout", { method: "POST" }).catch(() => {}).finally(() => {
    try { localStorage.removeItem(sidebarStorageKey()); } catch {}
    state.user = null;
    state.store = null;
    resetNotificationCenterState();
    resetNotificationSettingsCache();
    toast(t("Anda telah keluar"), "info", 2600);
    navigate("/masuk");
  });
}

const SIDEBAR_SECTIONS_KEY = "eaz-dashboard-sidebar-sections";

function sidebarStorageKey() {
  return `${SIDEBAR_SECTIONS_KEY}:${state.user?.id || "anon"}`;
}

function readSidebarSectionsState() {
  try {
    const raw = JSON.parse(localStorage.getItem(sidebarStorageKey()) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function writeSidebarSectionState(id, open) {
  if (!id) return;
  try {
    const current = readSidebarSectionsState();
    current[id] = Boolean(open);
    localStorage.setItem(sidebarStorageKey(), JSON.stringify(current));
  } catch {}
}

function sidebarNav(role, user) {
  const perms = user.permissions || {};
  const isAdmin = isAdminRole(role);
  const hasStore = isAdmin && Boolean(user.store_id);
  const owner = role === "owner" || hasStore;
  const sections = [];

  if (isAdmin) {
    sections.push({
      id: "administrasi",
      label: t("Administrasi"),
      icon: "shield-check",
      items: [
        { view: "admin", href: "/app/admin", icon: "layout-dashboard", label: t("Ringkasan Sistem") },
        { view: "admin-pesanan", href: "/app/admin/pesanan", icon: "clipboard-list", label: t("Pelacakan Pesanan") },
        { view: "admin-toko", href: "/app/admin/toko", icon: "store", label: t("Semua Toko") },
        { view: "admin-pengguna", href: "/app/admin/pengguna", icon: "users", label: t("Semua Pengguna") },
        ...(role === "master" ? [{ view: "admin-log", href: "/app/admin/log", icon: "scroll-text", label: t("Monitor Log") }] : []),
        { view: "chat-platform", href: "/app/chat-platform", icon: "messages-square", label: t("Chat Platform"), badge: "platform" },
      ],
    });
  }

  if (!isAdmin || hasStore) {
    const groups = [];
    const overviewItems = [
      { view: "ringkasan", href: "/app/ringkasan", icon: "layout-dashboard", label: t("Ringkasan") },
      ...(owner ? [{ view: "toko", href: "/app/toko", icon: "store", label: t("Toko Saya") }] : []),
      ...(owner ? [{ view: "analitik", href: "/app/analitik", icon: "trending-up", label: t("Analitik") }] : []),
    ];
    groups.push({ id: "ringkasan-profil", label: t("Ringkasan & Profil"), icon: "layout-dashboard", items: overviewItems });

    const catalogItems = owner || perms.products ? [
      { view: "produk", href: "/app/produk", icon: "package", label: t("Produk") },
      { view: "kategori", href: "/app/kategori", icon: "tags", label: t("Kategori") },
      { view: "promo", href: "/app/promo", icon: "percent", label: t("Promo") },
      { view: "ulasan", href: "/app/ulasan", icon: "star", label: t("Ulasan") },
    ] : [];
    if (catalogItems.length) {
      groups.push({ id: "katalog", label: t("Katalog"), icon: "package", items: catalogItems });
    }

    const salesItems = [
      ...(owner || perms.orders ? [
        { view: "pesanan", href: "/app/pesanan", icon: "clipboard-list", label: t("Pesanan") },
        { view: "retur", href: "/app/retur", icon: "rotate-ccw", label: t("Retur") },
        { view: "pengeluaran", href: "/app/pengeluaran", icon: "wallet", label: t("Pengeluaran") },
        { view: "pelanggan", href: "/app/pelanggan", icon: "users", label: t("Pelanggan") },
      ] : []),
      ...(owner ? [{ view: "laporan", href: "/app/laporan", icon: "bar-chart-3", label: t("Laporan") }] : []),
    ];
    if (salesItems.length) {
      groups.push({ id: "penjualan", label: t("Penjualan"), icon: "shopping-cart", items: salesItems });
    }

    const operationsItems = [
      ...(owner || perms.chat ? [{ view: "chat-toko", href: "/app/chat-toko", icon: "message-square", label: t("Chat Toko"), badge: "store" }] : []),
      ...(owner ? [{ view: "pegawai", href: "/app/pegawai", icon: "user-cog", label: t("Pegawai") }] : []),
    ];
    if (operationsItems.length) {
      groups.push({ id: "operasional", label: t("Operasional"), icon: "settings", items: operationsItems });
    }

    sections.push({
      id: "toko",
      label: t("Toko"),
      icon: "store",
      groups,
    });
  }

  const utilities = [{ view: "akun", href: "/app/akun", icon: "user", label: t("Akun") }];
  let publicLink = null;
  if (state.store) {
    publicLink = state.store.is_online !== false
      ? { view: "_store", href: `/toko/${encodeURIComponent(state.store.slug)}`, icon: "external-link", label: t("Lihat Toko"), external: true }
      : { view: "_offline", href: "/app/toko", icon: "eye-off", label: t("Toko Offline (Private)") };
  }
  return { sections, utilities, publicLink };
}

function sidebarGroupHasActive(group, view) {
  return (group.items || []).some((item) => item.view === view);
}

function sidebarSectionHasActive(section, view) {
  if (section.items) return section.items.some((item) => item.view === view);
  return (section.groups || []).some((group) => sidebarGroupHasActive(group, view));
}

function sidebarLinkHtml(item, view) {
  const badge = item.badge ? `<span class="sidebar-badge" data-chat-badge="${esc(item.badge)}" hidden>0</span>` : "";
  const active = item.view === view ? " active" : "";
  const attrs = item.external ? ' target="_blank" rel="noopener"' : "";
  return `<a class="sidebar-link${active}" href="${esc(item.href)}"${attrs}>${icon(item.icon)} <span class="sidebar-link-text">${esc(item.label)}</span>${badge}</a>`;
}

function sidebarNavHtml(nav, view) {
  const stored = readSidebarSectionsState();
  const sectionsHtml = nav.sections.map((section) => {
    const active = sidebarSectionHasActive(section, view);
    const open = active || stored[section.id] === true;
    const panelId = `sidebar-panel-${section.id}`;
    const body = section.groups
      ? section.groups.map((group) => {
          const groupKey = `${section.id}:${group.id}`;
          const groupActive = sidebarGroupHasActive(group, view);
          const groupOpen = groupActive || stored[groupKey] === true;
          const groupPanelId = `sidebar-subpanel-${section.id}-${group.id}`;
          return `<div class="sidebar-subgroup${groupOpen ? " is-open" : ""}${groupActive ? " has-active" : ""}" data-subgroup-id="${esc(groupKey)}">
            <button type="button" class="sidebar-subgroup-toggle" aria-expanded="${groupOpen ? "true" : "false"}" aria-controls="${groupPanelId}">
              <span class="sidebar-subgroup-icon">${icon(group.icon)}</span>
              <span class="sidebar-subgroup-label">${esc(group.label)}</span>
              ${icon("chevron-down", "sidebar-subgroup-chevron")}
            </button>
            <div class="sidebar-subgroup-panel" id="${groupPanelId}"${groupOpen ? "" : " hidden"}>${(group.items || []).map((item) => sidebarLinkHtml(item, view)).join("")}</div>
          </div>`;
        }).join("")
      : (section.items || []).map((item) => sidebarLinkHtml(item, view)).join("");
    return `<div class="sidebar-section${open ? " is-open" : ""}${active ? " has-active" : ""}" data-section-id="${esc(section.id)}">
      <button type="button" class="sidebar-section-toggle" aria-expanded="${open ? "true" : "false"}" aria-controls="${panelId}">
        <span class="sidebar-section-icon">${icon(section.icon)}</span>
        <span class="sidebar-section-label">${esc(section.label)}</span>
        ${icon("chevron-down", "sidebar-section-chevron")}
      </button>
      <div class="sidebar-section-panel" id="${panelId}"${open ? "" : " hidden"}>${body}</div>
    </div>`;
  }).join("");
  const utilityItems = [...(nav.utilities || []), ...(nav.publicLink ? [nav.publicLink] : [])];
  const utilityHtml = utilityItems.length
    ? `<div class="sidebar-divider" role="separator"></div>${utilityItems.map((item) => sidebarLinkHtml(item, view)).join("")}`
    : "";
  return sectionsHtml + utilityHtml;
}

function bindDashboardSidebar(root) {
  root.querySelectorAll(".sidebar-section-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const section = btn.closest(".sidebar-section");
      const panel = section?.querySelector(":scope > .sidebar-section-panel");
      if (!section || !panel) return;
      const next = panel.hidden;
      panel.hidden = !next;
      section.classList.toggle("is-open", next);
      btn.setAttribute("aria-expanded", next ? "true" : "false");
      writeSidebarSectionState(section.dataset.sectionId || "", next);
    });
  });
  root.querySelectorAll(".sidebar-subgroup-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const subgroup = btn.closest(".sidebar-subgroup");
      const panel = subgroup?.querySelector(":scope > .sidebar-subgroup-panel");
      if (!subgroup || !panel) return;
      const next = panel.hidden;
      panel.hidden = !next;
      subgroup.classList.toggle("is-open", next);
      btn.setAttribute("aria-expanded", next ? "true" : "false");
      writeSidebarSectionState(subgroup.dataset.subgroupId || "", next);
    });
  });
}

function mobileItemHasActive(item, view) {
  if (item.kind === "folder") return (item.children || []).some((child) => mobileItemHasActive(child, view));
  return item.view === view;
}

function sidebarMobileRoot(nav) {
  const rootItems = nav.sections.map((section) => {
    if (section.items) {
      return {
        kind: "folder",
        id: `fab-${section.id}`,
        label: section.label,
        icon: section.icon,
        children: section.items.map((item) => ({ ...item, kind: "link" })),
      };
    }
    return {
      kind: "folder",
      id: `fab-${section.id}`,
      label: section.label,
      icon: section.icon,
      children: (section.groups || []).map((group) => ({
        kind: "folder",
        id: `fab-${group.id}`,
        label: group.label,
        icon: group.icon,
        children: (group.items || []).map((item) => ({ ...item, kind: "link" })),
      })),
    };
  });
  const accountChildren = [
    ...(nav.utilities || []).map((item) => ({ ...item, kind: "link" })),
    ...(nav.publicLink ? [{ ...nav.publicLink, kind: "link" }] : []),
    { kind: "action", id: "fab-logout", action: "logout", icon: "log-out", label: t("Keluar") },
  ];
  rootItems.push({
    kind: "folder",
    id: "fab-akun",
    label: t("Akun"),
    icon: "user",
    children: accountChildren,
  });
  return rootItems;
}

function flattenFabItems(items, path = []) {
  const out = [];
  for (const item of items || []) {
    if (item.kind === "folder") {
      out.push(...flattenFabItems(item.children || [], [...path, item.label]));
    } else if (item.kind === "link" || item.kind === "action") {
      out.push({ item, path });
    }
  }
  return out;
}

function calculateFabPositions(count) {
  if (!count) return [];
  const size = 56;
  const gap = 12;
  const margin = 10;
  if (count === 1) return [{ x: -(size + gap), y: 0 }];
  const startDeg = 12;
  const endDeg = 78;
  const stepDeg = (endDeg - startDeg) / (count - 1);
  const minRadius = (size + gap) / (2 * Math.sin((stepDeg * Math.PI / 180) / 2));
  const cssInset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--fab-inset"));
  const fabInset = Number.isFinite(cssInset) ? cssInset : 50;
  const anchorRight = fabInset + size / 2;
  const anchorBottom = fabInset + size / 2;
  const availableLeft = window.innerWidth - anchorRight - margin - size / 2;
  const availableUp = window.innerHeight - anchorBottom - 88 - size / 2;
  const maxAngle = endDeg * Math.PI / 180;
  const minAngle = startDeg * Math.PI / 180;
  const maxRadiusX = availableLeft / Math.max(0.01, Math.sin(maxAngle));
  const maxRadiusY = availableUp / Math.max(0.01, Math.cos(minAngle));
  const maxRadius = Math.min(maxRadiusX, maxRadiusY);
  const radius = Math.max(minRadius, Math.min(112, maxRadius));
  if (!Number.isFinite(radius) || radius > maxRadius + 0.5 || radius < minRadius - 0.5) return null;
  const positions = [];
  for (let i = 0; i < count; i++) {
    const rad = (startDeg + i * stepDeg) * Math.PI / 180;
    positions.push({ x: -Math.round(radius * Math.sin(rad)), y: -Math.round(radius * Math.cos(rad)) });
  }
  return positions;
}

function bindChatBadgeElement(el, key) {
  const badge = notificationCenterState.badges[key] || { count: 0, enabled: false };
  const n = Number(badge.count || 0);
  if (!badge.enabled || n <= 0) {
    el.hidden = true;
    el.textContent = "0";
  } else {
    el.hidden = false;
    el.textContent = n > 99 ? "99+" : String(n);
  }
}

function syncChatBadges(scope = document) {
  if (!scope?.querySelectorAll) return;
  scope.querySelectorAll("[data-chat-badge]").forEach((el) => bindChatBadgeElement(el, el.dataset.chatBadge));
}

function initDashboardFab(root, view, onLogout) {
  const fab = root.querySelector("#dash-fab");
  const toggle = root.querySelector("#dash-fab-toggle");
  const overlay = root.querySelector("#dash-fab-overlay");
  const radial = root.querySelector("#dash-fab-radial");
  const panel = root.querySelector("#dash-fab-panel");
  const panelTitle = root.querySelector("#dash-fab-title");
  const panelBack = root.querySelector("#dash-fab-back");
  const panelClose = root.querySelector("#dash-fab-close");
  const grid = root.querySelector("#dash-fab-grid");
  const searchWrap = root.querySelector("#dash-fab-search-wrap");
  const searchInput = root.querySelector("#dash-fab-search");
  if (!fab || !toggle || !overlay || !radial || !panel || !grid) return;

  let isOpen = false;
  let currentItems = null;
  let currentTitle = "";
  let historyStack = [];
  let mobileRoot = [];
  let searchResultsActive = false;

  const renderGrid = (items, options = {}) => {
    const { search = false } = options;
    if (search) {
      searchResultsActive = true;
      panelTitle.textContent = t("Hasil pencarian");
      panelBack.hidden = true;
    } else {
      searchResultsActive = false;
      currentItems = items;
      currentTitle = options.title || "";
      panelTitle.textContent = currentTitle;
      panelBack.hidden = historyStack.length === 0;
    }
    if (!items.length) {
      grid.innerHTML = `<div class="dash-fab-empty">${esc(t("Menu tidak ditemukan"))}</div>`;
      return;
    }
    grid.innerHTML = items.map((item, index) => {
      const active = mobileItemHasActive(item, view);
      const cls = `dash-fab-grid-item${active ? " is-active" : ""}`;
      const inner = `<span class="dash-fab-grid-icon">${icon(item.icon)}${item.badge ? `<span class="sidebar-badge dash-fab-badge" data-chat-badge="${esc(item.badge)}" hidden>0</span>` : ""}</span><span class="dash-fab-grid-label">${esc(item.label)}</span>`;
      if (item.kind === "link") {
        return `<a class="${cls}" href="${esc(item.href)}"${item.external ? ' target="_blank" rel="noopener"' : ""} data-fab-panel-index="${index}">${inner}</a>`;
      }
      return `<button type="button" class="${cls}" data-fab-panel-index="${index}">${inner}</button>`;
    }).join("");
    renderIcons(grid);
    syncChatBadges(grid);
    grid.querySelectorAll("[data-fab-panel-index]").forEach((el) => {
      const item = items[Number(el.dataset.fabPanelIndex)];
      if (!item) return;
      el.addEventListener("click", (event) => {
        if (item.kind === "folder") {
          event.preventDefault();
          historyStack.push({ items: currentItems, title: currentTitle });
          renderPanel(item.children || [], item.label);
          return;
        }
        if (item.kind === "action") {
          event.preventDefault();
          closeFab();
          if (item.action === "logout") onLogout();
          return;
        }
        if (item.external) setTimeout(closeFab, 0);
        else closeFab();
      });
    });
  };

  const renderPanel = (items, title) => {
    radial.hidden = true;
    radial.innerHTML = "";
    panel.hidden = false;
    if (searchWrap) searchWrap.hidden = false;
    renderGrid(items, { title });
  };

  const renderSearchResults = () => {
    const query = (searchInput?.value || "").trim().toLowerCase();
    if (!query) {
      if (searchResultsActive) {
        renderGrid(currentItems || [], { title: currentTitle });
      } else {
        panelBack.hidden = historyStack.length === 0;
      }
      return;
    }
    const results = flattenFabItems(mobileRoot)
      .filter(({ item, path }) => {
        const haystack = [...path, item.label].join(" ").toLowerCase();
        return haystack.includes(query);
      })
      .map(({ item, path }) => ({ ...item, label: item.label, searchPath: path.join(" / ") }));
    renderGrid(results, { search: true });
  };

  const renderRoot = () => {
    const items = sidebarMobileRoot(sidebarNav(state.user?.role || "", state.user || {}));
    mobileRoot = items;
    const positions = calculateFabPositions(items.length);
    panel.hidden = true;
    grid.innerHTML = "";
    if (searchWrap) searchWrap.hidden = true;
    if (searchInput) searchInput.value = "";
    searchResultsActive = false;
    if (!positions) {
      historyStack = [];
      renderPanel(items, t("Menu"));
      panelBack.hidden = true;
      return;
    }
    currentItems = null;
    currentTitle = "";
    radial.hidden = false;
    radial.innerHTML = items.map((item, index) => {
      const active = mobileItemHasActive(item, view);
      const pos = positions[index];
      const style = `--fab-x:${pos.x}px;--fab-y:${pos.y}px;--fab-delay:${index * 0.04}s`;
      const cls = `dash-fab-item${active ? " is-active" : ""}`;
      const inner = icon(item.icon);
      if (item.kind === "folder") {
        return `<button type="button" class="${cls}" style="${style}" data-fab-root-index="${index}" aria-label="${esc(item.label)}" title="${esc(item.label)}">${inner}</button>`;
      }
      return `<a class="${cls}" style="${style}" data-fab-root-index="${index}" href="${esc(item.href)}"${item.external ? ' target="_blank" rel="noopener"' : ""} aria-label="${esc(item.label)}" title="${esc(item.label)}">${inner}</a>`;
    }).join("");
    renderIcons(radial);
    syncChatBadges(radial);
    radial.querySelectorAll("[data-fab-root-index]").forEach((el) => {
      const item = items[Number(el.dataset.fabRootIndex)];
      if (!item) return;
      if (item.kind === "folder") {
        el.addEventListener("click", (event) => {
          event.preventDefault();
          historyStack = [];
          historyStack.push({ items: null, title: "" });
          renderPanel(item.children || [], item.label);
        });
      } else if (item.external) {
        el.addEventListener("click", () => setTimeout(closeFab, 0));
      } else {
        el.addEventListener("click", () => closeFab());
      }
    });
  };

  const openFab = () => {
    isOpen = true;
    historyStack = [];
    overlay.hidden = false;
    fab.classList.add("is-open");
    toggle.setAttribute("aria-expanded", "true");
    renderRoot();
  };

  const closeFab = () => {
    if (!isOpen && fab.hidden === false && panel.hidden && radial.hidden) return;
    const shouldRestoreFocus = isOpen && (fab.contains(document.activeElement) || document.activeElement === document.body);
    isOpen = false;
    overlay.hidden = true;
    fab.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    panel.hidden = true;
    radial.hidden = true;
    radial.innerHTML = "";
    grid.innerHTML = "";
    if (searchWrap) searchWrap.hidden = true;
    if (searchInput) searchInput.value = "";
    searchResultsActive = false;
    historyStack = [];
    currentItems = null;
    currentTitle = "";
    if (shouldRestoreFocus) {
      try { toggle.focus({ preventScroll: true }); } catch { toggle.focus(); }
    }
  };

  searchInput?.addEventListener("input", renderSearchResults);
  searchInput?.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && searchInput.value) {
      event.preventDefault();
      event.stopPropagation();
      searchInput.value = "";
      renderSearchResults();
    }
  });

  toggle.addEventListener("click", () => {
    if (isOpen) closeFab();
    else openFab();
  });
  overlay.addEventListener("click", closeFab);
  panelClose?.addEventListener("click", closeFab);
  panelBack?.addEventListener("click", () => {
    const previous = historyStack.pop();
    if (!previous || previous.items === null) {
      historyStack = [];
      renderRoot();
      return;
    }
    renderPanel(previous.items, previous.title);
  });

  const getFocusable = () => [...fab.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter((el) => {
      if (el.hidden || el.closest("[hidden]")) return false;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    });

  const onKeyDown = (event) => {
    if (!isOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeFab();
      try { toggle.focus({ preventScroll: true }); } catch { toggle.focus(); }
      return;
    }
    if (event.key === "Tab") {
      const focusables = getFocusable();
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      const inside = fab.contains(active);
      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };
  const onResize = () => {
    if (window.innerWidth >= 1024) {
      if (isOpen) closeFab();
      return;
    }
    if (isOpen && currentItems === null) renderRoot();
  };
  document.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", onResize);
  captureCleanup(() => {
    document.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("resize", onResize);
  });
}

function allowedViews(role, user) {
  const perms = user.permissions || {};
  if (isAdminRole(role)) {
    const list = ["admin", "admin-pesanan", "admin-toko", "admin-pengguna", "chat-platform", "akun"];
    if (role === "master") list.push("admin-log");
    if (user.store_id) list.push("ringkasan", "toko", "produk", "kategori", "promo", "ulasan", "pesanan", "retur", "pengeluaran", "pelanggan", "chat-toko", "analitik", "laporan", "pegawai");
    return list;
  }
  if (role === "owner") return ["ringkasan", "toko", "produk", "kategori", "promo", "ulasan", "pesanan", "retur", "pengeluaran", "pelanggan", "chat-toko", "analitik", "laporan", "pegawai", "akun"];
  const list = ["ringkasan", "akun"];
  if (perms.products) list.push("produk", "kategori", "promo", "ulasan");
  if (perms.orders) list.push("pesanan", "retur", "pengeluaran", "pelanggan");
  if (perms.chat) list.push("chat-toko");
  return list;
}

const notificationCenterState = {
  userId: null,
  initialized: false,
  prevTotal: null,
  cursor: null,
  seenOrderIds: new Set(),
  badges: {
    store: { count: 0, enabled: true },
    platform: { count: 0, enabled: true },
  },
};

function resetNotificationCenterState() {
  notificationCenterState.userId = null;
  notificationCenterState.initialized = false;
  notificationCenterState.prevTotal = null;
  notificationCenterState.cursor = null;
  notificationCenterState.seenOrderIds = new Set();
  notificationCenterState.badges = {
    store: { count: 0, enabled: true },
    platform: { count: 0, enabled: true },
  };
}

function pruneSeenOrders() {
  if (notificationCenterState.seenOrderIds.size <= 300) return;
  const recent = [...notificationCenterState.seenOrderIds].slice(-200);
  notificationCenterState.seenOrderIds = new Set(recent);
}

function initNotificationCenter(root) {
  const userId = state.user?.id || null;
  if (notificationCenterState.userId !== userId) {
    resetNotificationCenterState();
    notificationCenterState.userId = userId;
  }
  let disposed = false;
  let busy = false;
  const apply = (key, count, enabled) => {
    notificationCenterState.badges[key] = { count: Number(count || 0), enabled: Boolean(enabled) };
    root.querySelectorAll(`[data-chat-badge="${key}"]`).forEach((el) => bindChatBadgeElement(el, key));
  };
  const refresh = async ({ announceChat = true, announceOrders = true } = {}) => {
    if (disposed || busy || !userId) return;
    busy = true;
    try {
      const params = new URLSearchParams();
      if (notificationCenterState.cursor) params.set("after", notificationCenterState.cursor);
      const suffix = params.toString() ? `?${params.toString()}` : "";
      const data = await api(`/notifications/activity${suffix}`);
      if (disposed) return;
      if (data.settings && typeof data.settings === "object") {
        state.notificationSettings = {
          chat_enabled: data.settings.chat_enabled !== false,
          order_enabled: data.settings.order_enabled !== false,
          sound_enabled: data.settings.sound_enabled !== false,
        };
      }
      const chat = data.chat || {};
      apply("store", chat.store_unread, chat.store_enabled);
      apply("platform", chat.platform_unread, chat.platform_enabled);
      const total = Number(chat.store_unread || 0) + Number(chat.platform_unread || 0);
      const first = !notificationCenterState.initialized;
      if (!first && announceChat && notificationCenterState.prevTotal !== null && total > notificationCenterState.prevTotal) {
        const currentView = state.route?.view;
        const activeChatOpen = Boolean(state.activeChatId) && (currentView === "chat-toko" || currentView === "chat-platform");
        if (!activeChatOpen) {
          const diff = total - notificationCenterState.prevTotal;
          notifyIncoming({
            kind: "chat",
            audience: "user",
            title: t("Pesan chat baru"),
            body: diff > 1 ? t("{count} pesan chat belum dibaca", { count: diff }) : "",
            timeout: 4500,
          });
        }
      }
      notificationCenterState.prevTotal = total;
      const orders = Array.isArray(data.orders) ? data.orders : [];
      if (first) {
        for (const order of orders) {
          if (order?.id) notificationCenterState.seenOrderIds.add(order.id);
        }
      } else {
        for (const order of orders) {
          if (!order?.id || notificationCenterState.seenOrderIds.has(order.id)) continue;
          notificationCenterState.seenOrderIds.add(order.id);
          if (!announceOrders) continue;
          const sourceLabel = order.source === "storefront" ? t("Toko Online") : t("Manual");
          notifyIncoming({
            kind: "order",
            audience: "user",
            title: t("Pesanan baru"),
            body: `${order.order_number} • ${order.customer_name || t("Pelanggan")} • ${rupiah(order.total)} • ${sourceLabel}`,
            timeout: 7000,
            dedupeKey: `order:${order.order_number}`,
          });
        }
      }
      pruneSeenOrders();
      if (data.server_time) notificationCenterState.cursor = data.server_time;
      notificationCenterState.initialized = true;
    } catch {} finally {
      busy = false;
    }
  };
  const onUpdate = () => refresh({ announceChat: false, announceOrders: false });
  const onPush = () => refresh({ announceChat: false, announceOrders: true });
  window.addEventListener("eaz:chat-update", onUpdate);
  window.addEventListener("eaz:push", onPush);
  const timer = setInterval(() => refresh({ announceChat: true, announceOrders: true }), 10000);
  captureCleanup(() => {
    disposed = true;
    clearInterval(timer);
    window.removeEventListener("eaz:chat-update", onUpdate);
    window.removeEventListener("eaz:push", onPush);
  });
  if (notificationCenterState.initialized) {
    refresh({ announceChat: true, announceOrders: true });
  } else {
    refresh({ announceChat: false, announceOrders: false });
  }
}

/* ---------- Overview ---------- */

async function renderOverview(container) {
  let [data, initialOrders, initialLow] = await Promise.all([
    api("/reports/summary?days=30"),
    api("/orders?page=1&limit=5"),
    api("/products?low_stock=true&page=1&limit=5"),
  ]);
  const s = data.summary;
  const storeName = state.store?.name || "";
  const bars = (data.daily_sales || []).slice(-14);
  let recentOrders = initialOrders.orders || [];
  let recentMeta = initialOrders.meta || { page: 1, limit: 5, total: recentOrders.length, pages: 1 };
  let recentLimit = 5;
  let lowProducts = initialLow.products || [];
  let lowMeta = initialLow.meta || { page: 1, limit: 5, total: lowProducts.length, pages: 1 };
  let lowLimit = 5;
  let recentSeq = 0;
  let lowSeq = 0;
  let overviewChart = null;
  let overviewDisposed = false;
  let statsResizeObs = null;
  captureCleanup(() => {
    overviewDisposed = true;
    try { overviewChart?.destroy(); } catch {}
    try { statsResizeObs?.disconnect(); } catch {}
    overviewChart = null;
    statsResizeObs = null;
  });
  const chartHtml = bars.length
    ? salesBarsHtml(bars)
    : emptyState(t("Belum ada penjualan"), t("Penjualan akan muncul setelah ada pesanan."), "bar-chart-3");

  container.innerHTML = `
    ${pageHeader(
      t("Ringkasan"),
      t("Pantau performa {name} dalam 30 hari terakhir.", { name: storeName }),
      `${state.store?.is_online !== false
        ? `<a class="btn btn-secondary" href="/toko/${encodeURIComponent(state.store?.slug || "")}" target="_blank" rel="noopener">${icon("external-link")} ${esc(t("Lihat Toko"))}</a>`
        : `<span class="btn btn-secondary" style="opacity:.7;cursor:default" title="${esc(t("Toko sedang offline (private)"))}">${icon("eye-off")} ${esc(t("Toko Offline (Private)"))}</span>`}
       <a class="btn btn-primary" href="/app/produk?new=1">${icon("plus")} ${esc(t("Tambah Produk"))}</a>`,
      {
        icon: "layout-dashboard",
        badge: "EazZy Apps • " + t("Ringkasan"),
        chips: [["bar-chart-3", t("30 hari terakhir")], ["store", state.store?.name || ""]],
        stats: [
          { label: t("Pendapatan"), value: rupiah(s.revenue) },
          { label: t("Pesanan Masuk"), value: String(s.orders) },
          { label: t("Stok Menipis"), value: String(s.low_stock) },
        ],
      }
    )}
    <div class="grid grid-4 ez-stat-grid">
      <div class="widget-card ez-db-card stat-card">
        <div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Pendapatan"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--blue stat-icon">${icon("wallet", "h-5 w-5")}</span></div>
        <div class="stat-value ez-db-card-value">${rupiah(s.revenue)}</div>
        <div class="stat-sub">${esc(t("Lunas"))}: ${rupiah(s.paid_revenue)}</div>
      </div>
      <div class="widget-card ez-db-card stat-card">
        <div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Pesanan Masuk"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--sky stat-icon">${icon("clipboard-list", "h-5 w-5")}</span></div>
        <div class="stat-value ez-db-card-value">${s.orders}</div>
        <div class="stat-sub">${s.pending_orders} ${esc(t("perlu diproses"))}</div>
      </div>
      <div class="widget-card ez-db-card stat-card">
        <div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Produk Aktif"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--green stat-icon">${icon("package", "h-5 w-5")}</span></div>
        <div class="stat-value ez-db-card-value">${s.products}</div>
        <div class="stat-sub">${esc(t("Total produk terdaftar"))}</div>
      </div>
      <div class="widget-card ez-db-card stat-card">
        <div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Stok Menipis"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--red stat-icon">${icon("alert-triangle", "h-5 w-5")}</span></div>
        <div class="stat-value ez-db-card-value">${s.low_stock}</div>
        <div class="stat-sub">${esc(t("Stok ≤ 5"))}</div>
      </div>
    </div>
    <div class="grid dash-two-col">
      <div class="stack">
        <div class="ez-db-panel">
          <div class="ez-db-panel-head card-head"><h3>${esc(t("Penjualan Harian"))}</h3><span class="badge badge-neutral">30 ${esc(t("hari"))}</span></div>
          <div class="ez-db-panel-body card-body"><div id="overview-sales-chart" class="sales-chart" role="img" aria-label="${esc(t("Grafik penjualan harian"))}">${chartHtml}</div></div>
        </div>
        <div class="ez-db-panel">
          <div class="ez-db-panel-head card-head"><h3>${esc(t("Pesanan Terbaru"))}</h3><a class="link small" href="/app/pesanan">${esc(t("Lihat semua"))}</a></div>
          <div id="overview-recent-orders-wrap"></div>
        </div>
      </div>
      <div class="stack">
        <div class="ez-db-panel">
          <div class="ez-db-panel-head card-head"><h3>${esc(t("Aksi Cepat"))}</h3></div>
          <div class="ez-db-panel-body card-body">
            <div class="quick-grid">
              <a class="ez-db-quick-link ez-db-quick-link--blue quick-btn" href="/app/produk?new=1">${icon("plus-circle", "h-4 w-4")} ${esc(t("Tambah Produk"))}</a>
              <a class="ez-db-quick-link ez-db-quick-link--green quick-btn" href="/app/pesanan?new=1">${icon("clipboard-plus", "h-4 w-4")} ${esc(t("Pesanan Manual"))}</a>
              <a class="ez-db-quick-link ez-db-quick-link--slate quick-btn" href="/app/toko">${icon("store", "h-4 w-4")} ${esc(t("Toko Saya"))}</a>
              <a class="ez-db-quick-link ez-db-quick-link--blue quick-btn" href="/app/laporan">${icon("bar-chart-3", "h-4 w-4")} ${esc(t("Laporan"))}</a>
            </div>
          </div>
        </div>
        <div class="ez-db-panel">
          <div class="ez-db-panel-head card-head"><h3>${esc(t("Stok Menipis / Habis"))}</h3></div>
          <div class="ez-db-panel-body card-body stack" id="overview-low-stock-wrap" style="gap:.6rem"></div>
        </div>
        <div class="ez-db-panel card-pad" style="background:linear-gradient(135deg,var(--primary-soft),var(--surface));border-color:var(--primary-border)">
          <div class="flex items-center gap-2"><div class="feature-icon" style="margin:0">${icon("store")}</div>
          <div><div class="strong small">${esc(state.store?.name || "")}</div><a class="link tiny" href="/toko/${encodeURIComponent(state.store?.slug || "")}" target="_blank" rel="noopener">/toko/${esc(state.store?.slug || "")}</a></div></div>
          <p class="small muted mt-2" style="margin-bottom:0">${esc(t("Bagikan tautan toko Anda ke pelanggan untuk mulai menerima pesanan."))}</p>
          <button type="button" id="overview-store-share" class="btn btn-primary btn-sm" style="margin-top:.75rem;width:100%">${icon("share-2")} ${esc(t("Bagikan Toko"))}</button>
        </div>
      </div>
    </div>`;
  renderIcons(container);

  container.querySelector("#overview-store-share")?.addEventListener("click", () => {
    const slug = state.store?.slug || "";
    openShareModal({
      title: t("Bagikan Toko"),
      url: `${location.origin}/toko/${encodeURIComponent(slug)}`,
      description: t("Pindai kode QR atau salin tautan toko ini."),
      filename: `qr-toko-${slug}`,
      text: t("Cek toko {name} di EazZy Apps:", { name: state.store?.name || "" }),
    });
  });

  const fitStatValues = () => {
    container.querySelectorAll(".ez-stat-grid .stat-value, .ez-db-hero-value").forEach((el) => {
      el.style.fontSize = "";
      let size = parseFloat(getComputedStyle(el).fontSize) || 24;
      let guard = 0;
      while (el.scrollWidth > el.clientWidth + 0.5 && size > 8 && guard < 100) {
        size = Math.max(8, size - 0.5);
        el.style.fontSize = `${size}px`;
        guard++;
      }
    });
  };
  fitStatValues();
  requestAnimationFrame(fitStatValues);
  if (document.fonts?.ready) document.fonts.ready.then(() => { if (!overviewDisposed) fitStatValues(); });
  if (typeof ResizeObserver !== "undefined") {
    const lastW = new Map();
    statsResizeObs = new ResizeObserver((entries) => {
      let changed = false;
      entries.forEach((e) => {
        const w = Math.round(e.contentRect.width);
        if (lastW.get(e.target) !== w) { lastW.set(e.target, w); changed = true; }
      });
      if (changed) fitStatValues();
    });
    container.querySelectorAll(".ez-stat-grid, .ez-db-hero-stats").forEach((el) => statsResizeObs.observe(el));
  }

  const loadRecentOrders = async (page, limit) => {
    const my = ++recentSeq;
    try {
      const res = await api(`/orders?page=${page}&limit=${limit}`);
      if (my !== recentSeq) return;
      recentOrders = res.orders || [];
      recentMeta = res.meta || { page, limit, total: recentOrders.length, pages: 1 };
      renderRecentOrders();
    } catch (err) { if (my === recentSeq) toast(err.message || t("Gagal memuat pesanan"), "error"); }
  };
  const renderRecentOrders = () => {
    const wrap = container.querySelector("#overview-recent-orders-wrap");
    if (!wrap) return;
    const table = recentOrders.length ? `<table>
      <thead><tr><th>${esc(t("Pesanan"))}</th><th>${esc(t("Pelanggan"))}</th><th>${esc(t("Total"))}</th><th>${esc(t("Status"))}</th></tr></thead>
      <tbody>${recentOrders.map((o) => `<tr>
        <td><div class="strong">${esc(o.order_number)}</div><div class="small muted">${formatDate(o.created_at, true)}</div></td>
        <td>${esc(o.customer?.name || o.shipping_name || "-")}</td>
        <td class="strong">${rupiah(o.total)}</td>
        <td>${statusBadge(o.status, o)}</td>
      </tr>`).join("")}</tbody>
    </table>` : emptyState(t("Belum ada pesanan"), "", "clipboard-list");
    wrap.innerHTML = `${recentOrders.length ? `<div class="table-wrap"><div id="overview-recent-tabulator"></div></div>` : table}<div id="overview-recent-pager">${recentMeta.total ? pagerHtml(recentMeta, { pageSizes: [5, 10, 20], label: t("pesanan"), compact: true }) : ""}</div>`;
    renderIcons(wrap);
    bindPager(wrap.querySelector("#overview-recent-pager"), recentMeta, {
      onPage: (p) => loadRecentOrders(p, recentLimit),
      onSize: (n) => { recentLimit = n; loadRecentOrders(1, n); },
    });
    if (recentOrders.length) enhanceHtmlTable(wrap.querySelector("#overview-recent-tabulator"), table);
  };
  const loadLowStock = async (page, limit) => {
    const my = ++lowSeq;
    try {
      const res = await api(`/products?low_stock=true&page=${page}&limit=${limit}`);
      if (my !== lowSeq) return;
      lowProducts = res.products || [];
      lowMeta = res.meta || { page, limit, total: lowProducts.length, pages: 1 };
      renderLowStock();
    } catch (err) { if (my === lowSeq) toast(err.message || t("Gagal memuat stok menipis"), "error"); }
  };
  const renderLowStock = () => {
    const wrap = container.querySelector("#overview-low-stock-wrap");
    if (!wrap) return;
    const rows = lowProducts.length ? lowProducts.map((p) => `<div class="flex items-center justify-between gap-2">
      <div><div class="strong small">${esc(p.name)}</div>${p.sku ? `<div class="tiny muted">${esc(p.sku)}</div>` : ""}</div>
      <span class="badge ${p.total_stock <= 0 ? "badge-danger" : "badge-warning"}">${p.total_stock <= 0 ? esc(t("Habis")) : `${p.total_stock} ${esc(t("tersisa"))}`}</span>
    </div>`).join("") : `<div class="small muted">${esc(t("Semua stok aman."))}</div>`;
    wrap.innerHTML = `${rows}<div id="overview-low-pager">${lowMeta.total ? pagerHtml(lowMeta, { pageSizes: [lowLimit], label: t("produk"), compact: true }) : ""}</div>`;
    const pager = wrap.querySelector("#overview-low-pager");
    pager?.querySelector(".pager-info")?.remove();
    pager?.querySelector(".pager-size")?.remove();
    bindPager(pager, lowMeta, {
      onPage: (p) => loadLowStock(p, lowLimit),
    });
  };
  renderRecentOrders();
  renderLowStock();

  const overviewChartEl = container.querySelector("#overview-sales-chart");
  if (overviewChartEl && bars.length) {
    mountSalesChart(overviewChartEl, {
      bars,
      visible: () => !overviewDisposed && container.isConnected && overviewChartEl.isConnected,
    }).then((inst) => {
      if (inst && !overviewDisposed) overviewChart = inst;
      else if (inst) { try { inst.destroy(); } catch {} }
    });
  }
}

/* ---------- Store Settings ---------- */

async function renderStoreSettings(container) {
  const data = await api("/store");
  const store = data.store;
  state.store = store;
  const layout = store.layout || {};
  const social = layout.social_links || {};
  const businessCategories = await loadBusinessCategories();
  const categories = businessCategories.map((c) => c.name);
  const findBusinessCategory = (name) => businessCategories.find((c) => c.name === name);
  const subcategoryOptionsHtml = (categoryName, selected = "") => {
    const subs = findBusinessCategory(categoryName)?.subcategories || [];
    const placeholder = subs.length ? t("Pilih subkategori") : t("Pilih kategori usaha terlebih dahulu");
    return `<option value="">${esc(placeholder)}</option>`
      + subs.map((s) => `<option value="${esc(s)}" ${selected === s ? "selected" : ""}>${esc(t(s))}</option>`).join("");
  };
  const canManage = Boolean(state.user && state.user.role !== "staff");
  const ownerOnlyNote = `<div class="alert">${esc(t("Hanya pemilik toko yang dapat mengubah pengaturan metode pembayaran, FAQ, dan kebijakan transaksi."))}</div>`;
  container.innerHTML = `
    ${pageHeader(
      t("Toko Saya"),
      t("Kelola profil toko, tampilan landing page, metode pembayaran, FAQ, dan kebijakan transaksi."),
      `${store.is_online !== false
        ? `<a class="btn btn-secondary" href="/toko/${encodeURIComponent(store.slug)}" target="_blank" rel="noopener">${icon("external-link")} ${esc(t("Lihat Toko"))}</a>`
        : `<span class="btn btn-secondary" style="opacity:.7;cursor:default" title="${esc(t("Toko sedang offline (private)"))}">${icon("eye-off")} ${esc(t("Toko Offline (Private)"))}</span>`}`,
      { actionsId: "store-view-action" }
    )}
    <div class="tabs">
      <button class="tab active" data-tab="profile">${esc(t("Profil Toko"))}</button>
      <button class="tab" data-tab="layout">${esc(t("Landing Page"))}</button>
      <button class="tab" data-tab="payment">${esc(t("Metode Pembayaran"))}</button>
      <button class="tab" data-tab="faq">${esc(t("FAQ Toko"))}</button>
      <button class="tab" data-tab="policies">${esc(t("Kebijakan Transaksi"))}</button>
      ${canManage ? `<button class="tab" data-tab="audit">${esc(t("Riwayat Perubahan"))}</button>` : ""}
    </div>
    <div id="store-visibility-card" class="card card-pad stack" data-panel="profile">
      <div class="flex justify-between items-center flex-wrap gap-2">
        <div class="stack" style="gap:.35rem">
          <div class="flex items-center gap-1 flex-wrap">
            <strong>${esc(t("Status Toko"))}</strong>
            ${store.is_online !== false
              ? `<span class="badge badge-success" id="store-visibility-badge">${icon("globe")} ${esc(t("Online • Publik"))}</span>`
              : `<span class="badge badge-neutral" id="store-visibility-badge">${icon("eye-off")} ${esc(t("Offline • Private"))}</span>`}
          </div>
          <div class="small muted" id="store-visibility-desc">${esc(store.is_online !== false
            ? t("Toko tampil di pencarian produk dan dapat diakses publik melalui halaman toko.")
            : t("Toko hanya dapat digunakan secara internal. Tidak muncul di pencarian produk dan halaman toko publik tidak dapat diakses."))}</div>
        </div>
        ${canManage ? `<button type="button" class="btn ${store.is_online !== false ? "btn-secondary" : "btn-primary"}" id="toggle-visibility-btn">${icon(store.is_online !== false ? "eye-off" : "globe")} ${esc(store.is_online !== false ? t("Ubah ke Offline") : t("Ubah ke Online"))}</button>` : ""}
      </div>
      <div class="alert" style="font-size:.82rem">${esc(t("Mode online bersifat publik (dapat dicari di website). Mode offline bersifat private: toko, produk, checkout, dan pelacakan pesanan tidak dapat diakses publik, namun seluruh fitur manajemen internal tetap berjalan."))}</div>
    </div>
    <form id="store-profile-form" class="card card-pad stack" data-panel="profile" novalidate>
      <div id="profile-error" class="form-error hidden"></div>
      <div class="form-grid">
        <div class="field"><label class="label">${esc(t("Nama toko"))} *</label><input class="input" name="name" required minlength="2" maxlength="160" value="${esc(store.name)}"></div>
        <div class="field"><label class="label">${esc(t("Slug Toko"))}</label><input class="input" name="slug" value="${esc(store.slug)}" disabled><span class="help">/toko/${esc(store.slug)} • ${esc(t("Slug dibuat otomatis dan tidak dapat diubah."))}</span></div>
        <div class="field"><label class="label">${esc(t("Kategori usaha"))}</label>
          <select class="select" name="category"><option value="">${esc(t("Pilih kategori usaha"))}</option>${categories.map((c) => `<option value="${esc(c)}" ${store.category === c ? "selected" : ""}>${esc(t(c))}</option>`).join("")}</select></div>
        <div class="field"><label class="label">${esc(t("Subkategori usaha"))}</label>
          <select class="select" name="subcategory" ${findBusinessCategory(store.category)?.subcategories?.length ? "" : "disabled"}>${subcategoryOptionsHtml(store.category, store.subcategory || "")}</select>
          <span class="help">${esc(t("Opsional, sesuai kategori usaha yang dipilih."))}</span></div>
        <div class="field ez-pickr" data-palette="blue">
          <label class="label" for="store-theme-color">${esc(t("Warna Tema"))}</label>
          <div class="ez-pk-anchor-wrap">
            <div id="store-theme-color-pickr" class="ez-pk-picker-mount" aria-label="${esc(t("Pilih warna tema"))}"></div>
            <input type="hidden" id="store-theme-color" name="theme_color" value="${esc(store.theme_color || "#2563eb")}" data-touched="1" data-error="">
            <span class="ez-pk-meta" id="store-theme-color-value">${esc(store.theme_color || "#2563eb")}</span>
          </div>
        </div>
        <div class="field full"><label class="label">${esc(t("Deskripsi"))}</label><textarea class="textarea" name="description" rows="3">${esc(store.description || "")}</textarea></div>
        <div class="field"><label class="label">${esc(t("Telepon"))}</label><input class="input" name="phone" value="${esc(store.phone || "")}"></div>
        <div class="field"><label class="label">${esc(t("Email"))}</label><input class="input" type="email" name="email" value="${esc(store.email || "")}"></div>
        <div class="field full"><label class="label">${esc(t("Alamat"))}</label><textarea class="textarea" name="address" rows="2">${esc(store.address || "")}</textarea></div>
        <div class="field"><label class="label">${esc(t("Kota"))}</label><input class="input" name="city" value="${esc(store.city || "")}"></div>
        <div class="field"><label class="label">${esc(t("Provinsi"))}</label><input class="input" name="province" value="${esc(store.province || "")}"></div>
        <div class="field"><label class="label">${esc(t("Kode Pos"))}</label><input class="input" name="postal_code" value="${esc(store.postal_code || "")}"></div>
        <div class="field"></div>
        <div class="full">${imageField("logo_url", "Logo Toko", store.logo_url || "")}</div>
        <div class="full">${imageField("banner_url", "Banner Toko", store.banner_url || "")}</div>
      </div>
      <div class="flex justify-between items-center flex-wrap gap-2">
        <span class="small muted">${esc(t("Perubahan langsung tampil di halaman toko publik."))}</span>
        <button class="btn btn-primary" type="submit">${icon("save")} ${esc(t("Simpan Perubahan"))}</button>
      </div>
    </form>

    <form id="store-layout-form" class="card card-pad stack hidden" data-panel="layout" novalidate>
      <div id="layout-error" class="form-error hidden"></div>
      <div class="form-grid">
        <div class="field full"><label class="label">${esc(t("Template Toko"))}</label>
          <select class="select" name="template" id="store-template-select">
            <option value="classic" ${(layout.template || "classic") === "classic" ? "selected" : ""}>${esc(t("Klasik"))}</option>
            <option value="minimal" ${layout.template === "minimal" ? "selected" : ""}>${esc(t("Minimalis"))}</option>
            <option value="bold" ${layout.template === "bold" ? "selected" : ""}>${esc(t("Berani"))}</option>
          </select>
          <span class="help">${esc(t("Pilih template tampilan halaman toko publik."))}</span>
          <div class="small muted" style="margin-top:.25rem">
            <div>${esc(t("Klasik: tampilan standar EazZy Apps dengan hero gelap dan kartu produk modern."))}</div>
            <div>${esc(t("Minimalis: tampilan bersih dan ringan tanpa bayangan dan efek latar."))}</div>
            <div>${esc(t("Berani: tampilan kontras dengan aksen warna tegas dan kartu produk tebal."))}</div>
          </div>
        </div>
        <div class="field full"><label class="label">${esc(t("Judul Hero"))}</label><input class="input" name="hero_title" value="${esc(layout.hero_title || "")}" placeholder="${esc(t("Selamat datang di toko kami"))}"></div>
        <div class="field full"><label class="label">${esc(t("Subjudul Hero"))}</label><textarea class="textarea" name="hero_subtitle" rows="2">${esc(layout.hero_subtitle || "")}</textarea></div>
        <div class="field full"><label class="label">${esc(t("Pengumuman"))}</label><input class="input" name="announcement" value="${esc(layout.announcement || "")}" placeholder="${esc(t("Contoh: Gratis ongkir untuk pembelian di atas Rp 100.000"))}"></div>
        <div class="field full">${imageField("hero_image_url", "Gambar Hero", layout.hero_image_url || "")}</div>
        <div class="field full"><label class="label">${esc(t("Judul Tentang"))}</label><input class="input" name="about_title" value="${esc(layout.about_title || "")}"></div>
        <div class="field full"><label class="label">${esc(t("Teks Tentang"))}</label><textarea class="textarea" id="store-about-editor" name="about_text" rows="4">${esc(layout.about_text || "")}</textarea><span class="help">${esc(t("Dapat menggunakan format tebal, miring, daftar, dan tautan."))}</span></div>
      </div>
      <div class="divider"></div>
      <h4 style="margin:0">${esc(t("Media Sosial"))}</h4>
      <div class="form-grid">
        <div class="field"><label class="label">Instagram</label><input class="input" name="social_instagram" value="${esc(social.instagram || "")}" placeholder="https://instagram.com/..."></div>
        <div class="field"><label class="label">Facebook</label><input class="input" name="social_facebook" value="${esc(social.facebook || "")}" placeholder="https://facebook.com/..."></div>
        <div class="field"><label class="label">TikTok</label><input class="input" name="social_tiktok" value="${esc(social.tiktok || "")}" placeholder="https://tiktok.com/@..."></div>
        <div class="field"><label class="label">WhatsApp</label><input class="input" name="social_whatsapp" value="${esc(social.whatsapp || "")}" placeholder="https://wa.me/62..."></div>
      </div>
      <div class="flex justify-end"><button class="btn btn-primary" type="submit">${icon("save")} ${esc(t("Simpan Perubahan"))}</button></div>
    </form>

    <div class="card card-pad stack hidden" data-panel="payment" id="store-payment-panel">
      ${canManage ? "" : ownerOnlyNote}
      <div class="flex justify-between items-center flex-wrap gap-2">
        <div class="flex gap-1 flex-wrap grow items-center">
          <div class="search-box" style="flex:1;min-width:220px">${icon("search")}<input class="input" id="pay-search" type="search" placeholder="${esc(t("Cari metode pembayaran..."))}" aria-label="${esc(t("Cari metode pembayaran..."))}"></div>
          <select class="select" id="pay-status" style="width:auto;min-width:150px" aria-label="${esc(t("Status"))}"><option value="">${esc(t("Semua Status"))}</option><option value="active">${esc(t("Aktif"))}</option><option value="inactive">${esc(t("Nonaktif"))}</option></select>
          <select class="select" id="pay-type" style="width:auto;min-width:170px" aria-label="${esc(t("Jenis Metode"))}"><option value="">${esc(t("Semua Jenis"))}</option>${["bank_transfer","qris","ewallet","cod","other"].map((v) => `<option value="${v}">${esc(paymentMethodTypeLabel(v))}</option>`).join("")}</select>
          <select class="select" id="pay-sort" style="width:auto;min-width:150px" aria-label="${esc(t("Urutkan"))}"><option value="order">${esc(t("Urutan Tampil"))}</option><option value="name">${esc(t("Nama A-Z"))}</option><option value="newest">${esc(t("Terbaru"))}</option><option value="oldest">${esc(t("Terlama"))}</option></select>
        </div>
        ${canManage ? `<button type="button" class="btn btn-primary" id="add-pay-btn">${icon("plus")} ${esc(t("Tambah Metode"))}</button>` : ""}
      </div>
      <div id="pay-table"></div>
    </div>

    <div class="card card-pad stack hidden" data-panel="faq" id="store-faq-panel">
      ${canManage ? "" : ownerOnlyNote}
      <div class="flex justify-between items-center flex-wrap gap-2">
        <div class="flex gap-1 flex-wrap grow items-center">
          <div class="search-box" style="flex:1;min-width:220px">${icon("search")}<input class="input" id="faq-search" type="search" placeholder="${esc(t("Cari FAQ..."))}" aria-label="${esc(t("Cari FAQ..."))}"></div>
          <select class="select" id="faq-status" style="width:auto;min-width:150px" aria-label="${esc(t("Status"))}"><option value="">${esc(t("Semua Status"))}</option><option value="active">${esc(t("Aktif"))}</option><option value="inactive">${esc(t("Nonaktif"))}</option></select>
          <select class="select" id="faq-sort" style="width:auto;min-width:160px" aria-label="${esc(t("Urutkan"))}"><option value="order">${esc(t("Urutan Tampil"))}</option><option value="question">${esc(t("Pertanyaan"))}</option><option value="newest">${esc(t("Terbaru"))}</option><option value="oldest">${esc(t("Terlama"))}</option></select>
        </div>
        ${canManage ? `<button type="button" class="btn btn-primary" id="add-faq-btn">${icon("plus")} ${esc(t("Tambah FAQ"))}</button>` : ""}
      </div>
      <div id="faq-table"></div>
    </div>

    <form id="store-policies-form" class="card card-pad stack hidden" data-panel="policies" novalidate>
      ${canManage ? "" : ownerOnlyNote}
      <div class="alert">${esc(t("Kebijakan pengiriman, retur, garansi, pembatalan, dan jam layanan yang Anda isi akan tampil di halaman toko, checkout, dan dokumen pesanan."))}</div>
      <div id="policies-error" class="form-error hidden"></div>
      <div class="form-grid">
        <div class="field full"><label class="label">${esc(t("Kebijakan Pengiriman"))}</label><textarea class="textarea" name="shipping_policy" rows="3" maxlength="4000" ${canManage ? "" : "disabled"}>${esc(store.shipping_policy || "")}</textarea></div>
        <div class="field full"><label class="label">${esc(t("Retur & Pengembalian Dana"))}</label><textarea class="textarea" name="return_policy" rows="3" maxlength="4000" ${canManage ? "" : "disabled"}>${esc(store.return_policy || "")}</textarea></div>
        <div class="field full"><label class="label">${esc(t("Garansi"))}</label><textarea class="textarea" name="warranty_policy" rows="3" maxlength="4000" ${canManage ? "" : "disabled"}>${esc(store.warranty_policy || "")}</textarea></div>
        <div class="field full"><label class="label">${esc(t("Pembatalan Pesanan"))}</label><textarea class="textarea" name="cancellation_policy" rows="3" maxlength="4000" ${canManage ? "" : "disabled"}>${esc(store.cancellation_policy || "")}</textarea></div>
        <div class="field full"><label class="label">${esc(t("Jam Layanan & Kontak"))}</label><input class="input" name="contact_hours" maxlength="200" value="${esc(store.contact_hours || "")}" ${canManage ? "" : "disabled"}></div>
      </div>
      <div class="alert" style="font-size:.82rem">${esc(t("EazZy Apps hanya menyediakan halaman toko online dan pencatatan pesanan. EazZy Apps bukan pihak dalam transaksi, tidak menampung dana, dan tidak mengambil potongan transaksi. Pembayaran dilakukan langsung oleh pembeli kepada toko melalui metode pembayaran yang dikelola pemilik toko."))}</div>
      ${canManage ? `<div class="flex justify-end"><button class="btn btn-primary" type="submit" id="save-policies-btn">${icon("save")} ${esc(t("Simpan Perubahan"))}</button></div>` : ""}
    </form>

    ${canManage ? `<div class="card card-pad stack hidden" data-panel="audit" id="store-audit-panel">
      <div class="small muted">${esc(t("Catatan aktivitas perubahan metode pembayaran, FAQ, dan kebijakan transaksi toko."))}</div>
      <div id="audit-table"></div>
    </div>` : ""}`;
  renderIcons(container);
  bindImageFields(container);
  const storeCategorySelect = container.querySelector('#store-profile-form select[name="category"]');
  const storeSubcategorySelect = container.querySelector('#store-profile-form select[name="subcategory"]');
  const syncStoreSubcategories = (value, selected = "") => {
    if (!storeSubcategorySelect) return;
    const subs = findBusinessCategory(value)?.subcategories || [];
    const placeholder = subs.length ? t("Pilih subkategori") : t("Pilih kategori usaha terlebih dahulu");
    setTomSelectOptions(
      storeSubcategorySelect,
      [
        { value: "", label: placeholder },
        ...subs.map((s) => ({ value: s, label: t(s) })),
      ],
      { value: selected || "", disabled: !subs.length },
    );
  };
  if (storeCategorySelect) {
    storeCategorySelect.addEventListener("change", () => {
      if (storeCategorySelect._tomSelect) return;
      syncStoreSubcategories(storeCategorySelect.value);
    });
    enhanceTomSelect(storeCategorySelect, {
      placeholder: t("Pilih kategori usaha"),
      searchField: ["text"],
      onChange: (value) => syncStoreSubcategories(value),
    });
  }
  if (storeSubcategorySelect) {
    enhanceTomSelect(storeSubcategorySelect, {
      placeholder: t("Pilih subkategori"),
      searchField: ["text"],
    });
    syncStoreSubcategories(storeCategorySelect?.value || store.category, store.subcategory || "");
  }
  const templateSelect = container.querySelector("#store-template-select");
  let templateSelectEnhanced = false;
  const initTemplateSelect = () => {
    if (templateSelectEnhanced || !templateSelect) return;
    templateSelectEnhanced = true;
    enhanceTomSelect(templateSelect, { controlInput: null, placeholder: t("Template Toko") });
  };

  const colorHost = container.querySelector("#store-theme-color-pickr");
  const colorInput = container.querySelector("#store-theme-color");
  const colorLabel = container.querySelector("#store-theme-color-value");
  const initialColor = colorInput?.value || "#2563eb";
  let PickrCtor = window.Pickr || null;
  if (colorHost && colorInput && !PickrCtor) {
    try { PickrCtor = await ensureVendor("pickr"); }
    catch (err) { console.warn("[pickr]", err); }
  }
  if (colorHost && colorInput && PickrCtor) {
    const syncColor = (color) => {
      if (!color) return;
      const hex = color.toHEXA().toString().slice(0, 7).toUpperCase();
      colorInput.value = hex;
      if (colorLabel) colorLabel.textContent = hex;
    };
    try {
      const pickr = PickrCtor.create({
        el: colorHost,
        theme: "classic",
        appClass: "ez-pk-app",
        default: initialColor,
        defaultRepresentation: "HEX",
        position: "bottom-start",
        components: {
          preview: true,
          opacity: true,
          hue: true,
          interaction: { hex: true, rgba: true, hsla: true, hsva: true, input: true, clear: false, save: true },
        },
      });
      pickr.on("change", syncColor);
      pickr.on("save", (color) => {
        syncColor(color);
        pickr.hide();
      });
      captureCleanup(() => { try { pickr.destroy(); } catch {} });
    } catch (err) {
      console.error("[Pickr]", err);
    }
  } else if (colorHost && colorInput) {
    const native = document.createElement("input");
    native.type = "color";
    native.className = "input";
    native.value = initialColor;
    native.style.cssText = "padding:4px;height:42px;max-width:120px";
    native.addEventListener("input", () => {
      colorInput.value = native.value;
      if (colorLabel) colorLabel.textContent = native.value;
    });
    colorHost.replaceWith(native);
  }

  const aboutTextarea = container.querySelector("#store-about-editor");
  let aboutEditorStarted = false;
  const tinyThemeTokens = () => {
    const cs = getComputedStyle(document.body);
    const val = (name, fallback) => (cs.getPropertyValue(name) || "").trim() || fallback;
    return {
      dark: document.documentElement.getAttribute("data-theme") === "dark",
      surface: val("--ez-db-surface", "#ffffff"),
      surfaceSoft: val("--ez-db-surface-soft", "#f8fafc"),
      surfaceRaised: val("--ez-db-surface-raised", "#f1f5f9"),
      border: val("--ez-db-border", "#e2e8f0"),
      text: val("--ez-db-text", "#0f172a"),
      textBody: val("--ez-db-text-body", "#334155"),
      accent: val("--ez-db-accent", "#2563eb"),
      accentStrong: val("--ez-db-accent-strong", "#1d4ed8"),
    };
  };
  const tinyContentStyle = () => {
    const c = tinyThemeTokens();
    return `
      html { background-color: ${c.surface}; }
      body { margin: 1rem; font-family: Inter, system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 15px; line-height: 1.6; background-color: ${c.surface}; color: ${c.textBody}; }
      h1, h2, h3, h4, h5, h6 { color: ${c.text}; }
      a { color: ${c.accent}; text-decoration: underline; }
      a:hover { color: ${c.accentStrong}; }
      blockquote { margin: 1rem 0; padding: .5rem 1rem; border-left: 3px solid ${c.accent}; background-color: ${c.surfaceSoft}; color: ${c.textBody}; }
      code { background-color: ${c.surfaceRaised}; color: ${c.text}; border-radius: 4px; padding: .1rem .3rem; }
      pre { background-color: ${c.surfaceSoft}; color: ${c.text}; border: 1px solid ${c.border}; border-radius: 8px; padding: .75rem; }
      hr { border: 0; border-top: 1px solid ${c.border}; }
      table[border] td, table[border] th { border-color: ${c.border}; }
      img { max-width: 100%; height: auto; }
    `;
  };
  const syncTinyContentTheme = (editor) => {
    try {
      const doc = editor.getDoc();
      if (!doc || !doc.head) return;
      const c = tinyThemeTokens();
      let style = doc.getElementById("ez-tinymce-theme");
      if (!style) {
        style = doc.createElement("style");
        style.id = "ez-tinymce-theme";
        doc.head.appendChild(style);
      }
      style.textContent = tinyContentStyle();
      doc.documentElement.style.colorScheme = c.dark ? "dark" : "light";
      if (doc.body) {
        doc.body.style.backgroundColor = c.surface;
        doc.body.style.color = c.textBody;
      }
    } catch {}
  };
  captureCleanup(() => {
    if (window.tinymce && aboutTextarea?.id) {
      try {
        const ed = window.tinymce.get(aboutTextarea.id);
        if (ed) ed.remove();
      } catch {}
    }
  });
  const ensureAboutEditor = () => {
    if (aboutEditorStarted || !aboutTextarea) return;
    aboutEditorStarted = true;
    ensureVendor("tinymce").then((tinymce) => {
      if (!aboutTextarea.isConnected) return;
      const existing = tinymce.get(aboutTextarea.id);
      if (existing) return;
      const config = {
        selector: `#${aboutTextarea.id}`,
        base_url: "/assets/vendor/tinymce",
        suffix: ".min",
        license_key: "gpl",
        menubar: false,
        branding: false,
        promotion: false,
        height: 260,
        plugins: "lists link code",
        toolbar: "undo redo | bold italic | bullist numlist | link | removeformat | code",
        content_css: "default",
        content_style: tinyContentStyle(),
        skin: "oxide",
        setup(editor) {
          editor.on("change input undo redo", () => editor.save());
          editor.on("init", () => {
            syncTinyContentTheme(editor);
            try {
              const observer = new MutationObserver(() => syncTinyContentTheme(editor));
              observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
              editor.on("remove", () => observer.disconnect());
            } catch {}
          });
        },
      };
      if (state.lang !== "en") config.language = "id";
      try {
        Promise.resolve(tinymce.init(config)).catch((err) => console.warn("[tinymce]", err));
      } catch (err) {
        console.warn("[tinymce]", err);
      }
    }).catch((err) => console.warn("[tinymce]", err));
  };

  container.querySelectorAll(".tabs .tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      container.querySelectorAll(".tabs .tab").forEach((el) => el.classList.toggle("active", el === tab));
      container.querySelectorAll("[data-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.panel !== tab.dataset.tab));
      if (tab.dataset.tab === "layout") { ensureAboutEditor(); initTemplateSelect(); }
      if (tab.dataset.tab === "payment") initPaymentPanel();
      if (tab.dataset.tab === "faq") initFaqPanel();
      if (tab.dataset.tab === "audit") initAuditPanel();
      requestAnimationFrame(() => {
        container.querySelectorAll("[data-panel]:not(.hidden) .ez-tabulator-host").forEach((host) => {
          const table = host._ezTabulator;
          if (!table) return;
          try { table.redraw(true); } catch {}
        });
      });
    });
  });

  container.querySelector("#toggle-visibility-btn")?.addEventListener("click", async (e) => {
    if (!canManage) return;
    const btn = e.currentTarget;
    const nextOnline = store.is_online === false;
    const ok = await confirmDialog({
      title: nextOnline ? t("Ubah Toko ke Online?") : t("Ubah Toko ke Offline?"),
      message: nextOnline
        ? t("Toko akan bersifat publik: tampil di pencarian produk dan halaman toko dapat diakses siapa saja.")
        : t("Toko akan bersifat private: tidak muncul di pencarian produk dan halaman toko publik, checkout, serta pelacakan pesanan tidak dapat diakses publik. Fitur internal toko tetap berjalan."),
      confirmText: nextOnline ? t("Ubah ke Online") : t("Ubah ke Offline"),
      danger: !nextOnline,
    });
    if (!ok) return;
    setButtonLoading(btn, true);
    try {
      const res = await api("/store", { method: "PUT", body: { is_online: nextOnline } });
      store.is_online = res.store.is_online;
      state.store = res.store;
      const online = store.is_online !== false;
      const card = container.querySelector("#store-visibility-card");
      const badge = container.querySelector("#store-visibility-badge");
      if (badge) {
        badge.className = `badge ${online ? "badge-success" : "badge-neutral"}`;
        badge.innerHTML = `${icon(online ? "globe" : "eye-off")} ${esc(t(online ? "Online • Publik" : "Offline • Private"))}`;
      }
      const desc = container.querySelector("#store-visibility-desc");
      if (desc) {
        desc.textContent = t(online
          ? "Toko tampil di pencarian produk dan dapat diakses publik melalui halaman toko."
          : "Toko hanya dapat digunakan secara internal. Tidak muncul di pencarian produk dan halaman toko publik tidak dapat diakses.");
      }
      const action = container.querySelector("#store-view-action");
      if (action) {
        action.innerHTML = online
          ? `<a class="btn btn-secondary" href="/toko/${encodeURIComponent(store.slug)}" target="_blank" rel="noopener">${icon("external-link")} ${esc(t("Lihat Toko"))}</a>`
          : `<span class="btn btn-secondary" style="opacity:.7;cursor:default" title="${esc(t("Toko sedang offline (private)"))}">${icon("eye-off")} ${esc(t("Toko Offline (Private)"))}</span>`;
      }
      const nav = document.querySelector(".sidebar-nav");
      if (nav) {
        const storeHref = `/toko/${encodeURIComponent(store.slug)}`;
        const link = [...nav.querySelectorAll("a")].find((a) => {
          const text = (a.textContent || "").trim();
          return a.getAttribute("href") === storeHref || text === t("Toko Offline (Private)");
        });
        if (link) {
          link.setAttribute("href", online ? storeHref : "/app/toko");
          if (online) {
            link.setAttribute("target", "_blank");
            link.setAttribute("rel", "noopener");
          } else {
            link.removeAttribute("target");
            link.removeAttribute("rel");
          }
          link.innerHTML = online
            ? `${icon("external-link")} <span class="sidebar-link-text">${esc(t("Lihat Toko"))}</span>`
            : `${icon("eye-off")} <span class="sidebar-link-text">${esc(t("Toko Offline (Private)"))}</span>`;
        }
      }
      if (btn) {
        btn.disabled = false;
        delete btn.dataset.orig;
        btn.className = `btn ${online ? "btn-secondary" : "btn-primary"}`;
        btn.innerHTML = `${icon(online ? "eye-off" : "globe")} ${esc(t(online ? "Ubah ke Offline" : "Ubah ke Online"))}`;
      }
      if (card) renderIcons(card);
      if (action) renderIcons(action);
      if (nav) renderIcons(nav);
      toast(t(online ? "Toko sekarang online (publik)" : "Toko sekarang offline (private)"), "success");
    } catch (err) {
      toast(err.message || t("Terjadi kesalahan"), "error");
      setButtonLoading(btn, false);
    }
  });

  const profileForm = container.querySelector("#store-profile-form");
  profileForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = profileForm.querySelector("#profile-error");
    errBox.classList.add("hidden");
    const fd = new FormData(profileForm);
    const body = {};
    for (const key of ["name", "slug", "category", "subcategory", "description", "phone", "email", "address", "city", "province", "postal_code", "theme_color", "logo_url", "banner_url"]) {
      const val = String(fd.get(key) || "").trim();
      body[key] = val || null;
    }
    body.name = String(fd.get("name") || "").trim();
    body.slug = store.slug;
    const btn = profileForm.querySelector('button[type="submit"]');
    setButtonLoading(btn, true);
    try {
      const res = await api("/store", { method: "PUT", body });
      state.store = res.store;
      toast(t("Perubahan tersimpan"), "success");
      const nameEl = document.querySelector(".sidebar-store strong");
      if (nameEl) nameEl.textContent = res.store.name;
      const subEl = document.querySelector(".topbar-sub");
      if (subEl) subEl.textContent = res.store.name;
      setButtonLoading(btn, false);
    } catch (err) {
      const msg = err.message || t("Terjadi kesalahan");
      errBox.textContent = msg;
      errBox.classList.remove("hidden");
      toast(msg, "error");
      setButtonLoading(btn, false);
    }
  });

  const layoutForm = container.querySelector("#store-layout-form");
  layoutForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = layoutForm.querySelector("#layout-error");
    errBox.classList.add("hidden");
    if (window.tinymce && aboutTextarea?.id) {
      try {
        const ed = window.tinymce.get(aboutTextarea.id);
        if (ed) ed.save();
      } catch {}
    }
    const fd = new FormData(layoutForm);
    const body = {
      template: String(fd.get("template") || "classic"),
      hero_title: String(fd.get("hero_title") || "").trim() || null,
      hero_subtitle: String(fd.get("hero_subtitle") || "").trim() || null,
      hero_image_url: String(fd.get("hero_image_url") || "").trim() || null,
      announcement: String(fd.get("announcement") || "").trim() || null,
      about_title: String(fd.get("about_title") || "").trim() || null,
      about_text: String(fd.get("about_text") || "").trim() || null,
      social_links: {
        instagram: String(fd.get("social_instagram") || "").trim(),
        facebook: String(fd.get("social_facebook") || "").trim(),
        tiktok: String(fd.get("social_tiktok") || "").trim(),
        whatsapp: String(fd.get("social_whatsapp") || "").trim(),
      },
    };
    const btn = layoutForm.querySelector('button[type="submit"]');
    setButtonLoading(btn, true);
    try {
      const res = await api("/store/layout", { method: "PUT", body });
      if (state.store) state.store.layout = res.layout;
      toast(t("Perubahan tersimpan"), "success");
      setButtonLoading(btn, false);
    } catch (err) {
      const msg = err.message || t("Terjadi kesalahan");
      errBox.textContent = msg;
      errBox.classList.remove("hidden");
      toast(msg, "error");
      setButtonLoading(btn, false);
    }
  });

  const policiesForm = container.querySelector("#store-policies-form");
  policiesForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!canManage) return;
    const errBox = policiesForm.querySelector("#policies-error");
    errBox.classList.add("hidden");
    const fd = new FormData(policiesForm);
    const body = {};
    for (const key of ["shipping_policy", "return_policy", "warranty_policy", "cancellation_policy", "contact_hours"]) {
      body[key] = String(fd.get(key) || "").trim() || null;
    }
    const btn = policiesForm.querySelector("#save-policies-btn");
    setButtonLoading(btn, true);
    try {
      const res = await api("/store/policies", { method: "PUT", body });
      state.store = res.store || state.store;
      toast(t("Kebijakan transaksi berhasil disimpan"), "success");
      setButtonLoading(btn, false);
    } catch (err) {
      const msg = err.message || t("Terjadi kesalahan");
      errBox.textContent = msg;
      errBox.classList.remove("hidden");
      toast(msg, "error");
      setButtonLoading(btn, false);
    }
  });

  let payInit = false;
  function initPaymentPanel() {
    if (payInit) return;
    const panel = container.querySelector("#store-payment-panel");
    if (!panel) return;
    payInit = true;
    const canManagePay = Boolean(state.user && state.user.role !== "staff");
    let methods = [];
    let page = 1;
    let limit = 20;
    let meta = { page: 1, limit: 20, total: 0, pages: 1 };
    let search = "";
    let statusFilter = "";
    let typeFilter = "";
    let sort = "order";
    let seq = 0;
    let searchTimer = null;
    captureCleanup(() => { clearTimeout(searchTimer); seq++; });

    const statusSel = panel.querySelector("#pay-status");
    const typeSel = panel.querySelector("#pay-type");
    const sortSel = panel.querySelector("#pay-sort");
    [statusSel, typeSel, sortSel].forEach((sel) => sel && enhanceTomSelect(sel, { controlInput: null }));

    const openMethodForm = (method = null) => {
      const types = ["bank_transfer", "qris", "ewallet", "cod", "other"];
      const body = `<form id="pay-form" class="stack" novalidate>
        <div id="pay-error" class="form-error hidden"></div>
        <div class="form-grid">
          <div class="field"><label class="label">${esc(t("Nama Metode"))} *</label><input class="input" name="name" required minlength="2" maxlength="120" value="${esc(method?.name || "")}" placeholder="${esc(t("Contoh: Transfer BCA"))}"></div>
          <div class="field"><label class="label">${esc(t("Jenis Metode"))} *</label><select class="select" name="method_type" required>${types.map((v) => `<option value="${v}" ${(method?.method_type || "bank_transfer") === v ? "selected" : ""}>${esc(paymentMethodTypeLabel(v))}</option>`).join("")}</select></div>
          <div class="field"><label class="label">${esc(t("Atas Nama"))}</label><input class="input" name="account_name" maxlength="160" value="${esc(method?.account_name || "")}"></div>
          <div class="field"><label class="label">${esc(t("Nomor Rekening / Akun"))}</label><input class="input" name="account_number" maxlength="120" value="${esc(method?.account_number || "")}"></div>
          <div class="field full"><label class="label">${esc(t("Instruksi Pembayaran"))}</label><textarea class="textarea" name="instructions" rows="3" maxlength="2000" placeholder="${esc(t("Contoh: Transfer sesuai total pesanan lalu unggah bukti pembayaran."))}">${esc(method?.instructions || "")}</textarea></div>
          <div class="field full">${imageField("qr_image_url", "Gambar QRIS", method?.qr_image_url || "")}</div>
          <div class="field"><label class="label">${esc(t("Urutan Tampil"))}</label><input class="input" name="sort_order" type="number" min="-100000" max="100000" step="1" value="${method?.sort_order ?? 0}"></div>
          <div class="field"><label class="label">&nbsp;</label><label class="flex items-center gap-1 small"><input class="checkbox" type="checkbox" name="is_active" ${method ? (method.is_active ? "checked" : "") : "checked"}> ${esc(t("Aktif"))}</label></div>
        </div>
      </form>`;
      showModal({
        title: method ? t("Edit Metode") : t("Tambah Metode"),
        size: "modal-lg",
        body,
        footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
          <button type="button" class="btn btn-primary" id="save-pay-btn">${icon("save")} ${esc(t("Simpan"))}</button>`,
        onMount(modal, close) {
          renderIcons(modal);
          bindImageFields(modal);
          const typeSelect = modal.querySelector('#pay-form select[name="method_type"]');
          if (typeSelect) enhanceTomSelect(typeSelect, { controlInput: null });
          const saveBtn = modal.querySelector("#save-pay-btn");
          saveBtn.addEventListener("click", async () => {
            const form = modal.querySelector("#pay-form");
            if (!validateForm(form)) return;
            const fd = new FormData(form);
            const errBox = modal.querySelector("#pay-error");
            errBox.classList.add("hidden");
            const activeEl = form.querySelector('input[name="is_active"]');
            const bodyData = {
              name: String(fd.get("name") || "").trim(),
              method_type: String(fd.get("method_type") || "bank_transfer"),
              account_name: String(fd.get("account_name") || "").trim() || null,
              account_number: String(fd.get("account_number") || "").trim() || null,
              instructions: String(fd.get("instructions") || "").trim() || null,
              qr_image_url: String(fd.get("qr_image_url") || "").trim() || null,
              is_active: Boolean(activeEl?.checked),
              sort_order: Number(fd.get("sort_order") || 0),
            };
            setButtonLoading(saveBtn, true);
            try {
              if (method) {
                await api(`/store/payment-methods/${method.id}`, { method: "PUT", body: bodyData });
                toast(t("Metode pembayaran berhasil diperbarui"), "success");
              } else {
                await api("/store/payment-methods", { method: "POST", body: bodyData });
                toast(t("Metode pembayaran berhasil ditambahkan"), "success");
              }
              close();
              await load();
            } catch (err) {
              const msg = err.message || t("Terjadi kesalahan");
              errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error");
              setButtonLoading(saveBtn, false);
            }
          });
        },
      });
    };

    const bindTable = () => {
      const wrap = panel.querySelector("#pay-table");
      if (!wrap) return;
      let tableHtml = "";
      if (!methods.length) {
        tableHtml = emptyState(t("Belum ada metode pembayaran"), search || statusFilter || typeFilter ? t("Coba ubah filter atau kata kunci pencarian.") : t("Tambahkan metode pembayaran agar pembeli dapat memilih cara membayar langsung kepada toko Anda."), "credit-card");
      } else {
        tableHtml = `<table>
          <thead><tr>${canManagePay ? `<th style="width:36px"><input class="checkbox" type="checkbox" data-bulk-all aria-label="${esc(t("Pilih semua"))}"></th>` : ""}<th>${esc(t("Nama Metode"))}</th><th>${esc(t("Detail Pembayaran"))}</th><th class="text-right">${esc(t("Urutan"))}</th><th>${esc(t("Status"))}</th><th class="text-right">${esc(t("Aksi"))}</th></tr></thead>
          <tbody>${methods.map((m) => `<tr>
            ${canManagePay ? `<td><input class="checkbox" type="checkbox" data-bulk-id="${esc(m.id)}" aria-label="${esc(t("Pilih"))}"></td>` : ""}
            <td><div class="strong">${esc(m.name)}</div><div class="small"><span class="badge badge-primary">${esc(paymentMethodTypeLabel(m.method_type))}</span></div>${m.instructions ? `<div class="small muted mt-1" style="white-space:pre-line">${esc(m.instructions)}</div>` : ""}</td>
            <td class="small">${m.account_name ? `<div>${esc(m.account_name)}</div>` : ""}${m.account_number ? `<div class="code">${esc(m.account_number)}</div>` : ""}${m.qr_image_url ? `<div class="mt-1"><img src="${esc(m.qr_image_url)}" alt="${esc(t("Kode QR Pembayaran"))}" style="width:54px;height:54px;object-fit:contain;border:1px solid var(--border);border-radius:6px;background:#fff;padding:2px"></div>` : ""}${!m.account_name && !m.account_number && !m.qr_image_url ? `<span class="muted">-</span>` : ""}</td>
            <td class="text-right">${m.sort_order ?? 0}</td>
            <td>${m.is_active ? `<span class="badge badge-success">${esc(t("Aktif"))}</span>` : `<span class="badge badge-neutral">${esc(t("Nonaktif"))}</span>`}</td>
            <td>${canManage ? `<div class="table-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-edit-pay="${esc(m.id)}">${icon("pencil")} ${esc(t("Edit"))}</button>
              <button type="button" class="btn btn-danger btn-sm" data-del-pay="${esc(m.id)}">${icon("trash-2")}</button>
            </div>` : `<span class="muted">-</span>`}</td>
          </tr>`).join("")}</tbody>
        </table>`;
      }
      wrap.innerHTML = `${canManagePay && methods.length ? bulkBarHtml() : ""}<div class="table-wrap">${methods.length ? `<div id="pay-tabulator"></div>` : tableHtml}</div>
        <div id="pay-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("metode") }) : ""}</div>`;
      renderIcons(wrap);
      bindPager(wrap.querySelector("#pay-pager"), meta, {
        onPage: (p) => { page = p; load(); },
        onSize: (n) => { limit = n; page = 1; load(); },
      });
      if (canManagePay) {
        bindBulkSelection(wrap, {
          confirmTitle: "Hapus Metode Pembayaran?",
          confirmMessage: (n) => t("{n} metode pembayaran akan dihapus dan tidak tersedia lagi saat checkout. Pesanan lama tetap menyimpan instruksi pembayaran sebelumnya.", { n }),
          onDelete: async (ids) => {
            const res = await api("/store/payment-methods/bulk-delete", { method: "POST", body: { ids } });
            toast(t(res.message || "Metode pembayaran dihapus"), "success");
            await load();
          },
        });
      }
      if (!wrap._ezPayActions) {
        wrap._ezPayActions = true;
        wrap.addEventListener("click", async (e) => {
          const editBtn = e.target.closest?.("[data-edit-pay]");
          if (editBtn && wrap.contains(editBtn)) {
            openMethodForm(methods.find((m) => m.id === editBtn.dataset.editPay));
            return;
          }
          const delBtn = e.target.closest?.("[data-del-pay]");
          if (delBtn && wrap.contains(delBtn)) {
            const ok = await confirmDialog({ title: t("Hapus Metode Pembayaran?"), message: t("Metode ini tidak akan tersedia lagi saat checkout. Pesanan lama tetap menyimpan instruksi pembayaran sebelumnya."), confirmText: t("Hapus"), danger: true });
            if (!ok) return;
            try {
              await api(`/store/payment-methods/${delBtn.dataset.delPay}`, { method: "DELETE" });
              toast(t("Metode pembayaran dihapus"), "success");
              await load();
            } catch (err) { toast(err.message || t("Terjadi kesalahan"), "error"); }
          }
        });
      }
      if (methods.length) {
        enhanceHtmlTable(wrap.querySelector("#pay-tabulator"), tableHtml, {
          onRender: () => wrap._ezBulkSync?.(),
        });
      }
    };

    const load = async () => {
      const my = ++seq;
      const params = new URLSearchParams({ page: String(page), limit: String(limit), sort });
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (typeFilter) params.set("method_type", typeFilter);
      try {
        const data = await api(`/store/payment-methods?${params.toString()}`);
        if (my !== seq) return;
        methods = data.payment_methods || [];
        meta = data.meta || { page, limit, total: methods.length, pages: 1 };
        page = Number(meta.page || page);
        if (!methods.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return load(); }
        bindTable();
      } catch (err) {
        if (my !== seq) return;
        toast(err.message || t("Gagal memuat metode pembayaran"), "error");
      }
    };

    panel.querySelector("#add-pay-btn")?.addEventListener("click", () => openMethodForm());
    const searchInput = panel.querySelector("#pay-search");
    searchInput?.addEventListener("input", (e) => {
      search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { page = 1; load(); }, 300);
    });
    if (searchInput) {
      attachSearchSuggest(searchInput, {
        fetcher: async (q, signal) => {
          const res = await api(`/store/payment-methods?search=${encodeURIComponent(q)}&limit=5`, { signal });
          return (res.payment_methods || []).map((m) => ({
            label: m.name,
            sublabel: [paymentMethodTypeLabel(m.method_type), m.account_name, m.account_number].filter(Boolean).join(" • "),
            value: m.name,
          }));
        },
      });
    }
    statusSel?.addEventListener("change", (e) => { statusFilter = e.target.value; page = 1; load(); });
    typeSel?.addEventListener("change", (e) => { typeFilter = e.target.value; page = 1; load(); });
    sortSel?.addEventListener("change", (e) => { sort = e.target.value; page = 1; load(); });
    load();
  }

  let faqInit = false;
  function initFaqPanel() {
    if (faqInit) return;
    const panel = container.querySelector("#store-faq-panel");
    if (!panel) return;
    faqInit = true;
    const canManageFaq = Boolean(state.user && state.user.role !== "staff");
    let faqs = [];
    let page = 1;
    let limit = 20;
    let meta = { page: 1, limit: 20, total: 0, pages: 1 };
    let search = "";
    let statusFilter = "";
    let sort = "order";
    let seq = 0;
    let searchTimer = null;
    captureCleanup(() => { clearTimeout(searchTimer); seq++; });

    const statusSel = panel.querySelector("#faq-status");
    const sortSel = panel.querySelector("#faq-sort");
    [statusSel, sortSel].forEach((sel) => sel && enhanceTomSelect(sel, { controlInput: null }));

    const openFaqForm = (faq = null) => {
      const body = `<form id="faq-form" class="stack" novalidate>
        <div id="faq-error" class="form-error hidden"></div>
        <div class="field"><label class="label">${esc(t("Pertanyaan"))} *</label><input class="input" name="question" required minlength="3" maxlength="300" value="${esc(faq?.question || "")}"></div>
        <div class="field"><label class="label">${esc(t("Jawaban"))} *</label><textarea class="textarea" name="answer" rows="4" required maxlength="4000">${esc(faq?.answer || "")}</textarea></div>
        <div class="form-grid">
          <div class="field"><label class="label">${esc(t("Urutan Tampil"))}</label><input class="input" name="sort_order" type="number" min="-100000" max="100000" step="1" value="${faq?.sort_order ?? 0}"></div>
          <div class="field"><label class="label">&nbsp;</label><label class="flex items-center gap-1 small"><input class="checkbox" type="checkbox" name="is_active" ${faq ? (faq.is_active ? "checked" : "") : "checked"}> ${esc(t("Aktif"))}</label></div>
        </div>
      </form>`;
      showModal({
        title: faq ? t("Edit FAQ") : t("Tambah FAQ"),
        size: "modal-lg",
        body,
        footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
          <button type="button" class="btn btn-primary" id="save-faq-btn">${icon("save")} ${esc(t("Simpan"))}</button>`,
        onMount(modal, close) {
          renderIcons(modal);
          const saveBtn = modal.querySelector("#save-faq-btn");
          saveBtn.addEventListener("click", async () => {
            const form = modal.querySelector("#faq-form");
            if (!validateForm(form)) return;
            const fd = new FormData(form);
            const errBox = modal.querySelector("#faq-error");
            errBox.classList.add("hidden");
            const activeEl = form.querySelector('input[name="is_active"]');
            const bodyData = {
              question: String(fd.get("question") || "").trim(),
              answer: String(fd.get("answer") || "").trim(),
              sort_order: Number(fd.get("sort_order") || 0),
              is_active: Boolean(activeEl?.checked),
            };
            setButtonLoading(saveBtn, true);
            try {
              if (faq) {
                await api(`/store/faqs/${faq.id}`, { method: "PUT", body: bodyData });
                toast(t("FAQ berhasil diperbarui"), "success");
              } else {
                await api("/store/faqs", { method: "POST", body: bodyData });
                toast(t("FAQ berhasil ditambahkan"), "success");
              }
              close();
              await load();
            } catch (err) {
              const msg = err.message || t("Terjadi kesalahan");
              errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error");
              setButtonLoading(saveBtn, false);
            }
          });
        },
      });
    };

    const bindTable = () => {
      const wrap = panel.querySelector("#faq-table");
      if (!wrap) return;
      let tableHtml = "";
      if (!faqs.length) {
        tableHtml = emptyState(t("Belum ada FAQ"), search || statusFilter ? t("Coba ubah filter atau kata kunci pencarian.") : t("Tambahkan pertanyaan umum agar pembeli lebih mudah memahami layanan toko Anda."), "help-circle");
      } else {
        tableHtml = `<table>
          <thead><tr>${canManageFaq ? `<th style="width:36px"><input class="checkbox" type="checkbox" data-bulk-all aria-label="${esc(t("Pilih semua"))}"></th>` : ""}<th>${esc(t("Pertanyaan"))}</th><th>${esc(t("Urutan"))}</th><th>${esc(t("Status"))}</th><th>${esc(t("Aksi"))}</th></tr></thead>
          <tbody>${faqs.map((f) => `<tr>
            ${canManageFaq ? `<td><input class="checkbox" type="checkbox" data-bulk-id="${esc(f.id)}" aria-label="${esc(t("Pilih"))}"></td>` : ""}
            <td><div class="strong">${esc(f.question)}</div><div class="small muted mt-1" style="white-space:pre-line">${esc(f.answer)}</div></td>
            <td>${f.sort_order ?? 0}</td>
            <td>${f.is_active ? `<span class="badge badge-success">${esc(t("Aktif"))}</span>` : `<span class="badge badge-neutral">${esc(t("Nonaktif"))}</span>`}</td>
            <td>${canManage ? `<div class="table-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-edit-faq="${esc(f.id)}">${icon("pencil")} ${esc(t("Edit"))}</button>
              <button type="button" class="btn btn-danger btn-sm" data-del-faq="${esc(f.id)}">${icon("trash-2")}</button>
            </div>` : `<span class="muted">-</span>`}</td>
          </tr>`).join("")}</tbody>
        </table>`;
      }
      wrap.innerHTML = `${canManageFaq && faqs.length ? bulkBarHtml() : ""}<div class="table-wrap">${faqs.length ? `<div id="faq-tabulator"></div>` : tableHtml}</div>
        <div id="faq-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("FAQ") }) : ""}</div>`;
      renderIcons(wrap);
      bindPager(wrap.querySelector("#faq-pager"), meta, {
        onPage: (p) => { page = p; load(); },
        onSize: (n) => { limit = n; page = 1; load(); },
      });
      if (canManageFaq) {
        bindBulkSelection(wrap, {
          confirmTitle: "Hapus FAQ?",
          confirmMessage: (n) => t("{n} FAQ akan dihapus dari halaman toko publik.", { n }),
          onDelete: async (ids) => {
            const res = await api("/store/faqs/bulk-delete", { method: "POST", body: { ids } });
            toast(t(res.message || "FAQ dihapus"), "success");
            await load();
          },
        });
      }
      if (!wrap._ezFaqActions) {
        wrap._ezFaqActions = true;
        wrap.addEventListener("click", async (e) => {
          const editBtn = e.target.closest?.("[data-edit-faq]");
          if (editBtn && wrap.contains(editBtn)) {
            openFaqForm(faqs.find((f) => f.id === editBtn.dataset.editFaq));
            return;
          }
          const delBtn = e.target.closest?.("[data-del-faq]");
          if (delBtn && wrap.contains(delBtn)) {
            const ok = await confirmDialog({ title: t("Hapus FAQ?"), message: t("Pertanyaan ini akan dihapus dari halaman toko publik."), confirmText: t("Hapus"), danger: true });
            if (!ok) return;
            try {
              await api(`/store/faqs/${delBtn.dataset.delFaq}`, { method: "DELETE" });
              toast(t("FAQ dihapus"), "success");
              await load();
            } catch (err) { toast(err.message || t("Terjadi kesalahan"), "error"); }
          }
        });
      }
      if (faqs.length) {
        enhanceHtmlTable(wrap.querySelector("#faq-tabulator"), tableHtml, {
          onRender: () => wrap._ezBulkSync?.(),
        });
      }
    };

    const load = async () => {
      const my = ++seq;
      const params = new URLSearchParams({ page: String(page), limit: String(limit), sort });
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      try {
        const data = await api(`/store/faqs?${params.toString()}`);
        if (my !== seq) return;
        faqs = data.faqs || [];
        meta = data.meta || { page, limit, total: faqs.length, pages: 1 };
        page = Number(meta.page || page);
        if (!faqs.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return load(); }
        bindTable();
      } catch (err) {
        if (my !== seq) return;
        toast(err.message || t("Gagal memuat FAQ"), "error");
      }
    };

    panel.querySelector("#add-faq-btn")?.addEventListener("click", () => openFaqForm());
    const searchInput = panel.querySelector("#faq-search");
    searchInput?.addEventListener("input", (e) => {
      search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { page = 1; load(); }, 300);
    });
    if (searchInput) {
      attachSearchSuggest(searchInput, {
        fetcher: async (q, signal) => {
          const res = await api(`/store/faqs?search=${encodeURIComponent(q)}&limit=5`, { signal });
          return (res.faqs || []).map((f) => ({
            label: f.question,
            sublabel: f.answer,
            value: f.question,
          }));
        },
      });
    }
    statusSel?.addEventListener("change", (e) => { statusFilter = e.target.value; page = 1; load(); });
    sortSel?.addEventListener("change", (e) => { sort = e.target.value; page = 1; load(); });
    load();
  }

  let auditInit = false;
  function initAuditPanel() {
    if (auditInit || !canManage) return;
    const panel = container.querySelector("#store-audit-panel");
    if (!panel) return;
    auditInit = true;
    let page = 1;
    let limit = 20;
    let meta = { page: 1, limit: 20, total: 0, pages: 1 };
    let seq = 0;
    captureCleanup(() => { seq++; });

    const bindTable = (logs) => {
      const wrap = panel.querySelector("#audit-table");
      if (!wrap) return;
      let tableHtml = "";
      if (!logs.length) {
        tableHtml = emptyState(t("Belum ada riwayat perubahan"), "", "history");
      } else {
        tableHtml = `<table>
          <thead><tr><th>${esc(t("Waktu"))}</th><th>${esc(t("Pengguna"))}</th><th>${esc(t("Aktivitas"))}</th></tr></thead>
          <tbody>${logs.map((log) => `<tr>
            <td class="small">${esc(formatDate(log.created_at, true))}</td>
            <td class="small">${esc(log.actor_name || "-")}</td>
            <td><div class="strong">${esc(log.summary)}</div><div class="small muted">${esc(log.action)}</div></td>
          </tr>`).join("")}</tbody>
        </table>`;
      }
      wrap.innerHTML = `<div class="table-wrap">${logs.length ? `<div id="audit-tabulator"></div>` : tableHtml}</div>
        <div id="audit-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("aktivitas") }) : ""}</div>`;
      renderIcons(wrap);
      bindPager(wrap.querySelector("#audit-pager"), meta, {
        onPage: (p) => { page = p; loadAudit(); },
        onSize: (n) => { limit = n; page = 1; loadAudit(); },
      });
      if (logs.length) enhanceHtmlTable(wrap.querySelector("#audit-tabulator"), tableHtml);
    };

    const loadAudit = async () => {
      const my = ++seq;
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      try {
        const data = await api(`/store/audit-logs?${params.toString()}`);
        if (my !== seq) return;
        const logs = data.logs || [];
        meta = data.meta || { page, limit, total: logs.length, pages: 1 };
        page = Number(meta.page || page);
        if (!logs.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return loadAudit(); }
        bindTable(logs);
      } catch (err) {
        if (my !== seq) return;
        toast(err.message || t("Gagal memuat riwayat perubahan"), "error");
      }
    };
    loadAudit();
  }
}

/* ---------- Products ---------- */

async function renderProducts(container) {
  let products = [];
  let categories = [];
  let search = "";
  let filterCat = "";
  let page = 1;
  let limit = 20;
  let meta = { page: 1, limit: 20, total: 0, pages: 1 };
  let seq = 0;
  let searchTimer = null;
  let prodCatSelectRef = null;
  captureCleanup(() => {
    clearTimeout(searchTimer);
    seq++;
    destroyTomSelect(prodCatSelectRef);
    prodCatSelectRef = null;
  });

  const loadCategories = async () => {
    try {
      const catRes = await api("/categories?page=1&limit=100");
      categories = catRes.categories || [];
    } catch {
      categories = [];
    }
  };

  const buildQuery = () => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(limit));
    if (search.trim()) params.set("search", search.trim());
    if (filterCat) params.set("category_id", filterCat);
    return params.toString();
  };

  const load = async () => {
    const my = ++seq;
    try {
      const prodRes = await api(`/products?${buildQuery()}`);
      if (my !== seq) return;
      products = prodRes.products || [];
      meta = prodRes.meta || { page, limit, total: products.length, pages: 1 };
      page = Number(meta.page || page);
      bindTable();
    } catch (err) {
      if (my !== seq) return;
      toast(err.message || t("Gagal memuat produk"), "error");
    }
  };

  const hppLineHtml = (p) => {
    const hppValue = p.custom_hpp_total ?? p.cost_price;
    if (hppValue == null) return "";
    const items = Array.isArray(p.custom_hpp_items) ? p.custom_hpp_items : [];
    if (p.custom_hpp_total != null && items.length) {
      const qtyFmt = new Intl.NumberFormat(state.lang === "en" ? "en-US" : "id-ID", { maximumFractionDigits: 2 });
      const lines = [
        t("Custom HPP"),
        ...items.map((item) => `• ${item.name}: ${qtyFmt.format(Number(item.quantity || 0))} × ${rupiah(item.unit_price)} = ${rupiah(item.subtotal)}`),
      ];
      return `<div class="small muted ez-hpp-line" data-ez-tip="${esc(lines.join("\n"))}" tabindex="0">${esc(t("HPP"))}: ${rupiah(hppValue)}${icon("info")}</div>`;
    }
    return `<div class="small muted">${esc(t("HPP"))}: ${rupiah(hppValue)}</div>`;
  };

  const productFlagBadges = (p) => {
    const bits = [];
    if (p.is_preorder) {
      bits.push(`<span class="badge badge-warning">${esc(t("Pre-order"))}${p.preorder_days ? ` • ${Number(p.preorder_days)} ${esc(t("hari"))}` : ""}</span>`);
    }
    if (p.is_physical === false) bits.push(`<span class="badge badge-info">${esc(t("Non-fisik"))}</span>`);
    return bits.join(" ");
  };

  const tableHtml = () => {
    if (!products.length) return emptyState(t("Belum ada produk"), t("Tambahkan produk pertama Anda untuk mulai berjualan."), "package");
    return `<table>
      <thead><tr><th style="width:36px"><input class="checkbox" type="checkbox" data-bulk-all aria-label="${esc(t("Pilih semua"))}"></th><th>${esc(t("Produk"))}</th><th>${esc(t("Kategori"))}</th><th class="text-right">${esc(t("Harga"))}</th><th>${esc(t("Stok"))}</th><th>${esc(t("Status"))}</th><th class="text-right">${esc(t("Aksi"))}</th></tr></thead>
      <tbody>${products.map((p) => {
        const img = p.primary_image;
        const stockBadgeCls = p.total_stock <= 0 ? (p.is_preorder ? "badge-warning" : "badge-danger") : p.total_stock <= 5 ? "badge-warning" : "badge-neutral";
        return `<tr>
          <td><input class="checkbox" type="checkbox" data-bulk-id="${esc(p.id)}" aria-label="${esc(t("Pilih"))}"></td>
          <td><div class="flex items-center gap-2">
            ${img ? `<img class="thumb" src="${esc(img)}" alt="">` : `<div class="thumb" style="display:grid;place-items:center;color:var(--text-faint)">${icon("package")}</div>`}
            <div><div class="flex items-center gap-1 flex-wrap"><div class="strong">${esc(p.name)}</div>${productFlagBadges(p)}</div><div class="small muted">${esc(p.sku || "-")} ${p.variants.length ? `• ${p.variants.length} ${esc(t("varian"))}` : ""}</div><div class="small muted">${Number(p.rating_count || 0) > 0 ? ratingStars(p.rating_average || 0, p.rating_count) : esc(t("Belum ada rating"))}</div></div>
          </div></td>
          <td>${esc(p.category?.name || "-")}</td>
          <td class="text-right"><div class="strong">${rupiah(p.promo_price != null && p.compare_price != null && Number(p.compare_price) > Number(p.promo_price) ? p.promo_price : p.price)}${p.promo_price != null && p.compare_price != null && Number(p.compare_price) > Number(p.promo_price) ? ` <s class="muted" style="font-weight:400" title="${esc(t("Harga Jual"))}">${rupiah(p.compare_price)}</s>` : ""}</div>${hppLineHtml(p)}</td>
          <td><span class="badge ${stockBadgeCls}">${p.total_stock <= 0 ? (p.is_preorder ? esc(t("Pre-order")) : esc(t("Habis"))) : p.total_stock}</span></td>
          <td><div class="flex gap-1 flex-wrap">${p.is_active ? `<span class="badge badge-success">${esc(t("Aktif"))}</span>` : `<span class="badge badge-neutral">${esc(t("Nonaktif"))}</span>`}${p.is_featured ? `<span class="badge badge-primary">${esc(t("Unggulan"))}</span>` : ""}${productFlagBadges(p)}</div></td>
          <td><div class="table-actions">
            <button class="btn btn-secondary btn-sm" data-hpp="${esc(p.id)}" title="${esc(t("Custom HPP"))}">${icon("layers")} ${esc(t("Custom HPP"))}</button>
            <button class="btn btn-secondary btn-sm" data-edit="${esc(p.id)}">${icon("pencil")} ${esc(t("Edit"))}</button>
            <button class="btn btn-danger btn-sm" data-del="${esc(p.id)}">${icon("trash-2")}</button>
          </div></td>
        </tr>`;
      }).join("")}</tbody>
    </table>`;
  };

  const bindTable = () => {
    const box = container.querySelector("#prod-table");
    if (!box) return;
    const fallback = tableHtml();
    box.innerHTML = `${products.length ? bulkBarHtml() : ""}<div class="table-wrap">${products.length ? `<div id="prod-tabulator"></div>` : fallback}</div>
      <div id="prod-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("produk") }) : ""}</div>`;
    renderIcons(box);
    bindPager(box.querySelector("#prod-pager"), meta, {
      onPage: (p) => { page = p; load(); },
      onSize: (n) => { limit = n; page = 1; load(); },
    });
    bindBulkSelection(box, {
      confirmTitle: "Hapus Produk?",
      confirmMessage: (n) => t("{n} produk akan dihapus dari katalog.", { n }),
      onDelete: async (ids) => {
        const res = await api("/products/bulk-delete", { method: "POST", body: { ids } });
        toast(t(res.message || "Produk dihapus"), "success");
        await load();
      },
    });
    if (!box._ezProdActions) {
      box._ezProdActions = true;
      box.addEventListener("click", async (e) => {
        const hppBtn = e.target.closest?.("[data-hpp]");
        if (hppBtn && box.contains(hppBtn)) {
          const p = products.find((x) => x.id === hppBtn.dataset.hpp);
          if (p) openCustomHpp(p);
          return;
        }
        const editBtn = e.target.closest?.("[data-edit]");
        if (editBtn && box.contains(editBtn)) {
          const p = products.find((x) => x.id === editBtn.dataset.edit);
          if (p) openProductForm(p);
          return;
        }
        const delBtn = e.target.closest?.("[data-del]");
        if (delBtn && box.contains(delBtn)) {
          const ok = await confirmDialog({ title: t("Hapus Produk?"), message: t("Produk akan dihapus dari katalog."), confirmText: t("Hapus"), danger: true });
          if (!ok) return;
          try {
            await api(`/products/${delBtn.dataset.del}`, { method: "DELETE" });
            toast(t("Produk dihapus"), "success");
            await load();
          } catch (err) { toast(err.message, "error"); }
        }
      });
    }
    if (products.length) {
      enhanceTabulatorTable(box.querySelector("#prod-tabulator"), {
        fallback,
        data: products,
        onRender: () => box._ezBulkSync?.(),
        columns: [
          bulkCheckColumn(),
          {
            title: t("Produk"), field: "name", minWidth: 240, cssClass: "ez-tab-wrap ez-tab-left",
            formatter: (cell) => {
              const p = cell.getRow().getData();
              const img = p.primary_image;
              return `<div class="flex items-center gap-2">
                ${img ? `<img class="thumb" src="${esc(img)}" alt="">` : `<div class="thumb" style="display:grid;place-items:center;color:var(--text-faint)">${icon("package")}</div>`}
                <div><div class="flex items-center gap-1 flex-wrap"><div class="strong">${esc(p.name)}</div>${productFlagBadges(p)}</div><div class="small muted">${esc(p.sku || "-")} ${p.variants?.length ? `• ${p.variants.length} ${esc(t("varian"))}` : ""}</div><div class="small muted">${Number(p.rating_count || 0) > 0 ? ratingStars(p.rating_average || 0, p.rating_count) : esc(t("Belum ada rating"))}</div></div>
              </div>`;
            },
          },
          {
            title: t("Kategori"), field: "category", minWidth: 130, cssClass: "ez-tab-wrap",
            sorter: tabTextSorter((p) => p.category?.name || ""),
            formatter: (cell) => esc(cell.getRow().getData().category?.name || "-"),
          },
          {
            title: t("Harga"), field: "price", hozAlign: "right", headerHozAlign: "right", minWidth: 130,
            sorter: tabNumberSorter((p) => {
              const hasPromo = p.promo_price != null && p.compare_price != null && Number(p.compare_price) > Number(p.promo_price);
              return hasPromo ? p.promo_price : p.price;
            }),
            formatter: (cell) => {
              const p = cell.getRow().getData();
              const hasPromo = p.promo_price != null && p.compare_price != null && Number(p.compare_price) > Number(p.promo_price);
              return `<div class="strong">${rupiah(hasPromo ? p.promo_price : p.price)}${hasPromo ? ` <s class="muted" style="font-weight:400" title="${esc(t("Harga Jual"))}">${rupiah(p.compare_price)}</s>` : ""}</div>${hppLineHtml(p)}`;
            },
          },
          {
            title: t("Stok"), field: "total_stock", sorter: "number", hozAlign: "right", headerHozAlign: "right", width: 100,
            formatter: (cell) => {
              const p = cell.getRow().getData();
              const cls = p.total_stock <= 0 ? (p.is_preorder ? "badge-warning" : "badge-danger") : p.total_stock <= 5 ? "badge-warning" : "badge-neutral";
              return `<span class="badge ${cls}">${p.total_stock <= 0 ? (p.is_preorder ? esc(t("Pre-order")) : esc(t("Habis"))) : p.total_stock}</span>`;
            },
          },
          {
            title: t("Status"), field: "is_active", sorter: "boolean", minWidth: 140,
            formatter: (cell) => {
              const p = cell.getRow().getData();
              return `<div class="flex gap-1 flex-wrap">${p.is_active ? `<span class="badge badge-success">${esc(t("Aktif"))}</span>` : `<span class="badge badge-neutral">${esc(t("Nonaktif"))}</span>`}${p.is_featured ? `<span class="badge badge-primary">${esc(t("Unggulan"))}</span>` : ""}${productFlagBadges(p)}</div>`;
            },
          },
          {
            title: t("Aksi"), field: "_actions", headerSort: false, hozAlign: "right", headerHozAlign: "right", width: 300,
            formatter: (cell) => {
              const p = cell.getRow().getData();
              return `<div class="table-actions">
                <button class="btn btn-secondary btn-sm" data-hpp="${esc(p.id)}" title="${esc(t("Custom HPP"))}">${icon("layers")} ${esc(t("Custom HPP"))}</button>
                <button class="btn btn-secondary btn-sm" data-edit="${esc(p.id)}">${icon("pencil")} ${esc(t("Edit"))}</button>
                <button class="btn btn-danger btn-sm" data-del="${esc(p.id)}">${icon("trash-2")}</button>
              </div>`;
            },
          },
        ],
      });
    }
  };

  const draw = () => {
    destroyTomSelect(prodCatSelectRef);
    prodCatSelectRef = null;
    container.innerHTML = `
      ${pageHeader(t("Produk"), t("Kelola katalog, harga, varian, gambar, dan stok produk."), `<div class="flex gap-1 flex-wrap"><button class="btn btn-secondary" id="export-products-btn">${icon("download")} ${esc(t("Ekspor"))}</button><button class="btn btn-primary" id="add-product-btn">${icon("plus")} ${esc(t("Tambah Produk"))}</button></div>`, { icon: "package", badge: "EazZy Apps • " + t("Produk"), chips: [["box", t("Katalog & stok")], ["tag", t("Harga & varian")]] })}
      <div class="card">
        <div class="card-body" style="padding-bottom:.75rem">
          <div class="catalog-toolbar" style="margin-bottom:0">
            <div class="search-box">${icon("search")}<input class="input" id="prod-search" type="search" placeholder="${esc(t("Cari produk atau SKU..."))}" value="${esc(search)}"></div>
            <select class="select" id="prod-cat" style="width:auto;min-width:190px"><option value="">${esc(t("Semua Kategori"))}</option>${categories.map((c) => `<option value="${esc(c.id)}" ${filterCat === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
          </div>
        </div>
        <div id="prod-table"></div>
      </div>`;
    renderIcons(container);
    bindTable();
    container.querySelector("#prod-search")?.addEventListener("input", (e) => {
      search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { page = 1; load(); }, 300);
    });
    const prodSearchInput = container.querySelector("#prod-search");
    if (prodSearchInput) {
      attachSearchSuggest(prodSearchInput, {
        fetcher: async (q, signal) => {
          const res = await api(`/products?search=${encodeURIComponent(q)}&limit=5`, { signal });
          return (res.products || []).map((p) => ({
            label: p.name,
            sublabel: [p.sku, p.category?.name, rupiah(p.promo_price != null ? p.promo_price : p.price)].filter(Boolean).join(" • "),
            value: p.name,
          }));
        },
      });
    }
    prodCatSelectRef = container.querySelector("#prod-cat");
    prodCatSelectRef?.addEventListener("change", (e) => {
      if (e.target._tomSelect) return;
      filterCat = e.target.value;
      page = 1;
      load();
    });
    if (prodCatSelectRef) {
      enhanceTomSelect(prodCatSelectRef, {
        placeholder: t("Semua Kategori"),
        onChange: (value) => {
          filterCat = value || "";
          page = 1;
          load();
        },
      });
    }
    container.querySelector("#add-product-btn")?.addEventListener("click", () => openProductForm());
    container.querySelector("#export-products-btn")?.addEventListener("click", async () => {
      try {
        const list = await fetchAllPages("/products", {
          search: search.trim(),
          category_id: filterCat,
        }, { key: "products" });
        const d = new Date();
        const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
        openTableExport({
          title: t("Daftar Produk & Stok"),
          subtitle: `${t("Jumlah data")}: ${list.length}`,
          metaLines: [`${t("Toko")}: ${state.store?.name || "-"}`],
          filename: `produk-stok-${stamp}`,
          store: state.store,
          footerNotes: policyFootNotes(state.store),
          columns: [
            { label: "SKU", key: "sku" },
            { label: t("Produk"), key: "name" },
            { label: t("Kategori"), get: (p) => p.category?.name || "-" },
            { label: t("Harga"), get: (p) => Number(p.price ?? 0), type: "currency", align: "right" },
            { label: t("Harga Modal (HPP)"), get: (p) => Number(p.cost_price ?? 0), type: "currency", align: "right" },
            { label: t("Stok"), get: (p) => Number(p.total_stock ?? 0), type: "number", align: "right" },
            { label: t("Varian"), get: (p) => (p.variants || []).length, type: "number", align: "right" },
            { label: t("Rating"), get: (p) => Number(p.rating_average ?? 0), type: "number", align: "right" },
            { label: t("Total Ulasan"), get: (p) => Number(p.rating_count ?? 0), type: "number", align: "right" },
            { label: t("Status"), get: (p) => (p.is_active ? t("Aktif") : t("Nonaktif")) },
            { label: t("Unggulan"), get: (p) => (p.is_featured ? t("Ya") : t("Tidak")) },
          ],
          rows: list,
          defaults: { paper: "a4", orientation: "landscape" },
        });
      } catch (err) { toast(err.message || t("Gagal mengekspor produk"), "error"); }
    });
  };

  const openProductForm = (product = null) => {
    let images = product ? [...(product.images || [])] : [];
    let variants = product ? [...(product.variants || [])].map((v) => ({ name: v.name, sku: v.sku || "", price_override: v.price_override ?? "", cost_price_override: v.cost_price_override ?? "", stock: v.stock })) : [];

    const renderImages = (modal) => {
      const box = modal.querySelector("#product-images");
      box.innerHTML = images.length
        ? images.map((im, idx) => `<div class="image-thumb">
            <img src="${esc(im.url)}" alt="">
            <button type="button" data-remove-img="${idx}" title="${esc(t("Hapus"))}">×</button>
            ${idx === 0 ? `<span class="primary-flag">${esc(t("Utama"))}</span>` : `<button type="button" data-primary-img="${idx}" style="position:absolute;bottom:2px;right:2px;top:auto;left:auto;width:auto;height:auto;border-radius:4px;padding:1px 4px;font-size:9px">${esc(t("Utama"))}</button>`}
          </div>`).join("")
        : `<span class="small muted">${esc(t("Belum ada gambar"))}</span>`;
      renderIcons(box);
      box.querySelectorAll("[data-remove-img]").forEach((b) => b.addEventListener("click", () => {
        images.splice(Number(b.dataset.removeImg), 1);
        renderImages(modal);
      }));
      box.querySelectorAll("[data-primary-img]").forEach((b) => b.addEventListener("click", () => {
        const idx = Number(b.dataset.primaryImg);
        const [im] = images.splice(idx, 1);
        images.unshift(im);
        renderImages(modal);
      }));
    };

    const syncVariants = (modal) => {
      const rows = [...modal.querySelectorAll("[data-variant-row]")];
      variants = rows.map((row) => ({
        name: row.querySelector('[data-vf="name"]').value.trim(),
        sku: row.querySelector('[data-vf="sku"]').value.trim(),
        price_override: row.querySelector('[data-vf="price_override"]').value.trim(),
        cost_price_override: row.querySelector('[data-vf="cost_price_override"]').value.trim(),
        stock: Number(row.querySelector('[data-vf="stock"]').value || 0),
      }));
    };

    const renderVariants = (modal) => {
      const box = modal.querySelector("#variant-rows");
      box.innerHTML = variants.length
        ? variants.map((v, idx) => `<div class="grid" data-variant-row style="grid-template-columns:1.3fr .8fr .75fr .75fr .55fr auto;gap:.45rem;align-items:start;margin-bottom:.5rem">
            <div class="field" style="gap:.15rem"><input class="input input-sm" data-vf="name" required maxlength="160" data-label="${esc(t("Nama Varian"))}" aria-label="${esc(t("Nama Varian"))}" placeholder="${esc(t("Nama Varian"))} *" value="${esc(v.name)}"></div>
            <input class="input input-sm" data-vf="sku" placeholder="SKU" value="${esc(v.sku || "")}">
            <input class="input input-sm" data-vf="price_override" type="text" inputmode="numeric" autocomplete="off" data-rupiah min="0" placeholder="${esc(t("Harga Jual"))}" value="${esc(formatRupiahInput(v.price_override ?? ""))}">
            <input class="input input-sm" data-vf="cost_price_override" type="text" inputmode="numeric" autocomplete="off" data-rupiah min="0" placeholder="${esc(t("HPP"))}" value="${esc(formatRupiahInput(v.cost_price_override ?? ""))}">
            <input class="input input-sm" data-vf="stock" type="number" min="0" placeholder="${esc(t("Stok"))}" value="${esc(v.stock ?? 0)}">
            <button type="button" class="btn btn-ghost btn-sm" data-remove-variant="${idx}" style="color:var(--danger)">${icon("x")}</button>
          </div>`).join("")
        : `<span class="small muted">${esc(t("Belum ada varian. Stok akan diambil dari kolom stok produk."))}</span>`;
      renderIcons(box);
      box.querySelectorAll("[data-remove-variant]").forEach((b) => b.addEventListener("click", () => {
        syncVariants(modal);
        variants.splice(Number(b.dataset.removeVariant), 1);
        renderVariants(modal);
      }));
    };

    const body = `<form id="product-form" class="stack" novalidate>
      <div id="product-error" class="form-error hidden"></div>
      <div class="form-grid">
        <div class="field full"><label class="label">${esc(t("Nama Produk"))} *</label><input class="input" name="name" required maxlength="200" value="${esc(product?.name || "")}"></div>
        <div class="field"><label class="label">${esc(t("Kategori"))}</label><select class="select" name="category_id"><option value="">${esc(t("Tanpa Kategori"))}</option>${categories.map((c) => `<option value="${esc(c.id)}" ${product?.category_id === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
        <div class="field"><label class="label">${esc(t("Slug"))}</label><input class="input" name="slug" value="${esc(product?.slug || "")}" placeholder="${esc(t("Otomatis dari nama"))}" disabled><span class="help">${esc(t("Dibuat otomatis dari nama produk."))}</span></div>
        <div class="field full"><label class="label">${esc(t("Deskripsi"))}</label><textarea class="textarea" name="description" rows="3">${esc(product?.description || "")}</textarea></div>
        <div class="field"><label class="label">${esc(t("Harga Jual"))} *</label><div class="input-rupiah-wrap"><span class="input-rupiah-prefix" aria-hidden="true">Rp</span><input class="input input-rupiah" name="price" type="text" inputmode="numeric" autocomplete="off" data-rupiah min="0" required placeholder="${esc(t("Contoh: 25.000"))}" value="${esc(formatRupiahInput(product?.price ?? ""))}"></div></div>
        <div class="field"><label class="label">${esc(t("Harga Modal (HPP)"))}</label><div class="input-rupiah-wrap"><span class="input-rupiah-prefix" aria-hidden="true">Rp</span><input class="input input-rupiah" name="cost_price" type="text" inputmode="numeric" autocomplete="off" data-rupiah min="0" placeholder="${esc(t("Contoh: 25.000"))}" value="${esc(formatRupiahInput(product?.cost_price ?? ""))}"></div><span class="help">${esc(t("Opsional; harga pokok produk untuk menghitung laba kotor. Harga coret di katalog mengikuti promo aktif."))}</span></div>
        <div class="field"><label class="label">${esc(t("SKU"))}</label><input class="input" name="sku" value="${esc(product?.sku || "")}"></div>
        <div class="field"><label class="label">${esc(t("Stok"))}</label><input class="input" name="stock" type="number" min="0" value="${product?.stock ?? 0}"><span class="help">${esc(t("Dipakai jika produk tidak memiliki varian."))}</span></div>
        <div class="field" id="weight-field"><label class="label">${esc(t("Berat (gram)"))}</label><input class="input" name="weight_grams" type="number" min="0" value="${product?.weight_grams ?? ""}"></div>
        <div class="field full">
          <label class="label">${esc(t("Jenis Produk"))}</label>
          <div class="ez-seg-toggle" role="radiogroup" aria-label="${esc(t("Jenis Produk"))}">
            <label class="ez-seg-option"><input type="radio" name="is_physical" value="1" ${!product || product.is_physical !== false ? "checked" : ""}><span>${icon("package")} ${esc(t("Fisik"))}</span></label>
            <label class="ez-seg-option"><input type="radio" name="is_physical" value="0" ${product && product.is_physical === false ? "checked" : ""}><span>${icon("download")} ${esc(t("Non-fisik"))}</span></label>
          </div>
          <span class="help" id="physical-help">${esc(t("Produk fisik dikirim melalui kurir dan alamat pengiriman diwajibkan saat checkout."))}</span>
        </div>
        <div class="field full" id="non-physical-field">
          <label class="label">${esc(t("Informasi untuk Pembeli"))}</label>
          <textarea class="textarea" name="non_physical_info" rows="3" maxlength="2000" placeholder="${esc(t("Contoh: https://drive.google.com/... atau jadwal, lokasi, instruksi, kode voucher, kontak"))}">${esc(product?.non_physical_info || "")}</textarea>
          <span class="help">${esc(t("Opsional. Isi link download (http/https) atau keterangan seperti jadwal, lokasi, instruksi, kode voucher, atau kontak. Hanya terlihat pembeli setelah pembayaran terverifikasi."))}</span>
        </div>
        <div class="field full">
          <label class="flex items-center justify-between gap-2 small" style="font-weight:600"><span>${esc(t("Pre-order"))}</span><input class="notif-switch" type="checkbox" name="is_preorder" ${product?.is_preorder ? "checked" : ""} aria-label="${esc(t("Aktifkan pre-order"))}"></label>
          <span class="help">${esc(t("Produk pre-order tetap bisa dipesan meski stok kosong. Stok tidak dikurangi saat pesanan dibuat."))}</span>
        </div>
        <div class="field full" id="preorder-field">
          <div class="stack" style="gap:.55rem">
            <div>
              <label class="label">${esc(t("Estimasi pengerjaan (hari)"))} *</label>
              <div class="flex items-center gap-1 flex-wrap">
                <input class="input" style="max-width:120px" name="preorder_days" type="number" min="1" max="30" step="1" value="${product?.preorder_days ?? 7}" aria-label="${esc(t("Estimasi pengerjaan (hari)"))}">
                <div class="ez-preorder-chips" role="group" aria-label="${esc(t("Estimasi pengerjaan"))}">
                  ${[1, 3, 7, 14, 30].map((d) => `<button type="button" class="chip" data-preorder-chip="${d}">${d} ${esc(t("hari"))}</button>`).join("")}
                </div>
              </div>
              <span class="help">${esc(t("Minimal 1 hari, maksimal 30 hari."))}</span>
            </div>
            <div class="ez-preorder-warning" id="preorder-warning">${icon("alert-triangle")} <span>${esc(t("Estimasi lebih dari 14 hari. Pastikan pembeli mendapat informasi yang jelas."))}</span></div>
            <div class="field" style="gap:.25rem">
              <label class="label">${esc(t("Catatan pre-order (opsional)"))}</label>
              <textarea class="textarea" name="preorder_note" rows="2" maxlength="1000" placeholder="${esc(t("Contoh: produksi dimulai setelah pembayaran terkonfirmasi."))}">${esc(product?.preorder_note || "")}</textarea>
            </div>
          </div>
        </div>
        <div class="field" style="justify-content:flex-end">
          <label class="flex items-center gap-1 small"><input class="checkbox" type="checkbox" name="is_active" ${!product || product.is_active ? "checked" : ""}> ${esc(t("Tampilkan di katalog"))}</label>
          <label class="flex items-center gap-1 small"><input class="checkbox" type="checkbox" name="is_featured" ${product?.is_featured ? "checked" : ""}> ${esc(t("Unggulan"))}</label>
        </div>
      </div>
      <div class="divider"></div>
      <div>
        <div class="flex items-center justify-between flex-wrap gap-1 mb-1">
          <label class="label">${esc(t("Gambar Produk"))}</label>
          <label class="btn btn-secondary btn-sm" style="margin:0">${icon("upload")} ${esc(t("Unggah Gambar"))}
            <input type="file" id="product-images-input" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden>
          </label>
        </div>
        <span class="help">${esc(t("Gambar otomatis dikonversi ke WebP di bawah 500 KB."))}</span>
        <div class="image-thumbs" id="product-images"></div>
      </div>
      <div class="divider"></div>
      <div>
        <div class="flex items-center justify-between flex-wrap gap-1 mb-1">
          <label class="label">${esc(t("Varian Produk"))}</label>
          <button type="button" class="btn btn-secondary btn-sm" id="add-variant-btn">${icon("plus")} ${esc(t("Tambah Varian"))}</button>
        </div>
        <div id="variant-rows"></div>
      </div>
    </form>`;

    showModal({
      title: product ? t("Edit Produk") : t("Tambah Produk"),
      size: "modal-lg",
      body,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="save-product-btn">${icon("save")} ${esc(t("Simpan Produk"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        renderImages(modal);
        renderVariants(modal);
        const nonPhysicalField = modal.querySelector("#non-physical-field");
        const weightField = modal.querySelector("#weight-field");
        const physicalHelp = modal.querySelector("#physical-help");
        const preorderToggle = modal.querySelector('#product-form [name="is_preorder"]');
        const preorderField = modal.querySelector("#preorder-field");
        const preorderDaysInput = modal.querySelector('#product-form [name="preorder_days"]');
        const preorderWarning = modal.querySelector("#preorder-warning");
        const preorderChips = [...modal.querySelectorAll("[data-preorder-chip]")];
        const syncProductFlags = () => {
          const isPhysical = modal.querySelector('#product-form [name="is_physical"]:checked')?.value !== "0";
          nonPhysicalField?.classList.toggle("hidden", isPhysical);
          weightField?.classList.toggle("hidden", !isPhysical);
          if (physicalHelp) {
            physicalHelp.textContent = t(isPhysical
              ? "Produk fisik dikirim melalui kurir dan alamat pengiriman diwajibkan saat checkout."
              : "Produk non-fisik tidak memerlukan pengiriman. Ongkir diabaikan dan informasi produk dikirim ke pembeli setelah pembayaran terverifikasi.");
          }
          const preorderOn = Boolean(preorderToggle?.checked);
          preorderField?.classList.toggle("hidden", !preorderOn);
          if (preorderDaysInput) preorderDaysInput.disabled = !preorderOn;
          const daysVal = Number(preorderDaysInput?.value || 0);
          preorderWarning?.classList.toggle("hidden", !(preorderOn && daysVal > 14));
          preorderChips.forEach((chip) => {
            const active = preorderOn && Number(chip.dataset.preorderChip) === daysVal;
            chip.classList.toggle("active", active);
            chip.setAttribute("aria-pressed", active ? "true" : "false");
          });
        };
        modal.querySelectorAll('#product-form [name="is_physical"]').forEach((el) => el.addEventListener("change", syncProductFlags));
        preorderToggle?.addEventListener("change", () => {
          if (preorderToggle.checked && preorderDaysInput && !String(preorderDaysInput.value || "").trim()) preorderDaysInput.value = "7";
          syncProductFlags();
        });
        preorderDaysInput?.addEventListener("input", syncProductFlags);
        preorderChips.forEach((chip) => chip.addEventListener("click", () => {
          if (!preorderDaysInput) return;
          preorderDaysInput.value = chip.dataset.preorderChip;
          syncProductFlags();
        }));
        syncProductFlags();
        const productCategorySelect = modal.querySelector('#product-form [name="category_id"]');
        if (productCategorySelect) {
          enhanceTomSelect(productCategorySelect, { placeholder: t("Tanpa Kategori"), searchField: ["text"] });
        }
        const nameInput = modal.querySelector('#product-form [name="name"]');
        const slugInput = modal.querySelector('#product-form [name="slug"]');
        const syncSlug = () => {
          if (!slugInput) return;
          const currentName = nameInput.value.trim();
          if (!currentName) { slugInput.value = ""; return; }
          slugInput.value = (product && currentName === product.name && product.slug)
            ? product.slug
            : slugify(currentName, "produk");
        };
        nameInput?.addEventListener("input", syncSlug);
        syncSlug();
        const fileInput = modal.querySelector("#product-images-input");
        fileInput.addEventListener("change", async () => {
          const files = [...(fileInput.files || [])];
          for (const file of files) {
            try {
              toast(t("Mengunggah gambar..."), "info", 1200);
              const media = await uploadImageFile(file);
              images.push({ url: media.url, alt: "", is_primary: images.length === 0, sort_order: images.length });
              renderImages(modal);
              toast(t("Gambar berhasil diunggah ({size})", { size: formatFileSize(media.size_bytes) }), "success");
            } catch (err) { toast(err.message || t("Gagal mengunggah gambar"), "error"); }
          }
          fileInput.value = "";
        });
        modal.querySelector("#add-variant-btn").addEventListener("click", () => {
          syncVariants(modal);
          variants.push({ name: "", sku: "", price_override: "", cost_price_override: "", stock: 0 });
          renderVariants(modal);
        });
        modal.querySelector("#save-product-btn").addEventListener("click", async () => {
          const form = modal.querySelector("#product-form");
          const errBox = modal.querySelector("#product-error");
          errBox.classList.add("hidden");
          syncVariants(modal);
          if (!validateForm(form)) return;
          for (const v of variants) {
            if (!v.name) {
              const msg = t("Nama varian wajib diisi");
              errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
            }
          }
          const fd = new FormData(form);
          const name = String(fd.get("name") || "").trim();
          const price = parseRupiah(fd.get("price"));
          if (!name || price === null || Number.isNaN(price)) {
            const msg = t("Nama dan harga produk wajib diisi");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
          }
          const isPhysical = form.querySelector('input[name="is_physical"]:checked')?.value !== "0";
          const isPreorder = Boolean(form.querySelector('[name="is_preorder"]')?.checked);
          let preorderDays = null;
          if (isPreorder) {
            const rawDays = String(fd.get("preorder_days") || "").trim();
            const parsedDays = Number(rawDays);
            if (!rawDays || !Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 30) {
              const msg = t("Jumlah hari pre-order harus antara 1 dan 30.");
              errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
            }
            preorderDays = parsedDays;
          }
          const nonPhysicalInfo = isPhysical ? null : (String(fd.get("non_physical_info") || "").trim() || null);
          if (nonPhysicalInfo && nonPhysicalInfo.length > 2000) {
            const msg = t("Informasi untuk Pembeli maksimal 2000 karakter");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
          }
          const body = {
            name,
            slug: product && name === product.name ? product.slug : null,
            category_id: String(fd.get("category_id") || "") || null,
            description: String(fd.get("description") || "").trim() || null,
            price,
            cost_price: parseRupiah(fd.get("cost_price")),
            sku: String(fd.get("sku") || "").trim() || null,
            stock: Number(fd.get("stock") || 0),
            weight_grams: isPhysical && String(fd.get("weight_grams") || "").trim() ? Number(fd.get("weight_grams")) : null,
            is_active: fd.get("is_active") === "on",
            is_featured: fd.get("is_featured") === "on",
            is_physical: isPhysical,
            non_physical_info: nonPhysicalInfo,
            is_preorder: isPreorder,
            preorder_days: isPreorder ? preorderDays : null,
            preorder_note: isPreorder ? (String(fd.get("preorder_note") || "").trim() || null) : null,
            variants: variants.map((v) => ({
              name: v.name,
              sku: v.sku || null,
              price_override: v.price_override === "" ? null : parseRupiah(v.price_override),
              cost_price_override: v.cost_price_override === "" ? null : parseRupiah(v.cost_price_override),
              stock: Number(v.stock || 0),
            })),
            images: images.map((im, idx) => ({ url: im.url, alt: im.alt || null, is_primary: idx === 0, sort_order: idx })),
          };
          const btn = modal.querySelector("#save-product-btn");
          setButtonLoading(btn, true);
          try {
            if (product) await api(`/products/${product.id}`, { method: "PUT", body });
            else await api("/products", { method: "POST", body });
            toast(t("Produk berhasil disimpan"), "success");
            close();
            await load();
          } catch (err) {
            const msg = err.message || t("Terjadi kesalahan");
            errBox.textContent = msg;
            errBox.classList.remove("hidden");
            toast(msg, "error");
            setButtonLoading(btn, false);
          }
        });
      },
    });
  };

  const openCustomHpp = (product) => {
    const body = `<div class="stack custom-hpp-modal">
      <div class="custom-hpp-info">${icon("info")}<div>${esc(t("Custom HPP hanya dipakai untuk perhitungan laporan (HPP dan laba kotor) dan mengabaikan HPP awal produk."))}</div></div>
      <div class="flex items-center justify-between flex-wrap gap-1">
        <div><div class="label">${esc(t("Komponen Bahan"))}</div><span class="help">${esc(t("Tambahkan bahan produksi, jumlah, dan harga satuan."))}</span></div>
        <button type="button" class="btn btn-primary btn-sm" id="custom-hpp-add-btn">${icon("plus")} ${esc(t("Tambah Bahan"))}</button>
      </div>
      <div id="custom-hpp-error" class="form-error hidden"></div>
      <div id="custom-hpp-tabulator" class="ez-tabulator-host custom-hpp-table"></div>
      <div class="custom-hpp-total-card">
        <div><div class="strong">${esc(t("Total Custom HPP"))}</div><span class="small muted">${esc(t("Dihitung otomatis dari jumlah × harga bahan."))}</span></div>
        <div class="custom-hpp-total-value" id="custom-hpp-total">${rupiah(0)}</div>
      </div>
    </div>`;
    showModal({
      title: `${t("Custom HPP")} — ${product.name}`,
      size: "modal-lg",
      body,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="custom-hpp-save-btn">${icon("save")} ${esc(t("Simpan"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        const host = modal.querySelector("#custom-hpp-tabulator");
        const addBtn = modal.querySelector("#custom-hpp-add-btn");
        const saveBtn = modal.querySelector("#custom-hpp-save-btn");
        const totalEl = modal.querySelector("#custom-hpp-total");
        const errBox = modal.querySelector("#custom-hpp-error");
        let table = null;
        const showError = (msg) => {
          errBox.textContent = msg;
          errBox.classList.remove("hidden");
          toast(msg, "error");
        };
        const recalc = () => {
          const rows = table ? table.getData() : [];
          const total = rows.reduce((sum, row) => {
            const qty = Number(row.quantity) || 0;
            const price = Number(row.unit_price) || 0;
            return sum + qty * price;
          }, 0);
          totalEl.textContent = rupiah(total);
        };
        host.innerHTML = `<div class="page-loader" style="min-height:140px"><div class="spinner"></div></div>`;
        Promise.all([
          ensureVendor("tabulator"),
          api(`/products/${product.id}/custom-hpp`),
        ]).then(([TabulatorCtor, res]) => {
          if (!modal.isConnected) return;
          const items = (res.items || []).map((item) => ({
            name: item.name || "",
            quantity: Number(item.quantity ?? 0),
            unit_price: Number(item.unit_price ?? 0),
          }));
          host.innerHTML = "";
          table = new TabulatorCtor(host, {
            data: items,
            layout: "fitColumns",
            maxHeight: 300,
            placeholder: t("Belum ada bahan. Klik Tambah Bahan untuk menambahkan."),
            columns: [
              {
                title: t("Bahan / Nama"), field: "name", minWidth: 180, headerSort: false, editor: "input",
                editorParams: { maxLength: 200, selectContents: true },
                formatter: (cell) => esc(cell.getValue() || "-"),
              },
              {
                title: t("Jumlah"), field: "quantity", width: 120, hozAlign: "right", headerHozAlign: "right",
                headerSort: false, editor: "number", editorParams: { min: 0, step: "any" },
                formatter: (cell) => {
                  const value = Number(cell.getValue() || 0);
                  return Number.isFinite(value) ? String(value).replace(".", ",") : "0";
                },
              },
              {
                title: t("Harga"), field: "unit_price", width: 160, hozAlign: "right", headerHozAlign: "right",
                headerSort: false, editor: "number", editorParams: { min: 0, step: "any" },
                formatter: (cell) => rupiah(Number(cell.getValue() || 0)),
              },
              {
                title: t("Aksi"), field: "_hpp_action", width: 74, headerSort: false, hozAlign: "center", headerHozAlign: "center",
                formatter: () => `<button type="button" class="btn btn-ghost btn-sm custom-hpp-del" data-hpp-del aria-label="${esc(t("Hapus bahan"))}" title="${esc(t("Hapus bahan"))}">${icon("trash-2")}</button>`,
              },
            ],
          });
          table.on("tableBuilt", () => { renderIcons(host); recalc(); });
          table.on("renderComplete", () => renderIcons(host));
          table.on("cellEdited", () => { recalc(); });
          table.on("rowAdded", () => { renderIcons(host); recalc(); });
          table.on("rowDeleted", () => { recalc(); });
          host.addEventListener("click", (e) => {
            const delBtn = e.target.closest?.("[data-hpp-del]");
            if (!delBtn) return;
            const rowEl = delBtn.closest(".tabulator-row");
            if (!rowEl || !table) return;
            const row = table.getRow(rowEl);
            if (row) row.delete();
          });
          addBtn.addEventListener("click", async () => {
            if (!table) return;
            errBox.classList.add("hidden");
            await table.addData([{ name: "", quantity: "", unit_price: "" }], false);
            recalc();
          });
          recalc();
        }).catch((err) => {
          if (!modal.isConnected) return;
          host.innerHTML = "";
          showError(err?.message || t("Gagal memuat Custom HPP"));
        });
        saveBtn.addEventListener("click", async () => {
          if (!table) return;
          errBox.classList.add("hidden");
          const rows = table.getData();
          const items = [];
          for (let idx = 0; idx < rows.length; idx += 1) {
            const row = rows[idx];
            const name = String(row.name ?? "").trim();
            const rawQty = String(row.quantity ?? "").trim();
            const rawPrice = String(row.unit_price ?? "").trim();
            if (!name && !rawQty && !rawPrice) continue;
            if (!name) { showError(t("Nama bahan baris {n} wajib diisi", { n: idx + 1 })); return; }
            const quantity = Number(row.quantity);
            if (!Number.isFinite(quantity) || quantity <= 0) { showError(t("Jumlah bahan baris {n} harus lebih dari 0", { n: idx + 1 })); return; }
            const unitPrice = Number(row.unit_price);
            if (!Number.isFinite(unitPrice) || unitPrice < 0) { showError(t("Harga bahan baris {n} tidak valid", { n: idx + 1 })); return; }
            items.push({ name, quantity, unit_price: unitPrice });
          }
          setButtonLoading(saveBtn, true);
          try {
            await api(`/products/${product.id}/custom-hpp`, { method: "PUT", body: { items } });
            toast(t("Custom HPP berhasil disimpan"), "success");
            close();
            await load();
          } catch (err) {
            const msg = err?.message || t("Gagal menyimpan Custom HPP");
            errBox.textContent = msg;
            errBox.classList.remove("hidden");
            toast(msg, "error");
            setButtonLoading(saveBtn, false);
          }
        });
      },
    });
  };

  await loadCategories();
  draw();
  await load();
  const params = new URLSearchParams(location.search);
  if (params.get("new") === "1") history.replaceState({}, "", location.pathname);
  if (params.get("new") === "1") openProductForm();
}

/* ---------- Categories ---------- */

async function renderCategories(container) {
  let cats = [];
  let search = "";
  let page = 1;
  let limit = 20;
  let meta = { page: 1, limit: 20, total: 0, pages: 1 };
  let seq = 0;
  let searchTimer = null;
  captureCleanup(() => { clearTimeout(searchTimer); seq++; });

  const openForm = (cat = null) => {
    showModal({
      title: cat ? t("Edit Kategori") : t("Tambah Kategori"),
      body: `<form id="cat-form" class="stack" novalidate>
        <div id="cat-error" class="form-error hidden"></div>
        <div class="field"><label class="label">${esc(t("Nama Kategori"))} *</label><input class="input" name="name" required maxlength="120" value="${esc(cat?.name || "")}"></div>
        <div class="field"><label class="label">${esc(t("Deskripsi"))}</label><textarea class="textarea" name="description" rows="3">${esc(cat?.description || "")}</textarea></div>
      </form>`,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="save-cat-btn">${icon("save")} ${esc(t("Simpan"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        modal.querySelector("#save-cat-btn").addEventListener("click", async () => {
          const form = modal.querySelector("#cat-form");
          if (!validateForm(form)) return;
          const fd = new FormData(form);
          const name = String(fd.get("name") || "").trim();
          const description = String(fd.get("description") || "").trim() || null;
          const errBox = modal.querySelector("#cat-error");
          if (!name) {
            const msg = t("Nama kategori wajib diisi");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
          }
          const btn = modal.querySelector("#save-cat-btn");
          setButtonLoading(btn, true);
          try {
            if (cat) await api(`/categories/${cat.id}`, { method: "PUT", body: { name, description } });
            else await api("/categories", { method: "POST", body: { name, description } });
            toast(t("Kategori disimpan"), "success");
            close();
            await load();
          } catch (err) {
            const msg = err.message || t("Terjadi kesalahan");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); setButtonLoading(btn, false);
          }
        });
      },
    });
  };

  const bindTable = () => {
    const wrap = container.querySelector("#cat-table");
    if (!wrap) return;
    const table = cats.length ? `<table>
      <thead><tr><th style="width:36px"><input class="checkbox" type="checkbox" data-bulk-all aria-label="${esc(t("Pilih semua"))}"></th><th>${esc(t("Nama Kategori"))}</th><th>${esc(t("Deskripsi"))}</th><th class="text-right">${esc(t("Jumlah produk"))}</th><th>${esc(t("Tanggal dibuat"))}</th><th class="text-right">${esc(t("Aksi"))}</th></tr></thead>
      <tbody>${cats.map((c) => `<tr>
        <td><input class="checkbox" type="checkbox" data-bulk-id="${esc(c.id)}" aria-label="${esc(t("Pilih"))}"></td>
        <td class="strong">${esc(c.name)}</td>
        <td class="muted">${esc(c.description || "-")}</td>
        <td class="text-right"><span class="badge badge-neutral">${c.product_count ?? 0}</span></td>
        <td class="small muted">${formatDate(c.created_at)}</td>
        <td><div class="table-actions">
          <button class="btn btn-secondary btn-sm" data-edit="${esc(c.id)}">${icon("pencil")} ${esc(t("Edit"))}</button>
          <button class="btn btn-danger btn-sm" data-del="${esc(c.id)}">${icon("trash-2")}</button>
        </div></td>
      </tr>`).join("")}</tbody>
    </table>` : emptyState(t("Belum ada kategori"), search ? t("Coba ubah kata kunci pencarian.") : "", "tags");
    wrap.innerHTML = `${cats.length ? bulkBarHtml() : ""}<div class="table-wrap">${cats.length ? `<div id="cat-tabulator"></div>` : table}</div>
      <div id="cat-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("kategori") }) : ""}</div>`;
    renderIcons(wrap);
    bindPager(wrap.querySelector("#cat-pager"), meta, {
      onPage: (p) => { page = p; load(); },
      onSize: (n) => { limit = n; page = 1; load(); },
    });
    bindBulkSelection(wrap, {
      confirmTitle: "Hapus Kategori?",
      confirmMessage: (n) => t("{n} kategori akan dihapus. Produk dalam kategori ini tidak ikut terhapus.", { n }),
      onDelete: async (ids) => {
        const res = await api("/categories/bulk-delete", { method: "POST", body: { ids } });
        toast(t(res.message || "Kategori dihapus"), "success");
        await load();
      },
    });
    if (!wrap._ezCatActions) {
      wrap._ezCatActions = true;
      wrap.addEventListener("click", async (e) => {
        const editBtn = e.target.closest?.("[data-edit]");
        if (editBtn && wrap.contains(editBtn)) {
          openForm(cats.find((c) => c.id === editBtn.dataset.edit));
          return;
        }
        const delBtn = e.target.closest?.("[data-del]");
        if (delBtn && wrap.contains(delBtn)) {
          const ok = await confirmDialog({ title: t("Hapus Kategori?"), message: t("Produk dalam kategori ini tidak ikut terhapus."), confirmText: t("Hapus"), danger: true });
          if (!ok) return;
          try { await api(`/categories/${delBtn.dataset.del}`, { method: "DELETE" }); toast(t("Kategori dihapus"), "success"); await load(); }
          catch (err) { toast(err.message, "error"); }
        }
      });
    }
    if (cats.length) {
      enhanceTabulatorTable(wrap.querySelector("#cat-tabulator"), {
        fallback: table,
        data: cats,
        onRender: () => wrap._ezBulkSync?.(),
        columns: [
          bulkCheckColumn(),
          { title: t("Nama Kategori"), field: "name", minWidth: 170, formatter: (cell) => `<span class="strong">${esc(cell.getValue() || "-")}</span>` },
          { title: t("Deskripsi"), field: "description", minWidth: 200, cssClass: "ez-tab-wrap", formatter: (cell) => `<span class="muted">${esc(cell.getValue() || "-")}</span>` },
          { title: t("Jumlah produk"), field: "product_count", sorter: "number", hozAlign: "right", headerHozAlign: "right", width: 140, formatter: (cell) => `<span class="badge badge-neutral">${cell.getRow().getData().product_count ?? 0}</span>` },
          { title: t("Tanggal dibuat"), field: "created_at", minWidth: 130, formatter: (cell) => `<span class="small muted">${formatDate(cell.getValue())}</span>` },
          {
            title: t("Aksi"), field: "_actions", headerSort: false, hozAlign: "right", headerHozAlign: "right", width: 150,
            formatter: (cell) => {
              const c = cell.getRow().getData();
              return `<div class="table-actions">
                <button class="btn btn-secondary btn-sm" data-edit="${esc(c.id)}">${icon("pencil")} ${esc(t("Edit"))}</button>
                <button class="btn btn-danger btn-sm" data-del="${esc(c.id)}">${icon("trash-2")}</button>
              </div>`;
            },
          },
        ],
      });
    }
  };

  const draw = () => {
    container.innerHTML = `${pageHeader(t("Kategori"), t("Kelompokkan produk agar mudah dicari pembeli."), `<button class="btn btn-primary" id="add-cat-btn">${icon("plus")} ${esc(t("Tambah Kategori"))}</button>`, { icon: "tags", badge: "EazZy Apps • " + t("Kategori") })}
      <div class="card">
        <div class="card-body" style="padding-bottom:.75rem">
          <div class="search-box">${icon("search")}<input class="input" id="cat-search" type="search" placeholder="${esc(t("Cari kategori..."))}" value="${esc(search)}" aria-label="${esc(t("Cari kategori..."))}"></div>
        </div>
        <div id="cat-table"></div>
      </div>`;
    renderIcons(container);
    bindTable();
    container.querySelector("#add-cat-btn")?.addEventListener("click", () => openForm());
    container.querySelector("#cat-search")?.addEventListener("input", (e) => {
      search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { page = 1; load(); }, 300);
    });
    const catSearchInput = container.querySelector("#cat-search");
    if (catSearchInput) {
      attachSearchSuggest(catSearchInput, {
        fetcher: async (q, signal) => {
          const res = await api(`/categories?search=${encodeURIComponent(q)}&limit=5`, { signal });
          return (res.categories || []).map((c) => ({
            label: c.name,
            sublabel: [c.description, `${c.product_count ?? 0} ${t("produk")}`].filter(Boolean).join(" • "),
            value: c.name,
          }));
        },
      });
    }
  };

  const load = async () => {
    const my = ++seq;
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search.trim()) params.set("search", search.trim());
    try {
      const data = await api(`/categories?${params.toString()}`);
      if (my !== seq) return;
      cats = data.categories || [];
      meta = data.meta || { page, limit, total: cats.length, pages: 1 };
      page = Number(meta.page || page);
      if (!cats.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return load(); }
      bindTable();
    } catch (err) {
      if (my !== seq) return;
      toast(err.message || t("Gagal memuat kategori"), "error");
    }
  };

  draw();
  await load();
}

/* ---------- Orders ---------- */

async function renderOrders(container) {
  let orders = [];
  let filterStatus = "";
  let search = "";
  let page = 1;
  let limit = 20;
  let meta = { page: 1, limit: 20, total: 0, pages: 1 };
  let seq = 0;
  let searchTimer = null;
  captureCleanup(() => { clearTimeout(searchTimer); seq++; });

  const buildQuery = () => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(limit));
    if (search.trim()) params.set("search", search.trim());
    if (filterStatus) params.set("status", filterStatus);
    return params.toString();
  };

  const load = async () => {
    const my = ++seq;
    try {
      const data = await api(`/orders?${buildQuery()}`);
      if (my !== seq) return;
      orders = data.orders || [];
      meta = data.meta || { page, limit, total: orders.length, pages: 1 };
      page = Number(meta.page || page);
      if (!orders.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return load(); }
      bindTable();
    } catch (err) {
      if (my !== seq) return;
      toast(err.message || t("Gagal memuat pesanan"), "error");
    }
  };

  const openOrderDetail = (order) => {
    const shipment = (order.shipments || [])[order.shipments?.length - 1] || null;
    const hasPhysical = orderHasPhysicalItems(order);
    const statusChoices = hasPhysical
      ? ["pending", "confirmed", "processing", "shipped", "completed", "cancelled"]
      : ["pending", "confirmed", "processing", "completed", "cancelled"];
    const itemFlagBadges = (it) => {
      const bits = [];
      if (it.is_preorder) {
        bits.push(`<span class="badge badge-warning">${esc(t("Pre-order"))}${it.preorder_days ? ` • ${Number(it.preorder_days)} ${esc(t("hari"))}` : ""}</span>`);
      }
      if (it.is_physical === false) bits.push(`<span class="badge badge-info">${esc(t("Non-fisik"))}</span>`);
      return bits.length ? `<span class="ez-order-item-badges">${bits.join(" ")}</span>` : "";
    };
    const itemExtra = (it) => {
      const parts = [];
      if (it.is_preorder) {
        const ready = it.preorder_ready_at ? formatDate(it.preorder_ready_at) : "-";
        parts.push(`<div class="small muted" style="margin-top:.25rem">${esc(t("Perkiraan selesai"))}: ${esc(ready)}${it.preorder_note ? ` • ${esc(t("Catatan pre-order"))}: ${esc(it.preorder_note)}` : ""}</div>`);
      }
      if (it.is_physical === false && it.non_physical_info) {
        parts.push(`<div class="ez-order-np"><div class="label tiny">${esc(t("Informasi Pembeli"))}</div>${nonPhysicalInfoHtml(it.non_physical_info)}</div>`);
      }
      return parts.join("");
    };
    const body = `<div class="stack">
      <div class="flex justify-between items-center flex-wrap gap-1">
        <div><div class="small muted">${esc(t("Nomor pesanan"))}</div><div class="strong" style="font-size:1.05rem">${esc(order.order_number)}</div><div class="small muted">${formatDate(order.created_at, true)} • ${esc(order.source === "storefront" ? t("Toko Online") : t("Manual"))}</div></div>
        <div class="flex gap-1">${statusBadge(order.status, order)} ${paymentBadge(order.payment_status)}</div>
      </div>
      <div class="flex gap-1 flex-wrap">
        <button type="button" class="btn btn-secondary btn-sm" id="order-invoice-btn">${icon("file-text")} ${esc(t("Faktur / Invoice"))}</button>
        <button type="button" class="btn btn-secondary btn-sm" id="order-receipt-btn">${icon("receipt")} ${esc(t("Bukti Pembayaran"))}</button>
      </div>
      ${state.store?.is_online !== false ? `<div class="track-qr-card">
        <div id="order-detail-qr" class="track-qr-box" style="width:132px;height:132px" role="img" aria-label="${esc(t("QR Lacak Pesanan"))}"></div>
        <div class="stack" style="gap:.35rem">
          <div class="strong">${esc(t("QR Lacak Pesanan untuk Pembeli"))}</div>
          <div class="small muted">${esc(t("Tunjukkan atau cetak QR ini agar pembeli dapat memindai dan melacak pesanan di smartphone."))}</div>
          <div class="flex gap-1 flex-wrap">
            <button type="button" class="btn btn-secondary btn-sm" id="order-detail-share">${icon("share-2")} ${esc(t("Bagikan Tautan Lacak"))}</button>
            <button type="button" class="btn btn-secondary btn-sm" id="order-detail-qr-download" disabled>${icon("download")} ${esc(t("Unduh QR"))}</button>
          </div>
        </div>
      </div>` : `<div class="alert">${esc(t("Toko sedang offline (private). Aktifkan toko online untuk membagikan QR pelacakan publik."))}</div>`}
      <div class="divider"></div>
      <div class="grid grid-2" style="gap:1rem">
        <div><div class="label mb-1">${esc(t("Pelanggan"))}</div>
          <div class="strong">${esc(order.customer?.name || order.shipping_name || "-")}</div>
          <div class="small muted">${esc(order.customer?.phone || order.shipping_phone || "")}</div>
          <div class="small muted">${esc(order.customer?.email || "")}</div>
        </div>
        ${hasPhysical ? `<div><div class="label mb-1">${esc(t("Alamat pengiriman"))}</div>
          <div class="small">${esc([order.shipping_address || order.customer?.address, order.shipping_city || order.customer?.city, order.shipping_postal_code || order.customer?.postal_code].filter(Boolean).join(", ") || "-")}</div>
        </div>` : `<div><div class="label mb-1">${esc(t("Pengiriman"))}</div>
          <div class="small muted">${esc(t("Pesanan non-fisik tidak memerlukan pengiriman."))}</div>
        </div>`}
      </div>
      <div><div class="label mb-1">${esc(t("Item"))}</div>
        ${order.items.map((it) => `<div class="ez-order-item">
          <div class="summary-row" style="margin:0;border:0;padding:0"><span>${esc(it.product_name)}${it.variant_name ? ` (${esc(it.variant_name)})` : ""} × ${it.quantity}${itemFlagBadges(it)}</span><span>${rupiah(it.subtotal)}</span></div>
          ${itemExtra(it)}
        </div>`).join("")}
        ${order.shipping_cost ? `<div class="summary-row"><span>${esc(t("Ongkos Kirim"))}</span><span>${rupiah(order.shipping_cost)}</span></div>` : ""}
        ${order.discount ? `<div class="summary-row"><span>${esc(t("Diskon"))}${order.promo_code ? ` (${esc(order.promo_code)})` : ""}</span><span>− ${rupiah(order.discount)}</span></div>` : ""}
        <div class="summary-row total"><span>${esc(t("Total"))}</span><span>${rupiah(order.total)}</span></div>
        ${order.promo_code ? `<div class="small muted" style="margin-top:.35rem">${esc(t("Promo"))}: <span class="code">${esc(order.promo_code)}</span>${order.promo_name ? ` — ${esc(order.promo_name)}` : ""} (− ${rupiah(order.promo_discount || 0)})</div>` : ""}
      </div>
      ${order.notes ? `<div class="alert">${esc(t("Catatan"))}: ${esc(order.notes)}</div>` : ""}
      ${order.payment_method_name || order.payment_proof_url ? `<div class="card card-pad stack" style="background:var(--surface-soft)">
        <div class="flex justify-between items-center flex-wrap gap-1">
          <h4 style="margin:0">${esc(t("Instruksi Pembayaran"))}</h4>
          ${order.payment_status === "paid" ? `<span class="badge badge-success">${esc(t("Sudah dikonfirmasi"))}</span>` : `<span class="badge badge-neutral">${esc(t("Belum dikonfirmasi"))}</span>`}
        </div>
        ${order.payment_method_name ? `<div><div class="strong">${esc(order.payment_method_name)}</div><div class="small muted">${esc(order.payment_method_type ? paymentMethodTypeLabel(order.payment_method_type) : "")}</div></div>` : ""}
        ${order.payment_account_name ? `<div class="small">${esc(t("Atas Nama"))}: <strong>${esc(order.payment_account_name)}</strong></div>` : ""}
        ${order.payment_account_number ? `<div class="small">${esc(t("Nomor Rekening / Akun"))}: <span class="code">${esc(order.payment_account_number)}</span></div>` : ""}
        ${order.payment_instructions ? `<div class="small" style="white-space:pre-line">${esc(order.payment_instructions)}</div>` : ""}
        ${order.payment_qr_url ? `<div><img src="${esc(order.payment_qr_url)}" alt="${esc(t("Kode QR Pembayaran"))}" style="width:140px;height:140px;object-fit:contain;border:1px solid var(--border);border-radius:8px;background:#fff;padding:4px"></div>` : ""}
        ${order.payment_proof_url ? `<div><div class="label">${esc(t("Bukti Pembayaran"))}</div><div class="flex items-center gap-2 flex-wrap"><a href="${esc(order.payment_proof_url)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${icon("external-link")} ${esc(t("Lihat Bukti"))}</a>${order.payment_proof_uploaded_at ? `<span class="small muted">${esc(formatDate(order.payment_proof_uploaded_at, true))}</span>` : ""}</div><div class="mt-1"><img src="${esc(order.payment_proof_url)}" alt="${esc(t("Bukti Pembayaran"))}" style="max-width:200px;max-height:160px;object-fit:contain;border:1px solid var(--border);border-radius:8px;background:#fff;padding:4px"></div></div>` : ""}
        ${order.payment_confirmed_at ? `<div class="small muted">${esc(t("Pembayaran Dikonfirmasi"))}: ${esc(formatDate(order.payment_confirmed_at, true))}</div>` : ""}
        ${order.payment_status !== "paid" && order.status !== "cancelled" ? `<div class="flex justify-end"><button type="button" class="btn btn-primary btn-sm" id="confirm-payment-btn">${icon("check-circle-2")} ${esc(t("Konfirmasi Pembayaran"))}</button></div>` : ""}
      </div>` : ""}
      <div class="divider"></div>
      <form id="order-update-form" class="stack" novalidate>
        <h4 style="margin:0">${esc(t("Ubah Status"))}</h4>
        <div class="form-grid">
          <div class="field"><label class="label">${esc(t("Status"))}</label><select class="select" name="status">${statusChoices.map((s) => `<option value="${s}" ${order.status === s ? "selected" : ""}>${esc(orderStatusLabel(s, order))}</option>`).join("")}</select></div>
          <div class="field"><label class="label">${esc(t("Pembayaran"))}</label><select class="select" name="payment_status">${["unpaid","paid","refunded"].map((s) => `<option value="${s}" ${order.payment_status === s ? "selected" : ""}>${esc(paymentLabel(s))}</option>`).join("")}</select></div>
          ${hasPhysical ? `<div class="field"><label class="label">${esc(t("Ongkos Kirim"))}</label><input class="input" name="shipping_cost" type="number" min="0" value="${order.shipping_cost ?? 0}"></div>` : ""}
          <div class="field"><label class="label">${esc(t("Diskon"))}</label><input class="input" name="discount" type="number" min="0" value="${order.discount ?? 0}"></div>
          <div class="field full"><label class="label">${esc(t("Catatan"))}</label><textarea class="textarea" name="notes" rows="2">${esc(order.notes || "")}</textarea></div>
        </div>
        <div class="flex justify-end"><button class="btn btn-primary btn-sm" type="submit" id="order-update-btn">${icon("save")} ${esc(t("Simpan Perubahan"))}</button></div>
      </form>
      ${hasPhysical ? `<div class="divider"></div>
      <form id="shipment-form" class="stack" novalidate>
        <div class="flex justify-between items-center flex-wrap gap-1"><h4 style="margin:0">${esc(t("Pengiriman"))}</h4>${shipment ? shipBadge(shipment.status) : `<span class="badge badge-neutral">${esc(t("Belum ada pengiriman"))}</span>`}</div>
        <div class="form-grid">
          <div class="field"><label class="label">${esc(t("Kurir"))} *</label><input class="input" name="courier" required maxlength="100" value="${esc(shipment?.courier || "")}" placeholder="JNE / J&T / SiCepat"></div>
          <div class="field"><label class="label">${esc(t("Nomor Resi"))}</label><input class="input" name="tracking_number" value="${esc(shipment?.tracking_number || "")}"></div>
          <div class="field"><label class="label">${esc(t("Status Pengiriman"))}</label><select class="select" name="status">${["pending","picked_up","in_transit","out_for_delivery","delivered","returned"].map((s) => `<option value="${s}" ${shipment?.status === s ? "selected" : ""}>${esc(shipmentLabel(s))}</option>`).join("")}</select></div>
          <div class="field"><label class="label">${esc(t("Catatan"))}</label><input class="input" name="notes" value="${esc(shipment?.notes || "")}"></div>
        </div>
        <div class="flex justify-end"><button class="btn btn-primary btn-sm" type="submit" id="shipment-save-btn">${icon("truck")} ${esc(t("Simpan Pengiriman"))}</button></div>
      </form>` : ""}
    </div>`;
    showModal({
      title: `${t("Detail Pesanan")} ${order.order_number}`,
      size: "modal-lg",
      body,
      onMount(modal, close) {
        renderIcons(modal);
        modal.querySelectorAll("#order-update-form select, #shipment-form select").forEach((sel) => {
          enhanceTomSelect(sel, { controlInput: null });
        });
        const trackUrl = `${location.origin}/lacak?q=${encodeURIComponent(order.order_number)}`;
        if (state.store?.is_online !== false && modal.querySelector("#order-detail-qr")) {
          renderQrCode(modal.querySelector("#order-detail-qr"), trackUrl, {
            size: 132,
            filename: `qr-lacak-${order.order_number}`,
          }).then((result) => {
            const dl = modal.querySelector("#order-detail-qr-download");
            if (!result || !dl || !dl.isConnected) return;
            dl.disabled = false;
            dl.addEventListener("click", () => {
              try { result.qr.download({ name: result.filename, extension: "png" }); }
              catch { toast(t("Gagal mengunduh QR"), "error"); }
            });
          });
          modal.querySelector("#order-detail-share")?.addEventListener("click", () => openShareModal({
            title: t("Bagikan Pelacakan"),
            url: trackUrl,
            description: t("Pindai kode QR atau bagikan tautan untuk melacak pesanan ini."),
            filename: `qr-lacak-${order.order_number}`,
            text: t("Lacak pesanan {number} di EazZy Apps:", { number: order.order_number }),
          }));
        }
        modal.querySelector("#order-invoice-btn")?.addEventListener("click", () => {
          close();
          openOrderDocumentModal({ order, store: state.store, docType: "invoice" });
        });
        modal.querySelector("#order-receipt-btn")?.addEventListener("click", () => {
          close();
          openOrderDocumentModal({ order, store: state.store, docType: "receipt" });
        });
        modal.querySelector("#confirm-payment-btn")?.addEventListener("click", async (e) => {
          const btn = e.currentTarget;
          setButtonLoading(btn, true);
          try {
            const res = await api(`/orders/${order.id}/confirm-payment`, { method: "POST" });
            toast(t("Pembayaran pesanan berhasil dikonfirmasi"), "success");
            close();
            openOrderDetail(res.order);
            await load();
          } catch (err) { toast(err.message || t("Terjadi kesalahan"), "error"); setButtonLoading(btn, false); }
        });
        const updateForm = modal.querySelector("#order-update-form");
        updateForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(updateForm);
          const btn = modal.querySelector("#order-update-btn");
          setButtonLoading(btn, true);
          try {
            const res = await api(`/orders/${order.id}`, { method: "PUT", body: {
                status: fd.get("status"),
              payment_status: fd.get("payment_status"),
              shipping_cost: hasPhysical ? Number(fd.get("shipping_cost") || 0) : 0,
              discount: Number(fd.get("discount") || 0),
              notes: String(fd.get("notes") || "").trim() || null,
            }});
            toast(t("Pesanan diperbarui"), "success");
            close();
            openOrderDetail(res.order);
            await load();
          } catch (err) { toast(err.message, "error"); setButtonLoading(btn, false); }
        });
        const shipForm = modal.querySelector("#shipment-form");
        shipForm?.addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(shipForm);
          const btn = modal.querySelector("#shipment-save-btn");
          if (!String(fd.get("courier") || "").trim()) { toast(t("Kurir wajib diisi"), "error"); return; }
          setButtonLoading(btn, true);
          try {
            const res = await api(`/orders/${order.id}/shipment`, { method: "POST", body: {
              courier: String(fd.get("courier") || "").trim(),
              tracking_number: String(fd.get("tracking_number") || "").trim() || null,
              status: fd.get("status"),
              notes: String(fd.get("notes") || "").trim() || null,
            }});
            toast(t("Pengiriman diperbarui"), "success");
            close();
            openOrderDetail(res.order);
            await load();
          } catch (err) { toast(err.message, "error"); setButtonLoading(btn, false); }
        });
      },
    });
  };

  const openManualOrder = async () => {
    let products = [];
    let customers = [];
    let paymentMethods = [];
    let promos = [];
    try {
      const [pRes, cRes, mRes, promoRes] = await Promise.all([
        api("/products?page=1&limit=100"),
        api("/store/customers?page=1&limit=100"),
        api("/store/payment-methods?status=active&limit=100"),
        api("/promos/active"),
      ]);
      products = pRes.products.filter((p) => p.is_active);
      customers = cRes.customers;
      paymentMethods = mRes.payment_methods || [];
      promos = (promoRes.promos || []).filter((p) => p.code);
    } catch (err) { toast(err.message, "error"); return; }
    if (!products.length) { toast(t("Tambahkan produk terlebih dahulu"), "error"); return; }
    const productOptions = products.map((p) => {
      const tags = [];
      tags.push(p.is_preorder ? t("Pre-order") : `stok ${p.total_stock}`);
      if (p.is_physical === false) tags.push(t("Non-fisik"));
      return `<option value="${esc(p.id)}">${esc(p.name)} — ${rupiah(p.price)} (${esc(tags.join(" • "))})</option>`;
    }).join("");
    const itemRow = (idx) => `<div class="grid" data-order-item style="grid-template-columns:1.5fr 1fr .55fr auto;gap:.45rem;align-items:start;margin-bottom:.5rem">
      <select class="select input-sm" data-oi="product">${productOptions}</select>
      <select class="select input-sm" data-oi="variant"></select>
      <div class="field" style="gap:.15rem"><input class="input input-sm" data-oi="qty" type="number" min="1" step="1" required data-label="${esc(t("Jumlah"))}" aria-label="${esc(t("Jumlah"))}" value="1"></div>
      <button type="button" class="btn btn-ghost btn-sm" data-remove-item style="color:var(--danger)">${icon("x")}</button>
    </div>`;
    const body = `<form id="manual-order-form" class="stack" novalidate>
      <div id="manual-order-error" class="form-error hidden"></div>
      <div>
        <label class="label">${esc(t("Pelanggan"))}</label>
        <select class="select" id="order-customer-select">
          <option value="__new">— ${esc(t("Pelanggan Baru"))} —</option>
          ${customers.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (${esc(c.phone || c.email || "-")})</option>`).join("")}
        </select>
      </div>
      <div id="new-customer-fields" class="form-grid">
        <div class="field"><label class="label">${esc(t("Nama"))} *</label><input class="input" name="cust_name" required maxlength="160"></div>
        <div class="field"><label class="label">${esc(t("Telepon"))}</label><input class="input" name="cust_phone"></div>
        <div class="field"><label class="label">${esc(t("Email"))}</label><input class="input" type="email" name="cust_email"></div>
        <div class="field" data-physical-customer><label class="label">${esc(t("Kota"))}</label><input class="input" name="cust_city"></div>
        <div class="field full" data-physical-customer><label class="label">${esc(t("Alamat"))}</label><textarea class="textarea" name="cust_address" rows="2"></textarea></div>
      </div>
      <div class="divider"></div>
      <div>
        <div class="flex justify-between items-center mb-1"><label class="label" style="margin:0">${esc(t("Item"))}</label><button type="button" class="btn btn-secondary btn-sm" id="add-order-item">${icon("plus")} ${esc(t("Tambah Item"))}</button></div>
        <div id="order-items">${itemRow(0)}</div>
      </div>
      <div class="form-grid">
        <div class="field"><label class="label">${esc(t("Ongkos Kirim"))}</label><input class="input" name="shipping_cost" type="number" min="0" value="0"></div>
        <div class="field"><label class="label">${esc(t("Diskon"))}</label><input class="input" name="discount" type="number" min="0" value="0"></div>
        <div class="field"><label class="label">${esc(t("Status"))}</label><select class="select" name="status">${["pending","confirmed","processing"].map((s) => `<option value="${s}">${esc(statusLabel(s))}</option>`).join("")}</select></div>
        <div class="field"><label class="label">${esc(t("Pembayaran"))}</label><select class="select" name="payment_status">${["unpaid","paid"].map((s) => `<option value="${s}">${esc(paymentLabel(s))}</option>`).join("")}</select></div>
        <div class="field full"><label class="label">${esc(t("Metode Pembayaran"))}</label><select class="select" name="payment_method_id"><option value="">${esc(t("Tanpa metode pembayaran"))}</option>${paymentMethods.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(paymentMethodTypeLabel(m.method_type))})</option>`).join("")}</select></div>
        ${promos.length ? `<div class="field full"><label class="label">${esc(t("Kode Promo"))}</label><select class="select" name="promo_code" id="manual-promo-select"><option value="">${esc(t("Tanpa promo"))}</option>${promos.map((p) => `<option value="${esc(p.code)}">${esc(p.code)} — ${esc(p.name)} (${p.discount_type === "percent" ? `${Number(p.discount_value || 0)}%` : rupiah(p.discount_value || 0)})</option>`).join("")}</select><span class="help">${esc(t("Pilih promo yang tersedia (opsional)."))}</span></div>` : ""}
        <div class="field full"><label class="label">${esc(t("Catatan"))}</label><textarea class="textarea" name="notes" rows="2"></textarea></div>
      </div>
      <div class="card card-pad" style="background:var(--surface-soft)">
        <div class="summary-row total" style="margin:0;border:0;padding:0"><span>${esc(t("Hitung Total"))}</span><span id="manual-total">${rupiah(0)}</span></div>
      </div>
    </form>`;
    showModal({
      title: t("Pesanan Manual"),
      size: "modal-lg",
      body,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="manual-order-save">${icon("save")} ${esc(t("Simpan Pesanan"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        const itemsBox = modal.querySelector("#order-items");
        const refreshProductRow = (row) => {
          const pSel = row.querySelector('[data-oi="product"]');
          const vSel = row.querySelector('[data-oi="variant"]');
          const p = products.find((x) => x.id === pSel.value);
          if (p && p.variants.length) {
            const opts = p.variants.map((v) => ({
              value: v.id,
              label: `${v.name} (${rupiah(v.price_override ?? p.price)}, stok ${v.stock})`,
            }));
            const first = p.variants.find((v) => v.stock > 0) || p.variants[0];
            setTomSelectOptions(vSel, opts, { value: first?.id || "", disabled: false });
          } else {
            setTomSelectOptions(vSel, [{ value: "", label: "—" }], { value: "", disabled: true });
          }
          updateTotal();
        };
        const promoDiscountFor = (promo, subtotal) => {
          if (!promo) return 0;
          if (subtotal < Number(promo.min_purchase || 0)) return 0;
          let value = promo.discount_type === "percent"
            ? (subtotal * Number(promo.discount_value || 0)) / 100
            : Number(promo.discount_value || 0);
          if (promo.max_discount != null) value = Math.min(value, Number(promo.max_discount));
          return Math.max(0, Math.min(subtotal, Math.round(value)));
        };
        const updateTotal = () => {
          let subtotal = 0;
          let anyPhysical = false;
          modal.querySelectorAll("[data-order-item]").forEach((row) => {
            const p = products.find((x) => x.id === row.querySelector('[data-oi="product"]').value);
            if (!p) return;
            if (p.is_physical !== false) anyPhysical = true;
            const vId = row.querySelector('[data-oi="variant"]').value;
            const variant = p.variants.find((v) => v.id === vId);
            const price = variant?.price_override ?? p.price;
            const qty = Math.max(0, Number(row.querySelector('[data-oi="qty"]').value || 0));
            subtotal += price * qty;
          });
          const shipInput = modal.querySelector('[name="shipping_cost"]');
          if (shipInput) {
            if (!anyPhysical) shipInput.value = "0";
            shipInput.disabled = !anyPhysical;
          }
          modal.querySelectorAll("[data-physical-customer]").forEach((el) => {
            el.classList.toggle("hidden", !anyPhysical);
            el.querySelectorAll("input, textarea").forEach((inp) => { inp.disabled = !anyPhysical; });
          });
          const sc = anyPhysical ? Number(modal.querySelector('[name="shipping_cost"]').value || 0) : 0;
          const disc = Number(modal.querySelector('[name="discount"]').value || 0);
          const promoCode = modal.querySelector('[name="promo_code"]')?.value || "";
          const promo = promos.find((x) => x.code === promoCode);
          const promoDisc = promoDiscountFor(promo, subtotal);
          modal.querySelector("#manual-total").textContent = rupiah(Math.max(0, subtotal + sc - disc - promoDisc));
        };
        const bindRow = async (row) => {
          const pSel = row.querySelector('[data-oi="product"]');
          const vSel = row.querySelector('[data-oi="variant"]');
          pSel.addEventListener("change", () => refreshProductRow(row));
          vSel.addEventListener("change", updateTotal);
          row.querySelector('[data-oi="qty"]').addEventListener("input", updateTotal);
          row.querySelector("[data-remove-item]").addEventListener("click", () => {
            if (itemsBox.querySelectorAll("[data-order-item]").length > 1) { row.remove(); updateTotal(); }
          });
          await Promise.all([
            enhanceTomSelect(pSel, { placeholder: t("Pilih Produk"), searchField: ["text"] }),
            enhanceTomSelect(vSel, { placeholder: t("Pilih Varian"), searchField: ["text"] }),
          ]);
          refreshProductRow(row);
        };
        itemsBox.querySelectorAll("[data-order-item]").forEach((row) => { bindRow(row); });
        modal.querySelector("#add-order-item").addEventListener("click", () => {
          const wrap = document.createElement("div");
          wrap.innerHTML = itemRow(0);
          const row = wrap.firstElementChild;
          itemsBox.appendChild(row);
          bindRow(row);
        });
        modal.querySelectorAll("#manual-order-form select[name=\"status\"], #manual-order-form select[name=\"payment_status\"], #manual-order-form select[name=\"payment_method_id\"]").forEach((sel) => {
          enhanceTomSelect(sel, { controlInput: null });
        });
        const manualPromoSel = modal.querySelector("#manual-promo-select");
        if (manualPromoSel) {
          enhanceTomSelect(manualPromoSel, {
            controlInput: null,
            placeholder: t("Tanpa promo"),
            onChange: () => updateTotal(),
          });
        }
        modal.querySelectorAll('[name="shipping_cost"],[name="discount"]').forEach((inp) => inp.addEventListener("input", updateTotal));
        const custSelect = modal.querySelector("#order-customer-select");
        const newFields = modal.querySelector("#new-customer-fields");
        const toggleNewCustomer = () => {
          const isNew = custSelect.value === "__new";
          newFields.classList.toggle("hidden", !isNew);
          newFields.querySelectorAll("input, textarea, select").forEach((el) => { el.disabled = !isNew; });
        };
        custSelect.addEventListener("change", toggleNewCustomer);
        enhanceTomSelect(custSelect, { placeholder: t("Pilih Pelanggan"), searchField: ["text"] });
        toggleNewCustomer();
        updateTotal();

        modal.querySelector("#manual-order-save").addEventListener("click", async () => {
          const form = modal.querySelector("#manual-order-form");
          const errBox = modal.querySelector("#manual-order-error");
          errBox.classList.add("hidden");
          if (!validateForm(form)) return;
          const fd = new FormData(form);
          const items = [];
          modal.querySelectorAll("[data-order-item]").forEach((row) => {
            const pid = row.querySelector('[data-oi="product"]').value;
            const vid = row.querySelector('[data-oi="variant"]').value || null;
            const qty = Number(row.querySelector('[data-oi="qty"]').value || 0);
            if (pid && qty > 0) items.push({ product_id: pid, variant_id: vid, quantity: qty });
          });
          if (!items.length) {
            const msg = t("Tambahkan minimal satu item");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
          }
          const body = {
            customer_id: custSelect.value !== "__new" ? custSelect.value : null,
            customer: custSelect.value === "__new" ? {
              name: String(fd.get("cust_name") || "").trim(),
              phone: String(fd.get("cust_phone") || "").trim() || null,
              email: String(fd.get("cust_email") || "").trim() || null,
              address: String(fd.get("cust_address") || "").trim() || null,
              city: String(fd.get("cust_city") || "").trim() || null,
            } : null,
            items,
            shipping_cost: Number(fd.get("shipping_cost") || 0),
            discount: Number(fd.get("discount") || 0),
            promo_code: String(fd.get("promo_code") || "").trim() || null,
            notes: String(fd.get("notes") || "").trim() || null,
            status: fd.get("status"),
            payment_status: fd.get("payment_status"),
            payment_method_id: String(fd.get("payment_method_id") || "").trim() || null,
          };
          if (custSelect.value === "__new" && !body.customer.name) {
            const msg = t("Nama pelanggan wajib diisi");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
          }
          const btn = modal.querySelector("#manual-order-save");
          setButtonLoading(btn, true);
          try {
            const res = await api("/orders", { method: "POST", body });
            toast(t("Pesanan berhasil dibuat"), "success");
            close();
            await load();
            openOrderDetail(res.order);
          } catch (err) {
            const msg = err.message || t("Terjadi kesalahan");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); setButtonLoading(btn, false);
          }
        });
      },
    });
  };

  const tableHtml = () => {
    if (!orders.length) return emptyState(t("Belum ada pesanan"), (filterStatus || search) ? t("Coba ubah kata kunci pencarian atau filter.") : t("Pesanan dari toko online atau pesanan manual akan muncul di sini."), "clipboard-list");
    return `<table>
      <thead><tr><th style="width:36px"><input class="checkbox" type="checkbox" data-bulk-all aria-label="${esc(t("Pilih semua"))}"></th><th>${esc(t("Pesanan"))}</th><th>${esc(t("Pelanggan"))}</th><th>${esc(t("Item"))}</th><th class="text-right">${esc(t("Total"))}</th><th>${esc(t("Pembayaran"))}</th><th>${esc(t("Status"))}</th><th class="text-right">${esc(t("Aksi"))}</th></tr></thead>
      <tbody>${orders.map((o) => `<tr>
        <td><input class="checkbox" type="checkbox" data-bulk-id="${esc(o.id)}" aria-label="${esc(t("Pilih"))}"></td>
        <td><div class="strong">${esc(o.order_number)}</div><div class="small muted">${formatDate(o.created_at, true)}</div></td>
        <td><div>${esc(o.customer?.name || o.shipping_name || "-")}</div><div class="small muted">${esc(o.customer?.phone || o.shipping_phone || "")}</div></td>
        <td>${o.items.reduce((n, it) => n + it.quantity, 0)}</td>
        <td class="text-right strong">${rupiah(o.total)}</td>
        <td>${paymentBadge(o.payment_status)}</td>
        <td>${statusBadge(o.status, o)}</td>
        <td><div class="table-actions"><button class="btn btn-secondary btn-sm" data-detail="${esc(o.id)}">${icon("eye")} ${esc(t("Detail"))}</button></div></td>
      </tr>`).join("")}</tbody>
    </table>`;
  };

  const bindTable = () => {
    const box = container.querySelector("#order-table");
    if (!box) return;
    const fallback = tableHtml();
    box.innerHTML = `${orders.length ? bulkBarHtml() : ""}<div class="table-wrap">${orders.length ? `<div id="order-tabulator"></div>` : fallback}</div>
      <div id="order-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("pesanan") }) : ""}</div>`;
    renderIcons(box);
    bindPager(box.querySelector("#order-pager"), meta, {
      onPage: (p) => { page = p; load(); },
      onSize: (n) => { limit = n; page = 1; load(); },
    });
    bindBulkSelection(box, {
      confirmTitle: "Hapus Pesanan?",
      confirmMessage: (n) => t("{n} pesanan akan dihapus permanen. Stok produk untuk pesanan yang belum dibatalkan dikembalikan dan bukti pembayaran ikut dihapus.", { n }),
      confirmText: "Hapus",
      onDelete: async (ids) => {
        const res = await api("/orders/bulk-delete", { method: "POST", body: { ids } });
        toast(t(res.message || "Pesanan dihapus"), "success");
        await load();
      },
    });
    if (!box._ezOrderActions) {
      box._ezOrderActions = true;
      box.addEventListener("click", (e) => {
        const btn = e.target.closest?.("[data-detail]");
        if (!btn || !box.contains(btn)) return;
        const o = orders.find((x) => x.id === btn.dataset.detail);
        if (o) openOrderDetail(o);
      });
    }
    if (orders.length) {
      enhanceTabulatorTable(box.querySelector("#order-tabulator"), {
        fallback,
        data: orders,
        onRender: () => box._ezBulkSync?.(),
        columns: [
          bulkCheckColumn(),
          { title: t("Pesanan"), field: "order_number", minWidth: 170, formatter: (cell) => {
            const o = cell.getRow().getData();
            return `<div class="strong">${esc(o.order_number)}</div><div class="small muted">${formatDate(o.created_at, true)}</div>`;
          } },
          { title: t("Pelanggan"), field: "customer", minWidth: 160, cssClass: "ez-tab-wrap", sorter: tabTextSorter((o) => o.customer?.name || o.shipping_name || ""), formatter: (cell) => {
            const o = cell.getRow().getData();
            return `<div>${esc(o.customer?.name || o.shipping_name || "-")}</div><div class="small muted">${esc(o.customer?.phone || o.shipping_phone || "")}</div>`;
          } },
          { title: t("Item"), field: "items", width: 80, sorter: tabNumberSorter((o) => (o.items || []).reduce((n, it) => n + Number(it.quantity || 0), 0)), formatter: (cell) => esc((cell.getRow().getData().items || []).reduce((n, it) => n + Number(it.quantity || 0), 0)) },
          { title: t("Total"), field: "total", sorter: "number", hozAlign: "right", headerHozAlign: "right", minWidth: 120, formatter: (cell) => `<span class="strong">${rupiah(cell.getRow().getData().total)}</span>` },
          { title: t("Pembayaran"), field: "payment_status", minWidth: 120, formatter: (cell) => paymentBadge(cell.getRow().getData().payment_status) },
          { title: t("Status"), field: "status", minWidth: 150, formatter: (cell) => { const o = cell.getRow().getData(); return statusBadge(o.status, o); } },
          { title: t("Aksi"), field: "_actions", headerSort: false, hozAlign: "right", headerHozAlign: "right", width: 130, formatter: (cell) => {
            const o = cell.getRow().getData();
            return `<div class="table-actions"><button class="btn btn-secondary btn-sm" data-detail="${esc(o.id)}">${icon("eye")} ${esc(t("Detail"))}</button></div>`;
          } },
        ],
      });
    }
  };

  const draw = () => {
    container.innerHTML = `${pageHeader(t("Pesanan"), t("Kelola pesanan, status pembayaran, dan pengiriman."), `<div class="flex gap-1 flex-wrap"><button class="btn btn-secondary" id="export-orders-btn">${icon("download")} ${esc(t("Ekspor"))}</button><button class="btn btn-primary" id="add-order-btn">${icon("plus")} ${esc(t("Pesanan Manual"))}</button></div>`, { icon: "clipboard-list", badge: "EazZy Apps • " + t("Pesanan"), chips: [["truck", t("Pengiriman")], ["credit-card", t("Pembayaran")]] })}
      <div class="card">
        <div class="card-body" style="padding-bottom:.75rem">
          <div class="catalog-toolbar" style="margin-bottom:0">
            <div class="search-box">${icon("search")}<input class="input" id="order-search" type="search" placeholder="${esc(t("Cari pesanan..."))}" value="${esc(search)}"></div>
            <select class="select" id="order-status" style="width:auto;min-width:170px"><option value="">${esc(t("Semua Status"))}</option>${["pending","confirmed","processing","shipped","completed","cancelled"].map((s) => `<option value="${s}" ${filterStatus === s ? "selected" : ""}>${esc(statusLabel(s))}</option>`).join("")}</select>
          </div>
        </div>
        <div id="order-table"></div>
      </div>`;
    renderIcons(container);
    bindTable();
    container.querySelector("#add-order-btn").addEventListener("click", openManualOrder);
    container.querySelector("#order-search").addEventListener("input", (e) => {
      search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { page = 1; load(); }, 300);
    });
    container.querySelector("#order-status").addEventListener("change", (e) => { filterStatus = e.target.value; page = 1; load(); });
    const orderStatusSelect = container.querySelector("#order-status");
    if (orderStatusSelect) enhanceTomSelect(orderStatusSelect, { controlInput: null, placeholder: t("Semua Status") });
    container.querySelector("#export-orders-btn")?.addEventListener("click", async () => {
      try {
        const list = await fetchAllPages("/orders", {
          status: filterStatus,
          search: search.trim(),
        }, { key: "orders" });
        const d = new Date();
        const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
        const metaLines = [
          `${t("Toko")}: ${state.store?.name || "-"}`,
          filterStatus ? `${t("Status")}: ${statusLabel(filterStatus)}` : null,
          search ? `${t("Cari...")}: ${search}` : null,
        ].filter(Boolean);
        openTableExport({
          title: t("Daftar Pesanan"),
          subtitle: `${t("Jumlah data")}: ${list.length}`,
          metaLines,
          filename: `pesanan-${stamp}`,
          store: state.store,
          footerNotes: policyFootNotes(state.store),
          columns: [
            { label: t("No. Pesanan"), key: "order_number" },
            { label: t("Tanggal"), get: (o) => formatDate(o.created_at, true) },
            { label: t("Pelanggan"), get: (o) => o.customer?.name || o.shipping_name || "-" },
            { label: t("Telepon"), get: (o) => o.customer?.phone || o.shipping_phone || "-" },
            { label: t("Item"), get: (o) => (o.items || []).reduce((n, it) => n + Number(it.quantity || 0), 0), type: "number", align: "right" },
            { label: t("Subtotal"), get: (o) => Number(o.subtotal ?? 0), type: "currency", align: "right" },
            { label: t("Ongkos Kirim"), get: (o) => Number(o.shipping_cost ?? 0), type: "currency", align: "right" },
            { label: t("Diskon"), get: (o) => Number(o.discount ?? 0), type: "currency", align: "right" },
            { label: t("Kode Promo"), get: (o) => o.promo_code || "-" },
            { label: t("Potongan Promo"), get: (o) => Number(o.promo_discount ?? 0), type: "currency", align: "right" },
            { label: t("Total"), get: (o) => Number(o.total ?? 0), type: "currency", align: "right" },
            { label: t("Pembayaran"), get: (o) => paymentLabel(o.payment_status) },
            { label: t("Metode Pembayaran"), get: (o) => o.payment_method_name ? `${o.payment_method_name}${o.payment_method_type ? ` (${paymentMethodTypeLabel(o.payment_method_type)})` : ""}` : "-" },
            { label: t("Instruksi Pembayaran"), get: (o) => [o.payment_account_name, o.payment_account_number, o.payment_instructions].filter(Boolean).join(" • ") || "-" },
            { label: t("Bukti Pembayaran"), get: (o) => o.payment_proof_url ? new URL(o.payment_proof_url, location.origin).href : "-" },
            { label: t("Status"), get: (o) => statusLabel(o.status) },
            { label: t("Sumber"), get: (o) => (o.source === "storefront" ? t("Toko Online") : t("Manual")) },
          ],
          rows: list,
          defaults: { paper: "a4", orientation: "landscape" },
        });
      } catch (err) { toast(err.message || t("Gagal mengekspor pesanan"), "error"); }
    });
  };

  draw();
  await load();
  const params = new URLSearchParams(location.search);
  const detailId = params.get("order");
  if (detailId) {
    history.replaceState({}, "", location.pathname);
    const found = orders.find((o) => o.id === detailId);
    if (found) openOrderDetail(found);
  }
  if (params.get("new") === "1") {
    history.replaceState({}, "", location.pathname);
    openManualOrder();
  }
}

/* ---------- Customers ---------- */

async function renderCustomers(container) {
  let customers = [];
  let search = "";
  let page = 1;
  let limit = 20;
  let meta = { page: 1, limit: 20, total: 0, pages: 1 };
  let seq = 0;
  let searchTimer = null;
  captureCleanup(() => { clearTimeout(searchTimer); seq++; });

  const tableHtml = () => {
    if (!customers.length) return emptyState(t("Belum ada pelanggan"), search ? t("Coba ubah kata kunci pencarian.") : t("Pelanggan akan tercatat otomatis saat ada pesanan."), "users");
    return `<table>
      <thead><tr><th style="width:36px"><input class="checkbox" type="checkbox" data-bulk-all aria-label="${esc(t("Pilih semua"))}"></th><th>${esc(t("Nama"))}</th><th>${esc(t("Telepon"))}</th><th>${esc(t("Email"))}</th><th>${esc(t("Kota"))}</th><th>${esc(t("Alamat"))}</th><th class="text-right">${esc(t("Pesanan"))}</th></tr></thead>
      <tbody>${customers.map((c) => `<tr>
        <td><input class="checkbox" type="checkbox" data-bulk-id="${esc(c.id)}" aria-label="${esc(t("Pilih"))}"></td>
        <td class="strong">${esc(c.name)}</td>
        <td>${esc(c.phone || "-")}</td>
        <td>${esc(c.email || "-")}</td>
        <td>${esc(c.city || "-")}</td>
        <td class="small muted">${esc(c.address || "-")}</td>
        <td class="text-right"><span class="badge badge-neutral">${c.order_count ?? 0}</span></td>
      </tr>`).join("")}</tbody>
    </table>`;
  };

  const bindTable = () => {
    const box = container.querySelector("#customer-table");
    if (!box) return;
    const fallback = tableHtml();
    box.innerHTML = `${customers.length ? bulkBarHtml() : ""}<div class="table-wrap">${customers.length ? `<div id="customer-tabulator"></div>` : fallback}</div>
      <div id="customer-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("pelanggan") }) : ""}</div>`;
    renderIcons(box);
    bindPager(box.querySelector("#customer-pager"), meta, {
      onPage: (p) => { page = p; load(); },
      onSize: (n) => { limit = n; page = 1; load(); },
    });
    bindBulkSelection(box, {
      confirmTitle: "Hapus Pelanggan?",
      confirmMessage: (n) => t("{n} pelanggan akan dihapus permanen. Riwayat pesanan tetap tersimpan tanpa tautan pelanggan.", { n }),
      confirmText: "Hapus",
      onDelete: async (ids) => {
        const res = await api("/store/customers/bulk-delete", { method: "POST", body: { ids } });
        toast(t(res.message || "Pelanggan dihapus"), "success");
        await load();
      },
    });
    if (customers.length) {
      enhanceTabulatorTable(box.querySelector("#customer-tabulator"), {
        fallback,
        data: customers,
        onRender: () => box._ezBulkSync?.(),
        columns: [
          bulkCheckColumn(),
          { title: t("Nama"), field: "name", minWidth: 150, formatter: (cell) => `<span class="strong">${esc(cell.getValue() || "-")}</span>` },
          { title: t("Telepon"), field: "phone", minWidth: 130, formatter: (cell) => esc(cell.getValue() || "-") },
          { title: t("Email"), field: "email", minWidth: 170, cssClass: "ez-tab-wrap", formatter: (cell) => esc(cell.getValue() || "-") },
          { title: t("Kota"), field: "city", minWidth: 120, formatter: (cell) => esc(cell.getValue() || "-") },
          { title: t("Alamat"), field: "address", minWidth: 220, cssClass: "ez-tab-wrap", formatter: (cell) => `<span class="small muted">${esc(cell.getValue() || "-")}</span>` },
          { title: t("Pesanan"), field: "order_count", sorter: "number", hozAlign: "right", headerHozAlign: "right", width: 100, formatter: (cell) => `<span class="badge badge-neutral">${cell.getRow().getData().order_count ?? 0}</span>` },
        ],
      });
    }
  };

  const load = async () => {
    const my = ++seq;
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search.trim()) params.set("search", search.trim());
    try {
      const data = await api(`/store/customers?${params.toString()}`);
      if (my !== seq) return;
      customers = data.customers || [];
      meta = data.meta || { page, limit, total: customers.length, pages: 1 };
      page = Number(meta.page || page);
      if (!customers.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return load(); }
      bindTable();
    } catch (err) {
      if (my !== seq) return;
      toast(err.message || t("Gagal memuat pelanggan"), "error");
    }
  };

  const draw = () => {
    container.innerHTML = `${pageHeader(t("Pelanggan"), t("Daftar pelanggan yang pernah berbelanja di toko Anda."), `<button class="btn btn-secondary" id="export-customers-btn">${icon("download")} ${esc(t("Ekspor"))}</button>`, { icon: "users", badge: "EazZy Apps • " + t("Pelanggan") })}
      <div class="card">
        <div class="card-body" style="padding-bottom:.75rem"><div class="search-box">${icon("search")}<input class="input" id="cust-search" type="search" placeholder="${esc(t("Cari pelanggan..."))}" value="${esc(search)}"></div></div>
        <div id="customer-table"></div>
      </div>`;
    renderIcons(container);
    bindTable();
    container.querySelector("#cust-search")?.addEventListener("input", (e) => {
      search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { page = 1; load(); }, 300);
    });
    const custSearchInput = container.querySelector("#cust-search");
    if (custSearchInput) {
      attachSearchSuggest(custSearchInput, {
        fetcher: async (q, signal) => {
          const res = await api(`/store/customers?search=${encodeURIComponent(q)}&limit=5`, { signal });
          return (res.customers || []).map((c) => ({
            label: c.name,
            sublabel: [c.phone, c.email, c.city].filter(Boolean).join(" • "),
            value: c.name,
          }));
        },
      });
    }
    container.querySelector("#export-customers-btn")?.addEventListener("click", async () => {
      try {
        const list = await fetchAllPages("/store/customers", { search: search.trim() }, { key: "customers" });
        const d = new Date();
        const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
        openTableExport({
          title: t("Daftar Pelanggan"),
          subtitle: `${t("Jumlah data")}: ${list.length}`,
          metaLines: [`${t("Toko")}: ${state.store?.name || "-"}`, search ? `${t("Cari...")}: ${search}` : null].filter(Boolean),
          filename: `pelanggan-${stamp}`,
          store: state.store,
          footerNotes: policyFootNotes(state.store),
          columns: [
            { label: t("Nama"), key: "name" },
            { label: t("Telepon"), key: "phone" },
            { label: t("Email"), key: "email" },
            { label: t("Kota"), key: "city" },
            { label: t("Alamat"), key: "address" },
            { label: t("Pesanan"), get: (c) => Number(c.order_count ?? 0), type: "number", align: "right" },
          ],
          rows: list,
          defaults: { paper: "a4", orientation: "landscape" },
        });
      } catch (err) { toast(err.message || t("Gagal mengekspor pelanggan"), "error"); }
    });
  };

  draw();
  await load();
}

/* ---------- Shared finance helpers ---------- */

const RETURN_CONDITION_LABELS = {
  sellable: "Layak Jual",
  damaged: "Rusak",
  lost: "Hilang",
};

function returnConditionLabel(condition) {
  return t(RETURN_CONDITION_LABELS[condition] || condition || "-");
}

function returnConditionBadge(condition) {
  const cls = condition === "sellable" ? "success" : condition === "damaged" ? "danger" : "warning";
  return `<span class="badge badge-${cls}">${esc(returnConditionLabel(condition))}</span>`;
}

function todayInputDate() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/* ---------- Expenses ---------- */

async function renderExpenses(container) {
  let expenses = [];
  let summary = { count: 0, total_amount: 0 };
  let meta = { page: 1, limit: 20, total: 0, pages: 1 };
  let page = 1;
  let limit = 20;
  let search = "";
  let startDate = "";
  let endDate = "";
  let seq = 0;
  let searchTimer = null;
  captureCleanup(() => { clearTimeout(searchTimer); seq++; });

  const buildParams = () => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(limit));
    if (search.trim()) params.set("search", search.trim());
    if (startDate) params.set("start_date", startDate);
    if (endDate) params.set("end_date", endDate);
    return params;
  };

  const load = async () => {
    const my = ++seq;
    try {
      const data = await api(`/expenses?${buildParams().toString()}`);
      if (my !== seq) return;
      expenses = data.expenses || [];
      summary = data.summary || { count: 0, total_amount: 0 };
      meta = data.meta || { page, limit, total: expenses.length, pages: 1 };
      page = Number(meta.page || page);
      if (!expenses.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return load(); }
      updateSummary();
      bindTable();
    } catch (err) {
      if (my !== seq) return;
      toast(err.message || t("Gagal memuat pengeluaran"), "error");
    }
  };

  const updateSummary = () => {
    const host = container.querySelector("#expense-summary");
    if (!host) return;
    const total = Number(summary.total_amount || 0);
    const count = Number(summary.count || 0);
    const avg = count > 0 ? total / count : 0;
    const period = startDate || endDate ? `${startDate || "..."} — ${endDate || "..."}` : t("Semua data");
    host.innerHTML = `
      <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Total Pengeluaran"))}</span><span class="stat-icon" style="background:var(--danger-soft);color:var(--danger)">${icon("wallet")}</span></div><div class="stat-value">${rupiah(total)}</div><div class="stat-sub">${esc(t("Sesuai filter aktif"))}</div></div>
      <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Jumlah Catatan"))}</span><span class="stat-icon">${icon("receipt")}</span></div><div class="stat-value">${count}</div><div class="stat-sub">${esc(t("Transaksi pengeluaran"))}</div></div>
      <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Rata-rata / Catatan"))}</span><span class="stat-icon" style="background:var(--info-soft);color:var(--info)">${icon("trending-up")}</span></div><div class="stat-value">${rupiah(avg)}</div><div class="stat-sub">${esc(t("Rata-rata nominal"))}</div></div>
      <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Periode"))}</span><span class="stat-icon" style="background:var(--warning-soft);color:var(--warning)">${icon("clock")}</span></div><div class="stat-value" style="font-size:1rem">${esc(period)}</div><div class="stat-sub">${esc(t("Tanggal pengeluaran"))}</div></div>`;
    renderIcons(host);
  };

  const tableHtml = () => {
    if (!expenses.length) {
      return emptyState(t("Belum ada pengeluaran"), (search || startDate || endDate) ? t("Coba ubah kata kunci atau filter tanggal.") : t("Catat pengeluaran operasional toko agar laba bersih lebih akurat."), "wallet");
    }
    return `<table>
      <thead><tr><th>${esc(t("Tanggal"))}</th><th>${esc(t("Keterangan"))}</th><th class="text-right">${esc(t("Jumlah"))}</th><th class="text-right">${esc(t("Harga Satuan"))}</th><th class="text-right">${esc(t("Total"))}</th><th class="text-right">${esc(t("Aksi"))}</th></tr></thead>
      <tbody>${expenses.map((e) => `<tr>
        <td>${esc(formatDate(e.expense_date))}</td>
        <td><div class="strong">${esc(e.description)}</div></td>
        <td class="text-right">${Number(e.quantity || 0).toLocaleString("id-ID")}</td>
        <td class="text-right">${rupiah(e.unit_price)}</td>
        <td class="text-right strong">${rupiah(e.total)}</td>
        <td><div class="table-actions">
          <button class="btn btn-secondary btn-sm" data-edit="${esc(e.id)}">${icon("pencil")} ${esc(t("Edit"))}</button>
          <button class="btn btn-danger btn-sm" data-del="${esc(e.id)}">${icon("trash-2")}</button>
        </div></td>
      </tr>`).join("")}</tbody>
    </table>`;
  };

  const bindTable = () => {
    const box = container.querySelector("#expense-table");
    if (!box) return;
    box.innerHTML = `<div class="table-wrap">${tableHtml()}</div><div id="expense-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("pengeluaran") }) : ""}</div>`;
    renderIcons(box);
    bindPager(box.querySelector("#expense-pager"), meta, {
      onPage: (p) => { page = p; load(); },
      onSize: (n) => { limit = n; page = 1; load(); },
    });
    if (!box._ezExpenseActions) {
      box._ezExpenseActions = true;
      box.addEventListener("click", async (e) => {
        const editBtn = e.target.closest?.("[data-edit]");
        if (editBtn && box.contains(editBtn)) {
          const item = expenses.find((x) => x.id === editBtn.dataset.edit);
          if (item) openForm(item);
          return;
        }
        const delBtn = e.target.closest?.("[data-del]");
        if (delBtn && box.contains(delBtn)) {
          const item = expenses.find((x) => x.id === delBtn.dataset.del);
          if (!item) return;
          const ok = await confirmDialog({
            title: t("Hapus Pengeluaran?"),
            message: t("Pengeluaran \"{description}\" sebesar {amount} akan dihapus permanen.", { description: item.description, amount: rupiah(item.total) }),
            confirmText: t("Hapus"),
            danger: true,
          });
          if (!ok) return;
          try {
            await api(`/expenses/${item.id}`, { method: "DELETE" });
            toast(t("Pengeluaran berhasil dihapus"), "success");
            await load();
          } catch (err) { toast(err.message || t("Terjadi kesalahan"), "error"); }
        }
      });
    }
  };

  const openForm = (item = null) => {
    const isEdit = Boolean(item);
    const totalLabel = rupiah(isEdit ? item.total : 0);
    const body = `<form id="expense-form" class="stack" novalidate>
      <div class="form-grid">
        <div class="field"><label class="label" for="expense-date">${esc(t("Tanggal"))} *</label><input class="input" id="expense-date" name="expense_date" type="date" required value="${esc(isEdit ? item.expense_date : todayInputDate())}"></div>
        <div class="field"><label class="label" for="expense-description">${esc(t("Keterangan"))} *</label><input class="input" id="expense-description" name="description" required maxlength="300" placeholder="${esc(t("Contoh: Pembelian kemasan"))}" value="${esc(isEdit ? item.description : "")}"></div>
        <div class="field"><label class="label" for="expense-quantity">${esc(t("Jumlah"))} *</label><input class="input" id="expense-quantity" name="quantity" type="number" min="0.01" step="0.01" required value="${esc(isEdit ? item.quantity : 1)}"></div>
        <div class="field"><label class="label" for="expense-unit-price">${esc(t("Harga Satuan"))} *</label><input class="input" id="expense-unit-price" name="unit_price" type="number" min="0" step="0.01" required value="${esc(isEdit ? item.unit_price : 0)}"></div>
      </div>
      <div class="card card-pad" style="background:var(--surface-soft)">
        <div class="summary-row total" style="margin:0;border:0;padding:0"><span>${esc(t("Total"))}</span><span id="expense-total-preview">${totalLabel}</span></div>
        <div class="small muted" style="margin-top:.35rem">${esc(t("Total dihitung otomatis dari jumlah × harga satuan."))}</div>
      </div>
    </form>`;
    showModal({
      title: isEdit ? t("Edit Pengeluaran") : t("Tambah Pengeluaran"),
      body,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="expense-save-btn">${icon("save")} ${esc(t("Simpan"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        const form = modal.querySelector("#expense-form");
        const qtyEl = modal.querySelector("#expense-quantity");
        const priceEl = modal.querySelector("#expense-unit-price");
        const preview = modal.querySelector("#expense-total-preview");
        const sync = () => {
          const qty = Number(qtyEl.value || 0);
          const price = Number(priceEl.value || 0);
          preview.textContent = rupiah(Math.max(0, qty * price));
        };
        qtyEl.addEventListener("input", sync);
        priceEl.addEventListener("input", sync);
        modal.querySelector("#expense-save-btn").addEventListener("click", async () => {
          if (!validateForm(form)) return;
          const fd = new FormData(form);
          const bodyData = {
            expense_date: String(fd.get("expense_date") || ""),
            description: String(fd.get("description") || "").trim(),
            quantity: Number(fd.get("quantity") || 0),
            unit_price: Number(fd.get("unit_price") || 0),
          };
          if (!bodyData.expense_date || !bodyData.description || !(bodyData.quantity > 0)) {
            toast(t("Lengkapi data pengeluaran dengan benar"), "error");
            return;
          }
          const btn = modal.querySelector("#expense-save-btn");
          setButtonLoading(btn, true);
          try {
            if (isEdit) await api(`/expenses/${item.id}`, { method: "PUT", body: bodyData });
            else await api("/expenses", { method: "POST", body: bodyData });
            toast(isEdit ? t("Pengeluaran berhasil diperbarui") : t("Pengeluaran berhasil dicatat"), "success");
            close();
            await load();
          } catch (err) {
            toast(err.message || t("Terjadi kesalahan"), "error");
            setButtonLoading(btn, false);
          }
        });
      },
    });
  };

  const draw = () => {
    container.innerHTML = `${pageHeader(t("Pengeluaran"), t("Catat beban operasional toko untuk menghitung laba bersih secara akurat."), `<div class="flex gap-1 flex-wrap"><button class="btn btn-secondary" id="export-expenses-btn">${icon("download")} ${esc(t("Ekspor"))}</button><button class="btn btn-primary" id="add-expense-btn">${icon("plus")} ${esc(t("Tambah Pengeluaran"))}</button></div>`, { icon: "wallet", badge: "EazZy Apps • " + t("Pengeluaran"), chips: [["wallet", t("Beban Operasional")], ["badge-dollar-sign", t("Laba Bersih")]] })}
      <div id="expense-summary" class="grid grid-4" style="margin-bottom:1rem"></div>
      <div class="card">
        <div class="card-body" style="padding-bottom:.75rem">
          <div class="catalog-toolbar" style="margin-bottom:0">
            <div class="search-box">${icon("search")}<input class="input" id="expense-search" type="search" placeholder="${esc(t("Cari keterangan..."))}" value="${esc(search)}"></div>
            <input class="input" id="expense-start" type="date" style="width:auto" value="${esc(startDate)}" aria-label="${esc(t("Dari Tanggal"))}">
            <input class="input" id="expense-end" type="date" style="width:auto" value="${esc(endDate)}" aria-label="${esc(t("Sampai Tanggal"))}">
            <button type="button" class="btn btn-secondary btn-sm" id="expense-reset-btn">${icon("refresh-cw")} ${esc(t("Reset"))}</button>
          </div>
        </div>
        <div id="expense-table"></div>
      </div>`;
    renderIcons(container);
    updateSummary();
    bindTable();
    container.querySelector("#add-expense-btn").addEventListener("click", () => openForm());
    container.querySelector("#expense-search").addEventListener("input", (e) => {
      search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { page = 1; load(); }, 300);
    });
    ["#expense-start", "#expense-end"].forEach((sel) => {
      container.querySelector(sel).addEventListener("change", (e) => {
        if (sel === "#expense-start") startDate = e.target.value;
        else endDate = e.target.value;
        page = 1;
        load();
      });
    });
    container.querySelector("#expense-reset-btn").addEventListener("click", () => {
      search = ""; startDate = ""; endDate = ""; page = 1;
      container.querySelector("#expense-search").value = "";
      container.querySelector("#expense-start").value = "";
      container.querySelector("#expense-end").value = "";
      load();
    });
    container.querySelector("#export-expenses-btn").addEventListener("click", async () => {
      try {
        const list = await fetchAllPages("/expenses", { search: search.trim(), start_date: startDate, end_date: endDate }, { key: "expenses" });
        const stamp = todayInputDate().replace(/-/g, "");
        openTableExport({
          title: t("Daftar Pengeluaran"),
          subtitle: `${t("Jumlah data")}: ${list.length}`,
          metaLines: [
            `${t("Toko")}: ${state.store?.name || "-"}`,
            startDate || endDate ? `${t("Periode")}: ${startDate || "..."} — ${endDate || "..."}` : null,
            search.trim() ? `${t("Cari...")}: ${search.trim()}` : null,
          ].filter(Boolean),
          filename: `pengeluaran-${stamp}`,
          store: state.store,
          columns: [
            { label: t("Tanggal"), get: (e) => formatDate(e.expense_date) },
            { label: t("Keterangan"), key: "description" },
            { label: t("Jumlah"), get: (e) => Number(e.quantity ?? 0), type: "number", align: "right" },
            { label: t("Harga Satuan"), get: (e) => Number(e.unit_price ?? 0), type: "currency", align: "right" },
            { label: t("Total"), get: (e) => Number(e.total ?? 0), type: "currency", align: "right" },
          ],
          rows: list,
          defaults: { paper: "a4", orientation: "portrait" },
        });
      } catch (err) { toast(err.message || t("Gagal mengekspor pengeluaran"), "error"); }
    });
  };

  draw();
  await load();
}

/* ---------- Returns ---------- */

async function renderReturns(container) {
  let returnsList = [];
  let summary = { count: 0, total_refund: 0, total_shipping: 0, total_amount: 0 };
  let meta = { page: 1, limit: 20, total: 0, pages: 1 };
  let page = 1;
  let limit = 20;
  let search = "";
  let seq = 0;
  let searchTimer = null;
  captureCleanup(() => { clearTimeout(searchTimer); seq++; });

  const load = async () => {
    const my = ++seq;
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", String(limit));
      if (search.trim()) params.set("search", search.trim());
      const data = await api(`/returns?${params.toString()}`);
      if (my !== seq) return;
      returnsList = data.returns || [];
      summary = data.summary || { count: 0, total_refund: 0, total_shipping: 0, total_amount: 0 };
      meta = data.meta || { page, limit, total: returnsList.length, pages: 1 };
      page = Number(meta.page || page);
      if (!returnsList.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return load(); }
      updateSummary();
      bindTable();
    } catch (err) {
      if (my !== seq) return;
      toast(err.message || t("Gagal memuat retur"), "error");
    }
  };

  const updateSummary = () => {
    const host = container.querySelector("#return-summary");
    if (!host) return;
    host.innerHTML = `
      <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Jumlah Retur"))}</span><span class="stat-icon" style="background:var(--info-soft);color:var(--info)">${icon("rotate-ccw")}</span></div><div class="stat-value">${Number(summary.count || 0)}</div><div class="stat-sub">${esc(t("Transaksi retur tercatat"))}</div></div>
      <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Total Refund"))}</span><span class="stat-icon" style="background:var(--danger-soft);color:var(--danger)">${icon("wallet")}</span></div><div class="stat-value">${rupiah(summary.total_refund || 0)}</div><div class="stat-sub">${esc(t("Nominal dikembalikan ke pembeli"))}</div></div>
      <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Ongkir Retur"))}</span><span class="stat-icon" style="background:var(--warning-soft);color:var(--warning)">${icon("truck")}</span></div><div class="stat-value">${rupiah(summary.total_shipping || 0)}</div><div class="stat-sub">${esc(t("Biaya pengiriman retur"))}</div></div>
      <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Total Retur"))}</span><span class="stat-icon" style="background:var(--success-soft);color:var(--success)">${icon("receipt")}</span></div><div class="stat-value">${rupiah(summary.total_amount || 0)}</div><div class="stat-sub">${esc(t("Refund + ongkir retur"))}</div></div>`;
    renderIcons(host);
  };

  const tableHtml = () => {
    if (!returnsList.length) {
      return emptyState(t("Belum ada data retur"), search ? t("Coba ubah kata kunci pencarian.") : t("Retur dari pesanan yang dikembalikan pembeli akan muncul di sini."), "rotate-ccw");
    }
    return `<table>
      <thead><tr><th>${esc(t("Tanggal Retur"))}</th><th>${esc(t("Pesanan"))}</th><th>${esc(t("Item Retur"))}</th><th class="text-right">${esc(t("Refund"))}</th><th class="text-right">${esc(t("Ongkir"))}</th><th class="text-right">${esc(t("Total"))}</th><th class="text-right">${esc(t("Aksi"))}</th></tr></thead>
      <tbody>${returnsList.map((r) => `<tr>
        <td>${esc(formatDate(r.return_date))}</td>
        <td><div class="strong">${esc(r.order_number || "-")}</div><div class="small muted">${esc(r.customer_name || "-")}</div>${r.reason ? `<div class="small muted">${esc(r.reason)}</div>` : ""}</td>
        <td>${(r.items || []).map((it) => `<div class="small" style="margin-bottom:.2rem">${esc(it.product_name)}${it.variant_name ? ` (${esc(it.variant_name)})` : ""} × ${it.quantity} ${returnConditionBadge(it.condition)}</div>`).join("") || "-"}</td>
        <td class="text-right">${rupiah(r.refund_amount)}</td>
        <td class="text-right">${rupiah(r.shipping_cost)}</td>
        <td class="text-right strong">${rupiah(Number(r.refund_amount || 0) + Number(r.shipping_cost || 0))}</td>
        <td><div class="table-actions">
          <button class="btn btn-secondary btn-sm" data-edit="${esc(r.id)}">${icon("pencil")} ${esc(t("Edit"))}</button>
          <button class="btn btn-danger btn-sm" data-del="${esc(r.id)}">${icon("trash-2")}</button>
        </div></td>
      </tr>`).join("")}</tbody>
    </table>`;
  };

  const bindTable = () => {
    const box = container.querySelector("#return-table");
    if (!box) return;
    box.innerHTML = `<div class="table-wrap">${tableHtml()}</div><div id="return-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("retur") }) : ""}</div>`;
    renderIcons(box);
    bindPager(box.querySelector("#return-pager"), meta, {
      onPage: (p) => { page = p; load(); },
      onSize: (n) => { limit = n; page = 1; load(); },
    });
    if (!box._ezReturnActions) {
      box._ezReturnActions = true;
      box.addEventListener("click", async (e) => {
        const editBtn = e.target.closest?.("[data-edit]");
        if (editBtn && box.contains(editBtn)) {
          const record = returnsList.find((x) => x.id === editBtn.dataset.edit);
          if (record) openReturnForm(record);
          return;
        }
        const delBtn = e.target.closest?.("[data-del]");
        if (delBtn && box.contains(delBtn)) {
          const record = returnsList.find((x) => x.id === delBtn.dataset.del);
          if (!record) return;
          const ok = await confirmDialog({
            title: t("Hapus Retur?"),
            message: t("Retur pesanan {order} akan dihapus permanen. Stok barang layak jual yang sebelumnya dikembalikan akan dikurangi kembali.", { order: record.order_number || "-" }),
            confirmText: t("Hapus"),
            danger: true,
          });
          if (!ok) return;
          try {
            await api(`/returns/${record.id}`, { method: "DELETE" });
            toast(t("Retur berhasil dihapus"), "success");
            await load();
          } catch (err) { toast(err.message || t("Terjadi kesalahan"), "error"); }
        }
      });
    }
  };

  const loadReturnedMap = async (orderId, excludeId = null) => {
    const res = await api(`/returns?order_id=${encodeURIComponent(orderId)}&limit=100`);
    const map = new Map();
    for (const rec of res.returns || []) {
      if (excludeId && rec.id === excludeId) continue;
      for (const it of rec.items || []) {
        map.set(it.order_item_id, (map.get(it.order_item_id) || 0) + Number(it.quantity || 0));
      }
    }
    return map;
  };

  const openReturnForm = async (record = null, presetOrderId = null) => {
    const isEdit = Boolean(record);
    let orders = [];
    const targetOrderId = record?.order_id || presetOrderId;
    try {
      if (targetOrderId) {
        const res = await api(`/orders/${targetOrderId}`);
        if (res.order) orders = [res.order];
      } else {
        const res = await api("/orders?page=1&limit=100");
        orders = (res.orders || []).filter((o) => o.status !== "cancelled" && (o.items || []).length);
      }
    } catch (err) {
      toast(err.message || t("Gagal memuat pesanan"), "error");
      return;
    }
    if (!orders.length) {
      toast(t("Belum ada pesanan yang dapat diretur"), "error");
      return;
    }
    const existingItems = new Map((record?.items || []).map((it) => [it.order_item_id, it]));
    let currentOrder = orders[0];
    let returnedMap = new Map();
    try {
      returnedMap = await loadReturnedMap(currentOrder.id, record?.id || null);
    } catch (err) {
      toast(err.message || t("Gagal memuat data retur pesanan"), "error");
      return;
    }

    const orderFieldHtml = isEdit
      ? `<div class="alert">${esc(t("Pesanan"))}: <strong>${esc(currentOrder.order_number)}</strong> — ${esc(currentOrder.customer?.name || currentOrder.shipping_name || t("Pelanggan"))}</div>`
      : `<div class="field"><label class="label" for="return-order-select">${esc(t("Pesanan"))} *</label><select class="select" id="return-order-select">${orders.map((o) => `<option value="${esc(o.id)}" ${o.id === currentOrder.id ? "selected" : ""}>${esc(o.order_number)} — ${esc(o.customer?.name || o.shipping_name || t("Pelanggan"))} (${rupiah(o.total)})</option>`).join("")}</select></div>`;

    const buildItemsHtml = (orderObj, rmap) => {
      const items = orderObj.items || [];
      if (!items.length) return `<div class="small muted">${esc(t("Pesanan ini tidak memiliki item."))}</div>`;
      return items.map((it) => {
        const prev = existingItems.get(it.id);
        const already = rmap.get(it.id) || 0;
        const maxQty = Math.max(0, Number(it.quantity || 0) - already);
        const qtyVal = prev ? Number(prev.quantity || 0) : 0;
        const cond = prev?.condition || "sellable";
        const disabled = maxQty <= 0 && !qtyVal;
        return `<div class="grid" data-return-item="${esc(it.id)}" style="grid-template-columns:1.6fr .55fr .9fr;gap:.55rem;align-items:end;padding:.6rem 0;border-bottom:1px solid var(--border)">
          <div>
            <div class="strong">${esc(it.product_name)}${it.variant_name ? ` (${esc(it.variant_name)})` : ""}</div>
            <div class="small muted">${esc(t("Dibeli"))}: ${it.quantity} × ${rupiah(it.price)} • ${esc(t("Sisa retur"))}: ${maxQty}</div>
            <input type="hidden" data-return-price value="${esc(it.price)}">
            <input type="hidden" data-return-max value="${maxQty}">
          </div>
          <div class="field" style="gap:.15rem"><label class="label tiny">${esc(t("Qty Retur"))}</label><input class="input input-sm" data-return-qty type="number" min="0" max="${maxQty}" step="1" value="${qtyVal}" ${disabled ? "disabled" : ""}></div>
          <div class="field" style="gap:.15rem"><label class="label tiny">${esc(t("Kondisi"))}</label><select class="select input-sm" data-return-condition ${disabled ? "disabled" : ""}>
            ${["sellable", "damaged", "lost"].map((c) => `<option value="${c}" ${cond === c ? "selected" : ""}>${esc(returnConditionLabel(c))}</option>`).join("")}
          </select></div>
        </div>`;
      }).join("");
    };

    const body = `<form id="return-form" class="stack" novalidate>
      ${orderFieldHtml}
      <div class="form-grid">
        <div class="field"><label class="label" for="return-date">${esc(t("Tanggal Retur"))} *</label><input class="input" id="return-date" name="return_date" type="date" required value="${esc(isEdit ? record.return_date : todayInputDate())}"></div>
        <div class="field"><label class="label" for="return-shipping">${esc(t("Ongkir Retur"))}</label><input class="input" id="return-shipping" name="shipping_cost" type="number" min="0" step="0.01" value="${esc(isEdit ? Number(record.shipping_cost || 0) : 0)}"></div>
      </div>
      <div>
        <div class="flex justify-between items-center flex-wrap gap-1" style="margin-bottom:.35rem">
          <label class="label" style="margin:0">${esc(t("Item Retur"))} *</label>
          <span class="small muted">${esc(t("Isi qty 0 untuk item yang tidak diretur."))}</span>
        </div>
        <div id="return-items" class="card card-pad" style="padding:.35rem 1rem"></div>
      </div>
      <div class="form-grid">
        <div class="field">
          <label class="label" for="return-refund">${esc(t("Refund Pelanggan"))}</label>
          <input class="input" id="return-refund" name="refund_amount" type="number" min="0" step="0.01" value="${esc(isEdit ? Number(record.refund_amount || 0) : 0)}">
          <span class="help" id="return-refund-suggest"></span>
        </div>
        <div class="field"><label class="label" for="return-reason">${esc(t("Alasan Retur"))}</label><input class="input" id="return-reason" name="reason" maxlength="300" value="${esc(isEdit ? record.reason || "" : "")}" placeholder="${esc(t("Contoh: Barang rusak"))}"></div>
        <div class="field full"><label class="label" for="return-notes">${esc(t("Catatan"))}</label><textarea class="textarea" id="return-notes" name="notes" rows="2">${esc(isEdit ? record.notes || "" : "")}</textarea></div>
      </div>
    </form>`;

    showModal({
      title: isEdit ? t("Edit Retur") : t("Tambah Retur"),
      size: "modal-lg",
      body,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="return-save-btn">${icon("save")} ${esc(t("Simpan"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        const form = modal.querySelector("#return-form");
        const itemsBox = modal.querySelector("#return-items");
        const orderSelect = modal.querySelector("#return-order-select");
        const refundEl = modal.querySelector("#return-refund");
        const suggestEl = modal.querySelector("#return-refund-suggest");
        let refundTouched = isEdit;

        const suggestRefund = () => {
          let suggested = 0;
          itemsBox.querySelectorAll("[data-return-item]").forEach((row) => {
            const qty = Math.max(0, Number(row.querySelector("[data-return-qty]")?.value || 0));
            const price = Number(row.querySelector("[data-return-price]")?.value || 0);
            suggested += qty * price;
          });
          suggestEl.textContent = `${t("Saran refund sesuai harga item")}: ${rupiah(suggested)}`;
          if (!refundTouched) refundEl.value = String(Math.round(suggested * 100) / 100);
          return suggested;
        };

        const bindItemInputs = () => {
          itemsBox.querySelectorAll("[data-return-qty]").forEach((inp) => {
            inp.addEventListener("input", () => {
              const max = Number(inp.closest("[data-return-item]")?.querySelector("[data-return-max]")?.value || 0);
              if (Number(inp.value || 0) > max) inp.value = String(max);
              suggestRefund();
            });
          });
          itemsBox.querySelectorAll("[data-return-condition]").forEach((sel) => {
            sel.addEventListener("change", suggestRefund);
          });
        };

        const renderItems = () => {
          itemsBox.innerHTML = buildItemsHtml(currentOrder, returnedMap);
          bindItemInputs();
          suggestRefund();
        };

        refundEl.addEventListener("input", () => { refundTouched = true; });
        orderSelect?.addEventListener("change", async () => {
          const nextId = orderSelect.value;
          const nextOrder = orders.find((o) => o.id === nextId);
          if (!nextOrder) return;
          try {
            orderSelect.disabled = true;
            returnedMap = await loadReturnedMap(nextOrder.id, record?.id || null);
            currentOrder = nextOrder;
            renderItems();
          } catch (err) {
            toast(err.message || t("Gagal memuat data retur pesanan"), "error");
          } finally {
            orderSelect.disabled = false;
          }
        });

        renderItems();

        modal.querySelector("#return-save-btn").addEventListener("click", async () => {
          if (!validateForm(form)) return;
          const fd = new FormData(form);
          const items = [];
          let invalid = false;
          itemsBox.querySelectorAll("[data-return-item]").forEach((row) => {
            const qtyEl = row.querySelector("[data-return-qty]");
            if (!qtyEl || qtyEl.disabled) return;
            const qty = Number(qtyEl.value || 0);
            const max = Number(row.querySelector("[data-return-max]")?.value || 0);
            if (qty > max) invalid = true;
            if (qty > 0) {
              items.push({
                order_item_id: row.dataset.returnItem,
                quantity: Math.round(qty),
                condition: row.querySelector("[data-return-condition]")?.value || "sellable",
              });
            }
          });
          if (invalid) { toast(t("Jumlah retur melebihi sisa yang dapat diretur"), "error"); return; }
          if (!items.length) { toast(t("Pilih minimal satu item untuk diretur"), "error"); return; }
          if (!String(fd.get("return_date") || "")) { toast(t("Tanggal retur wajib diisi"), "error"); return; }
          const bodyData = {
            return_date: String(fd.get("return_date")),
            refund_amount: Number(fd.get("refund_amount") || 0),
            shipping_cost: Number(fd.get("shipping_cost") || 0),
            reason: String(fd.get("reason") || "").trim() || null,
            notes: String(fd.get("notes") || "").trim() || null,
            items,
          };
          if (!isEdit) bodyData.order_id = currentOrder.id;
          const btn = modal.querySelector("#return-save-btn");
          setButtonLoading(btn, true);
          try {
            if (isEdit) await api(`/returns/${record.id}`, { method: "PUT", body: bodyData });
            else await api("/returns", { method: "POST", body: bodyData });
            toast(isEdit ? t("Retur berhasil diperbarui") : t("Retur berhasil dicatat"), "success");
            close();
            await load();
          } catch (err) {
            toast(err.message || t("Terjadi kesalahan"), "error");
            setButtonLoading(btn, false);
          }
        });
      },
    });
  };

  const draw = () => {
    container.innerHTML = `${pageHeader(t("Retur"), t("Kelola pengembalian barang, refund pelanggan, dan kondisi barang retur."), `<div class="flex gap-1 flex-wrap"><button class="btn btn-secondary" id="export-returns-btn">${icon("download")} ${esc(t("Ekspor"))}</button><button class="btn btn-primary" id="add-return-btn">${icon("plus")} ${esc(t("Tambah Retur"))}</button></div>`, { icon: "rotate-ccw", badge: "EazZy Apps • " + t("Retur"), chips: [["rotate-ccw", t("Refund")], ["package", t("Kondisi Barang")]] })}
      <div id="return-summary" class="grid grid-4" style="margin-bottom:1rem"></div>
      <div class="card">
        <div class="card-body" style="padding-bottom:.75rem">
          <div class="catalog-toolbar" style="margin-bottom:0">
            <div class="search-box">${icon("search")}<input class="input" id="return-search" type="search" placeholder="${esc(t("Cari nomor pesanan atau pelanggan..."))}" value="${esc(search)}"></div>
          </div>
        </div>
        <div id="return-table"></div>
      </div>`;
    renderIcons(container);
    updateSummary();
    bindTable();
    container.querySelector("#add-return-btn").addEventListener("click", () => openReturnForm());
    container.querySelector("#return-search").addEventListener("input", (e) => {
      search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { page = 1; load(); }, 300);
    });
    container.querySelector("#export-returns-btn").addEventListener("click", async () => {
      try {
        const list = await fetchAllPages("/returns", { search: search.trim() }, { key: "returns" });
        const stamp = todayInputDate().replace(/-/g, "");
        openTableExport({
          title: t("Daftar Retur"),
          subtitle: `${t("Jumlah data")}: ${list.length}`,
          metaLines: [`${t("Toko")}: ${state.store?.name || "-"}`, search.trim() ? `${t("Cari...")}: ${search.trim()}` : null].filter(Boolean),
          filename: `retur-${stamp}`,
          store: state.store,
          columns: [
            { label: t("Tanggal Retur"), get: (r) => formatDate(r.return_date) },
            { label: t("No. Pesanan"), get: (r) => r.order_number || "-" },
            { label: t("Pelanggan"), get: (r) => r.customer_name || "-" },
            { label: t("Item Retur"), get: (r) => (r.items || []).map((it) => `${it.product_name}${it.variant_name ? ` (${it.variant_name})` : ""} x${it.quantity} [${returnConditionLabel(it.condition)}]`).join(", ") || "-" },
            { label: t("Refund"), get: (r) => Number(r.refund_amount ?? 0), type: "currency", align: "right" },
            { label: t("Ongkir Retur"), get: (r) => Number(r.shipping_cost ?? 0), type: "currency", align: "right" },
            { label: t("Total Retur"), get: (r) => Number(r.refund_amount ?? 0) + Number(r.shipping_cost ?? 0), type: "currency", align: "right" },
          ],
          rows: list,
          defaults: { paper: "a4", orientation: "landscape" },
        });
      } catch (err) { toast(err.message || t("Gagal mengekspor retur"), "error"); }
    });
  };

  draw();
  await load();
  const params = new URLSearchParams(location.search);
  if (params.get("new") === "1") {
    const presetOrderId = params.get("order");
    history.replaceState({}, "", location.pathname);
    openReturnForm(null, presetOrderId || null);
  }
}

/* ---------- Reports ---------- */

async function renderReports(container) {
  let flatpickrFn = window.flatpickr || null;
  if (!flatpickrFn) {
    try { flatpickrFn = await ensureVendor("flatpickr"); }
    catch (err) { console.warn("[flatpickr]", err); }
  }
  const pad = (n) => String(n).padStart(2, "0");
  const toInputDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const L = window.luxon;
  const now = new Date();
  const nowL = L && L.DateTime ? L.DateTime.now().startOf("day") : null;
  let startDate = nowL ? nowL.minus({ days: 29 }).toISODate() : toInputDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29));
  let endDate = nowL ? nowL.toISODate() : toInputDate(now);
  let summaryData = null;
  let stockData = null;
  let topPage = 1;
  let topLimit = 5;
  let lowPage = 1;
  let lowLimit = 20;
  let loadSeq = 0;
  let changeTimer = null;
  let lastValidationToast = "";
  let fpInstances = [];
  let chartToken = 0;
  let tabToken = 0;
  let salesChartInstance = null;
  let stockTableInstance = null;

  const destroyDatePickers = () => {
    fpInstances.forEach((fp) => { try { fp.destroy(); } catch {} });
    fpInstances = [];
  };

  const destroyReportWidgets = () => {
    chartToken++;
    tabToken++;
    try { salesChartInstance?.destroy(); } catch {}
    salesChartInstance = null;
    try { stockTableInstance?.destroy(); } catch {}
    stockTableInstance = null;
  };

  captureCleanup(() => {
    loadSeq++;
    clearTimeout(changeTimer);
    destroyDatePickers();
    destroyReportWidgets();
  });

  const load = async () => {
    const seq = ++loadSeq;
    try {
      const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        top_page: String(topPage),
        top_limit: String(topLimit),
        low_page: String(lowPage),
        low_limit: String(lowLimit),
      });
      const [s, st] = await Promise.all([
        api(`/reports/summary?${params.toString()}`),
        api("/reports/stock?page=1&limit=10"),
      ]);
      if (seq !== loadSeq) return;
      summaryData = s;
      stockData = st;
      draw();
    } catch (err) {
      if (seq !== loadSeq) return;
      toast(err.message || t("Gagal memuat laporan"), "error");
    }
  };

  const draw = () => {
    destroyDatePickers();
    destroyReportWidgets();
    const d = summaryData;
    const s = d.summary;
    let spanDays = 1;
    if (L && L.DateTime) {
      const sdt = L.DateTime.fromISO(startDate);
      const edt = L.DateTime.fromISO(endDate);
      if (sdt.isValid && edt.isValid) spanDays = Math.max(1, Math.round(edt.diff(sdt, "days").days) + 1);
    } else {
      const startMs = new Date(`${startDate}T00:00:00`).getTime();
      const endMs = new Date(`${endDate}T00:00:00`).getTime();
      spanDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
    }
    const monthly = spanDays > 45;
    let bars = d.daily_sales || [];
    if (monthly && bars.length) {
      const grouped = new Map();
      for (const b of bars) {
        const parsed = L && L.DateTime ? L.DateTime.fromISO(String(b.date)) : null;
        const key = parsed && parsed.isValid ? parsed.toFormat("yyyy-MM") : String(b.date).slice(0, 7);
        const cur = grouped.get(key) || { date: `${key}-01`, orders: 0, revenue: 0 };
        cur.orders += Number(b.orders || 0);
        cur.revenue += Number(b.revenue || 0);
        grouped.set(key, cur);
      }
      bars = [...grouped.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    }
    const chartHtml = salesBarsHtml(bars, { monthly });
    const low = d.low_stock_items || [];
    const stockProducts = stockData?.products || [];
    const stockRows = stockProducts.map((p) => `<tr>
      <td><div class="strong">${esc(p.name)}</div><div class="small muted">${esc(p.sku || "-")}</div></td>
      <td>${esc(p.category?.name || "-")}</td>
      <td class="text-right">${rupiah(p.promo_price != null && p.compare_price != null && Number(p.compare_price) > Number(p.promo_price) ? p.promo_price : p.price)}${p.promo_price != null && p.compare_price != null && Number(p.compare_price) > Number(p.promo_price) ? ` <s class="muted" style="font-weight:400" title="${esc(t("Harga Jual"))}">${rupiah(p.compare_price)}</s>` : ""}</td>
      <td class="text-right"><span class="badge ${p.total_stock <= 0 ? "badge-danger" : p.total_stock <= 5 ? "badge-warning" : "badge-neutral"}">${p.total_stock}</span></td>
      <td>${p.is_active ? `<span class="badge badge-success">${esc(t("Aktif"))}</span>` : `<span class="badge badge-neutral">${esc(t("Nonaktif"))}</span>`}</td>
    </tr>`).join("");
    const filterForm = `<form id="report-filter-form" class="report-range" novalidate>
      <div class="field">
        <label class="label" for="report-start">${esc(t("Dari Tanggal"))} *</label>
        <input class="input report-date" id="report-start" name="start_date" type="text" autocomplete="off" placeholder="${esc(t("Pilih tanggal"))}" required data-label="${esc(t("Dari Tanggal"))}" value="${esc(startDate)}">
        <div class="field-error hidden"></div>
      </div>
      <div class="field">
        <label class="label" for="report-end">${esc(t("Sampai Tanggal"))} *</label>
        <input class="input report-date" id="report-end" name="end_date" type="text" autocomplete="off" placeholder="${esc(t("Pilih tanggal"))}" required data-label="${esc(t("Sampai Tanggal"))}" value="${esc(endDate)}">
        <div class="field-error hidden"></div>
      </div>
    </form>`;
    container.innerHTML = `
      ${pageHeader(t("Laporan"), t("Analisis penjualan, laba bersih, retur, pengeluaran, dan kondisi stok toko."), `<div class="report-actions">${filterForm}<button type="button" class="btn btn-secondary btn-sm" id="report-export-btn">${icon("download")} ${esc(t("Ekspor / Cetak"))}</button></div>`, { icon: "bar-chart-3", badge: "EazZy Apps • " + t("Laporan"), chips: [["trending-up", t("Penjualan")], ["wallet", t("Laba Bersih")]] })}
      <div class="grid grid-4 ez-report-revenue">
        <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Omset Kotor"))}</span><span class="stat-icon">${icon("wallet")}</span></div><div class="stat-value">${rupiah(s.gross_revenue ?? 0)}</div><div class="stat-sub">${esc(t("Sebelum diskon promo"))}</div></div>
        <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Diskon Promo"))}</span><span class="stat-icon" style="background:var(--warning-soft);color:var(--warning)">${icon("percent")}</span></div><div class="stat-value">− ${rupiah(s.discount ?? 0)}</div><div class="stat-sub">${esc(t("Potongan promo & diskon"))}</div></div>
        <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Omset Bersih"))}</span><span class="stat-icon" style="background:var(--info-soft);color:var(--info)">${icon("trending-up")}</span></div><div class="stat-value">${rupiah(s.net_revenue ?? 0)}</div><div class="stat-sub">${esc(t("Tidak termasuk ongkir"))}</div></div>
        <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("HPP"))}</span><span class="stat-icon" style="background:var(--danger-soft);color:var(--danger)">${icon("package")}</span></div><div class="stat-value">${rupiah(s.cogs ?? 0)}</div><div class="stat-sub">${esc(t("Harga pokok terjual"))}</div></div>
      </div>
      <div class="grid grid-4 ez-report-profit" style="margin-top:1rem">
        <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Penjualan Bersih"))}</span><span class="stat-icon" style="background:var(--info-soft);color:var(--info)">${icon("shopping-cart")}</span></div><div class="stat-value">${rupiah(s.sales_net ?? s.net_revenue ?? 0)}</div><div class="stat-sub">${esc(t("Omset bersih − retur & refund"))}</div></div>
        <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Laba Kotor"))}</span><span class="stat-icon" style="background:var(--success-soft);color:var(--success)">${icon("badge-dollar-sign")}</span></div><div class="stat-value">${rupiah(s.gross_profit ?? 0)}</div><div class="stat-sub">${esc(t("Penjualan bersih − HPP bersih"))}</div></div>
        <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Total Pengeluaran"))}</span><span class="stat-icon" style="background:var(--warning-soft);color:var(--warning)">${icon("wallet")}</span></div><div class="stat-value">− ${rupiah(s.expenses_total ?? 0)}</div><div class="stat-sub">${esc(t("Beban operasional periode ini"))}</div></div>
        <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Laba Bersih"))}</span><span class="stat-icon" style="background:${Number(s.net_profit ?? 0) < 0 ? "var(--danger-soft);color:var(--danger)" : "var(--success-soft);color:var(--success)"}">${icon("trending-up")}</span></div><div class="stat-value" style="color:${Number(s.net_profit ?? 0) < 0 ? "var(--danger)" : "var(--success)"}">${rupiah(s.net_profit ?? 0)}</div><div class="stat-sub">${esc(t("Laba kotor − total pengeluaran"))}</div></div>
      </div>
      <div class="card" style="margin-top:1rem">
        <div class="card-head"><h3>${esc(t("Rincian Perhitungan Laba"))}</h3><span class="badge badge-neutral">${esc(t("Retur & Refund"))}: ${rupiah(s.returns_total ?? 0)}</span></div>
        <div class="card-body stack" style="gap:.55rem">
          <div class="summary-row"><span>${esc(t("Omset Bersih"))}</span><span class="strong">${rupiah(s.net_revenue ?? 0)}</span></div>
          <div class="summary-row"><span>${esc(t("Retur & Refund"))} <span class="small muted">(${esc(t("Refund"))} ${rupiah(s.returns_refund ?? 0)} + ${esc(t("Ongkir Retur"))} ${rupiah(s.returns_shipping ?? 0)})</span></span><span>− ${rupiah(s.returns_total ?? 0)}</span></div>
          <div class="summary-row total"><span>${esc(t("Penjualan Bersih"))}</span><span>${rupiah(s.sales_net ?? s.net_revenue ?? 0)}</span></div>
          <div class="summary-row"><span>${esc(t("HPP Penjualan"))}</span><span>${rupiah(s.cogs ?? 0)}</span></div>
          <div class="summary-row"><span>${esc(t("HPP Retur Layak Jual"))}</span><span>− ${rupiah(s.return_cogs ?? 0)}</span></div>
          <div class="summary-row"><span>${esc(t("HPP Bersih"))}</span><span>${rupiah(s.cogs_net ?? s.cogs ?? 0)}</span></div>
          <div class="summary-row"><span>${esc(t("Laba Kotor"))}</span><span class="strong">${rupiah(s.gross_profit ?? 0)}</span></div>
          <div class="summary-row"><span>${esc(t("Total Pengeluaran"))}</span><span>− ${rupiah(s.expenses_total ?? 0)}</span></div>
          <div class="summary-row total"><span>${esc(t("Laba Bersih"))}</span><span>${rupiah(s.net_profit ?? 0)}</span></div>
        </div>
      </div>
      <div class="grid grid-4 ez-report-mixed" style="margin-top:1rem">
        <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Pesanan"))}</span><span class="stat-icon" style="background:var(--info-soft);color:var(--info)">${icon("clipboard-list")}</span></div><div class="stat-value">${s.orders}</div><div class="stat-sub">${s.pending_orders} ${esc(t("perlu diproses"))}</div></div>
        <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Total Produk"))}</span><span class="stat-icon" style="background:var(--success-soft);color:var(--success)">${icon("package")}</span></div><div class="stat-value">${s.products}</div><div class="stat-sub">${stockData?.summary?.out_of_stock ?? 0} ${esc(t("habis"))}</div></div>
        <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Stok Menipis"))}</span><span class="stat-icon" style="background:var(--warning-soft);color:var(--warning)">${icon("alert-triangle")}</span></div><div class="stat-value">${s.low_stock}</div><div class="stat-sub">${esc(t("Stok ≤ 5"))}</div></div>
        <div class="stat-card"><div class="stat-top"><span class="stat-label">${esc(t("Jumlah Retur"))}</span><span class="stat-icon" style="background:var(--danger-soft);color:var(--danger)">${icon("rotate-ccw")}</span></div><div class="stat-value">${(d.recent_returns || []).length ? (d.recent_returns || []).length : 0}</div><div class="stat-sub">${esc(t("Retur terbaru periode ini"))}</div></div>
      </div>
      <div class="grid" style="grid-template-columns:1.5fr 1fr;gap:1rem;margin-top:1rem">
        <div class="card">
          <div class="card-head"><h3>${esc(t("Penjualan Harian"))}</h3><span class="badge badge-neutral">${esc(startDate)} — ${esc(endDate)}</span></div>
          <div class="card-body"><div id="report-sales-chart" class="sales-chart" role="img" aria-label="${esc(t("Grafik penjualan harian"))}">${chartHtml}</div></div>
        </div>
        <div class="card">
          <div class="card-head"><h3>${esc(t("Produk Terlaris"))}</h3></div>
          <div class="table-wrap">${(d.top_products || []).length ? `<div id="report-top-tabulator"></div>` : emptyState(t("Belum ada data"), "", "bar-chart-3")}</div>
          <div id="report-top-pager">${(d.top_meta?.total || 0) ? pagerHtml(d.top_meta, { pageSizes: [5, 10, 20, 50], label: t("produk") }) : ""}</div>
        </div>
      </div>
      <div class="grid grid-2" style="margin-top:1rem">
        <div class="card">
          <div class="card-head"><h3>${esc(t("Status Pesanan"))}</h3></div>
          <div class="card-body stack" style="gap:.65rem">
            ${Object.entries(d.status_breakdown || {}).length ? Object.entries(d.status_breakdown).map(([st, count]) => `<div class="flex justify-between items-center"><span>${statusBadge(st)}</span><span class="strong">${count}</span></div>`).join("") : `<div class="small muted">${esc(t("Belum ada pesanan"))}</div>`}
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h3>${esc(t("Stok Menipis / Habis"))}</h3></div>
          <div class="table-wrap">${low.length ? `<div id="report-low-tabulator"></div>` : `<div class="card-body small muted">${esc(t("Semua stok aman."))}</div>`}</div>
          <div id="report-low-pager">${(d.low_meta?.total || 0) ? pagerHtml(d.low_meta, { pageSizes: [10, 20, 50, 100], label: t("produk") }) : ""}</div>
        </div>
      </div>
      <div class="grid grid-2" style="margin-top:1rem">
        <div class="card">
          <div class="card-head"><h3>${esc(t("Retur Terbaru"))}</h3><a class="btn btn-secondary btn-sm" href="/app/retur">${esc(t("Kelola Retur"))}</a></div>
          <div class="table-wrap">${(d.recent_returns || []).length ? `<table><thead><tr><th>${esc(t("Tanggal"))}</th><th>${esc(t("Pesanan"))}</th><th>${esc(t("Item"))}</th><th class="text-right">${esc(t("Total"))}</th></tr></thead><tbody>${d.recent_returns.map((r) => `<tr><td>${esc(formatDate(r.return_date))}</td><td class="strong">${esc(r.order_number || "-")}</td><td>${(r.items || []).map((it) => `${esc(it.product_name)} × ${it.quantity} ${returnConditionBadge(it.condition)}`).join("<br>") || "-"}</td><td class="text-right strong">${rupiah(Number(r.refund_amount || 0) + Number(r.shipping_cost || 0))}</td></tr>`).join("")}</tbody></table>` : emptyState(t("Belum ada retur"), "", "rotate-ccw")}</div>
        </div>
        <div class="card">
          <div class="card-head"><h3>${esc(t("Pengeluaran Terbaru"))}</h3><a class="btn btn-secondary btn-sm" href="/app/pengeluaran">${esc(t("Kelola Pengeluaran"))}</a></div>
          <div class="table-wrap">${(d.recent_expenses || []).length ? `<table><thead><tr><th>${esc(t("Tanggal"))}</th><th>${esc(t("Keterangan"))}</th><th class="text-right">${esc(t("Total"))}</th></tr></thead><tbody>${d.recent_expenses.map((e) => `<tr><td>${esc(formatDate(e.expense_date))}</td><td>${esc(e.description)}</td><td class="text-right strong">${rupiah(e.total)}</td></tr>`).join("")}</tbody></table>` : emptyState(t("Belum ada pengeluaran"), "", "wallet")}</div>
        </div>
      </div>
      <div class="card" style="margin-top:1rem">
        <div class="card-head"><h3>${esc(t("Laporan Stok"))}</h3><div class="flex gap-1"><span class="badge badge-neutral">${stockData?.summary?.total_products ?? 0} ${esc(t("produk"))}</span><span class="badge badge-warning">${stockData?.summary?.low_stock ?? 0} ${esc(t("menipis"))}</span><span class="badge badge-danger">${stockData?.summary?.out_of_stock ?? 0} ${esc(t("habis"))}</span></div></div>
        <div id="report-stock-host">${stockRows ? `<div class="table-wrap" id="report-stock-fallback"><table><thead><tr><th>${esc(t("Produk"))}</th><th>${esc(t("Kategori"))}</th><th class="text-right">${esc(t("Harga"))}</th><th class="text-right">${esc(t("Stok"))}</th><th>${esc(t("Status"))}</th></tr></thead><tbody>${stockRows}</tbody></table></div>` : emptyState(t("Belum ada produk"), "", "package")}</div>
      </div>`;
    renderIcons(container);
    const topHost = container.querySelector("#report-top-tabulator");
    if (topHost && (d.top_products || []).length) {
      const topSource = `<table><thead><tr><th>${esc(t("Produk"))}</th><th class="text-right">${esc(t("Jumlah"))}</th><th class="text-right">${esc(t("Pendapatan"))}</th></tr></thead><tbody>${d.top_products.map((p) => `<tr><td class="strong">${esc(p.name)}</td><td class="text-right">${p.quantity}</td><td class="text-right">${rupiah(p.revenue)}</td></tr>`).join("")}</tbody></table>`;
      enhanceHtmlTable(topHost, topSource);
    }
    const lowHost = container.querySelector("#report-low-tabulator");
    if (lowHost && low.length) {
      const lowSource = `<table><thead><tr><th>${esc(t("Produk"))}</th><th class="text-right">${esc(t("Stok"))}</th></tr></thead><tbody>${low.map((p) => `<tr><td>${esc(p.name)} ${p.sku ? `<span class="small muted">(${esc(p.sku)})</span>` : ""}</td><td class="text-right"><span class="badge ${p.stock <= 0 ? "badge-danger" : "badge-warning"}">${p.stock}</span></td></tr>`).join("")}</tbody></table>`;
      enhanceHtmlTable(lowHost, lowSource);
    }
    bindPager(container.querySelector("#report-top-pager"), d.top_meta || {}, {
      onPage: (p) => { topPage = p; load(); },
      onSize: (n) => { topLimit = n; topPage = 1; load(); },
    });
    bindPager(container.querySelector("#report-low-pager"), d.low_meta || {}, {
      onPage: (p) => { lowPage = p; load(); },
      onSize: (n) => { lowLimit = n; lowPage = 1; load(); },
    });

    const reportChartEl = container.querySelector("#report-sales-chart");
    if (reportChartEl && bars.length) {
      const myChartToken = ++chartToken;
      mountSalesChart(reportChartEl, {
        bars,
        monthly,
        visible: () => myChartToken === chartToken && container.isConnected && reportChartEl.isConnected,
      }).then((inst) => {
        if (!inst) return;
        if (myChartToken !== chartToken) { try { inst.destroy(); } catch {} return; }
        salesChartInstance = inst;
      });
    }
    const stockHost = container.querySelector("#report-stock-host");
    if (stockHost) {
      const myTabToken = ++tabToken;
      ensureVendor("tabulator").then((TabulatorCtor) => {
        if (!stockHost.isConnected || myTabToken !== tabToken) return;
        if (stockHost._ezStockResponsive) { try { stockHost._ezStockResponsive(); } catch {} stockHost._ezStockResponsive = null; }
        stockHost.innerHTML = "";
        const table = new TabulatorCtor(stockHost, {
          ajaxURL: "/api/reports/stock",
          ajaxRequestFunc: async (url, config, params) => {
            const q = new URLSearchParams();
            q.set("page", String(params.page || 1));
            q.set("limit", String(params.size || 10));
            const sorter = (params.sorters || [])[0];
            if (sorter?.field) {
              q.set("sort_by", sorter.field);
              q.set("sort_dir", sorter.dir === "desc" ? "desc" : "asc");
            }
            const headerFilters = params.headerFilters || {};
            const searchVal = Object.values(headerFilters).find((v) => String(v || "").trim());
            if (searchVal) q.set("search", String(searchVal).trim());
            const res = await api(`/reports/stock?${q.toString()}`);
            return {
              data: (res.products || []).map((p) => ({
                name: p.name,
                sku: p.sku || "-",
                category: p.category?.name || "-",
                price: Number(p.price || 0),
                promo_price: p.promo_price != null ? Number(p.promo_price) : null,
                compare_price: p.compare_price != null ? Number(p.compare_price) : null,
                stock: Number(p.total_stock || 0),
                is_active: Boolean(p.is_active),
              })),
              last_page: Math.max(1, Number(res.meta?.pages || 1)),
              last_row: Number(res.meta?.total || 0),
            };
          },
          layout: "fitDataFill",
          responsiveLayout: "collapse",
          responsiveLayoutCollapseStartOpen: false,
          maxHeight: "min(62vh, 560px)",
          pagination: "remote",
          paginationMode: "remote",
          paginationSize: 10,
          paginationSizeSelector: [10, 20, 50, 100],
          paginationCounter: "rows",
          placeholder: t("Belum ada produk"),
          columns: [
            responsiveToggleColumn(),
            {
              title: t("Produk"), field: "name", minWidth: 220, responsive: 0, headerFilter: "input", headerFilterPlaceholder: t("Cari produk..."),
              formatter: (cell) => {
                const row = cell.getRow().getData();
                return `<div class="strong">${esc(row.name)}</div><div class="small muted">${esc(row.sku)}</div>`;
              },
            },
            { title: t("Kategori"), field: "category", minWidth: 130 },
            {
              title: t("Harga"), field: "price", hozAlign: "right", sorter: "number",
              formatter: (cell) => {
                const row = cell.getRow().getData();
                const promoActive = row.promo_price != null && row.compare_price != null && Number(row.compare_price) > Number(row.promo_price);
                return promoActive
                  ? `<span>${rupiah(row.promo_price)} <s class="muted" style="font-weight:400">${rupiah(row.compare_price)}</s></span>`
                  : `<span>${rupiah(cell.getValue())}</span>`;
              },
            },
            {
              title: t("Stok"), field: "stock", hozAlign: "right", width: 110, sorter: "number",
              formatter: (cell) => {
                const v = Number(cell.getValue() || 0);
                const cls = v <= 0 ? "badge-danger" : v <= 5 ? "badge-warning" : "badge-neutral";
                return `<span class="badge ${cls}">${v}</span>`;
              },
            },
            {
              title: t("Status"), field: "is_active", width: 120, responsive: 0,
              formatter: (cell) => cell.getValue()
                ? `<span class="badge badge-success">${esc(t("Aktif"))}</span>`
                : `<span class="badge badge-neutral">${esc(t("Nonaktif"))}</span>`,
            },
          ].map(centerTabulatorColumn),
        });
        if (myTabToken !== tabToken) { try { table.destroy(); } catch {} return; }
        stockHost._ezStockResponsive = bindTabulatorResponsive(table, stockHost);
        const enhanceStockTableUi = () => {
          if (!stockHost.isConnected || myTabToken !== tabToken) return;
          const sizeSelect = stockHost.querySelector(".tabulator-page-size");
          if (sizeSelect) {
            if (sizeSelect._tomSelect) {
              if (String(sizeSelect._tomSelect.getValue()) !== String(sizeSelect.value)) setSelectValue(sizeSelect, sizeSelect.value);
            } else {
              enhanceTomSelect(sizeSelect, { controlInput: null });
            }
          }
          const filterInput = stockHost.querySelector(".tabulator-header-filter input");
          if (filterInput && !filterInput._ezSuggestBound) {
            filterInput._ezSuggestBound = "1";
            attachSearchSuggest(filterInput, {
              portal: true,
              fetcher: async (q, signal) => {
                const res = await api(`/products?search=${encodeURIComponent(q)}&limit=5`, { signal });
                return (res.products || []).map((p) => ({
                  label: p.name,
                  sublabel: [p.sku, p.category?.name, rupiah(p.promo_price != null ? p.promo_price : p.price)].filter(Boolean).join(" • "),
                  value: p.name,
                }));
              },
            });
          }
        };
        table.on("tableBuilt", enhanceStockTableUi);
        table.on("dataLoaded", enhanceStockTableUi);
        table.on("renderComplete", enhanceStockTableUi);
        table.on("pageLoaded", enhanceStockTableUi);
        stockTableInstance = table;
        enhanceStockTableUi();
      }).catch((err) => console.warn("[tabulator]", err));
    }

    const form = container.querySelector("#report-filter-form");
    const startEl = container.querySelector("#report-start");
    const endEl = container.querySelector("#report-end");
    container.querySelector("#report-export-btn")?.addEventListener("click", async () => {
      if (!summaryData) { toast(t("Belum ada data untuk diekspor"), "error"); return; }
      const btn = container.querySelector("#report-export-btn");
      setButtonLoading(btn, true);
      try {
        const [allStock, allReturns, allExpenses] = await Promise.all([
          fetchAllPages("/reports/stock", {}, { key: "products" }),
          fetchAllPages("/returns", { start_date: startDate, end_date: endDate }, { key: "returns" }),
          fetchAllPages("/expenses", { start_date: startDate, end_date: endDate }, { key: "expenses" }),
        ]);
        const fullStock = { ...(stockData || {}), products: allStock, summary: stockData?.summary || {} };
        openReportExport({
          report: summaryData,
          stock: fullStock,
          returns: allReturns,
          expenses: allExpenses,
          startDate,
          endDate,
          store: state.store,
        });
      } catch (err) {
        toast(err.message || t("Gagal memuat data laporan"), "error");
      } finally {
        setButtonLoading(btn, false);
      }
    });
    if (!form || !startEl || !endEl) return;
    lastValidationToast = "";

    const validateDates = ({ notify = false } = {}) => {
      if (!form.isConnected) return false;
      const startOk = validateField(startEl);
      const endOk = validateField(endEl);
      let rangeOk = true;
      if (startEl.value && endEl.value && startEl.value > endEl.value) {
        rangeOk = false;
        const msg = t("Tanggal selesai harus sama dengan atau setelah tanggal mulai");
        setFieldError(endEl, msg);
        endEl.dataset.error = msg;
      }
      const ok = startOk && endOk && rangeOk;
      if (notify) {
        if (ok) {
          lastValidationToast = "";
        } else {
          const msg = startEl.dataset.error || endEl.dataset.error || t("Periksa kembali isian yang ditandai");
          if (msg !== lastValidationToast) {
            lastValidationToast = msg;
            toast(msg, "error");
          }
        }
      }
      return ok;
    };

    const apply = async () => {
      if (!validateDates({ notify: true })) return false;
      const nextStart = startEl.value;
      const nextEnd = endEl.value;
      if (nextStart === startDate && nextEnd === endDate && summaryData) return true;
      startDate = nextStart;
      endDate = nextEnd;
      topPage = 1;
      lowPage = 1;
      await load();
      return true;
    };

    const queueValidate = (notify = false) => {
      setTimeout(() => {
        if (form.isConnected) validateDates({ notify });
      }, 0);
    };

    const scheduleApply = () => {
      clearTimeout(changeTimer);
      changeTimer = setTimeout(() => {
        if (!form.isConnected) return;
        if (validateDates({ notify: true })) apply();
      }, 250);
    };

    [startEl, endEl].forEach((el) => {
      el.addEventListener("input", () => queueValidate(true));
      el.addEventListener("change", () => {
        queueValidate(false);
        scheduleApply();
      });
      el.addEventListener("focusout", () => queueValidate(true));
    });

    if (flatpickrFn) {
      [startEl, endEl].forEach((el) => {
        const fp = flatpickrFn(el, {
          dateFormat: "Y-m-d",
          allowInput: true,
          disableMobile: true,
          locale: state.lang === "en" ? "default" : FP_LOCALE_ID,
          onChange: () => {
            queueValidate(true);
            scheduleApply();
          },
          onClose: () => queueValidate(true),
        });
        if (fp) fpInstances.push(fp);
      });
    }
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearTimeout(changeTimer);
      if (!validateDates({ notify: true })) {
        const first = startEl.dataset.error ? startEl : endEl;
        first.focus({ preventScroll: true });
        first.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }
      await apply();
    });
  };
  await load();
}

/* ---------- Employees ---------- */

async function renderEmployees(container) {
  let employees = [];
  let owners = [];
  let empStats = { total_users: 0, staff_total: 0, active_staff: 0, inactive_staff: 0, limited_staff: 0 };
  let search = "";
  let statusFilter = "all";
  let page = 1;
  let limit = 20;
  let meta = { page: 1, limit: 20, total: 0, pages: 1 };
  let seq = 0;
  let searchTimer = null;
  captureCleanup(() => { clearTimeout(searchTimer); seq++; });

  const load = async () => {
    const my = ++seq;
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search.trim()) params.set("search", search.trim());
    if (statusFilter === "active" || statusFilter === "inactive") params.set("status", statusFilter);
    try {
      const data = await api(`/store/employees?${params.toString()}`);
      if (my !== seq) return;
      employees = data.employees || [];
      owners = data.owners || [];
      meta = data.meta || { page, limit, total: employees.length, pages: 1 };
      if (data.stats) empStats = data.stats;
      page = Number(meta.page || page);
      if (!employees.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return load(); }
      renderBody();
    } catch (err) {
      if (my !== seq) return;
      toast(err.message || t("Gagal memuat pegawai"), "error");
    }
  };
  const permBadges = (perms = {}) => {
    const list = [];
    if (perms.products) list.push(`<span class="badge badge-primary">${esc(t("Produk"))}</span>`);
    if (perms.orders) list.push(`<span class="badge badge-primary">${esc(t("Pesanan"))}</span>`);
    if (perms.inventory) list.push(`<span class="badge badge-primary">${esc(t("Stok"))}</span>`);
    if (perms.chat) list.push(`<span class="badge badge-primary">${esc(t("Chat"))}</span>`);
    return list.length ? `<div class="flex gap-1 flex-wrap">${list.join("")}</div>` : `<span class="badge badge-neutral">${esc(t("Tanpa izin"))}</span>`;
  };
  const openForm = (emp = null) => {
    const perms = emp?.permissions || { products: true, orders: true, inventory: true, chat: true };
    const body = `<form id="emp-form" class="stack" novalidate>
      <div id="emp-error" class="form-error hidden"></div>
      <div class="form-grid">
        <div class="field"><label class="label" for="emp-full-name">${esc(t("Nama Pegawai"))} *</label><input id="emp-full-name" class="input" name="full_name" required minlength="2" maxlength="160" value="${esc(emp?.full_name || "")}" autocomplete="name"></div>
        <div class="field"><label class="label" for="emp-phone">${esc(t("Telepon"))}</label><input id="emp-phone" class="input" name="phone" maxlength="40" value="${esc(emp?.phone || "")}" autocomplete="tel"></div>
        <div class="field"><label class="label" for="emp-email">${esc(t("Email"))} *</label><input id="emp-email" class="input" type="email" name="email" required maxlength="255" value="${esc(emp?.email || "")}" autocomplete="email" placeholder="nama@email.com"></div>
        ${emp ? "" : `<div class="field"><label class="label" for="emp-password">${esc(t("Kata sandi"))} *</label><input id="emp-password" class="input" type="password" name="password" minlength="8" maxlength="128" required placeholder="${esc(t("Minimal 8 karakter"))}" autocomplete="new-password"></div>`}
      </div>
      <div>
        <label class="label">${esc(t("Izin Akses"))} *</label>
        <div class="stack mt-1" style="gap:.45rem">
          <label class="flex items-center gap-1 small"><input class="checkbox" type="checkbox" name="perm_products" ${perms.products ? "checked" : ""}> ${esc(t("Izin Produk"))} (${esc(t("produk & kategori"))})</label>
          <label class="flex items-center gap-1 small"><input class="checkbox" type="checkbox" name="perm_orders" ${perms.orders ? "checked" : ""}> ${esc(t("Izin Pesanan"))} (${esc(t("pesanan & pelanggan"))})</label>
          <label class="flex items-center gap-1 small"><input class="checkbox" type="checkbox" name="perm_inventory" ${perms.inventory ? "checked" : ""}> ${esc(t("Izin Stok"))} (${esc(t("penyesuaian stok"))})</label>
          <label class="flex items-center gap-1 small"><input class="checkbox" type="checkbox" name="perm_chat" ${perms.chat ? "checked" : ""}> ${esc(t("Izin Chat"))} (${esc(t("chat toko"))})</label>
        </div>
        <span class="help">${esc(t("Pegawai hanya dapat membuka menu sesuai izin yang dipilih."))}</span>
      </div>
      ${emp ? `<label class="flex items-center gap-1 small"><input class="checkbox" type="checkbox" name="is_active" ${emp.is_active ? "checked" : ""}> ${esc(t("Akun aktif (dapat masuk ke aplikasi)"))}</label>` : ""}
    </form>`;
    showModal({
      title: emp ? t("Edit Pegawai") : t("Tambah Pegawai"),
      body,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="save-emp-btn">${icon("save")} ${esc(t("Simpan"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        const form = modal.querySelector("#emp-form");
        const errBox = modal.querySelector("#emp-error");
        const showError = (msg) => {
          errBox.textContent = msg;
          errBox.classList.remove("hidden");
          toast(msg, "error");
        };
        modal.querySelector("#save-emp-btn").addEventListener("click", async () => {
          if (!validateForm(form)) return;
          const permsChecked = {
            products: form.querySelector('[name="perm_products"]').checked,
            orders: form.querySelector('[name="perm_orders"]').checked,
            inventory: form.querySelector('[name="perm_inventory"]').checked,
            chat: form.querySelector('[name="perm_chat"]').checked,
          };
          if (!permsChecked.products && !permsChecked.orders && !permsChecked.inventory && !permsChecked.chat) {
            showError(t("Pilih minimal satu izin akses"));
            return;
          }
          const fd = new FormData(form);
          const body = {
            full_name: String(fd.get("full_name") || "").trim(),
            email: String(fd.get("email") || "").trim(),
            phone: String(fd.get("phone") || "").trim() || null,
            permissions: permsChecked,
          };
          if (emp) body.is_active = fd.get("is_active") === "on";
          else body.password = String(fd.get("password") || "");
          const btn = modal.querySelector("#save-emp-btn");
          setButtonLoading(btn, true);
          try {
            if (emp) await api(`/store/employees/${emp.id}`, { method: "PATCH", body });
            else await api("/store/employees", { method: "POST", body });
            toast(t("Pegawai disimpan"), "success");
            close();
            await load();
          } catch (err) {
            const msg = err.message || t("Terjadi kesalahan");
            errBox.textContent = msg;
            errBox.classList.remove("hidden");
            toast(msg, "error");
            setButtonLoading(btn, false);
          }
        });
      },
    });
  };
  const openReset = (emp) => {
    const body = `<form id="reset-pass-form" class="stack" novalidate>
      <div id="reset-error" class="form-error hidden"></div>
      <p class="small muted" style="margin:0">${esc(t("Atur ulang kata sandi untuk {name} ({email}).", { name: emp.full_name, email: emp.email }))}</p>
      <div class="field"><label class="label" for="reset-new-password">${esc(t("Kata sandi baru"))} *</label><input id="reset-new-password" class="input" type="password" name="new_password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="${esc(t("Minimal 8 karakter"))}"></div>
      <div class="field"><label class="label" for="reset-confirm-password">${esc(t("Konfirmasi kata sandi"))} *</label><input id="reset-confirm-password" class="input" type="password" name="confirm_password" required minlength="8" maxlength="128" data-match='[name="new_password"]' autocomplete="new-password"></div>
    </form>`;
    showModal({
      title: t("Reset Kata Sandi"),
      body,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="save-reset-btn">${icon("key-round")} ${esc(t("Simpan Kata Sandi"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        const form = modal.querySelector("#reset-pass-form");
        const errBox = modal.querySelector("#reset-error");
        modal.querySelector("#save-reset-btn").addEventListener("click", async () => {
          if (!validateForm(form)) return;
          const fd = new FormData(form);
          const btn = modal.querySelector("#save-reset-btn");
          setButtonLoading(btn, true);
          try {
            await api(`/store/employees/${emp.id}/reset-password`, { method: "POST", body: { new_password: String(fd.get("new_password") || "") } });
            toast(t("Kata sandi pegawai berhasil direset"), "success");
            close();
          } catch (err) {
            const msg = err.message || t("Terjadi kesalahan");
            errBox.textContent = msg;
            errBox.classList.remove("hidden");
            toast(msg, "error");
            setButtonLoading(btn, false);
          }
        });
      },
    });
  };
  const toggleActive = async (emp) => {
    const ok = await confirmDialog({
      title: emp.is_active ? t("Nonaktifkan Akun?") : t("Aktifkan Akun?"),
      message: emp.is_active
        ? t("Pegawai tidak akan dapat masuk ke aplikasi.")
        : t("Pegawai akan dapat kembali masuk ke aplikasi."),
      confirmText: emp.is_active ? t("Nonaktifkan") : t("Aktifkan"),
      danger: emp.is_active,
    });
    if (!ok) return;
    try {
      await api(`/store/employees/${emp.id}`, { method: "PATCH", body: { is_active: !emp.is_active } });
      toast(t(emp.is_active ? "Pegawai dinonaktifkan" : "Pegawai diaktifkan"), "success");
      await load();
    } catch (err) {
      toast(err.message || t("Terjadi kesalahan"), "error");
    }
  };
  const deleteEmployee = async (emp) => {
    const ok = await confirmDialog({
      title: t("Hapus Pegawai?"),
      message: t("Pegawai {name} akan dihapus permanen dan tidak dapat masuk lagi.", { name: emp.full_name }),
      confirmText: t("Hapus"),
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`/store/employees/${emp.id}`, { method: "DELETE" });
      toast(t("Pegawai dihapus"), "success");
      await load();
    } catch (err) {
      toast(err.message || t("Terjadi kesalahan"), "error");
    }
  };
  const renderBody = () => {
    const statsEl = container.querySelector("#emp-stats");
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="stat-card"><span class="small muted">${esc(t("Total Pengguna"))}</span><div class="flex items-center gap-2"><strong style="font-size:1.5rem">${empStats.total_users ?? 0}</strong><span class="badge badge-neutral">${esc(t("akun"))}</span></div></div>
        <div class="stat-card"><span class="small muted">${esc(t("Pegawai Aktif"))}</span><div class="flex items-center gap-2"><strong style="font-size:1.5rem">${empStats.active_staff ?? 0}</strong><span class="badge badge-success">${esc(t("Aktif"))}</span></div></div>
        <div class="stat-card"><span class="small muted">${esc(t("Pegawai Nonaktif"))}</span><div class="flex items-center gap-2"><strong style="font-size:1.5rem">${empStats.inactive_staff ?? 0}</strong><span class="badge badge-neutral">${esc(t("Nonaktif"))}</span></div></div>
        <div class="stat-card"><span class="small muted">${esc(t("Akses Terbatas"))}</span><div class="flex items-center gap-2"><strong style="font-size:1.5rem">${empStats.limited_staff ?? 0}</strong><span class="badge badge-warning">${esc(t("izin sebagian"))}</span></div></div>`;
    }
    const ownerEl = container.querySelector("#emp-owner");
    if (ownerEl) {
      ownerEl.innerHTML = owners.map((o) => `<div class="card card-pad">
        <div class="flex items-center justify-between gap-1" style="flex-wrap:wrap">
          <div class="flex items-center gap-2">
            <div class="user-avatar">${esc(initials(o.full_name))}</div>
            <div>
              <div class="flex items-center gap-1" style="flex-wrap:wrap"><strong>${esc(o.full_name)}</strong><span class="badge badge-primary">${esc(t(o.role === "master" ? "Master & Pemilik" : o.role === "admin" ? "Admin & Pemilik" : "Pemilik Toko"))}</span><span class="badge badge-success">${esc(t("Akses Penuh"))}</span></div>
              <div class="small muted">${esc(o.email)}${o.phone ? " • " + esc(o.phone) : ""}</div>
            </div>
          </div>
          <a class="btn btn-secondary btn-sm" href="/app/akun">${icon("user-round")} ${esc(t("Kelola Akun"))}</a>
        </div>
        <p class="small muted" style="margin:.65rem 0 0">${esc(t("Akun pemilik toko selalu memiliki akses penuh dan tidak dapat dinonaktifkan atau dihapus dari halaman ini."))}</p>
      </div>`).join("");
    }
    const table = employees.length ? `<table>
      <thead><tr><th style="width:36px"><input class="checkbox" type="checkbox" data-bulk-all aria-label="${esc(t("Pilih semua"))}"></th><th>${esc(t("Pengguna"))}</th><th>${esc(t("Telepon"))}</th><th>${esc(t("Izin"))}</th><th>${esc(t("Status"))}</th><th>${esc(t("Dibuat"))}</th><th class="text-right">${esc(t("Aksi"))}</th></tr></thead>
      <tbody>${employees.map((e) => `<tr>
        <td><input class="checkbox" type="checkbox" data-bulk-id="${esc(e.id)}" aria-label="${esc(t("Pilih"))}"></td>
        <td><div class="flex items-center gap-2"><div class="user-avatar">${esc(initials(e.full_name))}</div><div><div class="strong">${esc(e.full_name)}</div><div class="small muted">${esc(e.email)}</div></div></div></td>
        <td>${esc(e.phone || "-")}</td>
        <td>${permBadges(e.permissions)}</td>
        <td>${e.is_active ? `<span class="badge badge-success">${esc(t("Aktif"))}</span>` : `<span class="badge badge-neutral">${esc(t("Nonaktif"))}</span>`}</td>
        <td class="small muted">${formatDate(e.created_at)}</td>
        <td><div class="table-actions" style="flex-wrap:wrap">
          <button class="btn btn-secondary btn-sm" data-edit="${esc(e.id)}" title="${esc(t("Edit"))}">${icon("pencil")} ${esc(t("Edit"))}</button>
          <button class="btn btn-secondary btn-sm" data-reset="${esc(e.id)}" title="${esc(t("Reset Kata Sandi"))}">${icon("key-round")} ${esc(t("Reset Sandi"))}</button>
          <button class="btn btn-secondary btn-sm" data-toggle="${esc(e.id)}">${icon(e.is_active ? "user-x" : "user-check")} ${esc(t(e.is_active ? "Nonaktifkan" : "Aktifkan"))}</button>
          <button class="btn btn-danger btn-sm" data-delete="${esc(e.id)}">${icon("trash-2")} ${esc(t("Hapus"))}</button>
        </div></td>
      </tr>`).join("")}</tbody>
    </table>` : emptyState(
      (search.trim() || statusFilter !== "all") ? t("Tidak ada pengguna yang cocok") : t("Belum ada pegawai"),
      (search.trim() || statusFilter !== "all") ? t("Coba ubah kata kunci pencarian atau filter status.") : t("Tambahkan pegawai untuk membantu operasional toko."),
      "user-cog"
    );
    const wrap = container.querySelector("#emp-table-wrap");
    if (wrap) {
      wrap.innerHTML = `${employees.length ? bulkBarHtml() : ""}<div class="table-wrap">${employees.length ? `<div id="emp-tabulator"></div>` : table}</div>
        <div id="emp-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("pegawai") }) : ""}</div>`;
    }
    renderIcons(container);
    bindPager(container.querySelector("#emp-pager"), meta, {
      onPage: (p) => { page = p; load(); },
      onSize: (n) => { limit = n; page = 1; load(); },
    });
    if (wrap) {
      bindBulkSelection(wrap, {
        confirmTitle: "Hapus Pegawai?",
        confirmMessage: (n) => t("{n} pegawai akan dihapus permanen dan tidak dapat masuk lagi.", { n }),
        onDelete: async (ids) => {
          const res = await api("/store/employees/bulk-delete", { method: "POST", body: { ids } });
          toast(t(res.message || "Pegawai dihapus"), "success");
          await load();
        },
      });
      if (!wrap._ezEmpActions) {
        wrap._ezEmpActions = true;
        wrap.addEventListener("click", (e) => {
          const btn = e.target.closest?.("[data-edit],[data-reset],[data-toggle],[data-delete]");
          if (!btn || !wrap.contains(btn)) return;
          if (btn.dataset.edit) openForm(employees.find((x) => x.id === btn.dataset.edit));
          else if (btn.dataset.reset) openReset(employees.find((x) => x.id === btn.dataset.reset));
          else if (btn.dataset.toggle) toggleActive(employees.find((x) => x.id === btn.dataset.toggle));
          else if (btn.dataset.delete) deleteEmployee(employees.find((x) => x.id === btn.dataset.delete));
        });
      }
    }
    if (wrap && employees.length) {
      enhanceTabulatorTable(wrap.querySelector("#emp-tabulator"), {
        fallback: table,
        data: employees,
        onRender: () => wrap._ezBulkSync?.(),
        columns: [
          bulkCheckColumn(),
          {
            title: t("Pengguna"), field: "full_name", minWidth: 210,
            formatter: (cell) => {
              const e = cell.getRow().getData();
              return `<div class="flex items-center gap-2"><div class="user-avatar">${esc(initials(e.full_name))}</div><div><div class="strong">${esc(e.full_name)}</div><div class="small muted">${esc(e.email)}</div></div></div>`;
            },
          },
          { title: t("Telepon"), field: "phone", minWidth: 130, formatter: (cell) => esc(cell.getValue() || "-") },
          { title: t("Izin"), field: "permissions", minWidth: 180, cssClass: "ez-tab-wrap", sorter: tabNumberSorter((e) => Object.values(e.permissions || {}).filter(Boolean).length), formatter: (cell) => permBadges(cell.getValue()) },
          { title: t("Status"), field: "is_active", sorter: "boolean", minWidth: 100, formatter: (cell) => cell.getValue() ? `<span class="badge badge-success">${esc(t("Aktif"))}</span>` : `<span class="badge badge-neutral">${esc(t("Nonaktif"))}</span>` },
          { title: t("Dibuat"), field: "created_at", minWidth: 120, formatter: (cell) => `<span class="small muted">${formatDate(cell.getValue())}</span>` },
          {
            title: t("Aksi"), field: "_actions", headerSort: false, hozAlign: "right", headerHozAlign: "right", width: 360,
            formatter: (cell) => {
              const e = cell.getRow().getData();
              return `<div class="table-actions" style="flex-wrap:wrap">
                <button class="btn btn-secondary btn-sm" data-edit="${esc(e.id)}" title="${esc(t("Edit"))}">${icon("pencil")} ${esc(t("Edit"))}</button>
                <button class="btn btn-secondary btn-sm" data-reset="${esc(e.id)}" title="${esc(t("Reset Kata Sandi"))}">${icon("key-round")} ${esc(t("Reset Sandi"))}</button>
                <button class="btn btn-secondary btn-sm" data-toggle="${esc(e.id)}">${icon(e.is_active ? "user-x" : "user-check")} ${esc(t(e.is_active ? "Nonaktifkan" : "Aktifkan"))}</button>
                <button class="btn btn-danger btn-sm" data-delete="${esc(e.id)}">${icon("trash-2")} ${esc(t("Hapus"))}</button>
              </div>`;
            },
          },
        ],
      });
    }
  };
  const draw = () => {
    container.innerHTML = `${pageHeader(t("Manajemen Pengguna"), t("Kelola akun pemilik dan pegawai beserta izin aksesnya."), `<button class="btn btn-primary" id="add-emp-btn">${icon("plus")} ${esc(t("Tambah Pegawai"))}</button>`, { icon: "user-cog", badge: "EazZy Apps • " + t("Pengguna"), chips: [["shield-check", t("Kontrol akses")], ["users", t("Pemilik & pegawai")]] })}
      <div id="emp-stats" class="grid grid-4 ez-emp-stats" style="margin-bottom:1rem"></div>
      <div id="emp-owner" style="margin-bottom:1rem"></div>
      <div class="card">
        <div class="card-head">
          <h3>${esc(t("Daftar Pengguna"))}</h3>
          <div class="flex gap-1 flex-wrap items-center">
            <input id="emp-search" class="input" style="width:auto;min-width:220px" type="search" placeholder="${esc(t("Cari nama atau email"))}" value="${esc(search)}" aria-label="${esc(t("Cari nama atau email"))}">
            <select id="emp-status" class="select" style="width:auto" aria-label="${esc(t("Status"))}">
              <option value="all" ${statusFilter === "all" ? "selected" : ""}>${esc(t("Semua Status"))}</option>
              <option value="active" ${statusFilter === "active" ? "selected" : ""}>${esc(t("Aktif"))}</option>
              <option value="inactive" ${statusFilter === "inactive" ? "selected" : ""}>${esc(t("Nonaktif"))}</option>
            </select>
          </div>
        </div>
        <div id="emp-table-wrap" class="table-wrap"></div>
      </div>`;
    renderIcons(container);
    renderBody();
    container.querySelector("#add-emp-btn").addEventListener("click", () => openForm());
    container.querySelector("#emp-search").addEventListener("input", (e) => {
      search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { page = 1; load(); }, 300);
    });
    container.querySelector("#emp-status").addEventListener("change", (e) => {
      statusFilter = e.target.value;
      page = 1;
      load();
    });
    const empStatusSelect = container.querySelector("#emp-status");
    if (empStatusSelect) enhanceTomSelect(empStatusSelect, { controlInput: null, placeholder: t("Semua Status") });
    const empSearchInput = container.querySelector("#emp-search");
    if (empSearchInput) {
      attachSearchSuggest(empSearchInput, {
        fetcher: async (q, signal) => {
          const res = await api(`/store/employees?search=${encodeURIComponent(q)}&limit=5`, { signal });
          return (res.employees || []).map((e) => ({
            label: e.full_name,
            sublabel: [e.email, e.phone].filter(Boolean).join(" • "),
            value: e.full_name,
          }));
        },
      });
    }
  };
  draw();
  await load();
}

/* ---------- Account ---------- */

async function renderAccount(container) {
  const u = state.user;
  const p = u.profile || {};
  await loadNotificationSettings(true).catch(() => {});
  const notifySettings = currentUserNotifySettings();
  const notifyCaps = state.notificationCapabilities || { chat: true, orders: true };
  container.innerHTML = `
    ${pageHeader(t("Akun"), t("Kelola profil dan keamanan akun Anda."), "", { icon: "user-round", badge: "EazZy Apps • " + t("Akun"), chips: [["shield-check", t("Keamanan akun")]] })}
    <div class="grid grid-2" style="align-items:start">
      <form id="account-profile-form" class="card card-pad stack" novalidate>
        <h3 style="margin:0">${esc(t("Profil Akun"))}</h3>
        <div id="account-error" class="form-error hidden"></div>
        <div class="form-grid">
          <div class="field"><label class="label">${esc(t("Nama lengkap"))} *</label><input class="input" name="full_name" required minlength="2" maxlength="160" value="${esc(u.full_name)}"></div>
          <div class="field"><label class="label">${esc(t("Telepon"))}</label><input class="input" name="phone" maxlength="40" value="${esc(u.phone || "")}"></div>
          <div class="field"><label class="label">${esc(t("Email"))}</label><input class="input" value="${esc(u.email)}" disabled><span class="help">${esc(t("Email tidak dapat diubah"))}</span></div>
          <div class="field"><label class="label">${esc(t("Peran"))}</label><input class="input" value="${esc(roleLabel(u.role))}" disabled><span class="help">${esc(t("Peran tidak dapat diubah"))}</span></div>
          <div class="field full"><label class="label">${esc(t("Bio"))}</label><textarea class="textarea" name="bio" rows="2">${esc(p.bio || "")}</textarea></div>
          <div class="field full"><label class="label">${esc(t("Alamat"))}</label><textarea class="textarea" name="address" rows="2">${esc(p.address || "")}</textarea></div>
          <div class="field"><label class="label">${esc(t("Kota"))}</label><input class="input" name="city" value="${esc(p.city || "")}"></div>
          <div class="field"><label class="label">${esc(t("Provinsi"))}</label><input class="input" name="province" value="${esc(p.province || "")}"></div>
          <div class="field"><label class="label">${esc(t("Kode Pos"))}</label><input class="input" name="postal_code" value="${esc(p.postal_code || "")}"></div>
        </div>
        <div class="flex justify-end"><button class="btn btn-primary" type="submit">${icon("save")} ${esc(t("Simpan Perubahan"))}</button></div>
      </form>
      <div class="stack">
        <form id="account-password-form" class="card card-pad stack" novalidate>
          <h3 style="margin:0">${esc(t("Ubah Kata Sandi"))}</h3>
          <div id="password-error" class="form-error hidden"></div>
          <div class="field"><label class="label">${esc(t("Kata sandi saat ini"))} *</label><input class="input" type="password" name="current_password" required maxlength="128" autocomplete="current-password"></div>
          <div class="field"><label class="label">${esc(t("Kata sandi baru"))} *</label><input class="input" type="password" name="new_password" required minlength="8" maxlength="128" autocomplete="new-password"></div>
          <div class="field"><label class="label">${esc(t("Konfirmasi kata sandi"))} *</label><input class="input" type="password" name="confirm_password" required minlength="8" maxlength="128" data-match='[name="new_password"]' autocomplete="new-password"></div>
          <div class="flex justify-end"><button class="btn btn-primary" type="submit">${icon("lock")} ${esc(t("Ubah Kata Sandi"))}</button></div>
        </form>
        <div class="card card-pad">
          <h3 style="margin-bottom:.75rem">${esc(t("Info Akun"))}</h3>
          <dl class="kv">
            <dt>${esc(t("Email"))}</dt><dd>${esc(u.email)}</dd>
            <dt>${esc(t("Peran"))}</dt><dd>${esc(roleLabel(u.role))}</dd>
            ${state.store ? `<dt>${esc(t("Toko"))}</dt><dd>${esc(state.store.name)} (<a class="link" href="/toko/${encodeURIComponent(state.store.slug)}" target="_blank" rel="noopener">/toko/${esc(state.store.slug)}</a>)</dd>` : ""}
          </dl>
        </div>
        <form id="account-notify-form" class="card card-pad stack" novalidate>
          <div>
            <h3 style="margin:0">${esc(t("Preferensi Notifikasi"))}</h3>
            <p class="small muted" style="margin:.3rem 0 0">${esc(t("Atur notifikasi chat, pesanan baru, dan suara notifikasi untuk akun Anda."))}</p>
          </div>
          <div class="notif-pref-list">
            <label class="notif-pref ${notifyCaps.chat ? "" : "is-disabled"}">
              <span class="notif-pref-main">
                <span class="notif-pref-icon">${icon("message-square")}</span>
                <span class="notif-pref-text"><strong>${esc(t("Notifikasi chat baru"))}</strong><span class="small muted">${esc(notifyCaps.chat ? t("Tampilkan pemberitahuan saat ada pesan chat masuk.") : t("Tidak tersedia untuk peran ini"))}</span></span>
              </span>
              <input type="checkbox" class="notif-switch" name="chat_enabled" role="switch" aria-label="${esc(t("Notifikasi chat baru"))}" ${notifySettings.chat_enabled ? "checked" : ""} ${notifyCaps.chat ? "" : "disabled"}>
            </label>
            <label class="notif-pref ${notifyCaps.orders ? "" : "is-disabled"}">
              <span class="notif-pref-main">
                <span class="notif-pref-icon">${icon("clipboard-list")}</span>
                <span class="notif-pref-text"><strong>${esc(t("Notifikasi pesanan baru"))}</strong><span class="small muted">${esc(notifyCaps.orders ? t("Tampilkan pemberitahuan dan suara saat ada pesanan baru masuk.") : t("Tidak tersedia untuk peran ini"))}</span></span>
              </span>
              <input type="checkbox" class="notif-switch" name="order_enabled" role="switch" aria-label="${esc(t("Notifikasi pesanan baru"))}" ${notifySettings.order_enabled ? "checked" : ""} ${notifyCaps.orders ? "" : "disabled"}>
            </label>
            <label class="notif-pref">
              <span class="notif-pref-main">
                <span class="notif-pref-icon">${icon("volume-2")}</span>
                <span class="notif-pref-text"><strong>${esc(t("Suara notifikasi"))}</strong><span class="small muted">${esc(t("Putar suara saat notifikasi chat atau pesanan baru muncul."))}</span></span>
              </span>
              <input type="checkbox" class="notif-switch" name="sound_enabled" role="switch" aria-label="${esc(t("Suara notifikasi"))}" ${notifySettings.sound_enabled ? "checked" : ""}>
            </label>
          </div>
          <div class="flex justify-between items-center gap-2 flex-wrap">
            <button type="button" class="btn btn-secondary btn-sm" id="test-notify-sound-btn">${icon("volume-2")} ${esc(t("Uji Suara"))}</button>
            <button class="btn btn-primary" type="submit">${icon("save")} ${esc(t("Simpan Pengaturan Notifikasi"))}</button>
          </div>
        </form>
        <div class="card card-pad" id="account-push-card">
          <p class="small muted" style="margin:0 0 .65rem">${esc(t("Aktifkan notifikasi untuk menerima chat dan pesanan penting di perangkat ini."))}</p>
          ${pushToggleHtml()}
        </div>
      </div>
    </div>`;
  renderIcons(container);
  const pushCleanup = bindPushToggle(container.querySelector("#account-push-card"));
  if (typeof pushCleanup === "function") captureCleanup(pushCleanup);
  const profileForm = container.querySelector("#account-profile-form");
  profileForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = profileForm.querySelector("#account-error");
    errBox.classList.add("hidden");
    const fd = new FormData(profileForm);
    const btn = profileForm.querySelector('button[type="submit"]');
    setButtonLoading(btn, true);
    try {
      const res = await api("/auth/profile", { method: "PUT", body: {
        full_name: String(fd.get("full_name") || "").trim(),
        phone: String(fd.get("phone") || "").trim() || null,
        bio: String(fd.get("bio") || "").trim() || null,
        address: String(fd.get("address") || "").trim() || null,
        city: String(fd.get("city") || "").trim() || null,
        province: String(fd.get("province") || "").trim() || null,
        postal_code: String(fd.get("postal_code") || "").trim() || null,
      }});
      state.user = { ...state.user, ...res.user };
      toast(t("Perubahan tersimpan"), "success");
      setButtonLoading(btn, false);
    } catch (err) {
      const msg = err.message || t("Terjadi kesalahan");
      errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); setButtonLoading(btn, false);
    }
  });
  const passForm = container.querySelector("#account-password-form");
  passForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = passForm.querySelector("#password-error");
    errBox.classList.add("hidden");
    const fd = new FormData(passForm);
    const cur = String(fd.get("current_password") || "");
    const nw = String(fd.get("new_password") || "");
    const cf = String(fd.get("confirm_password") || "");
    if (nw.length < 8) {
      const msg = t("Kata sandi minimal 8 karakter");
      errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
    }
    if (nw !== cf) {
      const msg = t("Konfirmasi kata sandi tidak cocok");
      errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
    }
    const btn = passForm.querySelector('button[type="submit"]');
    setButtonLoading(btn, true);
    try {
      await api("/auth/change-password", { method: "POST", body: { current_password: cur, new_password: nw } });
      toast(t("Kata sandi berhasil diubah"), "success");
      passForm.reset();
    } catch (err) {
      const msg = err.message || t("Terjadi kesalahan");
      errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error");
    }
    setButtonLoading(btn, false);
  });
  const notifyForm = container.querySelector("#account-notify-form");
  notifyForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = notifyForm.querySelector('button[type="submit"]');
    setButtonLoading(btn, true);
    try {
      await saveNotificationSettings({
        chat_enabled: Boolean(notifyForm.querySelector('[name="chat_enabled"]')?.checked),
        order_enabled: Boolean(notifyForm.querySelector('[name="order_enabled"]')?.checked),
        sound_enabled: Boolean(notifyForm.querySelector('[name="sound_enabled"]')?.checked),
      });
      toast(t("Pengaturan notifikasi disimpan"), "success");
    } catch (err) {
      toast(err?.message || t("Gagal menyimpan pengaturan notifikasi"), "error");
    } finally {
      setButtonLoading(btn, false);
    }
  });
  container.querySelector("#test-notify-sound-btn")?.addEventListener("click", () => {
    const ok = playTestSound("chat");
    if (ok) toast(t("Suara uji diputar"), "info", 2200);
    else toast(t("Browser tidak mendukung suara notifikasi"), "error");
  });
}

/* ---------- Admin ---------- */

function waNumber(phone) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) digits = "62" + digits.slice(1);
  else if (digits.startsWith("8")) digits = "62" + digits;
  return digits;
}

function contactLinks(phone, email, { showText = false } = {}) {
  const out = [];
  const wa = waNumber(phone);
  if (wa) {
    const label = showText ? esc(phone) : t("WhatsApp");
    out.push(`<a class="link small" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">${icon("message-circle", "inline-icon")} ${label}</a>`);
  }
  if (email) {
    const label = showText ? esc(email) : t("Email");
    out.push(`<a class="link small" href="mailto:${esc(email)}">${icon("mail", "inline-icon")} ${label}</a>`);
  }
  return out.length ? `<div class="flex gap-2 flex-wrap items-center">${out.join("")}</div>` : `<span class="small muted">-</span>`;
}

async function renderAdminOverview(container) {
  const [data, initialOrders, initialStores] = await Promise.all([
    api("/admin/overview"),
    api("/admin/orders?page=1&limit=5"),
    api("/admin/stores?page=1&limit=5"),
  ]);
  const s = data.summary;
  let recentOrders = initialOrders.orders || [];
  let recentMeta = initialOrders.meta || { page: 1, limit: 5, total: recentOrders.length, pages: 1 };
  let recentLimit = 5;
  let recentSeq = 0;
  let recentStores = initialStores.stores || [];
  let storeMeta = initialStores.meta || { page: 1, limit: 5, total: recentStores.length, pages: 1 };
  let storeLimit = 5;
  let storeSeq = 0;
  container.innerHTML = `
    ${pageHeader(t("Ringkasan Sistem"), t("Pantau seluruh toko, pengguna, dan pesanan EazZy Apps."), `
      <form id="admin-quick-form" class="flex gap-1 flex-wrap" style="min-width:min(100%,340px)">
        <input id="admin-quick-search" class="input" style="flex:1;min-width:200px" placeholder="${esc(t("Cari no. pesanan / resi / pelanggan"))}" aria-label="${esc(t("Cari no. pesanan / resi / pelanggan"))}">
        <button class="btn btn-primary" type="submit">${icon("search")} ${esc(t("Lacak"))}</button>
      </form>
      <a class="btn btn-secondary" href="/app/admin/pengguna">${icon("users")} ${esc(t("Kelola Pengguna"))}</a>`, { icon: "shield-check", badge: "EazZy Apps • " + t("Administrasi"), chips: [["store", t("Semua toko")], ["clipboard-list", t("Lacak pesanan")], ["users", t("Semua pengguna")]] })}
    <div class="grid grid-3 ez-admin-stats">
      <div class="widget-card ez-db-card stat-card"><div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Total Pengguna"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--blue stat-icon">${icon("users", "h-5 w-5")}</span></div><div class="stat-value ez-db-card-value">${s.users_total ?? s.owners}</div><div class="stat-sub">${s.owners} ${esc(t("pemilik"))} • ${s.staff ?? 0} ${esc(t("pegawai"))}</div></div>
      <div class="widget-card ez-db-card stat-card"><div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Total Toko"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--sky stat-icon">${icon("store", "h-5 w-5")}</span></div><div class="stat-value ez-db-card-value">${s.stores_total}</div><div class="stat-sub">${s.stores_active} ${esc(t("aktif"))}</div></div>
      <div class="widget-card ez-db-card stat-card"><div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Total Produk"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--green stat-icon">${icon("package", "h-5 w-5")}</span></div><div class="stat-value ez-db-card-value">${s.products}</div><div class="stat-sub">${esc(t("Seluruh toko"))}</div></div>
      <div class="widget-card ez-db-card stat-card"><div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Total Pesanan"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--amber stat-icon">${icon("clipboard-list", "h-5 w-5")}</span></div><div class="stat-value ez-db-card-value">${s.orders}</div><div class="stat-sub">${s.orders_open ?? 0} ${esc(t("perlu diproses"))}</div></div>
      <div class="widget-card ez-db-card stat-card" style="grid-column:span 2"><div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Total Pendapatan"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--blue stat-icon">${icon("wallet", "h-5 w-5")}</span></div><div class="stat-value ez-db-card-value">${rupiah(s.revenue)}</div><div class="stat-sub">${esc(t("Tidak termasuk pesanan dibatalkan"))}</div></div>
    </div>
    <div class="ez-db-panel" style="margin-top:1rem">
      <div class="ez-db-panel-head card-head"><h3>${esc(t("Pesanan Terbaru"))}</h3><a class="link small" href="/app/admin/pesanan">${esc(t("Lihat semua"))}</a></div>
      <div class="ez-db-panel-body card-body" id="admin-overview-orders"></div>
    </div>
    <div class="ez-db-panel" style="margin-top:1rem">
      <div class="ez-db-panel-head card-head"><h3>${esc(t("Toko Terbaru"))}</h3><a class="link small" href="/app/admin/toko">${esc(t("Lihat semua"))}</a></div>
      <div class="ez-db-panel-body card-body" id="admin-overview-stores"></div>
    </div>`;
  renderIcons(container);

  const renderRecentOrders = () => {
    const wrap = container.querySelector("#admin-overview-orders");
    if (!wrap) return;
    const table = recentOrders.length ? `<table>
      <thead><tr><th>${esc(t("Pesanan"))}</th><th>${esc(t("Toko & Pemilik"))}</th><th>${esc(t("Pelanggan"))}</th><th class="text-right">${esc(t("Total"))}</th><th>${esc(t("Status"))}</th><th>${esc(t("Tanggal"))}</th><th class="text-right">${esc(t("Aksi"))}</th></tr></thead>
      <tbody>${recentOrders.map((o) => `<tr>
        <td><div class="strong">${esc(o.order_number)}</div></td>
        <td><div class="strong">${esc(o.store?.name || "-")}</div><div class="small muted">${esc(o.owner?.full_name || "")}${o.owner?.email ? " • " + esc(o.owner.email) : ""}</div></td>
        <td>${esc(o.customer?.name || o.shipping_name || "-")}</td>
        <td class="text-right strong">${rupiah(o.total)}</td>
        <td><div class="flex gap-1 flex-wrap">${statusBadge(o.status, o)} ${paymentBadge(o.payment_status)}</div></td>
        <td class="small muted">${esc(formatDate(o.created_at, true))}</td>
        <td><div class="table-actions"><a class="btn btn-secondary btn-sm" href="/app/admin/pesanan?q=${encodeURIComponent(o.order_number)}">${icon("eye")} ${esc(t("Detail"))}</a></div></td>
      </tr>`).join("")}</tbody>
    </table>` : emptyState(t("Belum ada pesanan"), "", "clipboard-list");
    wrap.innerHTML = `${recentOrders.length ? `<div class="table-wrap"><div id="admin-overview-orders-tabulator"></div></div>` : table}<div id="admin-overview-orders-pager">${recentMeta.total ? pagerHtml(recentMeta, { pageSizes: [5, 10, 20], label: t("pesanan"), compact: true }) : ""}</div>`;
    renderIcons(wrap);
    bindPager(wrap.querySelector("#admin-overview-orders-pager"), recentMeta, {
      onPage: (p) => loadRecentOrders(p, recentLimit),
      onSize: (n) => { recentLimit = n; loadRecentOrders(1, n); },
    });
    if (recentOrders.length) enhanceHtmlTable(wrap.querySelector("#admin-overview-orders-tabulator"), table);
  };
  const loadRecentOrders = async (page, limit) => {
    const my = ++recentSeq;
    try {
      const res = await api(`/admin/orders?page=${page}&limit=${limit}`);
      if (my !== recentSeq) return;
      recentOrders = res.orders || [];
      recentMeta = res.meta || { page, limit, total: recentOrders.length, pages: 1 };
      renderRecentOrders();
    } catch (err) { if (my === recentSeq) toast(err.message || t("Gagal memuat pesanan"), "error"); }
  };
  const renderRecentStores = () => {
    const wrap = container.querySelector("#admin-overview-stores");
    if (!wrap) return;
    const table = recentStores.length ? `<table>
      <thead><tr><th>${esc(t("Toko"))}</th><th>${esc(t("Pemilik Toko"))}</th><th>${esc(t("Status"))}</th><th>${esc(t("Tanggal dibuat"))}</th><th class="text-right">${esc(t("Aksi"))}</th></tr></thead>
      <tbody>${recentStores.map((st) => `<tr>
        <td><div class="strong">${esc(st.name)}</div><div class="small muted">/toko/${esc(st.slug)}</div></td>
        <td><div>${esc(st.owner?.full_name || "-")}</div><div class="small muted">${esc(st.owner?.email || "")}</div></td>
        <td>${st.is_active ? `<span class="badge badge-success">${esc(t("Aktif"))}</span>` : `<span class="badge badge-neutral">${esc(t("Nonaktif"))}</span>`}</td>
        <td class="small muted">${formatDate(st.created_at)}</td>
        <td><div class="table-actions"><a class="btn btn-secondary btn-sm" href="/toko/${encodeURIComponent(st.slug)}" target="_blank" rel="noopener">${icon("external-link")}</a></div></td>
      </tr>`).join("")}</tbody>
    </table>` : emptyState(t("Belum ada toko"), "", "store");
    wrap.innerHTML = `${recentStores.length ? `<div class="table-wrap"><div id="admin-overview-stores-tabulator"></div></div>` : table}<div id="admin-overview-stores-pager">${storeMeta.total ? pagerHtml(storeMeta, { pageSizes: [5, 10, 20], label: t("toko"), compact: true }) : ""}</div>`;
    renderIcons(wrap);
    bindPager(wrap.querySelector("#admin-overview-stores-pager"), storeMeta, {
      onPage: (p) => loadRecentStores(p, storeLimit),
      onSize: (n) => { storeLimit = n; loadRecentStores(1, n); },
    });
    if (recentStores.length) enhanceHtmlTable(wrap.querySelector("#admin-overview-stores-tabulator"), table);
  };
  const loadRecentStores = async (page, limit) => {
    const my = ++storeSeq;
    try {
      const res = await api(`/admin/stores?page=${page}&limit=${limit}`);
      if (my !== storeSeq) return;
      recentStores = res.stores || [];
      storeMeta = res.meta || { page, limit, total: recentStores.length, pages: 1 };
      renderRecentStores();
    } catch (err) { if (my === storeSeq) toast(err.message || t("Gagal memuat toko"), "error"); }
  };
  renderRecentOrders();
  renderRecentStores();

  container.querySelector("#admin-quick-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = container.querySelector("#admin-quick-search").value.trim();
    navigate("/app/admin/pesanan" + (q ? `?q=${encodeURIComponent(q)}` : ""));
  });
}

async function renderAdminOrders(container) {
  const initial = new URLSearchParams(location.search);
  let orders = [];
  let stores = [];
  let meta = { page: 1, limit: 20, total: 0, pages: 1 };
  let page = 1;
  let limit = 20;
  let q = initial.get("q") || "";
  let statusFilter = initial.get("status") || "";
  let paymentFilter = initial.get("payment") || "";
  let storeFilter = initial.get("store") || "";
  let searchTimer = null;
  let seq = 0;
  captureCleanup(() => { clearTimeout(searchTimer); seq++; });

  const loadStores = async () => {
    try {
      const data = await api("/admin/stores?page=1&limit=100");
      stores = data.stores || [];
    } catch {
      stores = [];
    }
  };

  const buildQuery = () => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(limit));
    if (q.trim()) params.set("q", q.trim());
    if (statusFilter) params.set("status", statusFilter);
    if (paymentFilter) params.set("payment_status", paymentFilter);
    if (storeFilter) params.set("store_id", storeFilter);
    return params.toString();
  };

  const openDetail = async (orderId) => {
    let detail;
    try {
      detail = await api(`/admin/orders/${orderId}`);
    } catch (err) {
      toast(err.message || t("Terjadi kesalahan"), "error");
      return;
    }
    const order = detail.order;
    const store = detail.store || {};
    const owner = store.owner || {};
    const hasPhysical = orderHasPhysicalItems(order);
    const latestShip = hasPhysical ? ((order.shipments || [])[order.shipments?.length - 1] || null) : null;
    const detailItemExtra = (it) => {
      const parts = [];
      if (it.is_preorder) {
        const ready = it.preorder_ready_at ? formatDate(it.preorder_ready_at) : "-";
        parts.push(`<div class="small muted" style="margin-top:.25rem">${esc(t("Perkiraan selesai"))}: ${esc(ready)}${it.preorder_note ? ` • ${esc(t("Catatan pre-order"))}: ${esc(it.preorder_note)}` : ""}</div>`);
      }
      if (it.is_physical === false && it.non_physical_info) {
        parts.push(`<div class="ez-order-np"><div class="label tiny">${esc(t("Informasi Pembeli"))}</div>${nonPhysicalInfoHtml(it.non_physical_info)}</div>`);
      }
      return parts.join("");
    };
    const detailItemFlags = (it) => {
      const bits = [];
      if (it.is_preorder) bits.push(`<span class="badge badge-warning">${esc(t("Pre-order"))}${it.preorder_days ? ` • ${Number(it.preorder_days)} ${esc(t("hari"))}` : ""}</span>`);
      if (it.is_physical === false) bits.push(`<span class="badge badge-info">${esc(t("Non-fisik"))}</span>`);
      return bits.length ? `<span class="ez-order-item-badges">${bits.join(" ")}</span>` : "";
    };
    const shipmentsHtml = (order.shipments || []).length
      ? order.shipments.map((sh) => `<div class="card card-pad" style="padding:.75rem">
          <div class="flex justify-between items-center gap-1 flex-wrap"><div class="strong">${esc(sh.courier || "-")} ${sh.tracking_number ? `• ${esc(sh.tracking_number)}` : ""}</div>${shipBadge(sh.status)}</div>
          <div class="small muted" style="margin-top:.25rem">${sh.created_at ? esc(formatDate(sh.created_at, true)) : ""}${sh.shipped_at ? " • " + esc(t("Dikirim")) + ": " + esc(formatDate(sh.shipped_at, true)) : ""}${sh.delivered_at ? " • " + esc(t("Terkirim")) + ": " + esc(formatDate(sh.delivered_at, true)) : ""}</div>
          ${sh.notes ? `<div class="small" style="margin-top:.25rem">${esc(sh.notes)}</div>` : ""}
        </div>`).join("")
      : `<div class="small muted">${esc(t("Belum ada pengiriman"))}</div>`;

    const body = `<div class="stack" id="admin-order-detail">
      <div class="flex justify-between items-center flex-wrap gap-1">
        <div>
          <div class="small muted">${esc(t("Nomor pesanan"))}</div>
          <div class="strong" style="font-size:1.05rem">${esc(order.order_number)}</div>
          <div class="small muted">${esc(formatDate(order.created_at, true))} • ${esc(order.source === "storefront" ? t("Toko Online") : t("Manual"))}</div>
        </div>
        <div class="flex gap-1 flex-wrap">${statusBadge(order.status, order)} ${paymentBadge(order.payment_status)}</div>
      </div>
      <div class="flex gap-1 flex-wrap">
        <button type="button" class="btn btn-secondary btn-sm" id="admin-order-invoice-btn">${icon("file-text")} ${esc(t("Faktur / Invoice"))}</button>
        <button type="button" class="btn btn-secondary btn-sm" id="admin-order-receipt-btn">${icon("receipt")} ${esc(t("Bukti Pembayaran"))}</button>
        <a class="btn btn-secondary btn-sm" href="/lacak?q=${encodeURIComponent(order.order_number)}" target="_blank" rel="noopener">${icon("external-link")} ${esc(t("Halaman Lacak Publik"))}</a>
      </div>
      ${store.is_online !== false ? `<div class="track-qr-card">
        <div id="admin-order-qr" class="track-qr-box" style="width:132px;height:132px" role="img" aria-label="${esc(t("QR Lacak Pesanan"))}"></div>
        <div class="stack" style="gap:.35rem">
          <div class="strong">${esc(t("QR Lacak Pesanan untuk Pembeli"))}</div>
          <div class="small muted">${esc(t("Tunjukkan atau cetak QR ini agar pembeli dapat memindai dan melacak pesanan di smartphone."))}</div>
          <div class="flex gap-1 flex-wrap">
            <button type="button" class="btn btn-secondary btn-sm" id="admin-order-share">${icon("share-2")} ${esc(t("Bagikan Tautan Lacak"))}</button>
            <button type="button" class="btn btn-secondary btn-sm" id="admin-order-qr-download" disabled>${icon("download")} ${esc(t("Unduh QR"))}</button>
          </div>
        </div>
      </div>` : `<div class="alert">${esc(t("Toko sedang offline (private). Halaman lacak publik tidak aktif hingga toko online."))}</div>`}
      <div class="divider"></div>
      <div class="grid grid-2" style="gap:1rem;align-items:start">
        <div class="card card-pad" style="padding:.85rem">
          <div class="label mb-1">${esc(t("Toko & Pemilik"))}</div>
          <div class="strong">${esc(store.name || "-")} ${store.is_active === false ? `<span class="badge badge-danger">${esc(t("Nonaktif"))}</span>` : ""}</div>
          <div class="small muted">${store.slug ? `<a class="link" href="/toko/${encodeURIComponent(store.slug)}" target="_blank" rel="noopener">/toko/${esc(store.slug)}</a>` : "-"}</div>
          ${store.address ? `<div class="small" style="margin-top:.35rem">${esc([store.address, store.city, store.province, store.postal_code].filter(Boolean).join(", "))}</div>` : ""}
          <div class="divider" style="margin:.6rem 0"></div>
          <div class="label mb-1">${esc(t("Kontak Pemilik (Penanggung Jawab)"))}</div>
          <div class="strong">${esc(owner.full_name || "-")}</div>
          ${owner.email ? `<div class="small"><a class="link" href="mailto:${esc(owner.email)}">${esc(owner.email)}</a></div>` : ""}
          ${owner.phone ? `<div class="small"><a class="link" href="https://wa.me/${esc(waNumber(owner.phone))}" target="_blank" rel="noopener">${esc(owner.phone)} (${esc(t("WhatsApp"))})</a></div>` : ""}
          <div class="flex gap-1 flex-wrap" style="margin-top:.5rem">
            ${waNumber(owner.phone) ? `<a class="btn btn-primary btn-sm" href="https://wa.me/${esc(waNumber(owner.phone))}" target="_blank" rel="noopener">${icon("message-circle")} ${esc(t("Hubungi Pemilik"))}</a>` : ""}
            ${owner.email ? `<a class="btn btn-secondary btn-sm" href="mailto:${esc(owner.email)}">${icon("mail")} ${esc(t("Email Pemilik"))}</a>` : ""}
          </div>
        </div>
        <div class="card card-pad" style="padding:.85rem">
          <div class="label mb-1">${esc(t("Pelanggan"))}</div>
          <div class="strong">${esc(order.customer?.name || order.shipping_name || "-")}</div>
          ${(order.customer?.phone || order.shipping_phone) ? `<div class="small"><a class="link" href="https://wa.me/${esc(waNumber(order.customer?.phone || order.shipping_phone))}" target="_blank" rel="noopener">${esc(order.customer?.phone || order.shipping_phone)} (${esc(t("WhatsApp"))})</a></div>` : ""}
          ${order.customer?.email ? `<div class="small"><a class="link" href="mailto:${esc(order.customer.email)}">${esc(order.customer.email)}</a></div>` : ""}
          <div class="divider" style="margin:.6rem 0"></div>
          ${hasPhysical ? `<div class="label mb-1">${esc(t("Alamat pengiriman"))}</div>
          <div class="small">${esc([order.shipping_address || order.customer?.address, order.shipping_city || order.customer?.city, order.shipping_postal_code || order.customer?.postal_code].filter(Boolean).join(", ") || "-")}</div>` : `<div class="label mb-1">${esc(t("Pengiriman"))}</div>
          <div class="small muted">${esc(t("Pesanan non-fisik tidak memerlukan pengiriman."))}</div>`}
        </div>
      </div>
      <div><div class="label mb-1">${esc(t("Item"))}</div>
        ${order.items.map((it) => `<div class="ez-order-item">
          <div class="summary-row" style="margin:0;border:0;padding:0"><span>${esc(it.product_name)}${it.variant_name ? ` (${esc(it.variant_name)})` : ""} × ${it.quantity}${detailItemFlags(it)}</span><span>${rupiah(it.subtotal)}</span></div>
          ${detailItemExtra(it)}
        </div>`).join("")}
        ${order.shipping_cost ? `<div class="summary-row"><span>${esc(t("Ongkos Kirim"))}</span><span>${rupiah(order.shipping_cost)}</span></div>` : ""}
        ${order.discount ? `<div class="summary-row"><span>${esc(t("Diskon"))}</span><span>− ${rupiah(order.discount)}</span></div>` : ""}
        <div class="summary-row total"><span>${esc(t("Total"))}</span><span>${rupiah(order.total)}</span></div>
      </div>
      ${order.notes ? `<div class="alert">${esc(t("Catatan"))}: ${esc(order.notes)}</div>` : ""}
      ${hasPhysical ? `<div class="divider"></div>
      <div>
        <div class="flex justify-between items-center flex-wrap gap-1"><div class="label">${esc(t("Pengiriman"))}</div>${latestShip ? shipBadge(latestShip.status) : `<span class="badge badge-neutral">${esc(t("Belum ada pengiriman"))}</span>`}</div>
        <div class="stack" style="gap:.5rem;margin-top:.5rem">${shipmentsHtml}</div>
      </div>` : ""}
      <p class="small muted" style="margin:0">${esc(t("Status pesanan dan pengiriman dikelola oleh pemilik toko. Admin hanya memantau dan membantu penelusuran."))}</p>
    </div>`;
    showModal({
      title: `${t("Detail Pesanan")} ${order.order_number}`,
      size: "modal-lg",
      body,
      onMount(modal, close) {
        renderIcons(modal);
        modal.querySelector("#admin-order-invoice-btn")?.addEventListener("click", () => {
          close();
          openOrderDocumentModal({ order, store, docType: "invoice" });
        });
        modal.querySelector("#admin-order-receipt-btn")?.addEventListener("click", () => {
          close();
          openOrderDocumentModal({ order, store, docType: "receipt" });
        });
        const trackUrl = `${location.origin}/lacak?q=${encodeURIComponent(order.order_number)}`;
        if (store.is_online !== false && modal.querySelector("#admin-order-qr")) {
          renderQrCode(modal.querySelector("#admin-order-qr"), trackUrl, {
            size: 132,
            filename: `qr-lacak-${order.order_number}`,
          }).then((result) => {
            const dl = modal.querySelector("#admin-order-qr-download");
            if (!result || !dl || !dl.isConnected) return;
            dl.disabled = false;
            dl.addEventListener("click", () => {
              try { result.qr.download({ name: result.filename, extension: "png" }); }
              catch { toast(t("Gagal mengunduh QR"), "error"); }
            });
          });
          modal.querySelector("#admin-order-share")?.addEventListener("click", () => openShareModal({
            title: t("Bagikan Pelacakan"),
            url: trackUrl,
            description: t("Pindai kode QR atau bagikan tautan untuk melacak pesanan ini."),
            filename: `qr-lacak-${order.order_number}`,
            text: t("Lacak pesanan {number} di EazZy Apps:", { number: order.order_number }),
          }));
        }
      },
    });
  };

  const renderResults = () => {
    const box = container.querySelector("#admin-orders-results");
    if (!box) return;
    const rows = orders.map((o) => {
      const latestShip = (o.shipments || [])[o.shipments?.length - 1] || null;
      return `<tr>
        <td><input class="checkbox" type="checkbox" data-bulk-id="${esc(o.id)}" aria-label="${esc(t("Pilih"))}"></td>
        <td><div class="strong">${esc(o.order_number)}</div><div class="small muted">${esc(formatDate(o.created_at, true))}</div><div class="small muted">${esc(o.source === "storefront" ? t("Toko Online") : t("Manual"))}</div></td>
        <td>${o.store ? `<div class="strong">${esc(o.store.name)}</div><div class="small muted">${o.owner ? esc(o.owner.full_name || "") : ""}</div>` : "-"}</td>
        <td><div>${esc(o.customer?.name || o.shipping_name || "-")}</div><div class="small muted">${esc(o.customer?.phone || o.shipping_phone || "")}</div></td>
        <td class="text-right strong">${rupiah(o.total)}</td>
        <td><div class="flex gap-1 flex-wrap">${statusBadge(o.status, o)} ${paymentBadge(o.payment_status)}</div></td>
        <td>${o.has_physical_items === false ? `<span class="badge badge-info">${esc(t("Non-fisik"))}</span>` : latestShip ? `<div class="small strong">${esc(latestShip.courier || "-")}</div><div class="small muted">${esc(latestShip.tracking_number || "-")}</div><div style="margin-top:.2rem">${shipBadge(latestShip.status)}</div>` : `<span class="badge badge-neutral">${esc(t("Belum ada"))}</span>`}</td>
        <td><div class="table-actions"><button class="btn btn-secondary btn-sm" data-detail="${esc(o.id)}">${icon("eye")} ${esc(t("Detail"))}</button></div></td>
      </tr>`;
    }).join("");
    const table = orders.length ? `<table>
      <thead><tr><th style="width:36px"><input class="checkbox" type="checkbox" data-bulk-all aria-label="${esc(t("Pilih semua"))}"></th><th>${esc(t("Pesanan"))}</th><th>${esc(t("Toko"))}</th><th>${esc(t("Pelanggan"))}</th><th class="text-right">${esc(t("Total"))}</th><th>${esc(t("Status"))}</th><th>${esc(t("Pengiriman"))}</th><th class="text-right">${esc(t("Aksi"))}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>` : emptyState(t("Pesanan tidak ditemukan"), t("Coba ubah kata kunci pencarian atau filter."), "clipboard-list");
    box.innerHTML = `${orders.length ? bulkBarHtml() : ""}<div class="table-wrap">${orders.length ? `<div id="admin-orders-tabulator"></div>` : table}</div>
      <div id="admin-orders-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("pesanan") }) : ""}</div>`;
    renderIcons(box);
    bindPager(box.querySelector("#admin-orders-pager"), meta, {
      onPage: (p) => { page = p; load(); },
      onSize: (n) => { limit = n; page = 1; load(); },
    });
    bindBulkSelection(box, {
      confirmTitle: "Hapus Pesanan?",
      confirmMessage: (n) => t("{n} pesanan akan dihapus permanen dari seluruh toko. Stok produk untuk pesanan yang belum dibatalkan dikembalikan dan bukti pembayaran ikut dihapus.", { n }),
      confirmText: "Hapus",
      onDelete: async (ids) => {
        const res = await api("/admin/orders/bulk-delete", { method: "POST", body: { ids } });
        toast(t(res.message || "Pesanan dihapus"), "success");
        await load();
      },
    });
    if (!box._ezAdminOrderActions) {
      box._ezAdminOrderActions = true;
      box.addEventListener("click", (e) => {
        const btn = e.target.closest?.("[data-detail]");
        if (btn && box.contains(btn)) openDetail(btn.dataset.detail);
      });
    }
    if (orders.length) enhanceHtmlTable(box.querySelector("#admin-orders-tabulator"), table, {
      onRender: () => box._ezBulkSync?.(),
    });
  };

  const load = async () => {
    const my = ++seq;
    const box = container.querySelector("#admin-orders-results");
    if (box) box.innerHTML = `<div class="page-loader" style="padding:2rem"><div class="spinner"></div></div>`;
    try {
      const data = await api(`/admin/orders?${buildQuery()}`);
      if (my !== seq) return;
      orders = data.orders || [];
      meta = data.meta || { ...meta, page, limit };
      page = Number(meta.page || page);
      if (!orders.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return load(); }
      renderResults();
    } catch (err) {
      if (my !== seq) return;
      if (box) box.innerHTML = `<div class="card-body">${emptyState(t("Gagal memuat pesanan"), err.message || t("Terjadi kesalahan"), "alert-triangle")}</div>`;
      renderIcons(box || container);
      toast(err.message || t("Terjadi kesalahan"), "error");
    }
  };

  const statusOptions = ["", "pending", "confirmed", "processing", "shipped", "completed", "cancelled"];
  container.innerHTML = `${pageHeader(t("Pelacakan Pesanan"), t("Cari dan lacak pesanan seluruh toko berdasarkan nomor pesanan, resi, pelanggan, atau toko."), `<a class="btn btn-secondary" href="/app/admin">${icon("layout-dashboard")} ${esc(t("Ringkasan Sistem"))}</a>`, { icon: "clipboard-list", badge: "EazZy Apps • " + t("Pesanan"), chips: [["search", t("Lacak lintas toko")], ["truck", t("Cek resi & pengiriman")]] })}
    <div class="card" style="margin-bottom:1rem">
      <div class="card-body">
        <form id="admin-orders-filter" class="catalog-toolbar" style="margin-bottom:0" novalidate>
          <input id="admin-order-q" class="input" type="search" style="flex:1;min-width:240px" placeholder="${esc(t("Cari no. pesanan, resi, pelanggan, telepon, toko"))}" value="${esc(q)}" aria-label="${esc(t("Cari no. pesanan, resi, pelanggan, telepon, toko"))}">
          <select id="admin-order-status" class="select" style="width:auto" aria-label="${esc(t("Status"))}">
            ${statusOptions.map((s) => `<option value="${s}" ${statusFilter === s ? "selected" : ""}>${s ? esc(statusLabel(s)) : esc(t("Semua Status"))}</option>`).join("")}
          </select>
          <select id="admin-order-payment" class="select" style="width:auto" aria-label="${esc(t("Pembayaran"))}">
            <option value="" ${paymentFilter === "" ? "selected" : ""}>${esc(t("Semua Pembayaran"))}</option>
            ${["unpaid", "paid", "refunded"].map((p) => `<option value="${p}" ${paymentFilter === p ? "selected" : ""}>${esc(paymentLabel(p))}</option>`).join("")}
          </select>
          <select id="admin-order-store" class="select" style="width:auto;min-width:170px" aria-label="${esc(t("Toko"))}">
            <option value="">${esc(t("Semua Toko"))}</option>
          </select>
          <button type="button" class="btn btn-secondary" id="admin-order-reset">${icon("rotate-ccw")} ${esc(t("Reset"))}</button>
        </form>
      </div>
    </div>
    <div id="admin-orders-results" class="card" style="overflow:hidden"></div>`;
  renderIcons(container);

  const storeSelect = container.querySelector("#admin-order-store");
  const form = container.querySelector("#admin-orders-filter");
  const qInput = container.querySelector("#admin-order-q");
  const adminOrderStatus = container.querySelector("#admin-order-status");
  const adminOrderPayment = container.querySelector("#admin-order-payment");
  if (adminOrderStatus) enhanceTomSelect(adminOrderStatus, { controlInput: null, placeholder: t("Semua Status") });
  if (adminOrderPayment) enhanceTomSelect(adminOrderPayment, { controlInput: null, placeholder: t("Semua Pembayaran") });
  await loadStores();
  storeSelect.innerHTML = `<option value="">${esc(t("Semua Toko"))}</option>` + stores.map((st) => `<option value="${esc(st.id)}" ${storeFilter === st.id ? "selected" : ""}>${esc(st.name)}</option>`).join("");
  enhanceTomSelect(storeSelect, { placeholder: t("Semua Toko"), searchField: ["text"] });
  form.addEventListener("submit", (e) => { e.preventDefault(); clearTimeout(searchTimer); page = 1; load(); });
  qInput.addEventListener("input", () => {
    q = qInput.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { page = 1; load(); }, 350);
  });
  container.querySelector("#admin-order-status").addEventListener("change", (e) => { statusFilter = e.target.value; page = 1; load(); });
  container.querySelector("#admin-order-payment").addEventListener("change", (e) => { paymentFilter = e.target.value; page = 1; load(); });
  storeSelect.addEventListener("change", (e) => { storeFilter = e.target.value; page = 1; load(); });
  container.querySelector("#admin-order-reset").addEventListener("click", () => {
    q = ""; statusFilter = ""; paymentFilter = ""; storeFilter = ""; page = 1;
    qInput.value = "";
    setSelectValue(adminOrderStatus, "");
    setSelectValue(adminOrderPayment, "");
    setSelectValue(storeSelect, "");
    load();
  });
  await load();
}

async function renderAdminStores(container) {
  let stores = [];
  let search = "";
  let page = 1;
  let limit = 20;
  let meta = { page: 1, limit: 20, total: 0, pages: 1 };
  let seq = 0;
  let searchTimer = null;
  captureCleanup(() => { clearTimeout(searchTimer); seq++; });

  const renderList = () => {
    const table = stores.length ? `<table>
      <thead><tr><th style="width:36px"><input class="checkbox" type="checkbox" data-bulk-all aria-label="${esc(t("Pilih semua"))}"></th><th>${esc(t("Toko"))}</th><th>${esc(t("Pemilik Toko"))}</th><th>${esc(t("Kontak Pemilik"))}</th><th>${esc(t("Statistik"))}</th><th>${esc(t("Status"))}</th><th>${esc(t("Tanggal dibuat"))}</th><th class="text-right">${esc(t("Aksi"))}</th></tr></thead>
      <tbody>${stores.map((st) => `<tr>
        <td><input class="checkbox" type="checkbox" data-bulk-id="${esc(st.id)}" aria-label="${esc(t("Pilih"))}"></td>
        <td><div class="strong">${esc(st.name)}</div><div class="small muted">/toko/${esc(st.slug)}${st.city ? " • " + esc(st.city) : ""}</div>${[st.category, st.subcategory].filter(Boolean).length ? `<div class="flex gap-1 flex-wrap mt-1">${st.category ? `<span class="badge badge-primary">${esc(t(st.category))}</span>` : ""}${st.subcategory ? `<span class="badge badge-neutral">${esc(t(st.subcategory))}</span>` : ""}</div>` : ""}</td>
        <td><div>${esc(st.owner?.full_name || "-")}</div><div class="small muted">${esc(st.owner?.email || "")}</div></td>
        <td>${contactLinks(st.owner?.phone, st.owner?.email, { showText: true })}</td>
        <td><div class="flex gap-1 flex-wrap"><span class="badge badge-neutral">${st.stats.products} ${esc(t("produk"))}</span><span class="badge badge-neutral">${st.stats.orders} ${esc(t("pesanan"))}</span><span class="badge badge-neutral">${st.stats.employees} ${esc(t("pegawai"))}</span></div></td>
        <td><div class="flex gap-1 flex-wrap">${st.is_active ? `<span class="badge badge-success">${esc(t("Aktif"))}</span>` : `<span class="badge badge-danger">${esc(t("Nonaktif"))}</span>`}${st.is_online !== false ? `<span class="badge badge-primary">${esc(t("Online"))}</span>` : `<span class="badge badge-neutral">${esc(t("Offline"))}</span>`}</div></td>
        <td class="small muted">${formatDate(st.created_at)}</td>
        <td><div class="table-actions" style="flex-wrap:wrap">
          <a class="btn btn-secondary btn-sm" href="/app/admin/pesanan?store=${encodeURIComponent(st.id)}" title="${esc(t("Lihat Pesanan Toko"))}">${icon("clipboard-list")} ${esc(t("Pesanan"))}</a>
          ${st.is_online !== false ? `<a class="btn btn-secondary btn-sm" href="/toko/${encodeURIComponent(st.slug)}" target="_blank" rel="noopener">${icon("external-link")}</a>` : ""}
          <button class="btn ${st.is_active ? "btn-danger" : "btn-primary"} btn-sm" data-toggle="${esc(st.id)}">${esc(st.is_active ? t("Nonaktifkan") : t("Aktifkan"))}</button>
        </div></td>
      </tr>`).join("")}</tbody>
    </table>` : emptyState(search.trim() ? t("Toko tidak ditemukan") : t("Belum ada toko"), search.trim() ? t("Coba ubah kata kunci pencarian.") : "", "store");
    const wrap = container.querySelector("#admin-stores-wrap");
    if (wrap) {
      wrap.innerHTML = `${stores.length ? bulkBarHtml() : ""}<div class="table-wrap">${stores.length ? `<div id="admin-stores-tabulator"></div>` : table}</div>
        <div id="admin-stores-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("toko") }) : ""}</div>`;
    }
    renderIcons(container);
    bindPager(container.querySelector("#admin-stores-pager"), meta, {
      onPage: (p) => { page = p; load(); },
      onSize: (n) => { limit = n; page = 1; load(); },
    });
    if (wrap) {
      bindBulkSelection(wrap, {
        confirmTitle: "Hapus Toko?",
        confirmMessage: (n) => t("{n} toko akan dihapus permanen beserta seluruh data terkait (produk, pesanan, pelanggan, pegawai, dan akun pemilik). Tindakan ini tidak dapat dibatalkan.", { n }),
        confirmText: "Hapus Permanen",
        onDelete: async (ids) => {
          const res = await api("/admin/stores/bulk-delete", { method: "POST", body: { ids } });
          toast(t(res.message || "Toko dihapus"), "success");
          await load();
        },
      });
    }
    if (wrap && !wrap._ezAdminStoreActions) {
      wrap._ezAdminStoreActions = true;
      wrap.addEventListener("click", async (e) => {
        const btn = e.target.closest?.("[data-toggle]");
        if (!btn || !wrap.contains(btn)) return;
        const st = stores.find((x) => x.id === btn.dataset.toggle);
        if (!st) return;
        const ok = await confirmDialog({
          title: st.is_active ? t("Nonaktifkan Toko?") : t("Aktifkan Toko?"),
          message: st.is_active ? t("Halaman toko publik tidak akan dapat diakses saat nonaktif.") : t("Halaman toko publik akan kembali dapat diakses."),
          confirmText: st.is_active ? t("Nonaktifkan") : t("Aktifkan"),
          danger: st.is_active,
        });
        if (!ok) return;
        try {
          await api(`/admin/stores/${st.id}`, { method: "PATCH", body: { is_active: !st.is_active } });
          toast(t("Perubahan tersimpan"), "success");
          await load();
        } catch (err) { toast(err.message, "error"); }
      });
    }
    if (wrap && stores.length) enhanceHtmlTable(wrap.querySelector("#admin-stores-tabulator"), table, {
      onRender: () => wrap._ezBulkSync?.(),
    });
  };

  const load = async () => {
    const my = ++seq;
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search.trim()) params.set("q", search.trim());
    try {
      const data = await api(`/admin/stores?${params.toString()}`);
      if (my !== seq) return;
      stores = data.stores || [];
      meta = data.meta || { page, limit, total: stores.length, pages: 1 };
      page = Number(meta.page || page);
      if (!stores.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return load(); }
      renderList();
    } catch (err) {
      if (my !== seq) return;
      toast(err.message || t("Gagal memuat toko"), "error");
    }
  };

  const draw = () => {
    container.innerHTML = `${pageHeader(t("Semua Toko"), t("Pantau dan atur status aktif seluruh toko pengguna."), `<button class="btn btn-primary" id="admin-add-owner-btn">${icon("plus")} ${esc(t("Tambah Owner"))}</button>`, { icon: "store", badge: "EazZy Apps • " + t("Toko") })}
      <div class="card">
        <div class="card-head">
          <h3>${esc(t("Daftar Toko"))}</h3>
          <input id="admin-store-search" class="input" style="width:auto;min-width:230px" type="search" placeholder="${esc(t("Cari toko, pemilik, atau kota"))}" value="${esc(search)}" aria-label="${esc(t("Cari toko, pemilik, atau kota"))}">
        </div>
        <div id="admin-stores-wrap"></div>
      </div>`;
    renderIcons(container);
    renderList();
    container.querySelector("#admin-add-owner-btn")?.addEventListener("click", () => navigate("/app/admin/pengguna?new=1"));
    container.querySelector("#admin-store-search")?.addEventListener("input", (e) => {
      search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { page = 1; load(); }, 300);
    });
    const adminStoreSearchInput = container.querySelector("#admin-store-search");
    if (adminStoreSearchInput) {
      attachSearchSuggest(adminStoreSearchInput, {
        fetcher: async (q, signal) => {
          const res = await api(`/admin/stores?q=${encodeURIComponent(q)}&limit=5`, { signal });
          return (res.stores || []).map((st) => ({
            label: st.name,
            sublabel: [st.owner?.full_name, st.city, st.slug ? `/toko/${st.slug}` : ""].filter(Boolean).join(" • "),
            value: st.name,
          }));
        },
      });
    }
  };
  draw();
  await load();
}

async function renderAdminUsers(container) {
  let users = [];
  let adminStats = { total_users: 0, owners: 0, staff: 0, inactive: 0 };
  let search = "";
  let roleFilter = "all";
  let statusFilter = "all";
  let page = 1;
  let limit = 20;
  let meta = { page: 1, limit: 20, total: 0, pages: 1 };
  let seq = 0;
  let searchTimer = null;
  const selfId = state.user?.id;
  const isMaster = state.user?.role === "master";
  const businessCategories = await loadBusinessCategories();
  const categories = businessCategories.map((c) => c.name);
  const findBusinessCategory = (name) => businessCategories.find((c) => c.name === name);
  const subcategoryOptionsHtml = (categoryName, selected = "") => {
    const subs = findBusinessCategory(categoryName)?.subcategories || [];
    const placeholder = subs.length ? t("Pilih subkategori") : t("Pilih kategori usaha terlebih dahulu");
    return `<option value="">${esc(placeholder)}</option>`
      + subs.map((s) => `<option value="${esc(s)}" ${selected === s ? "selected" : ""}>${esc(t(s))}</option>`).join("");
  };
  const wireCategorySubcategory = (catSel, subSel) => {
    if (!catSel || !subSel) return;
    const sync = (value, selected = "") => {
      const subs = findBusinessCategory(value)?.subcategories || [];
      const placeholder = subs.length ? t("Pilih subkategori") : t("Pilih kategori usaha terlebih dahulu");
      setTomSelectOptions(
        subSel,
        [
          { value: "", label: placeholder },
          ...subs.map((s) => ({ value: s, label: t(s) })),
        ],
        { value: selected || "", disabled: !subs.length },
      );
    };
    catSel.addEventListener("change", () => {
      if (catSel._tomSelect) return;
      sync(catSel.value);
    });
    enhanceTomSelect(catSel, {
      placeholder: t("Pilih kategori usaha"),
      searchField: ["text"],
      onChange: (value) => sync(value),
    });
    enhanceTomSelect(subSel, {
      placeholder: t("Pilih subkategori"),
      searchField: ["text"],
    });
    sync(catSel.value);
  };
  captureCleanup(() => { clearTimeout(searchTimer); seq++; });

  const buildQuery = () => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search.trim()) params.set("q", search.trim());
    if (roleFilter && roleFilter !== "all") params.set("role", roleFilter);
    if (statusFilter === "active" || statusFilter === "inactive") params.set("status", statusFilter);
    return params.toString();
  };

  const load = async () => {
    const my = ++seq;
    try {
      const data = await api(`/admin/users?${buildQuery()}`);
      if (my !== seq) return;
      users = data.users || [];
      if (data.stats) adminStats = data.stats;
      meta = data.meta || { page, limit, total: users.length, pages: 1 };
      page = Number(meta.page || page);
      if (!users.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return load(); }
      renderList();
    } catch (err) {
      if (my !== seq) return;
      toast(err.message || t("Gagal memuat pengguna"), "error");
    }
  };

  const roleBadge = (role) => {
    if (role === "master") return `<span class="badge badge-danger">${esc(t("Master"))}</span>`;
    if (role === "owner") return `<span class="badge badge-primary">${esc(t("Pemilik Toko"))}</span>`;
    if (role === "admin") return `<span class="badge badge-warning">${esc(t("Administrator"))}</span>`;
    return `<span class="badge badge-neutral">${esc(t("Pegawai"))}</span>`;
  };
  const permBadges = (u) => {
    if (u.role === "master") return `<span class="badge badge-danger">${esc(t("Semua akses"))}</span>`;
    if (u.role === "owner") return `<span class="badge badge-success">${esc(t("Akses Penuh"))}</span>`;
    if (u.role === "admin") return `<span class="badge badge-warning">${esc(t("Semua akses"))}</span>`;
    const perms = u.permissions || {};
    const list = [];
    if (perms.products) list.push(`<span class="badge badge-primary">${esc(t("Produk"))}</span>`);
    if (perms.orders) list.push(`<span class="badge badge-primary">${esc(t("Pesanan"))}</span>`);
    if (perms.inventory) list.push(`<span class="badge badge-primary">${esc(t("Stok"))}</span>`);
    if (perms.chat) list.push(`<span class="badge badge-primary">${esc(t("Chat"))}</span>`);
    return list.length ? `<div class="flex gap-1 flex-wrap">${list.join("")}</div>` : `<span class="badge badge-neutral">${esc(t("Tanpa izin"))}</span>`;
  };

  const openCreate = () => {
    showModal({
      title: t("Tambah Owner"),
      size: "modal-lg",
      body: `<form id="owner-form" class="stack" novalidate>
        <div id="owner-error" class="form-error hidden"></div>
        <div class="form-grid">
          <div class="field"><label class="label" for="owner-full-name">${esc(t("Nama lengkap"))} *</label><input id="owner-full-name" class="input" name="full_name" required minlength="2" maxlength="160" autocomplete="name"></div>
          <div class="field"><label class="label" for="owner-phone">${esc(t("Telepon"))}</label><input id="owner-phone" class="input" name="phone" maxlength="40" autocomplete="tel"></div>
          <div class="field"><label class="label" for="owner-email">${esc(t("Email"))} *</label><input id="owner-email" class="input" type="email" name="email" required maxlength="255" autocomplete="email" placeholder="nama@email.com"></div>
          <div class="field"><label class="label" for="owner-password">${esc(t("Kata sandi"))} *</label><input id="owner-password" class="input" type="password" name="password" minlength="8" maxlength="128" required autocomplete="new-password" placeholder="${esc(t("Minimal 8 karakter"))}"></div>
          <div class="field"><label class="label" for="owner-store-name">${esc(t("Nama toko"))} *</label><input id="owner-store-name" class="input" name="store_name" required minlength="2" maxlength="160"></div>
          <div class="field"><label class="label" for="owner-store-cat">${esc(t("Kategori usaha"))}</label><select id="owner-store-cat" class="select" name="store_category"><option value="">${esc(t("Pilih kategori usaha"))}</option>${categories.map((c) => `<option value="${esc(c)}">${esc(t(c))}</option>`).join("")}</select></div>
          <div class="field"><label class="label" for="owner-store-subcat">${esc(t("Subkategori usaha"))}</label><select id="owner-store-subcat" class="select" name="store_subcategory" disabled>${subcategoryOptionsHtml("")}</select><span class="help">${esc(t("Opsional, sesuai kategori usaha yang dipilih."))}</span></div>
        </div>
      </form>`,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="save-owner-btn">${icon("save")} ${esc(t("Simpan"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        wireCategorySubcategory(modal.querySelector("#owner-store-cat"), modal.querySelector("#owner-store-subcat"));
        modal.querySelector("#save-owner-btn").addEventListener("click", async () => {
          const form = modal.querySelector("#owner-form");
          const errBox = modal.querySelector("#owner-error");
          if (!validateForm(form)) return;
          const fd = new FormData(form);
          const body = {
            full_name: String(fd.get("full_name") || "").trim(),
            phone: String(fd.get("phone") || "").trim() || null,
            email: String(fd.get("email") || "").trim(),
            password: String(fd.get("password") || ""),
            store_name: String(fd.get("store_name") || "").trim(),
            store_category: String(fd.get("store_category") || "").trim() || null,
            store_subcategory: String(fd.get("store_subcategory") || "").trim() || null,
          };
          const btn = modal.querySelector("#save-owner-btn");
          setButtonLoading(btn, true);
          try {
            await api("/admin/owners", { method: "POST", body });
            toast(t("Owner berhasil dibuat"), "success");
            close();
            await load();
          } catch (err) {
            const msg = err.message || t("Terjadi kesalahan");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); setButtonLoading(btn, false);
          }
        });
      },
    });
  };

  const openEdit = (u) => {
    const isSelf = u.id === selfId;
    const roleField = isSelf
      ? `<div class="field"><label class="label">${esc(t("Peran"))}</label><input class="input" value="${esc(roleLabel(u.role))}" disabled><span class="help">${esc(t("Peran akun sendiri tidak dapat diubah"))}</span></div>`
      : `<div class="field"><label class="label" for="admin-edit-role">${esc(t("Peran"))}</label><select id="admin-edit-role" class="select" name="role">
          ${isMaster ? `<option value="master" ${u.role === "master" ? "selected" : ""}>${esc(t("Master"))}</option>` : ""}
          <option value="admin" ${u.role === "admin" ? "selected" : ""}>${esc(t("Administrator"))}</option>
          <option value="owner" ${u.role === "owner" ? "selected" : ""}>${esc(t("Pemilik Toko"))}</option>
          <option value="staff" ${u.role === "staff" ? "selected" : ""}>${esc(t("Pegawai"))}</option>
        </select><span class="help">${esc(t("Ubah peran pengguna. Perubahan langsung diterapkan setelah disimpan."))}</span></div>`;
    const body = `<form id="admin-user-form" class="stack" novalidate>
      <div id="admin-user-error" class="form-error hidden"></div>
      <div class="form-grid">
        <div class="field"><label class="label" for="admin-user-name">${esc(t("Nama lengkap"))} *</label><input id="admin-user-name" class="input" name="full_name" required minlength="2" maxlength="160" value="${esc(u.full_name)}" autocomplete="name"></div>
        <div class="field"><label class="label" for="admin-user-phone">${esc(t("Telepon"))}</label><input id="admin-user-phone" class="input" name="phone" maxlength="40" value="${esc(u.phone || "")}" autocomplete="tel"></div>
        <div class="field"><label class="label" for="admin-user-email">${esc(t("Email"))} *</label><input id="admin-user-email" class="input" type="email" name="email" required maxlength="255" value="${esc(u.email)}" autocomplete="email"></div>
        ${roleField}
        <div class="field full"><label class="label">${esc(t("Toko"))}</label><input class="input" value="${esc(u.store?.name || "-")}" disabled></div>
      </div>
    </form>`;
    showModal({
      title: `${t("Edit Pengguna")} — ${u.full_name}`,
      body,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="admin-user-save">${icon("save")} ${esc(t("Simpan"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        const editRoleSelect = modal.querySelector("#admin-edit-role");
        if (editRoleSelect) enhanceTomSelect(editRoleSelect, { controlInput: null });
        modal.querySelector("#admin-user-save").addEventListener("click", async () => {
          const form = modal.querySelector("#admin-user-form");
          const errBox = modal.querySelector("#admin-user-error");
          if (!validateForm(form)) return;
          const fd = new FormData(form);
          const btn = modal.querySelector("#admin-user-save");
          const payload = {
            full_name: String(fd.get("full_name") || "").trim(),
            email: String(fd.get("email") || "").trim(),
            phone: String(fd.get("phone") || "").trim() || null,
          };
          if (!isSelf) payload.role = String(fd.get("role") || u.role);
          setButtonLoading(btn, true);
          try {
            const res = await api(`/admin/users/${u.id}`, { method: "PATCH", body: payload });
            toast(t(res.message || "Pengguna diperbarui"), "success");
            close();
            await load();
          } catch (err) {
            const msg = err.message || t("Terjadi kesalahan");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); setButtonLoading(btn, false);
          }
        });
      },
    });
  };

  const openReset = (u) => {
    const body = `<form id="admin-reset-form" class="stack" novalidate>
      <div id="admin-reset-error" class="form-error hidden"></div>
      <p class="small muted" style="margin:0">${esc(t("Atur ulang kata sandi untuk {name} ({email}).", { name: u.full_name, email: u.email }))}</p>
      <div class="field"><label class="label" for="admin-reset-new">${esc(t("Kata sandi baru"))} *</label><input id="admin-reset-new" class="input" type="password" name="new_password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="${esc(t("Minimal 8 karakter"))}"></div>
      <div class="field"><label class="label" for="admin-reset-confirm">${esc(t("Konfirmasi kata sandi"))} *</label><input id="admin-reset-confirm" class="input" type="password" name="confirm_password" required minlength="8" maxlength="128" data-match='[name="new_password"]' autocomplete="new-password"></div>
    </form>`;
    showModal({
      title: `${t("Reset Kata Sandi")} — ${u.full_name}`,
      body,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="admin-reset-save">${icon("key-round")} ${esc(t("Simpan Kata Sandi"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        modal.querySelector("#admin-reset-save").addEventListener("click", async () => {
          const form = modal.querySelector("#admin-reset-form");
          const errBox = modal.querySelector("#admin-reset-error");
          if (!validateForm(form)) return;
          const fd = new FormData(form);
          const btn = modal.querySelector("#admin-reset-save");
          setButtonLoading(btn, true);
          try {
            await api(`/admin/users/${u.id}/reset-password`, { method: "POST", body: { new_password: String(fd.get("new_password") || "") } });
            toast(t("Kata sandi berhasil direset"), "success");
            close();
          } catch (err) {
            const msg = err.message || t("Terjadi kesalahan");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); setButtonLoading(btn, false);
          }
        });
      },
    });
  };

  const copyText = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = value; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch {}
      ta.remove();
      return ok;
    }
  };

  const openStoreResult = (u, store) => {
    const url = `${location.origin}/toko/${encodeURIComponent(store.slug)}`;
    showModal({
      title: t("Toko Berhasil Dibuat"),
      body: `<div class="stack" id="gen-store-result">
        <div class="alert">${esc(t("Toko untuk {name} berhasil dibuat.", { name: u.full_name }))}</div>
        <div class="card card-pad stack" style="padding:.9rem;gap:.75rem">
          <div><div class="label">${esc(t("Nama toko"))}</div><div class="strong">${esc(store.name)}</div></div>
          <div><div class="label">${esc(t("ID Toko"))}</div>
            <div class="flex items-center gap-2 flex-wrap"><code style="font-size:.82rem;word-break:break-all">${esc(store.id)}</code>
            <button type="button" class="btn btn-secondary btn-sm" id="gen-copy-id">${icon("copy")} ${esc(t("Salin ID"))}</button></div>
          </div>
          <div><div class="label">${esc(t("Slug Toko"))}</div>
            <div class="flex items-center gap-2 flex-wrap"><code>${esc(store.slug)}</code>
            <button type="button" class="btn btn-secondary btn-sm" id="gen-copy-link">${icon("link")} ${esc(t("Salin Link"))}</button>
            <a class="btn btn-secondary btn-sm" href="${esc(url)}" target="_blank" rel="noopener">${icon("external-link")} ${esc(t("Buka Toko"))}</a></div>
          </div>
        </div>
        <p class="small muted" style="margin:0">${esc(t("Akun ini sekarang menjadi pemilik toko dan dapat mengelola toko melalui menu Toko."))}</p>
      </div>`,
      footer: `<button type="button" class="btn btn-primary" data-modal-close>${esc(t("Selesai"))}</button>`,
      onMount(modal) {
        renderIcons(modal);
        modal.querySelector("#gen-copy-id")?.addEventListener("click", async () => {
          const ok = await copyText(store.id);
          toast(t(ok ? "ID toko disalin" : "Gagal menyalin"), ok ? "success" : "error");
        });
        modal.querySelector("#gen-copy-link")?.addEventListener("click", async () => {
          const ok = await copyText(url);
          toast(t(ok ? "Link toko disalin" : "Gagal menyalin"), ok ? "success" : "error");
        });
      },
    });
  };

  const openGenerateStore = (u) => {
    showModal({
      title: `${t("Generate Store ID")} — ${u.full_name}`,
      size: "modal-lg",
      body: `<form id="gen-store-form" class="stack" novalidate>
        <div id="gen-store-error" class="form-error hidden"></div>
        <div class="alert">${esc(t(u.role === "staff" ? "Akun pegawai akan diubah menjadi pemilik toko setelah toko dibuat." : "Toko baru akan dibuat dan akun ini menjadi pemiliknya."))}</div>
        <div class="form-grid">
          <div class="field"><label class="label" for="gen-store-name">${esc(t("Nama toko"))} *</label><input id="gen-store-name" class="input" name="store_name" required minlength="2" maxlength="160" value="${esc("Toko " + u.full_name)}" autocomplete="off"></div>
          <div class="field"><label class="label" for="gen-store-cat">${esc(t("Kategori usaha"))}</label><select id="gen-store-cat" class="select" name="store_category"><option value="">${esc(t("Pilih kategori usaha"))}</option>${categories.map((c) => `<option value="${esc(c)}">${esc(t(c))}</option>`).join("")}</select></div>
          <div class="field"><label class="label" for="gen-store-subcat">${esc(t("Subkategori usaha"))}</label><select id="gen-store-subcat" class="select" name="store_subcategory" disabled>${subcategoryOptionsHtml("")}</select><span class="help">${esc(t("Opsional, sesuai kategori usaha yang dipilih."))}</span></div>
          <div class="field"><label class="label">${esc(t("Akun"))}</label><input class="input" value="${esc(u.email)}" disabled></div>
          <div class="field"><label class="label">${esc(t("ID Toko"))}</label><input class="input" value="${esc(t("Dibuat otomatis oleh sistem"))}" disabled><span class="help">${esc(t("ID dan slug toko akan digenerate otomatis."))}</span></div>
        </div>
      </form>`,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="gen-store-save">${icon("store")} ${esc(t("Generate Toko"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        wireCategorySubcategory(modal.querySelector("#gen-store-cat"), modal.querySelector("#gen-store-subcat"));
        modal.querySelector("#gen-store-save").addEventListener("click", async () => {
          const form = modal.querySelector("#gen-store-form");
          const errBox = modal.querySelector("#gen-store-error");
          if (!validateForm(form)) return;
          const fd = new FormData(form);
          const storeName = String(fd.get("store_name") || "").trim();
          if (storeName.length < 2) {
            const msg = t("Nama toko minimal 2 karakter");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
          }
          const btn = modal.querySelector("#gen-store-save");
          setButtonLoading(btn, true);
          try {
            const res = await api(`/admin/users/${u.id}/generate-store`, { method: "POST", body: {
              store_name: storeName,
              store_category: String(fd.get("store_category") || "").trim() || null,
              store_subcategory: String(fd.get("store_subcategory") || "").trim() || null,
            }});
            toast(t("Toko berhasil dibuat"), "success");
            close();
            await load();
            openStoreResult(u, res.store);
          } catch (err) {
            const msg = err.message || t("Terjadi kesalahan");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); setButtonLoading(btn, false);
          }
        });
      },
    });
  };

  const toggleActive = async (u) => {
    const ok = await confirmDialog({
      title: u.is_active ? t("Nonaktifkan Akun?") : t("Aktifkan Akun?"),
      message: u.is_active
        ? t("Pengguna tidak akan dapat masuk ke aplikasi. Toko dan datanya tetap tersimpan.")
        : t("Pengguna akan dapat kembali masuk ke aplikasi."),
      confirmText: u.is_active ? t("Nonaktifkan") : t("Aktifkan"),
      danger: u.is_active,
    });
    if (!ok) return;
    try {
      await api(`/admin/users/${u.id}`, { method: "PATCH", body: { is_active: !u.is_active } });
      toast(t(u.is_active ? "Pengguna dinonaktifkan" : "Pengguna diaktifkan"), "success");
      await load();
    } catch (err) {
      toast(err.message || t("Terjadi kesalahan"), "error");
    }
  };

  const deleteUser = async (u) => {
    const hasStore = Boolean(u.store);
    const message = hasStore
      ? t("Menghapus pemilik toko akan menghapus toko {store} beserta produk, pesanan, pelanggan, media, dan seluruh data terkait secara permanen. Tindakan ini tidak dapat dibatalkan.", { store: u.store.name })
      : t("Akun {name} akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.", { name: u.full_name });
    const ok = await confirmDialog({
      title: t("Hapus Pengguna?"),
      message,
      confirmText: t("Hapus Permanen"),
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await api(`/admin/users/${u.id}`, { method: "DELETE" });
      toast(t(res.message || "Pengguna berhasil dihapus"), "success");
      await load();
    } catch (err) {
      toast(t(err.message || "Terjadi kesalahan"), "error");
    }
  };

  const renderList = () => {
    const statsEl = container.querySelector("#admin-users-stats");
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="stat-card"><span class="small muted">${esc(t("Total Pengguna"))}</span><div class="flex items-center gap-2"><strong style="font-size:1.5rem">${adminStats.total_users ?? 0}</strong><span class="badge badge-neutral">${esc(t("akun"))}</span></div></div>
        <div class="stat-card"><span class="small muted">${esc(t("Pemilik Toko"))}</span><div class="flex items-center gap-2"><strong style="font-size:1.5rem">${adminStats.owners ?? 0}</strong><span class="badge badge-primary">${esc(t("pemilik"))}</span></div></div>
        <div class="stat-card"><span class="small muted">${esc(t("Pegawai"))}</span><div class="flex items-center gap-2"><strong style="font-size:1.5rem">${adminStats.staff ?? 0}</strong><span class="badge badge-neutral">${esc(t("pegawai"))}</span></div></div>
        <div class="stat-card"><span class="small muted">${esc(t("Akun Nonaktif"))}</span><div class="flex items-center gap-2"><strong style="font-size:1.5rem">${adminStats.inactive ?? 0}</strong><span class="badge badge-warning">${esc(t("nonaktif"))}</span></div></div>`;
    }
    const deletableUsers = (u) => u.id !== selfId && isMaster && u.role !== "master";
    const table = users.length ? `<table>
      <thead><tr>${isMaster ? `<th style="width:36px"><input class="checkbox" type="checkbox" data-bulk-all aria-label="${esc(t("Pilih semua"))}"></th>` : ""}<th>${esc(t("Pengguna"))}</th><th>${esc(t("Peran & Toko"))}</th><th>${esc(t("Izin"))}</th><th>${esc(t("Status"))}</th><th class="text-right">${esc(t("Aksi"))}</th></tr></thead>
      <tbody>${users.map((u) => {
        const isSelf = u.id === selfId;
        return `<tr>
        ${isMaster ? `<td>${deletableUsers(u) ? `<input class="checkbox" type="checkbox" data-bulk-id="${esc(u.id)}" aria-label="${esc(t("Pilih"))}">` : ""}</td>` : ""}
        <td><div class="flex items-center gap-2"><div>
          <div class="strong">${esc(u.full_name)}${u.role === "master" ? ` <span class="badge badge-warning">${esc(t("Master"))}</span>` : ""}${isSelf ? ` <span class="badge badge-neutral">${esc(t("Anda"))}</span>` : ""}</div>
          <div class="small"><a class="link" href="mailto:${esc(u.email)}">${esc(u.email)}</a></div>
          ${u.phone ? `<div class="small"><a class="link" href="https://wa.me/${esc(waNumber(u.phone))}" target="_blank" rel="noopener">${esc(u.phone)} (${esc(t("WhatsApp"))})</a></div>` : ""}
        </div></div></td>
        <td><div class="stack" style="gap:.25rem">${roleBadge(u.role)}${u.store ? `<a class="link small" href="/toko/${encodeURIComponent(u.store.slug)}" target="_blank" rel="noopener">${esc(u.store.name)}</a>${u.store.is_active ? "" : ` <span class="badge badge-danger">${esc(t("Toko Nonaktif"))}</span>`}<div class="small muted" style="font-family:monospace;font-size:.68rem" title="${esc(u.store.id)}">ID: ${esc(String(u.store.id).slice(0, 8))}…</div>` : `<span class="small muted">${esc(t("Belum punya toko"))}</span>`}</div></td>
        <td>${permBadges(u)}</td>
        <td>${u.is_active ? `<span class="badge badge-success">${esc(t("Aktif"))}</span>` : `<span class="badge badge-neutral">${esc(t("Nonaktif"))}</span>`}</td>
        <td><div class="table-actions" style="flex-wrap:wrap">
          <button class="btn btn-secondary btn-sm" data-edit-user="${esc(u.id)}">${icon("pencil")} ${esc(t("Edit"))}</button>
          <button class="btn btn-secondary btn-sm" data-reset-user="${esc(u.id)}" title="${esc(t("Reset Kata Sandi"))}">${icon("key-round")} ${esc(t("Reset Sandi"))}</button>
          ${isSelf ? `<button class="btn btn-secondary btn-sm" disabled title="${esc(t("Tidak dapat menonaktifkan akun sendiri"))}">${icon("shield-check")} ${esc(t("Akun Anda"))}</button>` : `<button class="btn btn-secondary btn-sm" data-toggle-user="${esc(u.id)}">${icon(u.is_active ? "user-x" : "user-check")} ${esc(t(u.is_active ? "Nonaktifkan" : "Aktifkan"))}</button>`}
          ${u.store ? `
            <button class="btn btn-secondary btn-sm" data-copy-store="${esc(u.store.id)}" title="${esc(t("Salin ID Toko"))}">${icon("copy")}</button>
            <a class="btn btn-secondary btn-sm" href="/app/admin/pesanan?store=${encodeURIComponent(u.store.id)}" title="${esc(t("Lihat Pesanan Toko"))}">${icon("clipboard-list")}</a>` : `
            <button class="btn btn-primary btn-sm" data-gen-store="${esc(u.id)}" title="${esc(t("Generate Store ID"))}">${icon("store")} ${esc(t("Generate Toko"))}</button>`}
          ${isSelf || !isMaster || u.role === "master" ? "" : `<button class="btn btn-danger btn-sm" data-delete-user="${esc(u.id)}" title="${esc(t("Hapus Pengguna"))}">${icon("trash-2")} ${esc(t("Hapus"))}</button>`}
        </div></td>
      </tr>`;
      }).join("")}</tbody>
    </table>` : emptyState(t("Pengguna tidak ditemukan"), t("Coba ubah kata kunci pencarian atau filter."), "users");
    const wrap = container.querySelector("#admin-users-wrap");
    const showAdminBulk = isMaster && users.some(deletableUsers);
    if (wrap) {
      wrap.innerHTML = `${showAdminBulk ? bulkBarHtml() : ""}<div class="table-wrap">${users.length ? `<div id="admin-users-tabulator"></div>` : table}</div>
        <div id="admin-users-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("pengguna") }) : ""}</div>`;
    }
    renderIcons(container);
    bindPager(container.querySelector("#admin-users-pager"), meta, {
      onPage: (p) => { page = p; load(); },
      onSize: (n) => { limit = n; page = 1; load(); },
    });
    if (wrap && showAdminBulk) {
      bindBulkSelection(wrap, {
        confirmTitle: "Hapus Pengguna?",
        confirmMessage: (n) => t("{n} pengguna akan dihapus permanen beserta toko dan seluruh data terkait milik pemilik toko. Tindakan ini tidak dapat dibatalkan.", { n }),
        confirmText: "Hapus Permanen",
        onDelete: async (ids) => {
          const res = await api("/admin/users/bulk-delete", { method: "POST", body: { ids } });
          toast(t(res.message || "Pengguna berhasil dihapus"), "success");
          await load();
        },
      });
    }
    if (wrap && !wrap._ezAdminUserActions) {
      wrap._ezAdminUserActions = true;
      wrap.addEventListener("click", async (e) => {
        const editBtn = e.target.closest?.("[data-edit-user]");
        if (editBtn && wrap.contains(editBtn)) { openEdit(users.find((u) => u.id === editBtn.dataset.editUser)); return; }
        const resetBtn = e.target.closest?.("[data-reset-user]");
        if (resetBtn && wrap.contains(resetBtn)) { openReset(users.find((u) => u.id === resetBtn.dataset.resetUser)); return; }
        const toggleBtn = e.target.closest?.("[data-toggle-user]");
        if (toggleBtn && wrap.contains(toggleBtn)) { toggleActive(users.find((u) => u.id === toggleBtn.dataset.toggleUser)); return; }
        const genBtn = e.target.closest?.("[data-gen-store]");
        if (genBtn && wrap.contains(genBtn)) { openGenerateStore(users.find((u) => u.id === genBtn.dataset.genStore)); return; }
        const delBtn = e.target.closest?.("[data-delete-user]");
        if (delBtn && wrap.contains(delBtn)) { deleteUser(users.find((u) => u.id === delBtn.dataset.deleteUser)); return; }
        const copyBtn = e.target.closest?.("[data-copy-store]");
        if (copyBtn && wrap.contains(copyBtn)) {
          const ok = await copyText(copyBtn.dataset.copyStore);
          toast(t(ok ? "ID toko disalin" : "Gagal menyalin"), ok ? "success" : "error");
        }
      });
    }
    if (wrap && users.length) {
      enhanceHtmlTable(wrap.querySelector("#admin-users-tabulator"), table, {
        onRender: () => wrap._ezBulkSync?.(),
      });
    }
  };

  const draw = () => {
    container.innerHTML = `${pageHeader(t("Semua Pengguna"), t("Kelola seluruh akun pemilik toko, pegawai, dan administrator EazZy Apps."), `<button class="btn btn-primary" id="admin-add-owner-btn">${icon("plus")} ${esc(t("Tambah Owner"))}</button>`, { icon: "users", badge: "EazZy Apps • " + t("Pengguna"), chips: [["shield-check", t("Semua peran")], ["message-circle", t("Kontak cepat")]] })}
      <div id="admin-users-stats" class="grid grid-4 ez-admin-users-stats" style="margin-bottom:1rem"></div>
      <div class="card">
        <div class="card-head">
          <h3>${esc(t("Daftar Semua Pengguna"))}</h3>
          <div class="flex gap-1 flex-wrap items-center">
            <input id="admin-user-search" class="input" style="width:auto;min-width:220px" type="search" placeholder="${esc(t("Cari nama, email, telepon, toko"))}" value="${esc(search)}" aria-label="${esc(t("Cari nama, email, telepon, toko"))}">
            <select id="admin-user-role" class="select" style="width:auto" aria-label="${esc(t("Peran"))}">
              <option value="all" ${roleFilter === "all" ? "selected" : ""}>${esc(t("Semua Peran"))}</option>
              <option value="owner" ${roleFilter === "owner" ? "selected" : ""}>${esc(t("Pemilik Toko"))}</option>
              <option value="staff" ${roleFilter === "staff" ? "selected" : ""}>${esc(t("Pegawai"))}</option>
              <option value="admin" ${roleFilter === "admin" ? "selected" : ""}>${esc(t("Administrator"))}</option>
              ${isMaster ? `<option value="master" ${roleFilter === "master" ? "selected" : ""}>${esc(t("Master"))}</option>` : ""}
            </select>
            <select id="admin-user-status" class="select" style="width:auto" aria-label="${esc(t("Status"))}">
              <option value="all" ${statusFilter === "all" ? "selected" : ""}>${esc(t("Semua Status"))}</option>
              <option value="active" ${statusFilter === "active" ? "selected" : ""}>${esc(t("Aktif"))}</option>
              <option value="inactive" ${statusFilter === "inactive" ? "selected" : ""}>${esc(t("Nonaktif"))}</option>
            </select>
          </div>
        </div>
        <div id="admin-users-wrap" class="table-wrap"></div>
      </div>`;
    renderIcons(container);
    renderList();
    container.querySelector("#admin-add-owner-btn").addEventListener("click", openCreate);
    container.querySelector("#admin-user-search").addEventListener("input", (e) => {
      search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { page = 1; load(); }, 300);
    });
    container.querySelector("#admin-user-role").addEventListener("change", (e) => { roleFilter = e.target.value; page = 1; load(); });
    container.querySelector("#admin-user-status").addEventListener("change", (e) => { statusFilter = e.target.value; page = 1; load(); });
    const adminUserRole = container.querySelector("#admin-user-role");
    const adminUserStatus = container.querySelector("#admin-user-status");
    if (adminUserRole) enhanceTomSelect(adminUserRole, { controlInput: null, placeholder: t("Semua Peran") });
    if (adminUserStatus) enhanceTomSelect(adminUserStatus, { controlInput: null, placeholder: t("Semua Status") });
    const adminUserSearchInput = container.querySelector("#admin-user-search");
    if (adminUserSearchInput) {
      attachSearchSuggest(adminUserSearchInput, {
        fetcher: async (q, signal) => {
          const res = await api(`/admin/users?q=${encodeURIComponent(q)}&limit=5`, { signal });
          return (res.users || []).map((u) => ({
            label: u.full_name,
            sublabel: [u.email, roleLabel(u.role), u.store?.name].filter(Boolean).join(" • "),
            value: u.full_name,
          }));
        },
      });
    }
  };
  draw();
  await load();
  if (new URLSearchParams(location.search).get("new") === "1") {
    history.replaceState({}, "", location.pathname);
    openCreate();
  }
}

async function renderAdminLogs(container) {
  const LOG_SOURCE_LABELS = { app: t("Aplikasi"), access: t("Akses Nginx"), error: t("Error Nginx") };
  const LOG_LEVEL_LABELS = { error: t("Error"), warning: t("Peringatan"), info: t("Info"), debug: t("Debug") };
  const LOG_POLL_MS = 15000;
  let source = "all";
  let level = "all";
  let limit = 100;
  let q = "";
  let autoRefresh = true;
  let inFlight = false;
  let queued = null;
  let timer = null;
  let seq = 0;
  let searchTimer = null;
  let entries = [];
  let meta = { total: 0, counts: { error: 0, warning: 0, info: 0, debug: 0 }, sources: {} };

  const fmtLogTime = (value) => {
    if (!value) return "-";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    const locale = state.lang === "en" ? "en-US" : "id-ID";
    try {
      return new Intl.DateTimeFormat(locale, {
        day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit",
      }).format(d);
    } catch {
      return d.toLocaleString();
    }
  };

  container.innerHTML = `
    ${pageHeader(t("Monitor Log"), t("Pantau log aplikasi dan Nginx secara langsung. Halaman ini hanya dapat diakses oleh akun master."), `
      <button type="button" class="btn btn-secondary" id="log-health-btn">${icon("activity")} ${esc(t("Cek Kesehatan"))}</button>
      <button type="button" class="btn btn-primary" id="log-refresh-btn">${icon("refresh-cw")} ${esc(t("Muat Ulang"))}</button>
      <button type="button" class="btn btn-secondary" id="log-auto-btn" aria-pressed="true">${icon("pause")} <span>${esc(t("Jeda"))}</span></button>`, { icon: "scroll-text", badge: "EazZy Apps • " + t("Administrasi"), chips: [["scroll-text", t("Log aplikasi")], ["globe", t("Akses Nginx")], ["triangle-alert", t("Error Nginx")]] })}
    <div class="grid ez-log-stats">
      <div class="widget-card ez-db-card stat-card"><div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Total Entri"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--blue stat-icon">${icon("scroll-text", "h-5 w-5")}</span></div><div class="stat-value ez-db-card-value" id="log-stat-total">-</div><div class="stat-sub">${esc(t("Sesuai filter aktif"))}</div></div>
      <div class="widget-card ez-db-card stat-card"><div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Error"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--red stat-icon">${icon("triangle-alert", "h-5 w-5")}</span></div><div class="stat-value ez-db-card-value" id="log-stat-error">-</div><div class="stat-sub">${esc(t("Tingkat keparahan error"))}</div></div>
      <div class="widget-card ez-db-card stat-card"><div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Peringatan"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--indigo stat-icon">${icon("alert-triangle", "h-5 w-5")}</span></div><div class="stat-value ez-db-card-value" id="log-stat-warning">-</div><div class="stat-sub">${esc(t("HTTP 4xx & peringatan"))}</div></div>
      <div class="widget-card ez-db-card stat-card"><div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Info"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--green stat-icon">${icon("activity", "h-5 w-5")}</span></div><div class="stat-value ez-db-card-value" id="log-stat-info">-</div><div class="stat-sub">${esc(t("Aktivitas normal"))}</div></div>
    </div>
    <div class="card ez-log-card">
      <div class="ez-log-toolbar">
        <label class="ez-log-field"><span>${esc(t("Sumber"))}</span>
          <select class="select input-sm" id="log-source" aria-label="${esc(t("Sumber"))}">
            <option value="all">${esc(t("Semua Sumber"))}</option>
            <option value="app">${esc(t("Aplikasi (systemd)"))}</option>
            <option value="access">${esc(t("Akses Nginx"))}</option>
            <option value="error">${esc(t("Error Nginx"))}</option>
          </select>
        </label>
        <label class="ez-log-field"><span>${esc(t("Level"))}</span>
          <select class="select input-sm" id="log-level" aria-label="${esc(t("Level"))}">
            <option value="all">${esc(t("Semua Level"))}</option>
            <option value="error">${esc(t("Error"))}</option>
            <option value="warning">${esc(t("Peringatan"))}</option>
            <option value="info">${esc(t("Info"))}</option>
            <option value="debug">${esc(t("Debug"))}</option>
          </select>
        </label>
        <label class="ez-log-field ez-log-field--search"><span>${esc(t("Cari"))}</span>
          <span class="ez-log-search-wrap">${icon("search")}<input class="input input-sm" id="log-search" type="search" autocomplete="off" placeholder="${esc(t("Cari pesan, path, IP, atau status..."))}" aria-label="${esc(t("Cari pesan, path, IP, atau status..."))}"></span>
        </label>
        <label class="ez-log-field ez-log-field--limit"><span>${esc(t("Batas baris"))}</span>
          <select class="select input-sm" id="log-limit" aria-label="${esc(t("Batas baris"))}">
            <option value="100" selected>100</option>
            <option value="200">200</option>
            <option value="500">500</option>
          </select>
        </label>
      </div>
      <div class="ez-log-statusbar">
        <div class="ez-log-live" id="log-live-state" data-state="loading"><span class="ez-log-live-dot"></span><span id="log-update-note">${esc(t("Memuat log..."))}</span></div>
        <div class="ez-log-hint">${icon("clock")} <span>${esc(t("Diperbarui otomatis setiap 15 detik. Berhenti saat tab tidak aktif."))}</span></div>
      </div>
      <div class="ez-log-notice hidden" id="log-source-notice" role="status"></div>
      <div class="ez-log-list" id="log-list" role="log" aria-live="off" aria-label="${esc(t("Daftar log"))}">
        <div class="ez-log-loading"><span class="spinner"></span> ${esc(t("Memuat log..."))}</div>
      </div>
    </div>`;
  renderIcons(container);

  const listEl = container.querySelector("#log-list");
  const noteEl = container.querySelector("#log-update-note");
  const liveEl = container.querySelector("#log-live-state");
  const noticeEl = container.querySelector("#log-source-notice");

  const setLiveState = (stateName, note) => {
    if (liveEl) liveEl.dataset.state = stateName;
    if (noteEl) noteEl.textContent = note || "";
  };

  const updateStats = () => {
    const counts = meta.counts || {};
    const totalEl = container.querySelector("#log-stat-total");
    const errEl = container.querySelector("#log-stat-error");
    const warnEl = container.querySelector("#log-stat-warning");
    const infoEl = container.querySelector("#log-stat-info");
    if (totalEl) totalEl.textContent = String(meta.total ?? entries.length ?? 0);
    if (errEl) errEl.textContent = String(counts.error ?? 0);
    if (warnEl) warnEl.textContent = String(counts.warning ?? 0);
    if (infoEl) infoEl.textContent = String(counts.info ?? 0);
    const unavailable = Object.entries(meta.sources || {})
      .filter(([, info]) => info && info.available === false && info.error)
      .map(([key, info]) => `${LOG_SOURCE_LABELS[key] || key}: ${info.error}`);
    if (noticeEl) {
      if (unavailable.length) {
        noticeEl.classList.remove("hidden");
        noticeEl.innerHTML = `${icon("triangle-alert")} <span>${esc(t("Sumber tidak tersedia"))}: ${esc(unavailable.join(" • "))}</span>`;
        renderIcons(noticeEl);
      } else {
        noticeEl.classList.add("hidden");
        noticeEl.textContent = "";
      }
    }
  };

  const renderEntries = () => {
    if (!listEl) return;
    const prevScroll = listEl.scrollTop;
    if (!entries.length) {
      listEl.innerHTML = emptyState(t("Belum ada log"), t("Tidak ada entri log yang cocok dengan filter."), "scroll-text");
      renderIcons(listEl);
      return;
    }
    listEl.innerHTML = entries.map((entry, idx) => {
      const src = entry.source in LOG_SOURCE_LABELS ? entry.source : "app";
      const lvl = entry.level in LOG_LEVEL_LABELS ? entry.level : "info";
      const status = entry.status !== null && entry.status !== undefined ? Number(entry.status) : null;
      const statusCls = status === null ? "" : status >= 500 ? "is-error" : status >= 400 ? "is-warning" : "is-ok";
      const metaBits = [];
      if (entry.ip) metaBits.push(entry.ip);
      if (entry.referer) metaBits.push(entry.referer);
      if (entry.user_agent) metaBits.push(entry.user_agent);
      if (entry.identifier && src === "app") metaBits.push(entry.identifier);
      if (entry.client && src === "error") metaBits.push(entry.client);
      if (entry.upstream && src === "error") metaBits.push(entry.upstream);
      const metaLine = metaBits.length ? `<div class="ez-log-row-meta">${esc(metaBits.join(" • "))}</div>` : "";
      const msg = entry.message || entry.path || "-";
      return `<div class="ez-log-row ez-log-row--${esc(lvl)}" data-source="${esc(src)}" data-level="${esc(lvl)}">
        <div class="ez-log-row-head">
          <span class="ez-log-time">${esc(fmtLogTime(entry.ts))}</span>
          <span class="ez-log-src ez-log-src--${esc(src)}">${esc(LOG_SOURCE_LABELS[src] || src)}</span>
          <span class="ez-log-lvl ez-log-lvl--${esc(lvl)}">${esc(LOG_LEVEL_LABELS[lvl] || lvl)}</span>
          ${entry.method ? `<span class="ez-log-method">${esc(entry.method)}</span>` : ""}
          ${status !== null ? `<span class="ez-log-http ${statusCls}">${esc(String(status))}</span>` : ""}
          <button type="button" class="ez-log-copy" data-log-copy="${idx}" title="${esc(t("Salin"))}" aria-label="${esc(t("Salin"))}">${icon("copy")}</button>
        </div>
        <div class="ez-log-msg">${esc(msg)}</div>
        ${metaLine}
      </div>`;
    }).join("");
    renderIcons(listEl);
    listEl.scrollTop = prevScroll;
  };

  const buildQuery = () => {
    const params = new URLSearchParams({ source, level, limit: String(limit) });
    if (q.trim()) params.set("q", q.trim());
    return params.toString();
  };

  const load = async (silent = false) => {
    if (inFlight) {
      queued = queued === false ? false : silent;
      return;
    }
    inFlight = true;
    const my = ++seq;
    if (!silent) setLiveState("loading", t("Memuat log..."));
    try {
      const data = await api(`/admin/logs?${buildQuery()}`);
      if (my !== seq) return;
      entries = Array.isArray(data?.entries) ? data.entries : [];
      meta = data?.meta || { total: entries.length, counts: {}, sources: {} };
      updateStats();
      renderEntries();
      const updated = fmtLogTime(meta.generated_at || new Date().toISOString());
      setLiveState(autoRefresh ? "ok" : "paused", autoRefresh ? `${t("Diperbarui")} ${updated}` : `${t("Dijeda")} • ${updated}`);
    } catch (err) {
      if (my !== seq) return;
      const msg = err?.message || t("Gagal memuat log");
      setLiveState("error", `${t("Gagal memuat log")}: ${msg}`);
      if (!silent && !entries.length) {
        listEl.innerHTML = emptyState(t("Gagal memuat log"), msg, "triangle-alert");
        renderIcons(listEl);
      }
    } finally {
      if (my === seq) {
        inFlight = false;
        if (queued !== null) {
          const nextSilent = queued;
          queued = null;
          load(nextSilent);
        }
      }
    }
  };

  const stopTimer = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  const startTimer = () => {
    stopTimer();
    if (!autoRefresh) return;
    timer = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (!document.querySelector("#log-list")) return;
      load(true);
    }, LOG_POLL_MS);
  };

  const updateAutoBtn = () => {
    const btn = container.querySelector("#log-auto-btn");
    if (!btn) return;
    btn.setAttribute("aria-pressed", autoRefresh ? "true" : "false");
    btn.innerHTML = autoRefresh ? `${icon("pause")} <span>${esc(t("Jeda"))}</span>` : `${icon("play")} <span>${esc(t("Lanjutkan"))}</span>`;
    renderIcons(btn);
  };

  const onVisibility = () => {
    if (document.visibilityState === "visible" && autoRefresh) load(true);
  };
  document.addEventListener("visibilitychange", onVisibility);
  captureCleanup(() => {
    clearTimeout(searchTimer);
    seq++;
    inFlight = false;
    queued = null;
    stopTimer();
    document.removeEventListener("visibilitychange", onVisibility);
  });

  const openHealthModal = () => {
    const LEVEL_LABELS = { ok: t("OK"), warn: t("Peringatan"), fail: t("Gagal"), info: t("Info") };
    let controller = new AbortController();
    let logText = "";
    let filename = "health-env.txt";
    showModal({
      title: t("Cek Kesehatan Environment"),
      size: "modal-lg",
      body: `<div class="ez-health-wrap">
        <div class="ez-health-bar">
          <span class="ez-health-state" id="health-state" data-state="loading"><span class="ez-health-dot"></span><span id="health-state-text">${esc(t("Menjalankan pengecekan environment..."))}</span></span>
          <span class="ez-health-meta" id="health-meta"></span>
        </div>
        <div class="ez-health-log" id="health-log" role="log" aria-live="polite" aria-label="${esc(t("Log pengecekan environment"))}">
          <div class="ez-health-line ez-health-line--info"><span class="ez-health-time">--:--:--</span><span class="ez-health-tag">${esc(LEVEL_LABELS.info)}</span><span class="ez-health-text">${esc(t("Menjalankan pengecekan environment..."))}</span></div>
        </div>
        <p class="ez-health-note">${esc(t("Pengecekan dijalankan manual sekali jalan dan tidak disimpan di server."))}</p>
      </div>`,
      footer: `<button type="button" class="btn btn-secondary" id="health-copy-btn" disabled>${icon("copy")} ${esc(t("Salin Log"))}</button>
        <button type="button" class="btn btn-primary" id="health-save-btn" disabled>${icon("download")} ${esc(t("Simpan Log"))}</button>
        <button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Tutup"))}</button>`,
      onMount(modal) {
        const logEl = modal.querySelector("#health-log");
        const stateEl = modal.querySelector("#health-state");
        const stateTextEl = modal.querySelector("#health-state-text");
        const metaEl = modal.querySelector("#health-meta");
        const copyBtn = modal.querySelector("#health-copy-btn");
        const saveBtn = modal.querySelector("#health-save-btn");

        const renderLines = (lines) => {
          if (!logEl) return;
          logEl.innerHTML = (lines || []).map((item) => {
            const lvl = item.level in LEVEL_LABELS ? item.level : "info";
            return `<div class="ez-health-line ez-health-line--${esc(lvl)}">
              <span class="ez-health-time">${esc(item.time || "")}</span>
              <span class="ez-health-tag">${esc(LEVEL_LABELS[lvl] || lvl)}</span>
              <span class="ez-health-text">${esc(item.text || "")}</span>
            </div>`;
          }).join("");
          logEl.scrollTop = 0;
        };

        const enableActions = (text) => {
          logText = text || "";
          if (copyBtn) copyBtn.disabled = !logText;
          if (saveBtn) saveBtn.disabled = !logText;
        };

        saveBtn?.addEventListener("click", () => {
          if (!logText) return;
          try {
            const blob = new Blob([logText.endsWith("\n") ? logText : `${logText}\n`], { type: "text/plain;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = filename;
            a.style.display = "none";
            document.body.appendChild(a);
            a.click();
            setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1200);
            toast(t("File berhasil diunduh"), "success", 1800);
          } catch {
            toast(t("Gagal menyimpan log"), "error");
          }
        });
        copyBtn?.addEventListener("click", async () => {
          if (!logText) return;
          try {
            await navigator.clipboard.writeText(logText);
            toast(t("Log disalin"), "success", 1800);
          } catch {
            toast(t("Gagal menyalin log"), "error");
          }
        });

        const failCheck = (msg) => {
          if (stateEl) stateEl.dataset.state = "fail";
          if (stateTextEl) stateTextEl.textContent = t("Pengecekan gagal");
          if (metaEl) metaEl.textContent = "";
          const now = new Date();
          const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
          const detail = msg || t("API tidak merespons");
          const line = { time, level: "fail", text: `${t("Gagal menghubungi API")}: ${detail}` };
          renderLines([line]);
          enableActions(`[${time}] [${LEVEL_LABELS.fail}] ${line.text}`);
        };

        const run = async () => {
          try {
            const data = await api("/admin/health/env", { signal: controller.signal });
            if (!modal.isConnected) return;
            const lines = Array.isArray(data?.lines) ? data.lines : [];
            const status = ["ok", "warn", "fail"].includes(data?.status) ? data.status : "info";
            renderLines(lines);
            if (stateEl) stateEl.dataset.state = status;
            if (stateTextEl) {
              stateTextEl.textContent = status === "ok"
                ? t("Pengecekan selesai")
                : status === "warn"
                  ? t("Pengecekan selesai dengan peringatan")
                  : status === "fail"
                    ? t("Pengecekan menemukan kegagalan")
                    : t("Pengecekan selesai");
            }
            if (metaEl) metaEl.textContent = `${Number(data?.duration_ms || 0)} ms • ${fmtLogTime(data?.generated_at || new Date().toISOString())}`;
            const stampSource = data?.generated_at ? new Date(data.generated_at) : new Date();
            const stampDate = Number.isNaN(stampSource.getTime()) ? new Date() : stampSource;
            const p = (n) => String(n).padStart(2, "0");
            filename = `health-env-${stampDate.getFullYear()}${p(stampDate.getMonth() + 1)}${p(stampDate.getDate())}-${p(stampDate.getHours())}${p(stampDate.getMinutes())}${p(stampDate.getSeconds())}.txt`;
            enableActions(data?.log || lines.map((item) => `[${item.time || ""}] [${LEVEL_LABELS[item.level] || item.level || "INFO"}] ${item.text || ""}`).join("\n"));
          } catch (err) {
            if (!modal.isConnected || err?.name === "AbortError") return;
            failCheck(err?.message || t("API tidak merespons"));
          }
        };

        const observer = new MutationObserver(() => {
          if (!modal.isConnected) {
            controller.abort();
            observer.disconnect();
          }
        });
        observer.observe(document.body, { childList: true });
        run();
      },
    });
  };

  container.querySelector("#log-health-btn")?.addEventListener("click", openHealthModal);
  container.querySelector("#log-refresh-btn")?.addEventListener("click", () => load());
  container.querySelector("#log-auto-btn")?.addEventListener("click", () => {
    autoRefresh = !autoRefresh;
    updateAutoBtn();
    if (autoRefresh) {
      startTimer();
      load(true);
    } else {
      stopTimer();
      setLiveState("paused", `${t("Dijeda")} • ${fmtLogTime(meta.generated_at || new Date().toISOString())}`);
    }
  });
  container.querySelector("#log-source")?.addEventListener("change", (e) => {
    source = e.target.value;
    load();
  });
  container.querySelector("#log-level")?.addEventListener("change", (e) => {
    level = e.target.value;
    load();
  });
  container.querySelector("#log-limit")?.addEventListener("change", (e) => {
    limit = Number(e.target.value) || 100;
    load();
  });
  container.querySelector("#log-search")?.addEventListener("input", (e) => {
    q = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { load(); }, 350);
  });
  listEl?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-log-copy]");
    if (!btn) return;
    const entry = entries[Number(btn.dataset.logCopy)];
    if (!entry) return;
    try {
      await navigator.clipboard.writeText(entry.raw || entry.message || "");
      toast(t("Log disalin"), "success", 1800);
    } catch {
      toast(t("Gagal menyalin log"), "error");
    }
  });

  await load();
  startTimer();
}

async function renderPromos(container) {
  let promos = [];
  let summary = { total: 0, active: 0, scheduled: 0, outside_hours: 0, expired: 0, exhausted: 0, inactive: 0 };
  let search = "";
  let filterStatus = "";
  let sort = "newest";
  let page = 1;
  let limit = 20;
  let meta = { page: 1, limit: 20, total: 0, pages: 1 };
  let seq = 0;
  let searchTimer = null;
  const selects = [];
  captureCleanup(() => {
    clearTimeout(searchTimer);
    seq++;
    selects.forEach((el) => destroyTomSelect(el));
    selects.length = 0;
  });

  const formatPromoDate = (value) => value ? formatDate(`${value}T00:00:00`) : "-";
  const discountText = (p) => p.discount_type === "percent"
    ? `${Number(p.discount_value || 0)}%`
    : rupiah(p.discount_value || 0);

  const buildQuery = () => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit), sort });
    if (search.trim()) params.set("search", search.trim());
    if (filterStatus) params.set("status", filterStatus);
    return params.toString();
  };

  const load = async () => {
    const my = ++seq;
    try {
      const res = await api(`/promos?${buildQuery()}`);
      if (my !== seq) return;
      promos = res.promos || [];
      summary = res.summary || summary;
      meta = res.meta || { page, limit, total: promos.length, pages: 1 };
      page = Number(meta.page || page);
      if (!promos.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return load(); }
      renderSummary();
      bindTable();
    } catch (err) {
      if (my !== seq) return;
      toast(err.message || t("Gagal memuat promo"), "error");
    }
  };

  const renderSummary = () => {
    const box = container.querySelector("#promo-summary");
    if (!box) return;
    box.innerHTML = `<div class="flex flex-wrap gap-2 items-center">
      <span class="badge badge-neutral">${esc(t("Total Promo"))}: <strong>${Number(summary.total || 0)}</strong></span>
      <span class="badge badge-success">${esc(t("Promo Aktif"))}: <strong>${Number(summary.active || 0)}</strong></span>
      <span class="badge badge-info">${esc(t("Promo Terjadwal"))}: <strong>${Number(summary.scheduled || 0)}</strong></span>
      <span class="badge badge-warning">${esc(t("Promo Di Luar Jam"))}: <strong>${Number(summary.outside_hours || 0)}</strong></span>
      <span class="badge badge-danger">${esc(t("Promo Kedaluwarsa"))}: <strong>${Number(summary.expired || 0)}</strong></span>
      <span class="badge badge-warning">${esc(t("Kuota Habis"))}: <strong>${Number(summary.exhausted || 0)}</strong></span>
      <span class="badge badge-neutral">${esc(t("Promo Nonaktif"))}: <strong>${Number(summary.inactive || 0)}</strong></span>
    </div>`;
    renderIcons(box);
  };

  const tableHtml = () => {
    if (!promos.length) {
      return emptyState(
        t("Belum ada promo"),
        search || filterStatus
          ? t("Coba ubah filter atau kata kunci pencarian.")
          : t("Tambahkan kode promo untuk memberikan potongan harga di toko online."),
        "percent"
      );
    }
    return `<table>
      <thead><tr><th style="width:36px"><input class="checkbox" type="checkbox" data-bulk-all aria-label="${esc(t("Pilih semua"))}"></th><th>${esc(t("Kode"))}</th><th>${esc(t("Diskon"))}</th><th class="text-right">${esc(t("Min. Pembelian"))}</th><th>${esc(t("Kuota"))}</th><th>${esc(t("Periode"))}</th><th>${esc(t("Status"))}</th><th class="text-right">${esc(t("Aksi"))}</th></tr></thead>
      <tbody>${promos.map((p) => `<tr>
        <td><input class="checkbox" type="checkbox" data-bulk-id="${esc(p.id)}" aria-label="${esc(t("Pilih"))}"></td>
        <td><div class="strong">${p.kind === "duration" ? `<span class="badge badge-info">${esc(t("Otomatis"))}</span>` : `<span class="code">${esc(p.code)}</span>`}</div><div class="small">${esc(p.name)}</div><div class="tiny muted">${esc(t(p.kind === "duration" ? "Promo durasi" : "Voucher"))} • ${esc(t(p.scope === "products" ? "Produk tertentu" : "Semua produk"))}${p.scope === "products" ? ` (${(p.product_ids || []).length} ${esc(t("produk"))})` : ""}</div>${p.description ? `<div class="tiny muted">${esc(p.description)}</div>` : ""}</td>
        <td><div class="strong">${esc(discountText(p))}</div>${p.max_discount != null ? `<div class="small muted">${esc(t("Maks. Diskon"))}: ${rupiah(p.max_discount)}</div>` : ""}<div class="small muted">${esc(t("Tipe Diskon"))}: ${esc(t(p.discount_type === "percent" ? "Persentase (%)" : "Nominal Tetap (Rp)"))}</div></td>
        <td class="text-right">${rupiah(p.min_purchase || 0)}</td>
        <td>${p.usage_limit != null ? `<span class="badge badge-neutral">${Number(p.used_count || 0)} / ${Number(p.usage_limit)}</span>` : `<span class="small">${Number(p.used_count || 0)} / ${esc(t("Tanpa batas"))}</span>`}</td>
        <td><div class="small">${!p.starts_at && !p.ends_at ? esc(t("Selalu berlaku")) : `${p.starts_at ? esc(formatPromoDate(p.starts_at)) : '…'} – ${p.ends_at ? esc(formatPromoDate(p.ends_at)) : '…'}`}</div>${p.start_time && p.end_time ? `<div class="tiny muted">${esc(t("Jam"))}: ${esc(p.start_time)}–${esc(p.end_time)} WIB</div>` : ""}</td>
        <td>${promoStatusBadge(p.status)}</td>
        <td><div class="table-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-toggle-promo="${esc(p.id)}" data-active="${p.is_active ? "1" : "0"}">${icon("power")} ${esc(t(p.is_active ? "Nonaktifkan" : "Aktifkan"))}</button>
          ${p.scope === "all"
            ? `<span title="${esc(t("Promo berlaku untuk semua produk"))}" style="display:inline-flex"><button type="button" class="btn btn-secondary btn-sm" disabled title="${esc(t("Promo berlaku untuk semua produk"))}">${icon("package")} ${esc(t("Atur Produk"))}</button></span>`
            : `<button type="button" class="btn btn-secondary btn-sm" data-promo-products="${esc(p.id)}" title="${esc(t("Atur produk yang mendapat promo"))}">${icon("package")} ${esc(t("Atur Produk"))}</button>`}
          <button type="button" class="btn btn-secondary btn-sm" data-edit-promo="${esc(p.id)}">${icon("pencil")} ${esc(t("Edit"))}</button>
          <button type="button" class="btn btn-danger btn-sm" data-del-promo="${esc(p.id)}">${icon("trash-2")}</button>
        </div></td>
      </tr>`).join("")}</tbody>
    </table>`;
  };

  const bindTable = () => {
    const box = container.querySelector("#promo-table");
    if (!box) return;
    const fallback = tableHtml();
    box.innerHTML = `${promos.length ? bulkBarHtml() : ""}<div class="table-wrap">${promos.length ? `<div id="promo-tabulator"></div>` : fallback}</div>
      <div id="promo-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("promo") }) : ""}</div>`;
    renderIcons(box);
    bindPager(box.querySelector("#promo-pager"), meta, {
      onPage: (p) => { page = p; load(); },
      onSize: (n) => { limit = n; page = 1; load(); },
    });
    bindBulkSelection(box, {
      confirmTitle: "Hapus Promo?",
      confirmMessage: (n) => t("{n} promo akan dihapus permanen. Pesanan lama tetap menyimpan kode promo.", { n }),
      onDelete: async (ids) => {
        const res = await api("/promos/bulk-delete", { method: "POST", body: { ids } });
        toast(t(res.message || "Promo berhasil dihapus"), "success");
        await load();
      },
    });
    if (!box._ezPromoActions) {
      box._ezPromoActions = true;
      box.addEventListener("click", async (e) => {
        const productsBtn = e.target.closest?.("[data-promo-products]");
        if (productsBtn && box.contains(productsBtn)) {
          const p = promos.find((x) => x.id === productsBtn.dataset.promoProducts);
          if (p) openPromoProducts(p);
          return;
        }
        const editBtn = e.target.closest?.("[data-edit-promo]");
        if (editBtn && box.contains(editBtn)) {
          const p = promos.find((x) => x.id === editBtn.dataset.editPromo);
          if (p) openPromoForm(p);
          return;
        }
        const toggleBtn = e.target.closest?.("[data-toggle-promo]");
        if (toggleBtn && box.contains(toggleBtn)) {
          const makeActive = toggleBtn.dataset.active !== "1";
          setButtonLoading(toggleBtn, true);
          try {
            await api(`/promos/${toggleBtn.dataset.togglePromo}`, { method: "PATCH", body: { is_active: makeActive } });
            toast(t(makeActive ? "Promo diaktifkan" : "Promo dinonaktifkan"), "success");
            await load();
          } catch (err) {
            toast(err.message || t("Terjadi kesalahan"), "error");
            setButtonLoading(toggleBtn, false);
          }
          return;
        }
        const delBtn = e.target.closest?.("[data-del-promo]");
        if (delBtn && box.contains(delBtn)) {
          const ok = await confirmDialog({
            title: t("Hapus Promo?"),
            message: t("Promo akan dihapus permanen. Pesanan lama tetap menyimpan kode promo."),
            confirmText: t("Hapus"),
            danger: true,
          });
          if (!ok) return;
          try {
            await api(`/promos/${delBtn.dataset.delPromo}`, { method: "DELETE" });
            toast(t("Promo berhasil dihapus"), "success");
            await load();
          } catch (err) {
            toast(err.message || t("Terjadi kesalahan"), "error");
          }
        }
      });
    }
    if (promos.length) {
      enhanceTabulatorTable(box.querySelector("#promo-tabulator"), {
        fallback,
        data: promos,
        onRender: () => box._ezBulkSync?.(),
        columns: [
          bulkCheckColumn(),
          {
            title: t("Kode"), field: "code", minWidth: 200, cssClass: "ez-tab-wrap",
            formatter: (cell) => {
              const p = cell.getRow().getData();
              return `<div class="strong">${p.kind === "duration" ? `<span class="badge badge-info">${esc(t("Otomatis"))}</span>` : `<span class="code">${esc(p.code)}</span>`}</div><div class="small">${esc(p.name)}</div><div class="tiny muted">${esc(t(p.kind === "duration" ? "Promo durasi" : "Voucher"))} • ${esc(t(p.scope === "products" ? "Produk tertentu" : "Semua produk"))}${p.scope === "products" ? ` (${(p.product_ids || []).length} ${esc(t("produk"))})` : ""}</div>${p.description ? `<div class="tiny muted">${esc(p.description)}</div>` : ""}`;
            },
          },
          {
            title: t("Diskon"), field: "discount_value", minWidth: 170, sorter: "number",
            formatter: (cell) => {
              const p = cell.getRow().getData();
              return `<div class="strong">${esc(discountText(p))}</div>${p.max_discount != null ? `<div class="small muted">${esc(t("Maks. Diskon"))}: ${rupiah(p.max_discount)}</div>` : ""}<div class="small muted">${esc(t("Tipe Diskon"))}: ${esc(t(p.discount_type === "percent" ? "Persentase (%)" : "Nominal Tetap (Rp)"))}</div>`;
            },
          },
          { title: t("Min. Pembelian"), field: "min_purchase", sorter: "number", hozAlign: "right", headerHozAlign: "right", minWidth: 130, formatter: (cell) => rupiah(cell.getValue() || 0) },
          {
            title: t("Kuota"), field: "usage_limit", width: 140, sorter: "number",
            formatter: (cell) => {
              const p = cell.getRow().getData();
              return p.usage_limit != null ? `<span class="badge badge-neutral">${Number(p.used_count || 0)} / ${Number(p.usage_limit)}</span>` : `<span class="small">${Number(p.used_count || 0)} / ${esc(t("Tanpa batas"))}</span>`;
            },
          },
          {
            title: t("Periode"), field: "starts_at", minWidth: 210,
            formatter: (cell) => {
              const p = cell.getRow().getData();
              return `<div class="small">${!p.starts_at && !p.ends_at ? esc(t("Selalu berlaku")) : `${p.starts_at ? esc(formatPromoDate(p.starts_at)) : '…'} – ${p.ends_at ? esc(formatPromoDate(p.ends_at)) : '…'}`}</div>${p.start_time && p.end_time ? `<div class="tiny muted">${esc(t("Jam"))}: ${esc(p.start_time)}–${esc(p.end_time)} WIB</div>` : ""}`;
            },
          },
          { title: t("Status"), field: "status", minWidth: 110, formatter: (cell) => promoStatusBadge(cell.getRow().getData().status) },
          {
            title: t("Aksi"), field: "_actions", headerSort: false, hozAlign: "right", headerHozAlign: "right", width: 300,
            formatter: (cell) => {
              const p = cell.getRow().getData();
              return `<div class="table-actions" style="flex-wrap:wrap">
                <button type="button" class="btn btn-secondary btn-sm" data-toggle-promo="${esc(p.id)}" data-active="${p.is_active ? "1" : "0"}">${icon("power")} ${esc(t(p.is_active ? "Nonaktifkan" : "Aktifkan"))}</button>
                ${p.scope === "all"
                  ? `<span title="${esc(t("Promo berlaku untuk semua produk"))}" style="display:inline-flex"><button type="button" class="btn btn-secondary btn-sm" disabled title="${esc(t("Promo berlaku untuk semua produk"))}">${icon("package")} ${esc(t("Atur Produk"))}</button></span>`
                  : `<button type="button" class="btn btn-secondary btn-sm" data-promo-products="${esc(p.id)}" title="${esc(t("Atur produk yang mendapat promo"))}">${icon("package")} ${esc(t("Atur Produk"))}</button>`}
                <button type="button" class="btn btn-secondary btn-sm" data-edit-promo="${esc(p.id)}">${icon("pencil")} ${esc(t("Edit"))}</button>
                <button type="button" class="btn btn-danger btn-sm" data-del-promo="${esc(p.id)}">${icon("trash-2")}</button>
              </div>`;
            },
          },
        ],
      });
    }
  };

  const openPromoProducts = async (promo) => {
    const selected = new Set(promo.product_ids || []);
    let page = 1;
    let limit = 10;
    let q = "";
    let meta = { page: 1, limit, total: 0, pages: 1 };
    let current = [];
    let seq = 0;
    let searchTimer = null;
    const buildQuery = () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (q.trim()) params.set("search", q.trim());
      return params.toString();
    };
    const rowHtml = (p) => `<label data-pp-row style="display:flex;align-items:center;gap:.65rem;padding:.55rem .65rem;border:1px solid var(--border);border-radius:.65rem;cursor:pointer">
        <input class="checkbox" type="checkbox" data-pp-id="${esc(p.id)}" ${selected.has(p.id) ? "checked" : ""}>
        <span style="flex:1;min-width:0"><span class="strong" style="display:block;font-size:.86rem">${esc(p.name)}</span><span class="tiny muted">${esc(p.sku || "-")}${p.is_active === false ? ` • ${esc(t("Nonaktif"))}` : ""}</span></span>
        <span class="small muted">${rupiah(p.price || 0)}</span>
      </label>`;
    const body = `<div class="stack">
      <div class="small muted">${esc(t("Promo"))}: <span class="strong">${esc(t(promo.kind === "duration" ? "Promo durasi" : "Voucher"))}${promo.code ? ` ${esc(promo.code)}` : ""} — ${esc(promo.name)}</span></div>
      <div class="flex gap-2 items-center flex-wrap">
        <div class="search-box" style="flex:1;min-width:200px">${icon("search")}<input class="input" id="promo-products-search" type="search" placeholder="${esc(t("Cari produk..."))}" aria-label="${esc(t("Cari produk..."))}"></div>
        <button type="button" class="btn btn-secondary btn-sm" id="promo-products-all">${esc(t("Pilih Semua"))}</button>
        <button type="button" class="btn btn-secondary btn-sm" id="promo-products-none">${esc(t("Kosongkan"))}</button>
      </div>
      <div id="promo-products-error" class="form-error hidden"></div>
      <div class="small muted" id="promo-products-count"></div>
      <div id="promo-products-list" class="stack" style="gap:.4rem;max-height:min(46vh,390px);overflow-y:auto;padding-right:.15rem"></div>
      <div id="promo-products-pager"></div>
    </div>`;
    showModal({
      title: t("Atur Produk Promo"),
      size: "modal-lg",
      body,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="promo-products-save">${icon("save")} ${esc(t("Simpan"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        const listEl = modal.querySelector("#promo-products-list");
        const pagerEl = modal.querySelector("#promo-products-pager");
        const searchEl = modal.querySelector("#promo-products-search");
        const countEl = modal.querySelector("#promo-products-count");
        const errBox = modal.querySelector("#promo-products-error");
        const checkboxes = () => Array.from(modal.querySelectorAll("[data-pp-id]"));
        const updateCount = () => {
          if (!countEl) return;
          countEl.textContent = `${selected.size} ${t("produk dipilih")}${meta.total ? ` • ${meta.total} ${t("produk")}` : ""}`;
        };
        const renderRows = () => {
          if (!listEl || !pagerEl) return;
          listEl.innerHTML = current.length
            ? current.map(rowHtml).join("")
            : emptyState(
                t("Belum ada produk"),
                q.trim() ? t("Coba ubah kata kunci pencarian.") : t("Tambahkan produk terlebih dahulu."),
                "package"
              );
          renderIcons(listEl);
          pagerEl.innerHTML = meta.total
            ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("produk"), compact: true })
            : "";
          bindPager(pagerEl, meta, {
            onPage: (p) => { page = p; loadProducts(); },
            onSize: (n) => { limit = n; page = 1; loadProducts(); },
          });
          updateCount();
        };
        const loadProducts = async () => {
          const my = ++seq;
          if (listEl) listEl.innerHTML = `<div class="small muted" style="padding:.5rem">${esc(t("Memuat..."))}</div>`;
          if (pagerEl) pagerEl.innerHTML = "";
          try {
            const res = await api(`/products?${buildQuery()}`);
            if (my !== seq) return;
            current = res.products || [];
            meta = res.meta || { page, limit, total: current.length, pages: 1 };
            page = Number(meta.page || page);
            if (!current.length && page > 1 && meta.pages < page) {
              page = Math.max(1, Number(meta.pages || 1));
              return loadProducts();
            }
            renderRows();
          } catch (err) {
            if (my !== seq) return;
            if (listEl) listEl.innerHTML = emptyState(t("Gagal memuat produk"), "", "package");
            const msg = err.message || t("Gagal memuat produk");
            if (errBox) { errBox.textContent = msg; errBox.classList.remove("hidden"); }
          }
        };
        updateCount();
        listEl?.addEventListener("change", (e) => {
          if (!e.target?.matches?.("[data-pp-id]")) return;
          const id = e.target.dataset.ppId;
          if (e.target.checked) selected.add(id);
          else selected.delete(id);
          updateCount();
        });
        searchEl?.addEventListener("input", () => {
          q = searchEl.value;
          clearTimeout(searchTimer);
          searchTimer = setTimeout(() => { page = 1; loadProducts(); }, 300);
        });
        modal.querySelector("#promo-products-all")?.addEventListener("click", async () => {
          const btn = modal.querySelector("#promo-products-all");
          setButtonLoading(btn, true);
          try {
            const all = await fetchAllPages("/products", q.trim() ? { search: q.trim() } : {}, { key: "products" });
            all.forEach((p) => selected.add(p.id));
            checkboxes().forEach((cb) => { cb.checked = true; });
            updateCount();
          } catch (err) {
            toast(err.message || t("Gagal memuat produk"), "error");
          } finally {
            setButtonLoading(btn, false);
          }
        });
        modal.querySelector("#promo-products-none")?.addEventListener("click", () => {
          selected.clear();
          checkboxes().forEach((cb) => { cb.checked = false; });
          updateCount();
        });
        modal.querySelector("#promo-products-save")?.addEventListener("click", async () => {
          errBox.classList.add("hidden");
          const ids = [...selected];
          if (!ids.length) {
            const msg = t("Pilih minimal satu produk untuk cakupan produk tertentu");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error");
            return;
          }
          const btn = modal.querySelector("#promo-products-save");
          setButtonLoading(btn, true);
          try {
            await api(`/promos/${promo.id}`, { method: "PUT", body: { scope: "products", product_ids: ids } });
            toast(t("Produk promo berhasil diperbarui"), "success");
            close();
            await load();
          } catch (err) {
            const msg = err.message || t("Gagal menyimpan promo");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error");
            setButtonLoading(btn, false);
          }
        });
        loadProducts();
      },
    });
  };

  const openPromoForm = async (promo = null) => {
    let productOptions = [];
    try { productOptions = await fetchAllPages("/products", {}, { key: "products" }); } catch { productOptions = []; }
    const isPercent = !promo || promo.discount_type === "percent";
    const kindValue = promo?.kind === "duration" ? "duration" : "voucher";
    const scopeValue = promo?.scope === "products" ? "products" : "all";
    const selectedIds = new Set(promo?.product_ids || []);
    const productOpts = productOptions.map((p) => `<option value="${esc(p.id)}" ${selectedIds.has(p.id) ? "selected" : ""}>${esc(p.name)}${p.sku ? ` (${esc(p.sku)})` : ""}</option>`).join("");
    const body = `<form id="promo-form" class="stack" novalidate>
      <div id="promo-form-error" class="form-error hidden"></div>
      <div class="form-grid">
        <div class="field"><label class="label">${esc(t("Jenis Promo"))} *</label><select class="select" name="kind" required>
          <option value="voucher" ${kindValue === "voucher" ? "selected" : ""}>${esc(t("Voucher (pakai kode)"))}</option>
          <option value="duration" ${kindValue === "duration" ? "selected" : ""}>${esc(t("Durasi (otomatis tanpa kode)"))}</option>
        </select><span class="help">${esc(t("Promo durasi langsung memotong harga di katalog dan otomatis diterapkan saat checkout."))}</span></div>
        <div class="field" id="promo-code-field"><label class="label">${esc(t("Kode Promo"))} *</label><input class="input" name="code" ${kindValue === "voucher" ? "required" : ""} minlength="2" maxlength="40" value="${esc(promo?.code || "")}" placeholder="${esc(t("Contoh: HEMAT10"))}" style="text-transform:uppercase" autocomplete="off" data-label="${esc(t("Kode Promo"))}"></div>
        <div class="field"><label class="label">${esc(t("Nama Promo"))} *</label><input class="input" name="name" required minlength="2" maxlength="160" value="${esc(promo?.name || "")}" data-label="${esc(t("Nama Promo"))}"></div>
        <div class="field full"><label class="label">${esc(t("Deskripsi"))}</label><textarea class="textarea" name="description" rows="2" maxlength="500">${esc(promo?.description || "")}</textarea></div>
        <div class="field">
          <label class="flex items-center gap-2" style="min-height:42px"><input class="checkbox" type="checkbox" name="all_products" ${scopeValue === "all" ? "checked" : ""}> <span class="strong">${esc(t("Semua Produk"))}</span></label>
          <span class="help">${esc(t("Centang agar promo berlaku untuk semua produk. Kosongkan untuk memilih produk tertentu."))}</span>
        </div>
        <div class="field${scopeValue === "all" ? " hidden" : ""}" id="promo-products-field"><label class="label">${esc(t("Pilih Produk"))}</label><select class="select" name="product_ids" id="promo-products" multiple placeholder="${esc(t("Pilih produk..."))}">${productOpts}</select><span class="help">${esc(t("Promo hanya berlaku untuk produk yang dipilih."))}</span></div>
        <div class="field"><label class="label">${esc(t("Tipe Diskon"))} *</label><select class="select" name="discount_type" required>
          <option value="percent" ${isPercent ? "selected" : ""}>${esc(t("Persentase (%)"))}</option>
          <option value="fixed" ${!isPercent ? "selected" : ""}>${esc(t("Nominal Tetap (Rp)"))}</option>
        </select></div>
        <div class="field"><label class="label" id="promo-value-label">${esc(t("Nilai Diskon"))} *</label><input class="input" name="discount_value" type="number" min="0.01" step="0.01" ${isPercent ? "max=\"100\"" : ""} required value="${promo?.discount_value ?? ""}" data-label="${esc(t("Nilai Diskon"))}"></div>
        <div class="field"><label class="label">${esc(t("Minimal Pembelian"))}</label><input class="input" name="min_purchase" type="number" min="0" step="1" value="${promo?.min_purchase ?? 0}"></div>
        <div class="field" id="promo-max-discount-field"><label class="label">${esc(t("Maksimal Diskon"))}</label><input class="input" name="max_discount" type="number" min="0" step="1" value="${promo?.max_discount ?? ""}" placeholder="${esc(t("Opsional"))}"></div>
        <div class="field"><label class="label">${esc(t("Kuota Penggunaan"))}</label><input class="input" name="usage_limit" type="number" min="1" step="1" value="${promo?.usage_limit ?? ""}" placeholder="${esc(t("Opsional, kosongkan tanpa batas"))}"></div>
        <div class="field"><label class="label">${esc(t("Berlaku Mulai"))}</label><input class="input" name="starts_at" type="date" value="${esc(promo?.starts_at || "")}" autocomplete="off"></div>
        <div class="field"><label class="label">${esc(t("Berlaku Sampai"))}</label><input class="input" name="ends_at" type="date" value="${esc(promo?.ends_at || "")}" autocomplete="off"></div>
        <div class="field"><label class="label">${esc(t("Jam Mulai"))}</label><input class="input" name="start_time" type="time" value="${esc(promo?.start_time || "")}" autocomplete="off"><span class="help">${esc(t("Opsional, kosongkan untuk berlaku sepanjang hari"))}</span></div>
        <div class="field"><label class="label">${esc(t("Jam Selesai"))}</label><input class="input" name="end_time" type="time" value="${esc(promo?.end_time || "")}" autocomplete="off"></div>
        <div class="field full"><label class="flex items-center gap-2"><input type="checkbox" name="is_active" ${!promo || promo.is_active ? "checked" : ""}> ${esc(t("Aktifkan promo"))}</label></div>
      </div>
      <div class="alert small" style="margin:0">${esc(t("Promo durasi berlaku otomatis di katalog dan checkout. Promo voucher memerlukan kode saat checkout. Promo hanya berlaku selama aktif, dalam periode, jam berlaku, dan kuota masih tersedia."))}</div>
    </form>`;
    const fpInstances = [];
    showModal({
      title: promo ? t("Edit Promo") : t("Tambah Promo"),
      size: "modal-lg",
      body,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="promo-save-btn">${icon("save")} ${esc(t("Simpan"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        const form = modal.querySelector("#promo-form");
        const errBox = modal.querySelector("#promo-form-error");
        const kindSel = modal.querySelector('select[name="kind"]');
        const allProductsInput = modal.querySelector('input[name="all_products"]');
        const codeField = modal.querySelector("#promo-code-field");
        const productsField = modal.querySelector("#promo-products-field");
        const productSel = modal.querySelector("#promo-products");
        const typeSel = modal.querySelector('select[name="discount_type"]');
        const valueInput = modal.querySelector('input[name="discount_value"]');
        const valueLabel = modal.querySelector("#promo-value-label");
        const maxField = modal.querySelector("#promo-max-discount-field");
        const maxInput = modal.querySelector('input[name="max_discount"]');
        const codeInput = modal.querySelector('input[name="code"]');
        const startsInput = modal.querySelector('input[name="starts_at"]');
        const endsInput = modal.querySelector('input[name="ends_at"]');
        const startTimeInput = modal.querySelector('input[name="start_time"]');
        const endTimeInput = modal.querySelector('input[name="end_time"]');
        let productTS = null;
        const syncKind = () => {
          const duration = kindSel.value === "duration";
          codeField.classList.toggle("hidden", duration);
          codeInput.required = !duration;
          if (duration) codeInput.value = "";
        };
        const syncScope = () => {
          const specific = !allProductsInput.checked;
          productsField.classList.toggle("hidden", !specific);
          if (specific && productTS) setTimeout(() => productTS.refreshOptions(false), 0);
        };
        const syncType = () => {
          const fixed = typeSel.value === "fixed";
          maxField.classList.toggle("hidden", fixed);
          if (fixed) maxInput.value = "";
          valueLabel.textContent = fixed ? `${t("Nilai Diskon")} (Rp) *` : `${t("Nilai Diskon")} (%) *`;
          if (fixed) { valueInput.removeAttribute("max"); }
          else { valueInput.setAttribute("max", "100"); }
        };
        enhanceTomSelect(kindSel, { controlInput: null, onChange: syncKind });
        enhanceTomSelect(typeSel, { controlInput: null, onChange: syncType });
        enhanceTomSelect(productSel, { maxItems: null, placeholder: t("Pilih produk..."), searchField: ["text"], hideSelected: false, closeAfterSelect: false }).then((ts) => { productTS = ts; });
        syncKind();
        syncScope();
        syncType();
        (async () => {
          let fpFn = window.flatpickr || null;
          if (!fpFn) {
            try { fpFn = await ensureVendor("flatpickr"); }
            catch { return; }
          }
          if (!form.isConnected) return;
          const fpOpts = {
            dateFormat: "Y-m-d",
            allowInput: true,
            disableMobile: true,
            locale: state.lang === "en" ? "default" : FP_LOCALE_ID,
          };
          [startsInput, endsInput].forEach((el) => {
            const fp = fpFn(el, fpOpts);
            if (fp) fpInstances.push(fp);
          });
        })();
        const observer = new MutationObserver(() => {
          if (!modal.isConnected) {
            fpInstances.forEach((fp) => { try { fp.destroy(); } catch {} });
            fpInstances.length = 0;
            observer.disconnect();
          }
        });
        observer.observe(document.body, { childList: true });
        allProductsInput.addEventListener("change", syncScope);
        codeInput.addEventListener("input", () => {
          const pos = codeInput.selectionStart;
          codeInput.value = codeInput.value.toUpperCase();
          try { codeInput.setSelectionRange(pos, pos); } catch {}
        });
        modal.querySelector("#promo-save-btn").addEventListener("click", async () => {
          errBox.classList.add("hidden");
          const kind = kindSel.value;
          const scope = allProductsInput.checked ? "all" : "products";
          if (kind === "voucher") codeInput.value = codeInput.value.trim().toUpperCase();
          const ok = validateForm(form);
          if (!ok) return;
          const code = kind === "voucher" ? codeInput.value.trim() : null;
          if (kind === "voucher" && !/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(code || "")) {
            const msg = t("Kode promo hanya boleh berisi huruf, angka, tanda hubung, atau garis bawah");
            setFieldError(codeInput, msg);
            toast(msg, "error");
            codeInput.focus();
            return;
          }
          const rawProductIds = productTS ? productTS.getValue() : [...(productSel.selectedOptions || [])].map((o) => o.value);
          const productIds = Array.isArray(rawProductIds) ? rawProductIds : [rawProductIds].filter(Boolean);
          if (scope === "products" && !productIds.length) {
            const msg = t("Pilih minimal satu produk untuk cakupan produk tertentu");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error");
            return;
          }
          const discountType = typeSel.value;
          const discountValue = Number(valueInput.value);
          if (discountType === "percent" && discountValue > 100) {
            const msg = t("Diskon persentase maksimal 100%");
            setFieldError(valueInput, msg);
            toast(msg, "error");
            valueInput.focus();
            return;
          }
          const startsAt = String(startsInput.value || "").trim() || null;
          const endsAt = String(endsInput.value || "").trim() || null;
          if (startsAt && endsAt && endsAt < startsAt) {
            const msg = t("Tanggal berakhir harus sama atau setelah tanggal mulai");
            setFieldError(endsInput, msg);
            toast(msg, "error");
            endsInput.focus();
            return;
          }
          const startTime = String(startTimeInput?.value || "").trim() || null;
          const endTime = String(endTimeInput?.value || "").trim() || null;
          if ((startTime === null) !== (endTime === null)) {
            const msg = t("Isi jam mulai dan jam selesai secara bersamaan");
            setFieldError(startTime === null ? startTimeInput : endTimeInput, msg);
            toast(msg, "error");
            (startTime === null ? startTimeInput : endTimeInput)?.focus();
            return;
          }
          if (startTime && endTime && endTime <= startTime) {
            const msg = t("Jam berakhir harus setelah jam mulai");
            setFieldError(endTimeInput, msg);
            toast(msg, "error");
            endTimeInput?.focus();
            return;
          }
          const fd = new FormData(form);
          const payload = {
            kind,
            scope,
            product_ids: scope === "products" ? productIds : [],
            code,
            name: String(fd.get("name") || "").trim(),
            description: String(fd.get("description") || "").trim() || null,
            discount_type: discountType,
            discount_value: discountValue,
            min_purchase: String(fd.get("min_purchase") || "").trim() ? Number(fd.get("min_purchase")) : 0,
            max_discount: discountType === "percent" && String(fd.get("max_discount") || "").trim() ? Number(fd.get("max_discount")) : null,
            usage_limit: String(fd.get("usage_limit") || "").trim() ? Number(fd.get("usage_limit")) : null,
            starts_at: startsAt,
            ends_at: endsAt,
            start_time: startTime,
            end_time: endTime,
            is_active: Boolean(modal.querySelector('input[name="is_active"]').checked),
          };
          const btn = modal.querySelector("#promo-save-btn");
          setButtonLoading(btn, true);
          try {
            await api(promo ? `/promos/${promo.id}` : "/promos", {
              method: promo ? "PUT" : "POST",
              body: payload,
            });
            toast(t(promo ? "Promo berhasil diperbarui" : "Promo berhasil dibuat"), "success");
            close();
            await load();
          } catch (err) {
            const msg = err.message || t("Gagal menyimpan promo");
            errBox.textContent = msg;
            errBox.classList.remove("hidden");
            toast(msg, "error");
            setButtonLoading(btn, false);
          }
        });
      },
    });
  };

  container.innerHTML = `
    ${pageHeader(
      t("Promo"),
      t("Kelola kode promo, diskon, kuota, dan masa berlaku toko Anda."),
      `<div class="flex gap-1 flex-wrap"><button class="btn btn-secondary" id="export-promos-btn">${icon("download")} ${esc(t("Ekspor"))}</button><button class="btn btn-primary" id="add-promo-btn">${icon("plus")} ${esc(t("Tambah Promo"))}</button></div>`,
      { icon: "percent", badge: "EazZy Apps • " + t("Promo"), chips: [["percent", t("Diskon & kuota")], ["calendar", t("Berlaku")]] }
    )}
    <div class="card">
      <div class="card-body" style="padding-bottom:.75rem">
        <div class="catalog-toolbar" style="margin-bottom:.75rem">
          <div class="search-box">${icon("search")}<input class="input" id="promo-search" type="search" placeholder="${esc(t("Cari kode atau nama promo..."))}" value="${esc(search)}"></div>
          <select class="select" id="promo-status" style="width:auto;min-width:180px">
            <option value="">${esc(t("Semua Status"))}</option>
            <option value="active">${esc(t("Aktif"))}</option>
            <option value="scheduled">${esc(t("Terjadwal"))}</option>
            <option value="outside_hours">${esc(t("Di Luar Jam"))}</option>
            <option value="expired">${esc(t("Kedaluwarsa"))}</option>
            <option value="exhausted">${esc(t("Kuota Habis"))}</option>
            <option value="inactive">${esc(t("Nonaktif"))}</option>
          </select>
          <select class="select" id="promo-sort" style="width:auto;min-width:165px">
            <option value="newest">${esc(t("Terbaru"))}</option>
            <option value="oldest">${esc(t("Terlama"))}</option>
            <option value="ending_soon">${esc(t("Segera Berakhir"))}</option>
            <option value="discount_desc">${esc(t("Diskon Terbesar"))}</option>
            <option value="code_asc">${esc(t("Kode A-Z"))}</option>
            <option value="code_desc">${esc(t("Kode Z-A"))}</option>
          </select>
        </div>
        <div id="promo-summary"></div>
      </div>
      <div id="promo-table"></div>
    </div>`;
  renderIcons(container);
  renderSummary();
  bindTable();

  const searchInput = container.querySelector("#promo-search");
  searchInput?.addEventListener("input", (e) => {
    search = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { page = 1; load(); }, 300);
  });
  if (searchInput) {
    attachSearchSuggest(searchInput, {
      fetcher: async (q, signal) => {
        const res = await api(`/promos?search=${encodeURIComponent(q)}&limit=5`, { signal });
        return (res.promos || []).map((p) => ({
          label: `${p.code || t("Otomatis")} — ${p.name}`,
          sublabel: `${discountText(p)} • ${promoStatusLabel(p.status)}`,
          value: p.code || p.name,
        }));
      },
    });
  }
  const wireSelect = (sel, onChange, placeholder) => {
    if (!sel) return;
    selects.push(sel);
    sel.addEventListener("change", (e) => {
      if (e.target._tomSelect) return;
      onChange(e.target.value);
    });
    enhanceTomSelect(sel, { controlInput: null, placeholder, onChange });
  };
  wireSelect(container.querySelector("#promo-status"), (v) => { filterStatus = v || ""; page = 1; load(); }, t("Semua Status"));
  wireSelect(container.querySelector("#promo-sort"), (v) => { sort = v || "newest"; page = 1; load(); }, t("Urutkan Promo"));
  container.querySelector("#add-promo-btn")?.addEventListener("click", () => openPromoForm());
  container.querySelector("#export-promos-btn")?.addEventListener("click", async () => {
    try {
      const list = await fetchAllPages("/promos", {
        search: search.trim(),
        status: filterStatus,
        sort,
      }, { key: "promos" });
      const d = new Date();
      const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
      const metaLines = [
        `${t("Toko")}: ${state.store?.name || "-"}`,
        filterStatus ? `${t("Status")}: ${promoStatusLabel(filterStatus)}` : null,
        search ? `${t("Cari...")}: ${search}` : null,
      ].filter(Boolean);
      openTableExport({
        title: t("Daftar Promo"),
        subtitle: `${t("Jumlah data")}: ${list.length}`,
        metaLines,
        filename: `promo-${stamp}`,
        store: state.store,
        footerNotes: policyFootNotes(state.store),
        columns: [
          { label: t("Jenis Promo"), get: (p) => t(p.kind === "duration" ? "Promo durasi" : "Voucher") },
          { label: t("Kode"), get: (p) => p.code || t("Otomatis") },
          { label: t("Nama Promo"), key: "name" },
          { label: t("Cakupan Produk"), get: (p) => t(p.scope === "products" ? "Produk tertentu" : "Semua produk") },
          { label: t("Tipe Diskon"), get: (p) => t(p.discount_type === "percent" ? "Persentase (%)" : "Nominal Tetap (Rp)") },
          { label: t("Nilai Diskon"), get: (p) => p.discount_type === "percent" ? `${Number(p.discount_value || 0)}%` : rupiah(p.discount_value || 0) },
          { label: t("Min. Pembelian"), get: (p) => Number(p.min_purchase ?? 0), type: "currency", align: "right" },
          { label: t("Maks. Diskon"), get: (p) => Number(p.max_discount ?? 0), type: "currency", align: "right" },
          { label: t("Kuota"), get: (p) => p.usage_limit != null ? Number(p.usage_limit) : t("Tanpa batas") },
          { label: t("Terpakai"), get: (p) => Number(p.used_count ?? 0), type: "number", align: "right" },
          { label: t("Berlaku Mulai"), get: (p) => p.starts_at || "-" },
          { label: t("Berlaku Sampai"), get: (p) => p.ends_at || "-" },
          { label: t("Jam Mulai"), get: (p) => p.start_time || "-" },
          { label: t("Jam Selesai"), get: (p) => p.end_time || "-" },
          { label: t("Status"), get: (p) => promoStatusLabel(p.status) },
          { label: t("Aktif"), get: (p) => p.is_active ? t("Ya") : t("Tidak") },
        ],
        rows: list,
        defaults: { paper: "a4", orientation: "landscape" },
      });
    } catch (err) { toast(err.message || t("Gagal mengekspor promo"), "error"); }
  });

  await load();
}

async function renderReviews(container) {
  let reviews = [];
  let products = [];
  let summary = { total: 0, visible: 0, hidden: 0, average: 0 };
  let search = "";
  let filterProduct = "";
  let filterRating = "";
  let sort = "newest";
  let page = 1;
  let limit = 20;
  let meta = { page: 1, limit: 20, total: 0, pages: 1 };
  let seq = 0;
  let searchTimer = null;
  const selects = [];
  captureCleanup(() => {
    clearTimeout(searchTimer);
    seq++;
    selects.forEach((el) => destroyTomSelect(el));
    selects.length = 0;
  });

  const loadProducts = async () => {
    try {
      const res = await api("/products?page=1&limit=100");
      products = res.products || [];
    } catch {
      products = [];
    }
  };

  const buildQuery = () => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit), sort });
    if (search.trim()) params.set("search", search.trim());
    if (filterProduct) params.set("product_id", filterProduct);
    if (filterRating) params.set("rating", filterRating);
    return params.toString();
  };

  const load = async () => {
    const my = ++seq;
    try {
      const res = await api(`/reviews?${buildQuery()}`);
      if (my !== seq) return;
      reviews = res.reviews || [];
      summary = res.summary || summary;
      meta = res.meta || { page, limit, total: reviews.length, pages: 1 };
      page = Number(meta.page || page);
      if (!reviews.length && page > 1 && meta.pages < page) { page = Math.max(1, meta.pages); return load(); }
      renderSummary();
      bindTable();
    } catch (err) {
      if (my !== seq) return;
      toast(err.message || t("Gagal memuat ulasan"), "error");
    }
  };

  const renderSummary = () => {
    const box = container.querySelector("#reviews-summary");
    if (!box) return;
    box.innerHTML = `
      <div class="flex flex-wrap gap-2 items-center">
        <span class="badge badge-primary">${icon("star")} ${esc(t("Rata-rata Rating"))}: <strong>${Number(summary.average || 0).toFixed(1)}</strong> / 5</span>
        <span class="badge badge-neutral">${esc(t("Total Ulasan"))}: <strong>${Number(summary.total || 0)}</strong></span>
      </div>`;
    renderIcons(box);
  };

  const tableHtml = () => {
    if (!reviews.length) {
      return emptyState(
        t("Belum ada ulasan"),
        search || filterProduct || filterRating
          ? t("Coba ubah filter atau kata kunci pencarian.")
          : t("Pembeli dapat memberi rating setelah pesanan selesai melalui halaman Lacak Pesanan."),
        "star"
      );
    }
    return `<table>
      <thead><tr><th>${esc(t("Produk"))}</th><th>${esc(t("Pembeli"))}</th><th>${esc(t("Rating"))}</th><th>${esc(t("Ulasan"))}</th></tr></thead>
      <tbody>${reviews.map((r) => `<tr>
        <td><div class="strong">${esc(r.product_name || "-")}</div>${r.order_number ? `<div class="small muted">${esc(r.order_number)}</div>` : ""}</td>
        <td><div class="strong">${esc(r.reviewer_name || t("Pembeli"))}</div><div class="small muted">${esc(formatDate(r.created_at, true))}</div></td>
        <td>${ratingStars(r.rating, null)}</td>
        <td style="max-width:420px"><div class="small" style="white-space:pre-line">${r.comment ? esc(r.comment) : `<span class="muted">${esc(t("Tanpa komentar"))}</span>`}</div></td>
      </tr>`).join("")}</tbody>
    </table>`;
  };

  const bindTable = () => {
    const box = container.querySelector("#reviews-table");
    if (!box) return;
    const fallback = tableHtml();
    box.innerHTML = `<div class="table-wrap">${reviews.length ? `<div id="reviews-tabulator"></div>` : fallback}</div>
      <div id="reviews-pager">${meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("ulasan") }) : ""}</div>`;
    renderIcons(box);
    bindPager(box.querySelector("#reviews-pager"), meta, {
      onPage: (p) => { page = p; load(); },
      onSize: (n) => { limit = n; page = 1; load(); },
    });
    if (reviews.length) {
      enhanceTabulatorTable(box.querySelector("#reviews-tabulator"), {
        fallback,
        data: reviews,
        columns: [
          {
            title: t("Produk"), field: "product_name", minWidth: 180, cssClass: "ez-tab-wrap",
            formatter: (cell) => {
              const r = cell.getRow().getData();
              return `<div class="strong">${esc(r.product_name || "-")}</div>${r.order_number ? `<div class="small muted">${esc(r.order_number)}</div>` : ""}`;
            },
          },
          {
            title: t("Pembeli"), field: "reviewer_name", minWidth: 160,
            formatter: (cell) => {
              const r = cell.getRow().getData();
              return `<div class="strong">${esc(r.reviewer_name || t("Pembeli"))}</div><div class="small muted">${esc(formatDate(r.created_at, true))}</div>`;
            },
          },
          { title: t("Rating"), field: "rating", width: 130, sorter: "number", formatter: (cell) => ratingStars(cell.getValue(), null) },
          {
            title: t("Ulasan"), field: "comment", minWidth: 280, cssClass: "ez-tab-wrap",
            formatter: (cell) => {
              const r = cell.getRow().getData();
              return `<div class="small" style="white-space:pre-line;max-width:420px">${r.comment ? esc(r.comment) : `<span class="muted">${esc(t("Tanpa komentar"))}</span>`}</div>`;
            },
          },
        ],
      });
    }
  };

  container.innerHTML = `
    ${pageHeader(
      t("Ulasan"),
      t("Lihat rating dan ulasan pembeli untuk produk toko Anda."),
      "",
      { icon: "star", badge: "EazZy Apps • " + t("Ulasan"), chips: [["star", t("Rating & Ulasan")], ["shield-check", t("Pembeli Terverifikasi")]] }
    )}
    <div class="card">
      <div class="card-body" style="padding-bottom:.75rem">
        <div class="catalog-toolbar" style="margin-bottom:.75rem">
          <div class="search-box">${icon("search")}<input class="input" id="review-search" type="search" placeholder="${esc(t("Cari ulasan, produk, atau pembeli..."))}" value="${esc(search)}"></div>
          <select class="select" id="review-product" style="width:auto;min-width:190px"><option value="">${esc(t("Semua Produk"))}</option>${products.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select>
          <select class="select" id="review-rating" style="width:auto;min-width:150px">
            <option value="">${esc(t("Semua Rating"))}</option>
            ${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${n} ★</option>`).join("")}
          </select>
          <select class="select" id="review-sort" style="width:auto;min-width:160px">
            <option value="newest">${esc(t("Ulasan Terbaru"))}</option>
            <option value="oldest">${esc(t("Ulasan Terlama"))}</option>
            <option value="highest">${esc(t("Rating Tertinggi"))}</option>
            <option value="lowest">${esc(t("Rating Terendah"))}</option>
          </select>
        </div>
        <div class="small muted" style="margin-bottom:.65rem">${esc(t("Ulasan pelanggan bersifat permanen dan tidak dapat diubah, dihapus, atau disembunyikan."))}</div>
        <div id="reviews-summary"></div>
      </div>
      <div id="reviews-table"></div>
    </div>`;
  renderIcons(container);
  renderSummary();
  bindTable();

  const searchInput = container.querySelector("#review-search");
  searchInput?.addEventListener("input", (e) => {
    search = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { page = 1; load(); }, 300);
  });
  if (searchInput) {
    attachSearchSuggest(searchInput, {
      fetcher: async (q, signal) => {
        const res = await api(`/reviews?search=${encodeURIComponent(q)}&limit=5`, { signal });
        return (res.reviews || []).map((r) => ({
          label: `${r.reviewer_name || t("Pembeli")} — ${r.product_name || "-"}`,
          sublabel: `${"★".repeat(Number(r.rating || 0))}${r.comment ? ` • ${r.comment}` : ""}`,
          value: r.reviewer_name || r.product_name || "",
        }));
      },
    });
  }

  const wireSelect = (sel, initial, onChange, placeholder) => {
    if (!sel) return;
    selects.push(sel);
    sel.addEventListener("change", (e) => {
      if (e.target._tomSelect) return;
      onChange(e.target.value);
    });
    enhanceTomSelect(sel, {
      controlInput: null,
      placeholder,
      onChange: (value) => onChange(value),
    });
    if (initial) setSelectValue(sel, initial);
  };
  wireSelect(container.querySelector("#review-product"), filterProduct, (v) => { filterProduct = v || ""; page = 1; load(); }, t("Semua Produk"));
  wireSelect(container.querySelector("#review-rating"), filterRating, (v) => { filterRating = v || ""; page = 1; load(); }, t("Semua Rating"));
  wireSelect(container.querySelector("#review-sort"), sort, (v) => { sort = v || "newest"; page = 1; load(); }, t("Urutkan Ulasan"));

  await loadProducts();
  const productSel = container.querySelector("#review-product");
  if (productSel) {
    setTomSelectOptions(productSel, [
      { value: "", label: t("Semua Produk") },
      ...products.map((p) => ({ value: p.id, label: p.name })),
    ], { value: filterProduct || "", disabled: false });
  }
  await load();
}

/* ---------- Chat Inbox (Chat Toko / Chat Platform) ---------- */

function chatAvatarHtml(name, extraClass = "") {
  return `<div class="chat-inbox-avatar ${extraClass}">${esc(initials(name || t("Pengunjung")))}</div>`;
}

function chatMessageHtml(m) {
  const staff = m.sender_type === "staff";
  if (m.sender_type === "system") {
    return `<div class="chat-msg-system">${esc(m.body)}</div>`;
  }
  return `<div class="chat-msg ${staff ? "is-staff" : "is-visitor"}">
    <div class="chat-bubble">
      <div class="chat-msg-meta">
        <span class="chat-msg-name">${esc(staff ? (m.sender_name || t("Tim")) : (m.sender_name || t("Pengunjung")))}</span>
        <span>${esc(formatDate(m.created_at, true))}</span>
      </div>
      <div class="chat-msg-body">${esc(m.body)}</div>
    </div>
  </div>`;
}

function renderChatInbox(container, { scope }) {
  const isStore = scope === "store";
  const endpoint = isStore ? "/chat/store" : "/chat/platform";
  const title = isStore ? t("Chat Toko") : t("Chat Platform");
  const desc = isStore
    ? t("Layani pertanyaan pengunjung yang ditujukan ke toko Anda.")
    : t("Layani pertanyaan pengunjung yang ditujukan ke platform EazZy Apps.");
  const initialConv = new URLSearchParams(location.search).get("conversation") || "";

  let page = 1;
  let limit = 20;
  let search = "";
  let unreadFilter = "";
  let sort = "newest";
  let conversations = [];
  let meta = { page: 1, limit: 20, total: 0, pages: 1 };
  let activeId = initialConv || null;
  if (activeId) state.activeChatId = activeId;
  let activeDetail = null;
  let activeMessages = [];
  let activeSeen = new Set();
  let listSeq = 0;
  let detailSeq = 0;
  let searchTimer = null;
  let disposed = false;
  let pollBusy = false;
  let tickCount = 0;

  container.innerHTML = `
    ${pageHeader(
      title,
      desc,
      "",
      {
        icon: isStore ? "message-square" : "messages-square",
        badge: "EazZy Apps • " + title,
        chips: [
          ["messages-square", isStore ? t("Pelanggan toko") : t("Pengunjung platform")],
          ["shield-check", isStore ? t("Hanya toko Anda") : t("Admin & master")],
        ],
      }
    )}
    <div class="card chat-inbox">
      <aside class="chat-inbox-list">
        <div class="chat-inbox-list-head">
          <div class="search-box">
            ${icon("search")}
            <input id="chat-search" class="input" type="search" placeholder="${esc(t("Cari percakapan..."))}" aria-label="${esc(t("Cari percakapan..."))}" autocomplete="off">
          </div>
          <div class="chat-inbox-filters">
            <select id="chat-unread-filter" class="select" aria-label="${esc(t("Status"))}">
              <option value="">${esc(t("Semua"))}</option>
              <option value="1">${esc(t("Belum dibaca"))}</option>
            </select>
            <select id="chat-sort" class="select" aria-label="${esc(t("Urutkan"))}">
              <option value="newest">${esc(t("Terbaru"))}</option>
              <option value="oldest">${esc(t("Terlama"))}</option>
              <option value="name">${esc(t("Nama A-Z"))}</option>
            </select>
          </div>
        </div>
        <div class="chat-list-body" id="chat-list-body"></div>
        <div class="chat-list-pager" id="chat-list-pager"></div>
      </aside>
      <section class="chat-inbox-thread" id="chat-thread"></section>
    </div>`;
  renderIcons(container);

  const listBody = () => container.querySelector("#chat-list-body");
  const listPager = () => container.querySelector("#chat-list-pager");
  const threadEl = () => container.querySelector("#chat-thread");

  const updateUrl = () => {
    const url = new URL(location.href);
    if (activeId) url.searchParams.set("conversation", activeId);
    else url.searchParams.delete("conversation");
    history.replaceState({}, "", url.pathname + (url.search ? url.search : "") + url.hash);
  };

  const updateListActiveDom = () => {
    container.querySelectorAll("[data-conv]").forEach((btn) => {
      const on = btn.dataset.conv === activeId;
      btn.classList.toggle("active", on);
      if (on) btn.setAttribute("aria-current", "true");
      else btn.removeAttribute("aria-current");
    });
  };

  const updateConversationInList = (conv) => {
    if (!conv?.id) return;
    const idx = conversations.findIndex((c) => c.id === conv.id);
    if (idx >= 0) conversations[idx] = { ...conversations[idx], ...conv };
  };

  const renderList = () => {
    const body = listBody();
    if (!body) return;
    if (!conversations.length) {
      body.innerHTML = `<div class="chat-list-empty">${emptyState(
        t("Belum ada percakapan"),
        (search.trim() || unreadFilter) ? t("Tidak ada percakapan yang cocok") : t("Percakapan pengunjung akan muncul di sini."),
        "message-square"
      )}</div>`;
      renderIcons(body);
      const pagerEl = listPager();
      if (pagerEl) pagerEl.innerHTML = "";
      return;
    }
    body.innerHTML = conversations.map((c) => {
      const name = c.visitor_name || t("Pengunjung");
      const subParts = [
        c.visitor_contact || "",
        c.order_number ? `${t("Pesanan")} ${c.order_number}` : "",
      ].filter(Boolean);
      const unread = Number(c.unread_count || 0);
      return `<button type="button" class="chat-conv-item ${c.id === activeId ? "active" : ""}" data-conv="${esc(c.id)}" aria-current="${c.id === activeId ? "true" : "false"}">
        ${chatAvatarHtml(name)}
        <div class="chat-conv-main">
          <div class="chat-conv-top">
            <strong>${esc(name)}</strong>
            <span class="chat-conv-time">${esc(c.last_message_at ? formatDate(c.last_message_at, true) : formatDate(c.created_at))}</span>
          </div>
          <div class="chat-conv-sub">${esc(subParts.join(" • ") || t("Tanpa kontak"))}</div>
          <div class="chat-conv-preview-row">
            <span class="chat-conv-preview">${esc(c.last_message_preview || t("Belum ada pesan"))}</span>
            ${unread > 0 ? `<span class="chat-unread-badge">${unread > 99 ? "99+" : unread}</span>` : ""}
          </div>
        </div>
      </button>`;
    }).join("");
    body.querySelectorAll("[data-conv]").forEach((btn) => {
      btn.addEventListener("click", () => openConversation(btn.dataset.conv));
    });
    const pagerEl = listPager();
    if (pagerEl) {
      pagerEl.innerHTML = meta.total ? pagerHtml(meta, { pageSizes: [10, 20, 50, 100], label: t("percakapan"), compact: true }) : "";
      bindPager(pagerEl, meta, {
        onPage: (p) => { page = p; loadList(); },
        onSize: (n) => { limit = n; page = 1; loadList(); },
      });
    }
  };

  const loadList = async ({ silent = false } = {}) => {
    const my = ++listSeq;
    const body = listBody();
    if (!silent && body && !conversations.length) {
      body.innerHTML = `<div class="chat-list-loading"><div class="spinner"></div></div>`;
    }
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", String(limit));
      if (search.trim()) params.set("q", search.trim());
      if (unreadFilter === "1") params.set("unread", "true");
      params.set("sort", sort);
      const res = await api(`${endpoint}/conversations?${params.toString()}`);
      if (disposed || my !== listSeq) return;
      conversations = res.conversations || [];
      meta = res.meta || { page, limit, total: conversations.length, pages: 1 };
      page = Number(meta.page || page);
      if (!conversations.length && page > 1 && Number(meta.pages || 1) < page) {
        page = Math.max(1, Number(meta.pages || 1));
        return loadList({ silent });
      }
      renderList();
    } catch (err) {
      if (disposed || my !== listSeq) return;
      if (!silent) {
        toast(err?.message || t("Gagal memuat percakapan"), "error");
        if (body) body.innerHTML = `<div class="chat-list-empty">${emptyState(t("Gagal memuat data"), err?.message || t("Terjadi kesalahan"), "alert-triangle")}</div>`;
        renderIcons(body);
      }
    }
  };

  const threadHeaderHtml = (detail) => {
    const conv = detail.conversation || {};
    const name = conv.visitor_name || t("Pengunjung");
    const metaParts = [
      conv.visitor_contact || "",
      conv.order_number ? `${t("Pesanan")} ${conv.order_number}` : "",
    ].filter(Boolean);
    const count = activeMessages.length;
    return `<header class="chat-thread-head">
      <div class="flex items-center gap-2 min-w-0">
        ${chatAvatarHtml(name, "chat-inbox-avatar-lg")}
        <div class="min-w-0">
          <h3 id="chat-thread-name">${esc(name)}</h3>
          <div class="small muted" id="chat-thread-sub">${esc(metaParts.join(" • ") || t("Tanpa kontak"))}</div>
        </div>
      </div>
      <div class="chat-thread-head-meta">
        <span class="badge badge-neutral" id="chat-thread-count">${esc(t("{count} pesan", { count }))}</span>
        <span class="small muted">${esc(t("Terakhir aktif"))}: ${esc(formatDate(conv.last_message_at || conv.created_at, true))}</span>
      </div>
    </header>`;
  };

  const updateThreadHeader = () => {
    if (!activeDetail) return;
    const thread = threadEl();
    if (!thread) return;
    const conv = activeDetail.conversation || {};
    const name = conv.visitor_name || t("Pengunjung");
    const metaParts = [
      conv.visitor_contact || "",
      conv.order_number ? `${t("Pesanan")} ${conv.order_number}` : "",
    ].filter(Boolean);
    const nameEl = thread.querySelector("#chat-thread-name");
    const subEl = thread.querySelector("#chat-thread-sub");
    const countEl = thread.querySelector("#chat-thread-count");
    if (nameEl) nameEl.textContent = name;
    if (subEl) subEl.textContent = metaParts.join(" • ") || t("Tanpa kontak");
    if (countEl) countEl.textContent = t("{count} pesan", { count: activeMessages.length });
  };

  const renderThreadMessages = ({ scroll = false } = {}) => {
    const thread = threadEl();
    if (!thread) return;
    const box = thread.querySelector("#chat-thread-messages");
    if (!box) return;
    if (!activeMessages.length) {
      box.innerHTML = `<div class="chat-thread-empty">${icon("message-square", "h-10 w-10")}<div class="strong">${esc(t("Belum ada pesan"))}</div><p class="small muted" style="margin:0">${esc(t("Pesan pengunjung akan tampil di sini."))}</p></div>`;
      renderIcons(box);
      return;
    }
    box.innerHTML = activeMessages.map(chatMessageHtml).join("");
    if (scroll) requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
  };

  const markReadActive = async () => {
    const id = activeId;
    if (!id) return;
    try {
      await api(`${endpoint}/conversations/${id}/read`, { method: "POST" });
      if (disposed || activeId !== id) return;
      if (activeDetail?.conversation) {
        activeDetail.conversation = { ...activeDetail.conversation, unread_count: 0 };
        updateConversationInList(activeDetail.conversation);
        renderList();
      }
      window.dispatchEvent(new Event("eaz:chat-update"));
    } catch {}
  };

  const wireReplyForm = () => {
    const thread = threadEl();
    const form = thread?.querySelector("#chat-reply-form");
    if (!form) return;
    const input = form.querySelector("#chat-reply-input");
    const btn = form.querySelector("#chat-reply-send");
    const btnLabel = btn?.querySelector("span");
    input?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
      }
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!activeId) return;
      if (!validateForm(form)) return;
      const message = String(input?.value || "").trim();
      if (!message) { toast(t("Pesan wajib diisi"), "error"); return; }
      if (message.length > 2000) { toast(t("Pesan maksimal 2000 karakter"), "error"); return; }
      const convId = activeId;
      btn.disabled = true;
      if (btnLabel) btnLabel.textContent = t("Mengirim...");
      try {
        const res = await api(`${endpoint}/conversations/${convId}/messages`, {
          method: "POST",
          body: { message },
        });
        if (disposed || activeId !== convId) return;
        if (res.message) {
          activeMessages.push(res.message);
          activeSeen.add(res.message.id);
        }
        if (res.conversation) {
          activeDetail = activeDetail || { conversation: res.conversation, messages: activeMessages };
          activeDetail.conversation = res.conversation;
          updateConversationInList(res.conversation);
        }
        if (input) input.value = "";
        updateThreadHeader();
        renderThreadMessages({ scroll: true });
        renderList();
        toast(t("Pesan berhasil dikirim"), "success");
        window.dispatchEvent(new Event("eaz:chat-update"));
      } catch (err) {
        if (!disposed) toast(err?.message || t("Gagal mengirim pesan"), "error");
      } finally {
        if (!disposed) {
          btn.disabled = false;
          if (btnLabel) btnLabel.textContent = t("Kirim");
        }
      }
    });
  };

  const renderThread = () => {
    const thread = threadEl();
    if (!thread) return;
    if (!activeId) {
      thread.innerHTML = `<div class="chat-thread-empty chat-thread-placeholder">
        ${icon("messages-square", "h-12 w-12")}
        <div class="strong">${esc(t("Pilih percakapan"))}</div>
        <p class="small muted" style="margin:0">${esc(isStore ? t("Pilih percakapan di sebelah kiri untuk mulai membalas.") : t("Pilih percakapan platform di sebelah kiri untuk mulai membalas."))}</p>
      </div>`;
      renderIcons(thread);
      return;
    }
    if (!activeDetail) {
      thread.innerHTML = `<div class="chat-thread-placeholder"><div class="spinner"></div></div>`;
      return;
    }
    thread.innerHTML = `${threadHeaderHtml(activeDetail)}
      <div class="chat-thread-messages" id="chat-thread-messages" aria-live="polite"></div>
      <form id="chat-reply-form" class="chat-reply-form" novalidate>
        <div class="field grow">
          <label class="label" for="chat-reply-input">${esc(t("Balas pesan..."))} *</label>
          <textarea id="chat-reply-input" class="textarea" name="message" rows="2" required maxlength="2000" data-label="${esc(t("Pesan"))}" placeholder="${esc(t("Balas pesan..."))}"></textarea>
        </div>
        <button type="submit" class="btn btn-primary chat-reply-btn" id="chat-reply-send">${icon("send", "h-4 w-4")} <span>${esc(t("Kirim"))}</span></button>
      </form>`;
    renderIcons(thread);
    renderThreadMessages({ scroll: true });
    wireReplyForm();
  };

  function openConversation(id, { skipUrl = false } = {}) {
    if (!id) return;
    activeId = id;
    state.activeChatId = id;
    activeDetail = null;
    activeMessages = [];
    activeSeen = new Set();
    if (!skipUrl) updateUrl();
    updateListActiveDom();
    renderThread();
    const my = ++detailSeq;
    api(`${endpoint}/conversations/${id}`)
      .then(async (res) => {
        if (disposed || my !== detailSeq || activeId !== id) return;
        activeDetail = res;
        activeMessages = res.messages || [];
        activeSeen = new Set(activeMessages.map((m) => m.id));
        updateConversationInList(res.conversation);
        renderThread();
        renderList();
        if (Number(res.conversation?.unread_count || 0) > 0) await markReadActive();
      })
      .catch((err) => {
        if (disposed || my !== detailSeq || activeId !== id) return;
        toast(err?.message || t("Gagal memuat percakapan"), "error");
        activeId = null;
        if (state.activeChatId === id) state.activeChatId = null;
        activeDetail = null;
        activeMessages = [];
        updateUrl();
        renderThread();
        renderList();
      });
  }

  const pollActive = async ({ notify = true } = {}) => {
    if (disposed || !activeId || document.visibilityState === "hidden" || pollBusy) return;
    const id = activeId;
    pollBusy = true;
    try {
      const res = await api(`${endpoint}/conversations/${id}`);
      if (disposed || activeId !== id) return;
      const incoming = res.messages || [];
      const newOnes = incoming.filter((m) => !activeSeen.has(m.id));
      const prev = activeDetail?.conversation || {};
      const nextConv = res.conversation || {};
      const metaChanged = prev.last_message_at !== nextConv.last_message_at
        || prev.unread_count !== nextConv.unread_count
        || prev.visitor_name !== nextConv.visitor_name
        || prev.visitor_contact !== nextConv.visitor_contact
        || prev.order_number !== nextConv.order_number;
      activeDetail = res;
      for (const m of incoming) activeSeen.add(m.id);
      if (newOnes.length || incoming.length !== activeMessages.length) {
        activeMessages = incoming;
        renderThreadMessages({ scroll: newOnes.length > 0 });
        updateThreadHeader();
        updateConversationInList(nextConv);
        if (notify && newOnes.some((m) => m.sender_type === "visitor")) {
          const vm = newOnes.find((m) => m.sender_type === "visitor");
          notifyIncoming({
            kind: "chat",
            audience: "user",
            title: t("Pesan chat baru"),
            body: `${nextConv.visitor_name || t("Pengunjung")}: ${vm.body}`,
            timeout: 6000,
            dedupeKey: `chat:${vm.id}`,
          });
        }
        if (Number(nextConv.unread_count || 0) > 0) await markReadActive();
        else renderList();
        window.dispatchEvent(new Event("eaz:chat-update"));
      } else if (metaChanged) {
        updateThreadHeader();
        updateConversationInList(nextConv);
        if (Number(nextConv.unread_count || 0) > 0) await markReadActive();
        else renderList();
      }
    } catch {} finally {
      pollBusy = false;
    }
  };

  // Search & filters
  const searchInput = container.querySelector("#chat-search");
  searchInput?.addEventListener("input", (e) => {
    search = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { page = 1; loadList(); }, 300);
  });
  attachSearchSuggest(searchInput, {
    fetcher: async (q, signal) => {
      const res = await api(`${endpoint}/conversations?q=${encodeURIComponent(q)}&limit=5`, { signal });
      return (res.conversations || []).map((c) => ({
        label: c.visitor_name || t("Pengunjung"),
        sublabel: [c.visitor_contact, c.order_number, c.last_message_preview].filter(Boolean).join(" • "),
        value: c.visitor_name || c.visitor_contact || c.order_number || t("Pengunjung"),
      }));
    },
  });

  const wireSelect = (sel, onChange, placeholder) => {
    if (!sel) return;
    sel.addEventListener("change", (e) => {
      if (e.target._tomSelect) return;
      onChange(e.target.value);
    });
    enhanceTomSelect(sel, { controlInput: null, placeholder, onChange });
  };
  wireSelect(container.querySelector("#chat-unread-filter"), (v) => {
    unreadFilter = v || "";
    page = 1;
    loadList();
  }, t("Semua"));
  wireSelect(container.querySelector("#chat-sort"), (v) => {
    sort = v || "newest";
    page = 1;
    loadList();
  }, t("Terbaru"));

  const onPush = () => {
    if (disposed) return;
    pollActive({ notify: false });
    loadList({ silent: true });
  };
  window.addEventListener("eaz:push", onPush);

  const pollTimer = setInterval(async () => {
    if (disposed || document.visibilityState === "hidden") return;
    tickCount += 1;
    await pollActive();
    if (tickCount % 2 === 0) loadList({ silent: true });
  }, 5000);

  captureCleanup(() => {
    disposed = true;
    clearTimeout(searchTimer);
    clearInterval(pollTimer);
    listSeq++;
    detailSeq++;
    if (state.activeChatId === activeId) state.activeChatId = null;
    window.removeEventListener("eaz:push", onPush);
  });

  renderThread();
  loadList();
  if (activeId) openConversation(activeId, { skipUrl: true });
}

/* ---------- Analytics ---------- */

async function renderAnalytics(container) {
  let days = 30;
  let loadSeq = 0;
  let disposed = false;
  let chart = null;
  const selects = [];
  captureCleanup(() => {
    disposed = true;
    loadSeq++;
    try { chart?.destroy(); } catch {}
    chart = null;
    selects.forEach((el) => destroyTomSelect(el));
    selects.length = 0;
  });

  const sourceLabels = {
    direct: t("Langsung"),
    search: t("Pencarian"),
    social: t("Media Sosial"),
    internal: t("Internal"),
    referral: t("Rujukan"),
  };

  const destroyChart = () => {
    try { chart?.destroy(); } catch {}
    chart = null;
  };

  const sourcesHtml = (sources) => {
    if (!sources || !sources.length) {
      return `<div class="small muted">${esc(t("Belum ada data kunjungan"))}</div>`;
    }
    return `<div class="stack" style="gap:.65rem">${sources.map((s) => `<div>
      <div class="flex justify-between items-center gap-2 small">
        <strong>${esc(sourceLabels[s.source] || s.source)}</strong>
        <span class="muted">${Number(s.visits || 0)} • ${Number(s.share || 0)}%</span>
      </div>
      <div class="review-dist-bar" style="margin-top:.25rem"><span style="width:${Math.max(2, Math.min(100, Number(s.share || 0)))}%"></span></div>
    </div>`).join("")}</div>`;
  };

  const topHtml = (items) => {
    if (!items || !items.length) {
      return emptyState(
        t("Belum ada data kunjungan"),
        t("Kunjungan akan tercatat otomatis saat pengunjung membuka halaman toko publik."),
        "package",
      );
    }
    const storeSlug = state.store?.slug || "";
    return `<table>
      <thead><tr><th>${esc(t("Produk"))}</th><th class="text-right">${esc(t("Tampilan"))}</th><th class="text-right">${esc(t("Terjual"))}</th><th class="text-right">${esc(t("Pendapatan"))}</th></tr></thead>
      <tbody>${items.map((p) => `<tr>
        <td><div class="strong">${p.slug && storeSlug ? `<a class="link" href="/toko/${encodeURIComponent(storeSlug)}?product=${encodeURIComponent(p.slug)}" target="_blank" rel="noopener">${esc(p.name)}</a>` : esc(p.name)}</div></td>
        <td class="text-right">${Number(p.views || 0)}</td>
        <td class="text-right">${Number(p.quantity || 0)}</td>
        <td class="text-right">${rupiah(p.revenue || 0)}</td>
      </tr>`).join("")}</tbody>
    </table>`;
  };

  const mountTrafficChart = async (daily, token) => {
    const el = container.querySelector("#analytics-traffic-chart");
    if (!el) return;
    const hasData = (daily || []).some((d) => Number(d.visits || 0) + Number(d.product_views || 0) + Number(d.orders || 0) > 0);
    if (!hasData) {
      el.innerHTML = emptyState(
        t("Belum ada data kunjungan"),
        t("Kunjungan akan tercatat otomatis saat pengunjung membuka halaman toko publik."),
        "eye",
      );
      renderIcons(el);
      return;
    }
    const labels = daily.map((d) => formatChartLabel(d.date));
    const fallback = el.innerHTML;
    try {
      const ApexCharts = await ensureVendor("apexcharts");
      if (!el.isConnected || disposed || token !== loadSeq) return;
      const colors = {
        primary: cssVar("--primary", "#2563eb"),
        info: cssVar("--info", "#0284c7"),
        warning: cssVar("--warning", "#d97706"),
        text: cssVar("--text-muted", "#64748b"),
        grid: cssVar("--border", "#e2e8f0"),
      };
      const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.innerHTML = "";
      chart = new ApexCharts(el, {
        chart: {
          type: "line",
          height: 300,
          fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
          toolbar: { show: false },
          zoom: { enabled: false },
          animations: { enabled: !reduced },
        },
        series: [
          { name: t("Kunjungan"), data: daily.map((d) => Number(d.visits || 0)) },
          { name: t("Dilihat Produk"), data: daily.map((d) => Number(d.product_views || 0)) },
          { name: t("Pesanan"), data: daily.map((d) => Number(d.orders || 0)) },
        ],
        colors: [colors.primary, colors.info, colors.warning],
        dataLabels: { enabled: false },
        stroke: { curve: "smooth", width: 2.5 },
        grid: { borderColor: colors.grid, strokeDashArray: 4, padding: { left: 4, right: 8 } },
        legend: { position: "top", horizontalAlign: "left", labels: { colors: colors.text } },
        xaxis: {
          categories: labels,
          axisBorder: { show: false },
          axisTicks: { show: false },
          labels: { style: { colors: colors.text, fontSize: "11px" }, rotate: labels.length > 10 ? -35 : 0, hideOverlappingLabels: true },
        },
        yaxis: {
          min: 0,
          labels: { style: { colors: colors.text, fontSize: "11px" }, formatter: (v) => String(Math.round(Number(v || 0))) },
        },
        tooltip: {
          theme: document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
          shared: true,
          intersect: false,
        },
        markers: { size: 0, hover: { size: 5 } },
      });
      await chart.render();
      if (!el.isConnected || disposed || token !== loadSeq) {
        try { chart?.destroy(); } catch {}
        chart = null;
      }
    } catch (err) {
      console.warn("[apexcharts]", err);
      if (el.isConnected) el.innerHTML = fallback;
    }
  };

  const draw = (data) => {
    const s = data.summary || {};
    const rangeEl = container.querySelector("#analytics-range");
    if (rangeEl) rangeEl.textContent = `${data.period_start || ""} — ${data.period_end || ""}`;
    const summaryEl = container.querySelector("#analytics-summary");
    if (summaryEl) {
      summaryEl.innerHTML = `
        <div class="widget-card ez-db-card stat-card">
          <div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Kunjungan"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--blue stat-icon">${icon("eye", "h-5 w-5")}</span></div>
          <div class="stat-value ez-db-card-value">${Number(s.visits || 0)}</div>
          <div class="stat-sub">${esc(t("Konversi"))}: ${Number(s.conversion_rate || 0)}%</div>
        </div>
        <div class="widget-card ez-db-card stat-card">
          <div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Dilihat Produk"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--sky stat-icon">${icon("package", "h-5 w-5")}</span></div>
          <div class="stat-value ez-db-card-value">${Number(s.product_views || 0)}</div>
          <div class="stat-sub">${esc(t("Rata-rata Pesanan"))}: ${rupiah(s.avg_order_value || 0)}</div>
        </div>
        <div class="widget-card ez-db-card stat-card">
          <div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Pesanan"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--green stat-icon">${icon("clipboard-list", "h-5 w-5")}</span></div>
          <div class="stat-value ez-db-card-value">${Number(s.orders || 0)}</div>
          <div class="stat-sub">${esc(t("Toko Online"))}: ${Number(s.online_orders || 0)} • ${esc(t("Manual"))}: ${Number(s.manual_orders || 0)}</div>
        </div>
        <div class="widget-card ez-db-card stat-card">
          <div class="stat-top"><span class="stat-label ez-db-card-label">${esc(t("Pendapatan"))}</span><span class="ez-db-icon-badge ez-db-icon-badge--indigo stat-icon">${icon("wallet", "h-5 w-5")}</span></div>
          <div class="stat-value ez-db-card-value">${rupiah(s.revenue || 0)}</div>
          <div class="stat-sub">${Number(data.period_days || days)} ${esc(t("hari"))}</div>
        </div>`;
      renderIcons(summaryEl);
    }
    const sourcesEl = container.querySelector("#analytics-sources");
    if (sourcesEl) sourcesEl.innerHTML = sourcesHtml(data.traffic_sources || []);
    const topEl = container.querySelector("#analytics-top");
    if (topEl) {
      const topItems = data.top_products || [];
      if (topItems.length) {
        const source = topHtml(topItems);
        topEl.innerHTML = `<div class="table-wrap"><div id="analytics-top-tabulator"></div></div>`;
        renderIcons(topEl);
        enhanceHtmlTable(topEl.querySelector("#analytics-top-tabulator"), source);
      } else {
        topEl.innerHTML = topHtml([]);
        renderIcons(topEl);
      }
    }
    mountTrafficChart(data.daily || [], loadSeq);
  };

  const load = async () => {
    const token = ++loadSeq;
    destroyChart();
    const chartEl = container.querySelector("#analytics-traffic-chart");
    if (chartEl) chartEl.innerHTML = `<div class="page-loader"><div class="spinner"></div></div>`;
    try {
      const data = await api(`/analytics/summary?days=${days}`);
      if (disposed || token !== loadSeq) return;
      draw(data);
    } catch (err) {
      if (disposed || token !== loadSeq) return;
      toast(err.message || t("Gagal memuat data"), "error");
      if (chartEl) chartEl.innerHTML = `<div class="small muted">${esc(err.message || t("Gagal memuat data"))}</div>`;
    }
  };

  container.innerHTML = `
    ${pageHeader(
      t("Analitik"),
      t("Pantau kunjungan, minat produk, dan konversi toko {name}.", { name: state.store?.name || "" }),
      `<select class="select" id="analytics-days" style="width:auto;min-width:170px" aria-label="${esc(t("Periode"))}">
        <option value="7">${esc(t("7 hari terakhir"))}</option>
        <option value="30" selected>${esc(t("30 hari terakhir"))}</option>
        <option value="90">${esc(t("90 hari terakhir"))}</option>
      </select>`,
      { icon: "trending-up", badge: "EazZy Apps • " + t("Analitik"), chips: [["eye", t("Kunjungan")], ["package", t("Dilihat Produk")], ["trending-up", t("Konversi")]] }
    )}
    <div id="analytics-summary" class="grid grid-4 ez-analytics-stats"></div>
    <div class="grid" style="grid-template-columns:1.5fr 1fr;gap:1rem;margin-top:1rem">
      <div class="card">
        <div class="card-head"><h3>${esc(t("Trafik Kunjungan"))}</h3><span class="badge badge-neutral" id="analytics-range"></span></div>
        <div class="card-body"><div id="analytics-traffic-chart" class="sales-chart" role="img" aria-label="${esc(t("Grafik penjualan harian"))}"><div class="page-loader"><div class="spinner"></div></div></div></div>
      </div>
      <div class="card">
        <div class="card-head"><h3>${esc(t("Sumber Trafik"))}</h3></div>
        <div class="card-body" id="analytics-sources"></div>
      </div>
    </div>
    <div class="card" style="margin-top:1rem">
      <div class="card-head"><h3>${esc(t("Produk Terpopuler"))}</h3></div>
      <div class="card-body" id="analytics-top"></div>
    </div>
    <div class="small muted" style="margin-top:.85rem">${esc(t("Kunjungan akan tercatat otomatis saat pengunjung membuka halaman toko publik."))}</div>`;
  renderIcons(container);

  const daysSelect = container.querySelector("#analytics-days");
  if (daysSelect) {
    selects.push(daysSelect);
    daysSelect.addEventListener("change", (e) => {
      if (e.target._tomSelect) return;
      days = Number(e.target.value) || 30;
      load();
    });
    enhanceTomSelect(daysSelect, {
      controlInput: null,
      onChange: (value) => { days = Number(value) || 30; load(); },
    });
  }
  await load();
}

/* ---------- App Shell ---------- */

const VIEWS = {
  ringkasan: renderOverview,
  analitik: renderAnalytics,
  toko: renderStoreSettings,
  produk: renderProducts,
  kategori: renderCategories,
  promo: renderPromos,
  ulasan: renderReviews,
  pesanan: renderOrders,
  retur: renderReturns,
  pengeluaran: renderExpenses,
  pelanggan: renderCustomers,
  laporan: renderReports,
  pegawai: renderEmployees,
  akun: renderAccount,
  admin: renderAdminOverview,
  "admin-pesanan": renderAdminOrders,
  "admin-toko": renderAdminStores,
  "admin-pengguna": renderAdminUsers,
  "admin-log": renderAdminLogs,
  "chat-toko": (c) => renderChatInbox(c, { scope: "store" }),
  "chat-platform": (c) => renderChatInbox(c, { scope: "platform" }),
};

const VIEW_TITLES = {
  ringkasan: "Ringkasan", analitik: "Analitik", toko: "Toko Saya", produk: "Produk", kategori: "Kategori", promo: "Promo", ulasan: "Ulasan",
  pesanan: "Pesanan", retur: "Retur", pengeluaran: "Pengeluaran", pelanggan: "Pelanggan", laporan: "Laporan", pegawai: "Pengguna",
  akun: "Akun", admin: "Ringkasan Sistem", "admin-pesanan": "Pelacakan Pesanan",
  "admin-toko": "Semua Toko", "admin-pengguna": "Semua Pengguna", "admin-log": "Monitor Log",
  "chat-toko": "Chat Toko", "chat-platform": "Chat Platform",
};

export async function renderApp(root, ctx) {
  if (!state.user) {
    navigate(`/masuk?next=${encodeURIComponent(location.pathname + location.search)}`);
    return;
  }
  const role = state.user.role;
  const allowed = allowedViews(role, state.user);
  let view = ctx.view || (isAdminRole(role) ? "admin" : "ringkasan");
  if (!allowed.includes(view)) {
    root.innerHTML = `<div class="app-content"><div class="card card-pad">${emptyState(t("Akses ditolak"), t("Anda tidak memiliki izin untuk membuka halaman ini."), "shield-alert")}<div class="text-center"><a class="btn btn-primary" href="${isAdminRole(role) ? "/app/admin" : "/app/ringkasan"}">${esc(t("Kembali ke Aplikasi"))}</a></div></div></div>`;
    renderIcons(root);
    toast(t("Akses ditolak"), "error");
    return;
  }
  if (!isAdminRole(role)) {
    try {
      const data = await api("/store");
      state.store = data.store;
    } catch (err) {
      if (err.status === 401) return;
      toast(err.message || t("Gagal memuat data toko"), "error");
      return;
    }
  } else if (state.user.store_id) {
    try {
      const data = await api("/store");
      state.store = data.store;
    } catch {
      state.store = null;
    }
  } else {
    state.store = null;
  }
  try {
    await loadNotificationSettings();
  } catch {}

  const nav = sidebarNav(role, state.user);
  const navHtml = sidebarNavHtml(nav, view);

  const store = state.store;
  const storeAvatar = store?.logo_url
    ? `<div class="store-avatar"><img src="${esc(store.logo_url)}" alt=""></div>`
    : `<div class="store-avatar">${esc(initials(store?.name || state.user.full_name))}</div>`;

  root.innerHTML = `<div class="app-shell">
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-brand">
        <a class="brand" href="${isAdminRole(role) ? "/app/admin" : "/app/ringkasan"}"><img src="/assets/images/logo.svg?v=20270102c" alt=""><span>EazZy Apps</span></a>
      </div>
      <div class="sidebar-store">
        ${storeAvatar}
        <div><strong>${esc(store?.name || "Administrator")}</strong><span>${esc(roleLabel(role))}${state.user.role === "staff" && state.store ? "" : ""}</span></div>
      </div>
      <nav class="sidebar-nav" aria-label="${esc(t("Navigasi utama"))}">${navHtml}</nav>
      <div class="sidebar-foot">
        <button type="button" class="sidebar-link" id="logout-btn" style="width:100%;border:0;background:transparent;text-align:left">${icon("log-out")} <span>${esc(t("Keluar"))}</span></button>
      </div>
    </aside>
    <div class="app-main">
      <header class="topbar ez-header" id="app-topbar">
        <div class="ez-header__inner topbar-inner">
          <div class="topbar-title">
            <div class="topbar-sub">${esc(store?.name || t("Administrasi Sistem"))}</div>
            <div class="topbar-heading">${esc(t(VIEW_TITLES[view] || view))}</div>
          </div>
          <div class="ez-header__right">
            <div class="ez-header__actions topbar-actions">
              <a class="ez-header__link topbar-home" href="/" target="_blank" rel="noopener">${icon("globe", "ez-header__icon")} <span>${esc(t("Lihat Situs"))}</span></a>
              ${serverStatusBadge()}
              ${themeButton()}
              ${langSwitch()}
              <div class="user-chip ez-header__user"><div class="user-avatar">${esc(initials(state.user.full_name))}</div><span>${esc(state.user.full_name)}</span></div>
            </div>
          </div>
        </div>
      </header>
      <main class="app-content" id="view-root"><div class="page-loader"><div class="spinner"></div></div></main>
    </div>
  </div>
  <div class="dash-fab-overlay" id="dash-fab-overlay" hidden></div>
  <div class="dash-fab" id="dash-fab">
    <div class="dash-fab-panel" id="dash-fab-panel" role="dialog" aria-modal="true" aria-labelledby="dash-fab-title" hidden>
      <div class="dash-fab-panel-head">
        <button type="button" class="dash-fab-btn" id="dash-fab-back" aria-label="${esc(t("Kembali"))}" hidden>${icon("arrow-left")}</button>
        <span class="dash-fab-panel-title" id="dash-fab-title"></span>
        <button type="button" class="dash-fab-btn" id="dash-fab-close" aria-label="${esc(t("Tutup"))}">${icon("x")}</button>
      </div>
      <div class="dash-fab-search" id="dash-fab-search-wrap" role="search" hidden>
        <span class="dash-fab-search-icon">${icon("search")}</span>
        <input type="search" class="dash-fab-search-input" id="dash-fab-search" placeholder="${esc(t("Cari menu..."))}" aria-label="${esc(t("Cari menu"))}" autocomplete="off" />
      </div>
      <div class="dash-fab-grid" id="dash-fab-grid"></div>
    </div>
    <div class="dash-fab-radial" id="dash-fab-radial" hidden></div>
    <button type="button" class="dash-fab-toggle" id="dash-fab-toggle" aria-label="${esc(t("Buka menu navigasi"))}" aria-expanded="false" aria-controls="dash-fab-radial">
      ${icon("menu", "dash-fab-icon-menu")}${icon("x", "dash-fab-icon-close")}
    </button>
  </div>`;
  renderIcons(root);
  bindDashboardSidebar(root);
  root.querySelector("#logout-btn").addEventListener("click", logout);
  initDashboardFab(root, view, logout);
  initNotificationCenter(root);

  const viewRoot = root.querySelector("#view-root");
  applySeoMeta({ title: `${t(VIEW_TITLES[view] || view)} — ${state.store?.name || "EazZy Apps"}`, robots: "noindex, nofollow" });
  try {
    await VIEWS[view](viewRoot, ctx);
  } catch (err) {
    if (err.status === 401) return;
    const msg = err.message || t("Gagal memuat halaman");
    viewRoot.innerHTML = `<div class="card card-pad">${emptyState(t("Terjadi kesalahan"), msg, "alert-triangle")}</div>`;
    renderIcons(viewRoot);
    toast(msg, "error");
  }
}
