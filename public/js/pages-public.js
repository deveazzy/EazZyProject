import {
  api,
  loadBusinessCategories,
  navigate,
  state,
  t,
  esc,
  rupiah,
  formatDate,
  formatFileSize,
  renderIcons,
  toast,
  icon,
  showModal,
  closeModal,
  officialHeader,
  officialFooter,
  statusBadge,
  ratingStars,
  initials,
  paymentBadge,
  shipBadge,
  statusLabel,
  orderStatusLabel,
  orderHasPreorder,
  orderHasPhysicalItems,
  nonPhysicalInfoHtml,
  maxPreorderDays,
  paymentMethodTypeLabel,
  captureCleanup,
  scrollToHash,
  setButtonLoading,
  emptyState,
  validateForm,
  validateField,
  slugify,
  isAdminRole,
  ensureVendor,
  enhanceMasonry,
  destroyMasonry,
  enhanceGridLayouts,
  enhanceTomSelect,
  setSelectValue,
  setTomSelectOptions,
  destroyTomSelect,
  attachSearchSuggest,
  openShareModal,
  renderQrCode,
  sanitizeRichHtml,
  pagerHtml,
  bindPager,
  applySeoMeta,
} from "./core.js?v=20270102c";

function publicHeader() {
  const logged = !!state.user;
  const appHref = isAdminRole(state.user?.role) ? "/app/admin" : "/app/ringkasan";
  const navItems = logged
    ? [
        ["/#jelajah", t("Jelajah")],
        ["/#populer", t("Populer")],
        ["/#toko", t("Toko")],
        ["/lacak", t("Lacak Pesanan")],
        ["/donasi", t("Donasi")],
      ]
    : [
        ["/#fitur", t("Fitur")],
        ["/#cara-kerja", t("Cara Kerja")],
        ["/#peran", t("Peran")],
        ["/lacak", t("Lacak Pesanan")],
        ["/donasi", t("Donasi")],
      ];
  const nav = navItems.map(([href, label]) => {
    const active = href === "/donasi" && location.pathname === "/donasi";
    return `<a class="ez-header__link${active ? " is-active" : ""}" href="${href}"${active ? ' aria-current="page"' : ""}>${esc(label)}</a>`;
  }).join("");
  const mobileNav = navItems.map(([href, label]) => {
    const active = href === "/donasi" && location.pathname === "/donasi";
    return `<a class="ez-header__mobile-link${active ? " is-active" : ""}" href="${href}"${active ? ' aria-current="page"' : ""}>${esc(label)}</a>`;
  }).join("")
    + (logged
      ? `<a class="ez-header__mobile-link" href="${appHref}">${esc(t("Buka Aplikasi"))}</a>`
      : `<a class="ez-header__mobile-link" href="/masuk">${esc(t("Masuk"))}</a><a class="ez-header__mobile-link" href="/daftar">${esc(t("Daftar Gratis"))}</a>`);
  const actions = logged
    ? `<a class="btn btn-primary btn-sm ez-header__cta" href="${appHref}">${esc(t("Buka Aplikasi"))}</a>`
    : `<a class="btn btn-ghost btn-sm ez-header__cta" href="/masuk">${esc(t("Masuk"))}</a>
       <a class="btn btn-primary btn-sm ez-header__cta" href="/daftar">${esc(t("Daftar Gratis"))}</a>`;
  return officialHeader({ nav, mobileNav, actions });
}

function discoverProductCard(p) {
  const store = p.store || {};
  const storeSlug = store.slug || "";
  const productHref = `/toko/${encodeURIComponent(storeSlug)}?product=${encodeURIComponent(p.slug || "")}`;
  const img = productImage(p);
  const isPreorder = Boolean(p.is_preorder);
  const out = !isPreorder && Number(p.total_stock ?? 0) <= 0;
  const price = Number(p.price || 0);
  const comparePrice = Number(p.compare_price || 0);
  const promo = comparePrice > price && price >= 0;
  const discount = promo ? Math.max(0, Math.round((1 - price / comparePrice) * 100)) : 0;
  const storeMeta = [store.name, store.city].filter(Boolean).join(" • ");
  return `<article class="product-card" data-product-id="${esc(p.id)}">
    <a class="product-thumb" href="${productHref}" aria-label="${esc(p.name)}">
      ${img ? `<img src="${esc(img)}" alt="${esc(p.name)}" loading="lazy">` : `<div class="feature-icon" style="margin:0;background:transparent">${icon("image")}</div>`}
      ${promo ? `<span class="badge badge-danger">-${discount}%</span>` : p.is_featured ? `<span class="badge badge-primary">${esc(t("Unggulan"))}</span>` : ""}
      ${p.is_physical === false ? `<span class="badge badge-info ez-card-np">${esc(t("Non-fisik"))}</span>` : ""}
      ${isPreorder ? `<span class="badge badge-warning" style="left:auto;right:.55rem">${esc(t("Pre-order"))}</span>` : out ? `<span class="badge badge-danger" style="left:auto;right:.55rem">${esc(t("Habis"))}</span>` : ""}
    </a>
    <div class="product-card-body">
      <div class="product-cat">${esc(p.category?.name || t(store.category || "Produk"))}</div>
      <h3 class="product-name"><a href="${productHref}">${esc(p.name)}</a></h3>
      <div class="product-price">${rupiah(p.price)} ${promo ? `<s>${rupiah(p.compare_price)}</s>` : ""}</div>
      ${productRatingHtml(p)}
      <div class="small muted discover-store-line">${icon("store")} <span>${esc(storeMeta || t("Toko"))}</span></div>
      ${Number(p.sold_count || 0) > 0 ? `<div class="tiny muted">${esc(t("{count} terjual", { count: p.sold_count }))}</div>` : ""}
      <div class="product-card-foot">
        <a class="btn btn-primary btn-sm grow" href="${productHref}">${esc(t("Lihat Produk"))}</a>
      </div>
    </div>
  </article>`;
}

function discoverStoreCard(store) {
  const logo = store.logo_url
    ? `<img class="store-card-logo" src="${esc(store.logo_url)}" alt="${esc(store.name)}" loading="lazy">`
    : `<div class="store-card-logo">${esc((store.name || "T").slice(0, 1).toUpperCase())}</div>`;
  const meta = [t(store.category || ""), t(store.subcategory || ""), store.city].filter(Boolean).join(" • ");
  return `<article class="store-card">
    <div class="store-card-head">
      ${logo}
      <div class="store-card-title">
        <h3>${esc(store.name)}</h3>
        <div class="small muted">${esc(meta || t("Toko Online"))}</div>
      </div>
    </div>
    <p class="store-card-desc">${esc(store.description || t("Temukan produk pilihan dari toko ini."))}</p>
    <div class="store-card-foot">
      <span class="badge badge-neutral">${esc(t("{count} produk", { count: store.product_count ?? 0 }))}</span>
      <a class="btn btn-primary btn-sm" href="/toko/${encodeURIComponent(store.slug)}">${esc(t("Kunjungi Toko"))}</a>
    </div>
  </article>`;
}

function discoverProductGrid(items, emptyTitle, emptyDesc, emptyIcon) {
  if (!items || !items.length) {
    return `<div style="grid-column:1/-1">${emptyState(emptyTitle, emptyDesc, emptyIcon)}</div>`;
  }
  return items.map(discoverProductCard).join("");
}

function discoverSectionHead(title, desc, id) {
  return `<div class="ez-db-section-head">
      <h2 class="ez-db-section-title" id="${id}">${esc(title)}</h2>
      <span class="ez-db-section-line" aria-hidden="true"></span>
    </div>
    <p class="ez-db-section-desc mt-2">${esc(desc)}</p>`;
}

async function renderDiscoverLanding(root) {
  const appHref = isAdminRole(state.user?.role) ? "/app/admin" : "/app/ringkasan";
  const userName = state.user?.full_name || state.user?.email || "";
  root.innerHTML = `
    ${publicHeader()}
    <main class="ez-landing flex-1">
      <div class="container mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 md:pt-10 lg:px-8">
        <div id="discover-root"><div class="page-loader"><div class="spinner"></div></div></div>
      </div>
    </main>
    ${officialFooter()}`;
  renderIcons(root);

  let data = null;
  let filters = { q: "", category: "", businessCategory: "", city: "", sort: "popular" };
  let results = [];
  let resultPage = 1;
  let resultLimit = 12;
  let resultMeta = { page: 1, limit: 12, total: 0, pages: 1 };
  let resultSeq = 0;
  let storeSeq = 0;
  let storePage = 1;
  let storeLimit = 6;
  let storeMeta = { page: 1, limit: 6, total: 0, pages: 1 };
  let storeResults = [];
  let debounceTimer = null;
  let storeTimer = null;

  captureCleanup(() => {
    clearTimeout(debounceTimer);
    clearTimeout(storeTimer);
    resultSeq++;
    storeSeq++;
  });

  const load = async () => {
    const holder = root.querySelector("#discover-root");
    if (holder) holder.innerHTML = `<div class="page-loader"><div class="spinner"></div></div>`;
    try {
      data = await api("/public/discover");
    } catch (err) {
      toast(err.message || t("Gagal memuat halaman"), "error");
      if (holder) {
        holder.innerHTML = `<div class="card card-pad">
          ${emptyState(t("Gagal memuat data"), err.message || t("Terjadi kesalahan"), "alert-triangle")}
          <div class="flex justify-center"><button type="button" class="btn btn-primary" id="discover-retry">${esc(t("Coba Lagi"))}</button></div>
        </div>`;
        renderIcons(holder);
        holder.querySelector("#discover-retry")?.addEventListener("click", load);
      }
      return;
    }
    renderDiscoverShell();
  };

  const renderDiscoverShell = () => {
    const holder = root.querySelector("#discover-root");
    if (!holder) return;
    const stats = data.stats || { stores: 0, products: 0, categories: 0 };
    const categories = data.categories || [];
    const businessCategories = data.business_categories || [];
    const cities = data.cities || [];
    const promoSection = (data.promo || []).length
      ? `<section class="scroll-mt-28 mt-10" id="promo">
          ${discoverSectionHead(t("Promo & Diskon"), t("Produk dengan harga spesial dari seluruh toko."), "heading-promo")}
          <div class="product-grid mt-5">${discoverProductGrid(data.promo)}</div>
        </section>`
      : "";
    const featuredSection = (data.featured || []).length
      ? `<section class="scroll-mt-28 mt-10" id="unggulan">
          ${discoverSectionHead(t("Produk Unggulan"), t("Pilihan unggulan dari pemilik toko."), "heading-unggulan")}
          <div class="product-grid mt-5">${discoverProductGrid(data.featured)}</div>
        </section>`
      : "";

    holder.innerHTML = `
      <header class="ez-db-hero animate__animated animate__fadeIn relative overflow-hidden rounded-[2rem] border border-slate-800/80 bg-slate-950 text-white shadow-2xl shadow-slate-900/15">
        <div class="ez-db-hero-grid pointer-events-none absolute inset-0 opacity-25"></div>
        <div class="ez-db-glow-blue pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full"></div>
        <div class="ez-db-glow-indigo pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full"></div>
        <div class="relative z-10 px-6 py-9 sm:px-10 md:py-12 lg:px-12">
          <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-2 text-xs text-slate-400 sm:text-sm">
            <a href="/" class="transition-colors hover:text-white">${esc(t("Beranda"))}</a>
            <i data-lucide="chevron-right" class="h-3.5 w-3.5" aria-hidden="true"></i>
            <span class="text-slate-200">${esc(t("Jelajah"))}</span>
          </nav>
          <div class="mt-6 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div class="max-w-3xl">
              <p class="inline-flex items-center gap-2 rounded-full border border-blue-400/25 bg-blue-400/10 px-4 py-1.5 text-xs font-medium text-blue-200">
                <span class="flex h-2 w-2 rounded-full bg-blue-400"></span>
                ${esc(t("Etalase EazZy Apps"))}
              </p>
              <h1 class="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
                <span class="ez-db-gradient-text">${esc(t("Halo, {name}", { name: userName }))}</span>
              </h1>
              <p class="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">${esc(t("Jelajahi produk dan toko online di EazZy Apps, lalu lacak pesanan serta unggah bukti pembayaran."))}</p>
              <div class="mt-7 flex flex-wrap gap-3">
                <a href="${appHref}" class="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 transition-colors hover:bg-blue-400">${icon("layout-dashboard", "h-4 w-4")} ${esc(t("Buka Aplikasi"))}</a>
                <a href="/lacak" class="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-100 transition-colors hover:bg-white/10">${icon("package-search", "h-4 w-4")} ${esc(t("Lacak Pesanan"))}</a>
              </div>
            </div>
            <dl class="grid w-full grid-cols-1 gap-3 sm:grid-cols-3 lg:w-[30rem]">
              <div class="ez-db-hero-stat rounded-2xl border border-white/10 bg-white/5 p-4">
                <dt class="text-[0.7rem] font-medium uppercase tracking-wide text-slate-400">${esc(t("Toko Aktif"))}</dt>
                <dd class="mt-1.5 text-xl font-extrabold text-white">${stats.stores}</dd>
              </div>
              <div class="ez-db-hero-stat rounded-2xl border border-white/10 bg-white/5 p-4">
                <dt class="text-[0.7rem] font-medium uppercase tracking-wide text-slate-400">${esc(t("Produk"))}</dt>
                <dd class="mt-1.5 text-xl font-extrabold text-white">${stats.products}</dd>
              </div>
              <div class="ez-db-hero-stat rounded-2xl border border-white/10 bg-white/5 p-4">
                <dt class="text-[0.7rem] font-medium uppercase tracking-wide text-slate-400">${esc(t("Kategori"))}</dt>
                <dd class="mt-1.5 text-xl font-extrabold text-white">${stats.categories}</dd>
              </div>
            </dl>
          </div>
        </div>
      </header>

      <section class="scroll-mt-28 mt-8" id="jelajah">
        <div class="card card-pad">
          <div class="discover-toolbar">
            <div class="search-box">
              ${icon("search", "h-4 w-4")}
              <input class="input" id="discover-search" type="search" placeholder="${esc(t("Cari produk atau toko..."))}" aria-label="${esc(t("Cari produk atau toko..."))}">
            </div>
            <select class="select" id="discover-category" aria-label="${esc(t("Kategori"))}">
              <option value="">${esc(t("Semua Kategori"))}</option>
              ${categories.map((c) => `<option value="${esc(c.name)}">${esc(c.name)} (${c.product_count})</option>`).join("")}
            </select>
            <select class="select" id="discover-business" aria-label="${esc(t("Jenis usaha"))}">
              <option value="">${esc(t("Semua Jenis Usaha"))}</option>
              ${businessCategories.map((c) => `<option value="${esc(c.name)}">${esc(t(c.name))} (${c.store_count})</option>`).join("")}
            </select>
            <select class="select" id="discover-city" aria-label="${esc(t("Kota"))}">
              <option value="">${esc(t("Semua Kota"))}</option>
              ${cities.map((city) => `<option value="${esc(city)}">${esc(city)}</option>`).join("")}
            </select>
            <select class="select" id="discover-sort" aria-label="${esc(t("Urutkan"))}">
              <option value="popular">${esc(t("Terpopuler"))}</option>
              <option value="newest">${esc(t("Terbaru"))}</option>
              <option value="price_asc">${esc(t("Harga Terendah"))}</option>
              <option value="price_desc">${esc(t("Harga Tertinggi"))}</option>
              <option value="rating">${esc(t("Rating Tertinggi"))}</option>
            </select>
            <button type="button" class="btn btn-secondary btn-sm" id="discover-reset">${icon("rotate-ccw", "h-4 w-4")} ${esc(t("Reset"))}</button>
          </div>
          <div class="category-pills mt-3" id="discover-category-pills" aria-label="${esc(t("Kategori Populer"))}">
            <button type="button" class="chip active" data-cat="">${esc(t("Semua"))}</button>
            ${categories.map((c) => `<button type="button" class="chip" data-cat="${esc(c.name)}">${esc(c.name)} <span class="muted">${c.product_count}</span></button>`).join("")}
          </div>
        </div>
      </section>

      <div id="discover-default">
        <section class="scroll-mt-28 mt-10" id="populer">
          ${discoverSectionHead(t("Produk Populer"), t("Produk terlaris dari seluruh toko aktif."), "heading-populer")}
          <div class="product-grid mt-5">${discoverProductGrid(data.popular, t("Belum ada produk"), t("Produk dari toko aktif akan muncul di sini."), "package-search")}</div>
        </section>
        <section class="scroll-mt-28 mt-10" id="terbaru">
          ${discoverSectionHead(t("Produk Terbaru"), t("Produk yang baru ditambahkan oleh toko."), "heading-terbaru")}
          <div class="product-grid mt-5">${discoverProductGrid(data.newest, t("Belum ada produk"), t("Produk dari toko aktif akan muncul di sini."), "package-search")}</div>
        </section>
        ${promoSection}
        ${featuredSection}
      </div>

      <section class="scroll-mt-28 mt-10 discover-results discover-hidden" id="hasil">
        ${discoverSectionHead(t("Hasil Pencarian"), t("Gunakan pencarian dan filter di atas untuk menemukan produk."), "heading-hasil")}
        <p class="small muted mt-2" id="hasil-count"></p>
        <div id="discover-results" class="product-grid mt-5"></div>
        <div id="discover-results-pager" class="public-pager"></div>
      </section>

      <section class="scroll-mt-28 mt-10" id="toko">
        ${discoverSectionHead(t("Toko"), t("Toko online di EazZy Apps."), "heading-toko")}
        <div id="discover-stores" class="store-grid mt-5"></div>
        <div id="discover-stores-pager" class="public-pager"></div>
      </section>

      <section class="mt-10">
        <div class="cta-band ez-db-hero relative overflow-hidden rounded-[2rem] border border-slate-800/80 bg-slate-950 text-white shadow-2xl shadow-slate-900/15">
          <div class="ez-db-hero-grid pointer-events-none absolute inset-0 opacity-25"></div>
          <div class="ez-db-glow-blue pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full"></div>
          <div class="ez-db-glow-indigo pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full"></div>
          <div class="relative z-10 px-6 py-10 text-center sm:px-10 md:py-14">
            <h2 class="text-2xl font-extrabold tracking-tight sm:text-3xl">${esc(t("Kelola toko Anda dari dashboard"))}</h2>
            <p class="mx-auto mt-3 max-w-xl text-sm text-slate-300 sm:text-base">${esc(t("Tambahkan produk, atur mode online/offline dan pembayaran langsung ke toko, lalu pantau laporan penjualan."))}</p>
            <div class="mt-7 flex flex-wrap justify-center gap-3">
              <a href="${appHref}" class="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 transition-colors hover:bg-blue-400">${icon("layout-dashboard", "h-4 w-4")} ${esc(t("Buka Aplikasi"))}</a>
              <a href="/lacak" class="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-100 transition-colors hover:bg-white/10">${esc(t("Lacak Pesanan"))}</a>
            </div>
          </div>
        </div>
      </section>`;
    renderIcons(holder);
    enhanceGridLayouts(holder);

    const searchInput = holder.querySelector("#discover-search");
    const catSelect = holder.querySelector("#discover-category");
    const businessSelect = holder.querySelector("#discover-business");
    const citySelect = holder.querySelector("#discover-city");
    const sortSelect = holder.querySelector("#discover-sort");
    const resetBtn = holder.querySelector("#discover-reset");
    const pillsBox = holder.querySelector("#discover-category-pills");
    const defaultWrap = holder.querySelector("#discover-default");
    const resultsSection = holder.querySelector("#hasil");
    const resultsGrid = holder.querySelector("#discover-results");
    const resultsCount = holder.querySelector("#hasil-count");
    const resultsPager = holder.querySelector("#discover-results-pager");
    const storesBox = holder.querySelector("#discover-stores");
    const storesPager = holder.querySelector("#discover-stores-pager");

    const hasActiveFilters = () => !!(filters.q.trim() || filters.category || filters.businessCategory || filters.city || filters.sort !== "popular");

    const syncChips = () => {
      pillsBox?.querySelectorAll("[data-cat]").forEach((btn) => {
        btn.classList.toggle("active", (btn.dataset.cat || "") === (filters.category || ""));
      });
      setSelectValue(catSelect, filters.category || "");
      setSelectValue(businessSelect, filters.businessCategory || "");
      setSelectValue(citySelect, filters.city || "");
      setSelectValue(sortSelect, filters.sort);
    };

    captureCleanup(() => {
      destroyTomSelect(catSelect);
      destroyTomSelect(businessSelect);
      destroyTomSelect(citySelect);
      destroyTomSelect(sortSelect);
    });

    const onCategoryValue = (value) => {
      filters.category = value || "";
      syncChips();
      applyFilters();
    };
    const onBusinessValue = (value) => {
      filters.businessCategory = value || "";
      storePage = 1;
      loadStores();
      applyFilters();
    };
    const onCityValue = (value) => {
      filters.city = value || "";
      storePage = 1;
      loadStores();
      applyFilters();
    };
    enhanceTomSelect(catSelect, {
      placeholder: t("Semua Kategori"),
      onChange: onCategoryValue,
    }).then((ts) => {
      if (!ts || !holder.isConnected) return;
      setSelectValue(catSelect, filters.category || "");
    });
    enhanceTomSelect(businessSelect, {
      placeholder: t("Semua Jenis Usaha"),
      onChange: onBusinessValue,
    }).then((ts) => {
      if (!ts || !holder.isConnected) return;
      setSelectValue(businessSelect, filters.businessCategory || "");
    });
    enhanceTomSelect(citySelect, {
      placeholder: t("Semua Kota"),
      onChange: onCityValue,
    }).then((ts) => {
      if (!ts || !holder.isConnected) return;
      setSelectValue(citySelect, filters.city || "");
    });
    enhanceTomSelect(sortSelect, { controlInput: null }).then((ts) => {
      if (!ts || !holder.isConnected) return;
      setSelectValue(sortSelect, filters.sort);
    });

    const renderStores = () => {
      if (!storesBox) return;
      if (!storeResults.length) {
        const filtered = !!(filters.q.trim() || filters.city || filters.businessCategory);
        storesBox.innerHTML = `<div style="grid-column:1/-1">${emptyState(
          filtered ? t("Toko tidak ditemukan") : t("Belum ada toko aktif"),
          filtered ? t("Coba ubah kata kunci atau filter lokasi.") : t("Toko yang aktif akan muncul di sini."),
          "store"
        )}</div>`;
      } else {
        storesBox.innerHTML = storeResults.map(discoverStoreCard).join("");
      }
      renderIcons(storesBox);
      enhanceGridLayouts(storesBox);
      if (storesPager) {
        storesPager.innerHTML = pagerHtml(storeMeta, { pageSizes: [6, 12, 24], label: t("toko") });
        bindPager(storesPager, storeMeta, {
          onPage: (p) => { storePage = p; loadStores(); },
          onSize: (n) => { storeLimit = n; storePage = 1; loadStores(); },
        });
      }
    };

    const loadStores = async () => {
      if (!storesBox) return;
      const seq = ++storeSeq;
      if (!storeResults.length) {
        storesBox.innerHTML = `<div style="grid-column:1/-1" class="page-loader"><div class="spinner"></div></div>`;
      }
      const params = new URLSearchParams();
      params.set("page", String(storePage));
      params.set("limit", String(storeLimit));
      if (filters.q.trim()) params.set("q", filters.q.trim());
      if (filters.city.trim()) params.set("city", filters.city.trim());
      if (filters.businessCategory) params.set("business_category", filters.businessCategory);
      try {
        const res = await api(`/public/stores?${params.toString()}`);
        if (seq !== storeSeq) return;
        storeResults = res.stores || [];
        storeMeta = res.meta || { page: storePage, limit: storeLimit, total: storeResults.length, pages: 1 };
        storePage = Number(storeMeta.page || storePage);
        renderStores();
      } catch (err) {
        if (seq !== storeSeq) return;
        storeResults = [];
        storeMeta = { page: 1, limit: storeLimit, total: 0, pages: 1 };
        if (storesBox) {
          storesBox.innerHTML = `<div style="grid-column:1/-1">${emptyState(t("Gagal memuat toko"), err.message || t("Terjadi kesalahan"), "alert-triangle")}</div>`;
          renderIcons(storesBox);
        }
        if (storesPager) storesPager.innerHTML = "";
      }
    };

    const renderResults = () => {
      if (resultsGrid) {
        resultsGrid.innerHTML = discoverProductGrid(
          results,
          t("Produk tidak ditemukan"),
          t("Coba ubah kata kunci atau filter."),
          "package-search"
        );
        renderIcons(resultsGrid);
        enhanceGridLayouts(resultsGrid);
      }
      if (resultsCount) {
        resultsCount.textContent = t("{count} produk ditemukan", { count: resultMeta.total || 0 });
      }
      if (resultsPager) {
        resultsPager.innerHTML = results.length || resultMeta.total
          ? pagerHtml(resultMeta, { pageSizes: [12, 24, 48], label: t("produk") })
          : "";
        bindPager(resultsPager, resultMeta, {
          onPage: (p) => { resultPage = p; fetchResults(); },
          onSize: (n) => { resultLimit = n; resultPage = 1; fetchResults(); },
        });
      }
    };

    const fetchResults = async () => {
      const seq = ++resultSeq;
      const params = new URLSearchParams();
      if (filters.q.trim()) params.set("q", filters.q.trim());
      if (filters.category) params.set("category", filters.category);
      if (filters.businessCategory) params.set("business_category", filters.businessCategory);
      if (filters.city) params.set("city", filters.city);
      params.set("sort", filters.sort);
      params.set("page", String(resultPage));
      params.set("limit", String(resultLimit));
      if (resultsGrid) resultsGrid.innerHTML = `<div style="grid-column:1/-1" class="page-loader"><div class="spinner"></div></div>`;
      if (resultsCount) resultsCount.textContent = t("Memuat produk...");
      if (resultsPager) resultsPager.innerHTML = "";
      try {
        const res = await api(`/public/products?${params.toString()}`);
        if (seq !== resultSeq) return;
        results = res.items || [];
        resultMeta = res.meta || {
          page: resultPage,
          limit: resultLimit,
          total: Number(res.total || 0),
          pages: Math.max(1, Math.ceil(Number(res.total || 0) / resultLimit)),
        };
        resultPage = Number(resultMeta.page || resultPage);
        renderResults();
      } catch (err) {
        if (seq !== resultSeq) return;
        results = [];
        resultMeta = { page: 1, limit: resultLimit, total: 0, pages: 1 };
        if (resultsGrid) resultsGrid.innerHTML = "";
        if (resultsPager) resultsPager.innerHTML = "";
        if (resultsCount) resultsCount.textContent = "";
        toast(err.message || t("Gagal memuat produk"), "error");
      }
    };

    const applyFilters = () => {
      const active = hasActiveFilters();
      defaultWrap?.classList.toggle("discover-hidden", active);
      resultsSection?.classList.toggle("discover-hidden", !active);
      if (!active) {
        defaultWrap?.querySelectorAll(".product-grid").forEach((g) => {
          if (g._ezMasonry) { try { g._ezMasonry.layout(); } catch {} }
        });
        resultSeq++;
        results = [];
        resultMeta = { page: 1, limit: resultLimit, total: 0, pages: 1 };
        if (resultsGrid) { destroyMasonry(resultsGrid); resultsGrid.innerHTML = ""; }
        if (resultsPager) resultsPager.innerHTML = "";
        return;
      }
      resultPage = 1;
      fetchResults();
    };

    searchInput?.addEventListener("input", () => {
      filters.q = searchInput.value;
      clearTimeout(storeTimer);
      storeTimer = setTimeout(() => { storePage = 1; loadStores(); }, 320);
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(applyFilters, 320);
    });
    if (searchInput) {
      attachSearchSuggest(searchInput, {
        fetcher: async (q, signal) => {
          const [pRes, sRes] = await Promise.all([
            api(`/public/products?q=${encodeURIComponent(q)}&limit=5`, { signal }),
            api(`/public/stores?q=${encodeURIComponent(q)}&limit=4`, { signal }),
          ]);
          const products = (pRes.items || []).map((p) => ({
            label: p.name,
            sublabel: [t("Produk"), p.category?.name, rupiah(p.price)].filter(Boolean).join(" • "),
            value: p.name,
          }));
          const stores = (sRes.stores || []).map((st) => ({
            label: st.name,
            sublabel: [t("Toko"), st.city, t(st.category || ""), t(st.subcategory || "")].filter(Boolean).join(" • "),
            value: st.name,
          }));
          return [...products, ...stores];
        },
      });
    }
    catSelect?.addEventListener("change", () => {
      if (catSelect._tomSelect) return;
      filters.category = catSelect.value;
      syncChips();
      applyFilters();
    });
    businessSelect?.addEventListener("change", () => {
      if (businessSelect._tomSelect) return;
      filters.businessCategory = businessSelect.value;
      storePage = 1;
      syncChips();
      loadStores();
      applyFilters();
    });
    citySelect?.addEventListener("change", () => {
      if (citySelect._tomSelect) return;
      filters.city = citySelect.value;
      storePage = 1;
      loadStores();
      applyFilters();
    });
    sortSelect?.addEventListener("change", () => {
      filters.sort = sortSelect.value;
      applyFilters();
    });
    pillsBox?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cat]");
      if (!btn) return;
      filters.category = btn.dataset.cat || "";
      syncChips();
      applyFilters();
    });
    resetBtn?.addEventListener("click", () => {
      clearTimeout(debounceTimer);
      clearTimeout(storeTimer);
      resultSeq++;
      storeSeq++;
      filters = { q: "", category: "", businessCategory: "", city: "", sort: "popular" };
      if (searchInput) searchInput.value = "";
      syncChips();
      results = [];
      resultPage = 1;
      resultMeta = { page: 1, limit: resultLimit, total: 0, pages: 1 };
      storePage = 1;
      defaultWrap?.classList.remove("discover-hidden");
      resultsSection?.classList.add("discover-hidden");
      if (resultsGrid) { destroyMasonry(resultsGrid); resultsGrid.innerHTML = ""; }
      if (resultsPager) resultsPager.innerHTML = "";
      if (resultsCount) resultsCount.textContent = "";
      loadStores();
      toast(t("Filter direset"), "info", 2000);
    });

    syncChips();
    loadStores();
    if (location.hash) scrollToHash(location.hash);
  };

  await load();
}

export async function renderLanding(root) {
  if (state.user) {
    await renderDiscoverLanding(root);
    return;
  }
  root.innerHTML = `
    ${publicHeader()}
    <main class="ez-landing flex-1">
      <div class="container mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 md:pt-10 lg:px-8">
        <header class="ez-db-hero animate__animated animate__fadeIn relative overflow-hidden rounded-[2rem] border border-slate-800/80 bg-slate-950 text-white shadow-2xl shadow-slate-900/15">
          <div class="ez-db-hero-grid pointer-events-none absolute inset-0 opacity-25"></div>
          <div class="ez-db-glow-blue pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full"></div>
          <div class="ez-db-glow-indigo pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full"></div>
          <div class="ez-db-glow-cyan pointer-events-none absolute right-1/3 top-0 h-56 w-56 rounded-full"></div>
          <div class="relative z-10 px-6 py-9 sm:px-10 md:py-12 lg:px-12">
            <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-2 text-xs text-slate-400 sm:text-sm">
              <a href="/" class="transition-colors hover:text-white">${esc(t("Beranda"))}</a>
              <i data-lucide="chevron-right" class="h-3.5 w-3.5" aria-hidden="true"></i>
              <span class="text-slate-200">EazZy Apps</span>
            </nav>
            <div class="mt-6 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div class="max-w-3xl">
                <p class="inline-flex items-center gap-2 rounded-full border border-blue-400/25 bg-blue-400/10 px-4 py-1.5 text-xs font-medium text-blue-200">
                  <span class="flex h-2 w-2 rounded-full bg-blue-400"></span>
                  ${esc(t("Gratis untuk UMKM"))}
                </p>
                <div class="mt-5 flex items-start gap-4">
                  <span class="ez-db-hero-icon hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/30 sm:flex">
                    ${icon("store", "h-7 w-7")}
                  </span>
                  <div class="min-w-0">
                    <h1 class="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
                      <span class="ez-db-gradient-text">${esc(t("Toko online & manajemen bisnis dalam satu aplikasi"))}</span>
                    </h1>
                    <p class="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">${esc(t("EazZy Apps membantu UMKM membuat toko online, mengelola produk, pesanan, stok, pegawai, laporan penjualan, serta menerima pembayaran langsung ke toko — gratis, cepat, dan mudah."))}</p>
                  </div>
                </div>
                <ul class="mt-6 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <li class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                    ${icon("store", "h-3.5 w-3.5 text-blue-300")} ${esc(t("Toko online & offline (publik / private)"))}
                  </li>
                  <li class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                    ${icon("wallet", "h-3.5 w-3.5 text-emerald-300")} ${esc(t("Pembayaran langsung ke pemilik toko"))}
                  </li>
                  <li class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                    ${icon("package-search", "h-3.5 w-3.5 text-sky-300")} ${esc(t("Lacak pesanan & unggah bukti bayar"))}
                  </li>
                  <li class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                    ${icon("bar-chart-3", "h-3.5 w-3.5 text-indigo-300")} ${esc(t("Katalog, stok, laporan & ekspor"))}
                  </li>
                </ul>
                <div class="mt-7 flex flex-wrap gap-3">
                  <a href="/daftar" class="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 transition-colors hover:bg-blue-400">
                    ${icon("rocket", "h-4 w-4")} ${esc(t("Mulai Gratis"))}
                  </a>
                  <a href="/masuk" class="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-100 transition-colors hover:bg-white/10">
                    ${esc(t("Masuk"))}
                  </a>
                  <a href="/lacak" class="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-100 transition-colors hover:bg-white/10">
                    ${icon("package-search", "h-4 w-4")} ${esc(t("Lacak Pesanan"))}
                  </a>
                </div>
                <dl class="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div class="ez-db-hero-stat rounded-2xl border border-white/10 bg-white/5 p-4">
                    <dt class="text-[0.7rem] font-medium uppercase tracking-wide text-slate-400">${esc(t("Peran"))}</dt>
                    <dd class="mt-1.5 text-xl font-extrabold text-white">2</dd>
                    <span class="text-xs text-slate-400">${esc(t("Pemilik usaha & pegawai"))}</span>
                  </div>
                  <div class="ez-db-hero-stat rounded-2xl border border-white/10 bg-white/5 p-4">
                    <dt class="text-[0.7rem] font-medium uppercase tracking-wide text-slate-400">${esc(t("Mode Toko"))}</dt>
                    <dd class="mt-1.5 text-xl font-extrabold text-white">Online / Offline</dd>
                    <span class="text-xs text-slate-400">${esc(t("Publik atau private"))}</span>
                  </div>
                  <div class="ez-db-hero-stat rounded-2xl border border-white/10 bg-white/5 p-4">
                    <dt class="text-[0.7rem] font-medium uppercase tracking-wide text-slate-400">${esc(t("Biaya"))}</dt>
                    <dd class="mt-1.5 text-xl font-extrabold text-white">Rp 0</dd>
                    <span class="text-xs text-slate-400">${esc(t("Tanpa biaya langganan & potongan"))}</span>
                  </div>
                </dl>
              </div>
              <div class="hero-visual min-w-0 lg:w-[24rem]">
                <div class="mock-window">
                  <div class="mock-bar"><span></span><span></span><span></span></div>
                  <div class="mock-body">
                    <div class="mock-row">
                      <div class="mock-icon">${icon("shopping-bag", "h-4 w-4")}</div>
                      <div><strong>${esc(t("Pesanan baru"))} #ORD-20261231</strong><span>${esc(t("2 item • Baru saja"))}</span></div>
                      <div class="mock-metric">+ Rp 36.000</div>
                    </div>
                    <div class="mock-row">
                      <div class="mock-icon">${icon("wallet", "h-4 w-4")}</div>
                      <div><strong>${esc(t("Pembayaran langsung ke toko"))}</strong><span>${esc(t("Transfer / QRIS • bukti diunggah"))}</span></div>
                      <div class="mock-metric">${esc(t("Dikonfirmasi"))}</div>
                    </div>
                    <div class="mock-row">
                      <div class="mock-icon">${icon("store", "h-4 w-4")}</div>
                      <div><strong>${esc(t("Toko publik"))}</strong><span>${esc(t("Tampil di pencarian publik"))}</span></div>
                      <div class="mock-metric">${esc(t("Online"))}</div>
                    </div>
                    <div class="mock-row">
                      <div class="mock-icon">${icon("bar-chart-3", "h-4 w-4")}</div>
                      <div><strong>${esc(t("Laporan penjualan"))}</strong><span>${esc(t("30 hari terakhir"))}</span></div>
                      <div class="mock-metric">+18%</div>
                    </div>
                  </div>
                </div>
                <div class="floating-card">
                  <span class="ez-db-icon-badge ez-db-icon-badge--green">${icon("wallet", "h-4 w-4")}</span>
                  <div><strong>${esc(t("Tanpa dana ditampung platform"))}</strong><span>${esc(t("Pembayaran langsung ke pemilik toko"))}</span></div>
                </div>
              </div>
            </div>
          </div>
        </header>

        <section class="scroll-mt-28 mt-10" id="fitur" aria-labelledby="heading-fitur">
          <div class="ez-db-section-head">
            <h2 class="ez-db-section-title" id="heading-fitur">${esc(t("Fitur Lengkap"))}</h2>
            <span class="ez-db-section-line" aria-hidden="true"></span>
          </div>
          <p class="ez-db-section-desc mt-3">${esc(t("Satu aplikasi untuk seluruh operasional toko Anda."))}</p>
          <ul class="ez-db-features mt-5">
            ${[
              ["store", "Toko Online & Offline", "Toko online tampil di pencarian publik dan website; mode offline bersifat private untuk pemakaian internal tanpa muncul di pencarian.", "blue"],
              ["package", "Katalog & Inventori", "Kelola produk, kategori, varian, gambar, harga, SKU, dan stok dengan mudah.", "indigo"],
              ["wallet", "Pembayaran Langsung ke Toko", "Atur metode transfer bank, QRIS, e-wallet, COD, dan instruksi pembayaran sendiri — platform tidak menampung dana atau mengambil potongan.", "emerald"],
              ["package-search", "Lacak Pesanan & Bukti Bayar", "Pembeli dapat melacak pesanan, melihat instruksi pembayaran, mengunggah bukti bayar, dan penjual mengonfirmasi pembayaran.", "sky"],
              ["message-circle", "FAQ & Kebijakan Toko", "Tampilkan FAQ serta kebijakan pengiriman, retur, garansi, pembatalan, dan jam layanan di storefront dan dokumen.", "amber"],
              ["clipboard-list", "Pesanan & Pengiriman", "Terima pesanan dari storefront atau catat manual, kelola status pembayaran, pengiriman, dan nomor resi.", "emerald"],
              ["bar-chart-3", "Laporan & Ekspor Dokumen", "Pantau pendapatan, produk terlaris, dan stok menipis; cetak faktur, kwitansi, thermal, PDF, Excel, dan CSV.", "sky"],
              ["users", "Pegawai & Izin Fleksibel", "Kelola akun pegawai dengan izin fleksibel untuk produk, pesanan, dan stok toko.", "amber"],
              ["search", "Pencarian Produk & Discover", "Jelajahi produk dan toko online berdasarkan kategori, kota, dan harga dari satu etalase publik.", "indigo"],
            ].map(([ic, title, desc, tone]) => `
              <li class="ez-db-feature">
                <span class="ez-db-feature-icon ez-db-feature-icon--${tone}">${icon(ic, "h-5 w-5")}</span>
                <h3 class="ez-db-feature-title">${esc(t(title))}</h3>
                <p class="ez-db-feature-text">${esc(t(desc))}</p>
              </li>`).join("")}
          </ul>
        </section>

        <section class="scroll-mt-28 mt-10" id="cara-kerja" aria-labelledby="heading-cara-kerja">
          <div class="ez-db-panel rounded-3xl border border-slate-200 bg-white shadow-xl">
            <div class="ez-db-panel-head border-b border-slate-200 p-5 sm:p-6">
              <div class="ez-db-section-head">
                <h2 class="ez-db-section-title" id="heading-cara-kerja">${esc(t("Cara Kerja"))}</h2>
                <span class="ez-db-section-line" aria-hidden="true"></span>
              </div>
              <p class="ez-db-section-desc mt-3">${esc(t("Mulai berjualan dalam waktu singkat."))}</p>
            </div>
            <div class="ez-db-panel-body p-5 sm:p-6">
              <div class="grid grid-4">
                ${[
                  ["1", "Daftar & buat toko", "Pilih nama toko dan slug halaman publik Anda, lalu tentukan mode online (publik) atau offline (private)."],
                  ["2", "Tambahkan produk & pembayaran", "Unggah produk, atur harga, varian, stok, metode pembayaran, FAQ, dan kebijakan transaksi toko."],
                  ["3", "Bagikan atau gunakan internal", "Mode online tampil di pencarian publik; mode offline hanya dipakai internal tanpa muncul di website."],
                  ["4", "Terima pesanan & pantau", "Pembeli memilih metode bayar, mengunggah bukti, dan melacak pesanan; penjual mengonfirmasi dan memantau laporan."],
                ].map(([n, title, desc]) => `
                  <div class="step-card">
                    <div class="step-num">${n}</div>
                    <h3>${esc(t(title))}</h3>
                    <p class="muted" style="margin:0;font-size:.87rem">${esc(t(desc))}</p>
                  </div>`).join("")}
              </div>
            </div>
          </div>
        </section>

        <section class="scroll-mt-28 mt-10" id="peran" aria-labelledby="heading-peran">
          <div class="ez-db-section-head">
            <h2 class="ez-db-section-title" id="heading-peran">${esc(t("Peran"))}</h2>
            <span class="ez-db-section-line" aria-hidden="true"></span>
          </div>
          <p class="ez-db-section-desc mt-3">${esc(t("Dari pemilik usaha hingga pegawai toko."))}</p>
          <div class="grid grid-2 mt-5">
            <div class="role-card">
              <h3>${icon("store", "h-5 w-5")} ${esc(t("Pemilik Usaha"))}</h3>
              <p class="muted small">${esc(t("Mengelola profil dan landing page toko, produk, stok, pesanan, pembayaran, laporan, serta akun pegawai."))}</p>
              <ul>
                <li>${esc(t("Pengaturan toko, mode online/offline & landing page"))}</li>
                <li>${esc(t("Produk, kategori, varian, stok"))}</li>
                <li>${esc(t("Metode pembayaran, FAQ & kebijakan"))}</li>
                <li>${esc(t("Pesanan, pembayaran, laporan & ekspor"))}</li>
              </ul>
            </div>
            <div class="role-card">
              <h3>${icon("users", "h-5 w-5")} ${esc(t("Pegawai"))}</h3>
              <p class="muted small">${esc(t("Membantu operasional toko sesuai izin: produk, pesanan, dan stok."))}</p>
              <ul>
                <li>${esc(t("Izin fleksibel per pegawai"))}</li>
                <li>${esc(t("Akses terbatas pada toko sendiri"))}</li>
                <li>${esc(t("Bantu kelola pesanan harian"))}</li>
              </ul>
            </div>
          </div>
        </section>

        <section class="mt-10">
          <div class="cta-band ez-db-hero relative overflow-hidden rounded-[2rem] border border-slate-800/80 bg-slate-950 text-white shadow-2xl shadow-slate-900/15">
            <div class="ez-db-hero-grid pointer-events-none absolute inset-0 opacity-25"></div>
            <div class="ez-db-glow-blue pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full"></div>
            <div class="ez-db-glow-indigo pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full"></div>
            <div class="relative z-10 px-6 py-10 text-center sm:px-10 md:py-14">
              <h2 class="text-2xl font-extrabold tracking-tight sm:text-3xl">${esc(t("Siap memulai toko online Anda?"))}</h2>
              <p class="mx-auto mt-3 max-w-xl text-sm text-slate-300 sm:text-base">${esc(t("Daftar gratis hari ini. Tidak perlu kartu kredit — pembayaran langsung ke toko Anda."))}</p>
              <div class="mt-7 flex flex-wrap justify-center gap-3">
                <a href="/daftar" class="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 transition-colors hover:bg-blue-400">${icon("rocket", "h-4 w-4")} ${esc(t("Mulai Gratis"))}</a>
                <a href="/masuk" class="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-100 transition-colors hover:bg-white/10">${esc(t("Masuk"))}</a>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
    ${officialFooter()}`;
  renderIcons(root);
  if (location.hash) scrollToHash(location.hash);
}

export async function renderDonation(root) {
  const donationUrl = `${location.origin}/donasi`;
  const title = t("Donasi — EazZy Apps");
  const description = t("Dukung EazZy Apps melalui Saweria, Trakteer, PayPal, atau GitHub Sponsors. Setiap donasi membantu kami menjaga produk gratis, terbuka, dan bermanfaat untuk UMKM.");
  applySeoMeta({
    title,
    description,
    url: donationUrl,
    type: "website",
    jsonLd: { "@context": "https://schema.org", "@type": "WebPage", name: title, description, url: donationUrl },
  });

  root.innerHTML = `
    ${publicHeader()}
    <main class="ez-donasi" id="donasi">
      <div class="ez-donasi__container">
        <section class="ez-donasi-hero" aria-labelledby="donasi-title">
          <div class="ez-donasi-hero__grid" aria-hidden="true"></div>
          <div class="ez-donasi-hero__glow ez-donasi-hero__glow--sky" aria-hidden="true"></div>
          <div class="ez-donasi-hero__glow ez-donasi-hero__glow--indigo" aria-hidden="true"></div>
          <div class="ez-donasi-hero__glow ez-donasi-hero__glow--amber" aria-hidden="true"></div>

          <div class="ez-donasi-hero__content">
            <nav class="ez-donasi-breadcrumb" aria-label="Breadcrumb">
              <a href="/">${esc(t("Beranda"))}</a>
              ${icon("chevron-right", "ez-donasi-breadcrumb__sep")}
              <span>${esc(t("Donasi"))}</span>
            </nav>

            <div class="ez-donasi-hero__center">
              <p class="ez-donasi-badge">
                <span class="ez-donasi-badge__dot" aria-hidden="true"></span>
                <span>${esc(t("EazZy Apps • Dukungan & Donasi"))}</span>
              </p>

              <span class="ez-donasi-hero__icon" aria-hidden="true">
                ${icon("heart-handshake")}
              </span>

              <h1 id="donasi-title" class="ez-donasi-hero__title">${esc(t("Donasi"))}</h1>
              <p class="ez-donasi-hero__lead">${esc(t("Dukung karya yang bermanfaat. Setiap donasi — sekecil apa pun — membantu kami terus membangun produk gratis yang berkualitas, terbuka, dan bermanfaat untuk banyak orang. Tanpa dukungan Anda, inovasi ini tidak bisa berjalan."))}</p>

              <div class="ez-donasi-hero__actions">
                <a href="#metode" class="ez-donasi-btn ez-donasi-btn--primary">
                  ${icon("gift")}
                  <span>${esc(t("Pilih Metode Donasi"))}</span>
                </a>
                <a href="mailto:deveazzy@gmail.com?subject=Kemitraan%20Sponsor" class="ez-donasi-btn ez-donasi-btn--ghost">
                  ${icon("handshake")}
                  <span>${esc(t("Jadi Mitra Sponsor"))}</span>
                </a>
              </div>

              <ul class="ez-donasi-hero__pills">
                <li>${icon("package-open")}<span>${esc(t("Produk Gratis"))}</span></li>
                <li>${icon("code-2")}<span>${esc(t("Open Source"))}</span></li>
                <li>${icon("globe")}<span>${esc(t("Komunitas Global"))}</span></li>
              </ul>
            </div>
          </div>
        </section>

        <section class="ez-donasi-section" aria-labelledby="donasi-impact-title">
          <header class="ez-donasi-section__head">
            <p class="ez-donasi-eyebrow">${esc(t("Dampak Donasi"))}</p>
            <h2 id="donasi-impact-title">${esc(t("Setiap Kontribusi Berarti"))}</h2>
            <p class="ez-donasi-section__lead">${esc(t("Dukungan Anda membantu kami terus menghadirkan produk digital gratis yang berkualitas, terbuka, dan bermanfaat untuk banyak orang."))}</p>
          </header>

          <div class="ez-donasi-impact-grid">
            <article class="ez-donasi-impact-card">
              <span class="ez-donasi-impact-card__icon ez-donasi-impact-card__icon--sky" aria-hidden="true">
                ${icon("package-open")}
              </span>
              <h3>${esc(t("Produk Gratis & Terbuka"))}</h3>
              <p>${esc(t("Membantu menjaga EazZy UI, EazZy Apps, dan produk digital lain tetap gratis, terbuka, dan dapat digunakan siapa saja."))}</p>
            </article>

            <article class="ez-donasi-impact-card">
              <span class="ez-donasi-impact-card__icon ez-donasi-impact-card__icon--indigo" aria-hidden="true">
                ${icon("sparkles")}
              </span>
              <h3>${esc(t("Inovasi Berkelanjutan"))}</h3>
              <p>${esc(t("Mendukung pengembangan fitur, perbaikan, dan pembaruan agar produk terus relevan dan berkualitas."))}</p>
            </article>

            <article class="ez-donasi-impact-card">
              <span class="ez-donasi-impact-card__icon ez-donasi-impact-card__icon--emerald" aria-hidden="true">
                ${icon("globe")}
              </span>
              <h3>${esc(t("Komunitas Global"))}</h3>
              <p>${esc(t("Menjaga semangat berbagi pengetahuan dan menghadirkan solusi digital yang bermanfaat untuk komunitas pengembang."))}</p>
            </article>
          </div>
        </section>

        <section class="ez-donasi-section" id="metode" aria-labelledby="donasi-metode-title">
          <header class="ez-donasi-section__head">
            <p class="ez-donasi-eyebrow">${esc(t("Pilih Platform"))}</p>
            <h2 id="donasi-metode-title">${esc(t("Donasi Lewat Platform Favorit Anda"))}</h2>
            <p class="ez-donasi-section__lead">${esc(t("Pilih platform donasi yang paling nyaman untuk Anda. Setiap kontribusi membantu kami terus menghadirkan produk digital gratis yang berkualitas."))}</p>
          </header>

          <div class="ez-donasi-methods-grid">
            <article class="ez-donasi-method ez-donasi-method--saweria">
              <div class="ez-donasi-method__head">
                <span class="ez-donasi-method__icon" aria-hidden="true">${icon("coffee")}</span>
                <h3>${esc(t("Saweria"))}</h3>
              </div>
              <p class="ez-donasi-method__desc">${esc(t("Dukung melalui platform donasi online Saweria dengan proses mudah dan cepat."))}</p>
              <a href="https://saweria.co/eazzyproject" target="_blank" rel="noopener noreferrer" class="ez-donasi-method__link">
                <span>${esc(t("Dukung via Saweria"))}</span>
                ${icon("arrow-up-right")}
              </a>
            </article>

            <article class="ez-donasi-method ez-donasi-method--trakteer">
              <div class="ez-donasi-method__head">
                <span class="ez-donasi-method__icon" aria-hidden="true">${icon("gift")}</span>
                <h3>${esc(t("Trakteer"))}</h3>
              </div>
              <p class="ez-donasi-method__desc">${esc(t("Traktir kreator di Trakteer untuk mendukung pengembangan produk gratis."))}</p>
              <a href="https://trakteer.id/eazzyproject/tip" target="_blank" rel="noopener noreferrer" class="ez-donasi-method__link">
                <span>${esc(t("Traktir di Trakteer"))}</span>
                ${icon("arrow-up-right")}
              </a>
            </article>

            <article class="ez-donasi-method ez-donasi-method--paypal">
              <div class="ez-donasi-method__head">
                <span class="ez-donasi-method__icon" aria-hidden="true">${icon("dollar-sign")}</span>
                <h3>${esc(t("PayPal"))}</h3>
              </div>
              <p class="ez-donasi-method__desc">${esc(t("Donasi juga dapat dikirimkan melalui PayPal ke alamat email atau tautan berikut:"))}</p>
              <ul class="ez-donasi-method__details">
                <li>
                  <strong>${esc(t("Email:"))}</strong>
                  <a href="mailto:deveazzy@gmail.com">deveazzy@gmail.com</a>
                </li>
                <li>
                  <strong>${esc(t("Tautan:"))}</strong>
                  <a href="https://www.paypal.me/eazzyproject" target="_blank" rel="noopener noreferrer">paypal.me/eazzyproject</a>
                </li>
              </ul>
              <a href="https://www.paypal.me/eazzyproject" target="_blank" rel="noopener noreferrer" class="ez-donasi-method__link">
                <span>${esc(t("Buka PayPal"))}</span>
                ${icon("arrow-up-right")}
              </a>
            </article>

            <article class="ez-donasi-method ez-donasi-method--github">
              <div class="ez-donasi-method__head">
                <span class="ez-donasi-method__icon" aria-hidden="true">${icon("github")}</span>
                <h3>${esc(t("GitHub Sponsors"))}</h3>
              </div>
              <p class="ez-donasi-method__desc">${esc(t("Dukung karya open source melalui GitHub Sponsors dengan dukungan bulanan atau nominal bebas."))}</p>
              <a href="https://github.com/sponsors/deveazzy/" target="_blank" rel="noopener noreferrer" class="ez-donasi-method__link">
                <span>${esc(t("Dukung via GitHub Sponsors"))}</span>
                ${icon("arrow-up-right")}
              </a>
            </article>
          </div>
        </section>

        <section class="ez-donasi-section ez-donasi-section--last" aria-labelledby="donasi-sponsor-title">
          <article class="ez-donasi-cta">
            <div class="ez-donasi-cta__grid" aria-hidden="true"></div>
            <div class="ez-donasi-cta__content">
              <div class="ez-donasi-cta__copy">
                <p class="ez-donasi-cta__eyebrow">${esc(t("Jadi Bagian dari Perjalanan"))}</p>
                <h2 id="donasi-sponsor-title">${esc(t("Siap Menjadi Mitra Sponsor Kami?"))}</h2>
                <p>${esc(t("Hubungi kami untuk mendiskusikan kemitraan permanen, atau dukung misi kami melalui donasi."))}</p>
              </div>
              <div class="ez-donasi-cta__actions">
                <a href="mailto:deveazzy@gmail.com?subject=Kemitraan%20Sponsor" class="ez-donasi-btn ez-donasi-btn--light">
                  ${icon("mail")}
                  <span>${esc(t("Hubungi Kami"))}</span>
                </a>
                <a href="#metode" class="ez-donasi-btn ez-donasi-btn--outline-light">
                  ${icon("gift")}
                  <span>${esc(t("Dukung via Donasi"))}</span>
                </a>
              </div>
            </div>
          </article>
        </section>
      </div>
    </main>
    ${officialFooter()}`;
  renderIcons(root);
  if (location.hash) scrollToHash(location.hash);
}

function authShell({ asideTitle, asideText, formHtml }) {
  const nav = `<a class="ez-header__link" href="/">${esc(t("Beranda"))}</a>
    <a class="ez-header__link" href="/lacak">${esc(t("Lacak Pesanan"))}</a>`;
  const mobileNav = `<a class="ez-header__mobile-link" href="/">${esc(t("Beranda"))}</a>
    <a class="ez-header__mobile-link" href="/lacak">${esc(t("Lacak Pesanan"))}</a>`;
  return `<div class="ez-auth-page flex min-h-screen flex-col">
    ${officialHeader({ nav, mobileNav })}
    <main class="ez-auth flex-1">
      <div class="container mx-auto max-w-7xl px-4 py-8 md:py-12 lg:px-8">
        <div class="auth-card mx-auto">
          <aside class="auth-aside ez-db-hero animate__animated animate__fadeIn relative overflow-hidden rounded-[2rem] border border-slate-800/80 bg-slate-950 text-white shadow-2xl shadow-slate-900/15">
            <div class="ez-db-hero-grid pointer-events-none absolute inset-0 opacity-25"></div>
            <div class="ez-db-glow-blue pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full"></div>
            <div class="ez-db-glow-indigo pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full"></div>
            <div class="relative z-10 flex h-full flex-col justify-between gap-8 p-8 sm:p-10">
              <div>
                <p class="inline-flex items-center gap-2 rounded-full border border-blue-400/25 bg-blue-400/10 px-4 py-1.5 text-xs font-medium text-blue-200">
                  <span class="flex h-2 w-2 rounded-full bg-blue-400"></span> EazZy Apps
                </p>
                <h2 class="mt-5 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  <span class="ez-db-gradient-text">${esc(asideTitle)}</span>
                </h2>
                <p class="mt-4 text-sm leading-relaxed text-slate-300">${esc(asideText)}</p>
                <ul class="auth-aside-points mt-6">
                  <li>${icon("check-circle-2", "h-4 w-4")} ${esc(t("Toko online dengan halaman publik sendiri"))}</li>
                  <li>${icon("check-circle-2", "h-4 w-4")} ${esc(t("Kelola produk, stok, pesanan, dan pengiriman"))}</li>
                  <li>${icon("check-circle-2", "h-4 w-4")} ${esc(t("Laporan penjualan & stok real-time"))}</li>
                  <li>${icon("check-circle-2", "h-4 w-4")} ${esc(t("Gratis untuk UMKM"))}</li>
                </ul>
              </div>
              <div class="text-xs text-slate-400">© ${new Date().getFullYear()} EazZy Apps</div>
            </div>
          </aside>
          <section class="auth-form ez-db-panel">${formHtml}</section>
        </div>
      </div>
    </main>
    ${officialFooter({ compact: true })}
  </div>`;
}

const GOOGLE_ERROR_MESSAGES = {
  cancelled: "Masuk dengan Google dibatalkan",
  not_configured: "Login Google belum dikonfigurasi",
  state: "Sesi login Google kedaluwarsa. Silakan coba lagi.",
  email: "Email Google belum terverifikasi.",
  inactive: "Akun Google Anda tidak aktif.",
  failed: "Login Google gagal. Silakan coba lagi.",
  token: "Login Google gagal. Silakan coba lagi.",
  conflict: "Akun dengan email ini sudah tertaut ke akun Google lain.",
};

function googleAuthSlotHtml(label) {
  return `<div class="auth-divider"><span>${esc(t("atau"))}</span></div>
    <a class="btn btn-secondary btn-block btn-google" id="google-auth-btn" href="/api/auth/google/start">
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303C33.654 32.657 29.223 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/><path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/><path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/><path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/></svg>
      ${esc(t(label))}
    </a>`;
}

async function setupGoogleAuth(root, next, label) {
  const slot = root.querySelector("#google-auth-slot");
  if (!slot) return;
  let enabled = false;
  try {
    const res = await api("/auth/providers");
    enabled = !!(res && res.google);
  } catch {
    enabled = false;
  }
  if (!enabled) return;
  slot.innerHTML = googleAuthSlotHtml(label);
  const btn = slot.querySelector("#google-auth-btn");
  if (btn && next && next.startsWith("/")) {
    btn.href = `/api/auth/google/start?next=${encodeURIComponent(next)}`;
  }
}

function showGoogleErrorFromQuery() {
  const params = new URLSearchParams(location.search);
  const code = params.get("google_error");
  if (!code) return;
  const msg = GOOGLE_ERROR_MESSAGES[code] || GOOGLE_ERROR_MESSAGES.failed;
  setTimeout(() => toast(msg, "error", 5200), 60);
  params.delete("google_error");
  const qs = params.toString();
  history.replaceState({}, "", location.pathname + (qs ? `?${qs}` : "") + location.hash);
}

export async function renderLogin(root) {
  const next = new URLSearchParams(location.search).get("next") || "";
  root.innerHTML = authShell({
    asideTitle: t("Selamat datang kembali"),
    asideText: t("Masuk untuk mengelola toko, produk, pesanan, dan laporan Anda."),
    formHtml: `
      <h1>${esc(t("Masuk ke Akun"))}</h1>
      <p>${esc(t("Masuk dengan email dan kata sandi Anda."))}</p>
      <form id="login-form" class="stack" novalidate>
        <div id="login-error" class="form-error hidden"></div>
        <div class="field">
          <label class="label" for="login-email">${esc(t("Email"))} *</label>
          <input id="login-email" class="input" type="email" autocomplete="email" required placeholder="nama@email.com">
        </div>
        <div class="field">
          <label class="label" for="login-password">${esc(t("Kata sandi"))} *</label>
          <input id="login-password" class="input" type="password" autocomplete="current-password" required placeholder="••••••••">
        </div>
        <div class="auth-links">
          <span></span>
          <button type="button" class="link" id="forgot-link" style="border:0;background:none;padding:0">${esc(t("Lupa kata sandi?"))}</button>
        </div>
        <button class="btn btn-primary btn-block" type="submit" id="login-submit">${esc(t("Masuk sekarang"))}</button>
        <div id="google-auth-slot"></div>
        <div class="auth-links" style="justify-content:center">
          <span>${esc(t("Belum punya akun?"))} <a href="/daftar">${esc(t("Daftar Gratis"))}</a></span>
        </div>
      </form>`,
  });
  renderIcons(root);
  showGoogleErrorFromQuery();
  setupGoogleAuth(root, next, "Masuk dengan Google");
  const form = root.querySelector("#login-form");
  const errBox = root.querySelector("#login-error");
  const submit = root.querySelector("#login-submit");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errBox.classList.add("hidden");
    const email = form.querySelector("#login-email").value.trim();
    const password = form.querySelector("#login-password").value;
    if (!email || !password) {
      const msg = t("Email dan kata sandi wajib diisi");
      errBox.textContent = msg; errBox.classList.remove("hidden");
      toast(msg, "error");
      return;
    }
    setButtonLoading(submit, true, "Memproses...");
    try {
      const data = await api("/auth/login", { method: "POST", body: { email, password } });
      state.user = data.user;
      state.store = data.store;
      toast(t("Berhasil masuk"), "success");
      if (next && next.startsWith("/")) navigate(next);
      else navigate(isAdminRole(data.user.role) ? "/app/admin" : "/app/ringkasan");
    } catch (err) {
      const msg = err.message || t("Email atau kata sandi salah");
      errBox.textContent = msg;
      errBox.classList.remove("hidden");
      toast(msg, "error");
      setButtonLoading(submit, false);
    }
  });
  root.querySelector("#forgot-link").addEventListener("click", () => {
    showModal({
      title: t("Lupa Kata Sandi"),
      body: `<form id="forgot-form" class="stack" novalidate>
        <p class="muted small" style="margin:0">${esc(t("Masukkan email akun Anda untuk menerima instruksi reset kata sandi."))}</p>
        <div class="field"><label class="label">${esc(t("Email"))} *</label><input class="input" type="email" name="email" required placeholder="nama@email.com"></div>
        <div id="forgot-msg" class="hidden"></div>
      </form>`,
      footer: `<button class="btn btn-secondary" data-modal-close>${esc(t("Tutup"))}</button><button class="btn btn-primary" id="forgot-submit" type="button">${esc(t("Kirim instruksi reset"))}</button>`,
      onMount(modal) {
        modal.querySelector("#forgot-submit").addEventListener("click", async () => {
          const form = modal.querySelector("#forgot-form");
          if (!validateForm(form)) return;
          const email = modal.querySelector('input[name="email"]').value.trim();
          const msg = modal.querySelector("#forgot-msg");
          if (!email) { toast(t("Masukkan email terlebih dahulu"), "error"); return; }
          const btn = modal.querySelector("#forgot-submit");
          setButtonLoading(btn, true);
          try {
            const res = await api("/auth/forgot-password", { method: "POST", body: { email } });
            msg.className = "form-success";
            msg.textContent = res.message;
            toast(t("Jika email terdaftar, instruksi reset akan dikirim"), "success");
            setButtonLoading(btn, false);
          } catch (err) {
            msg.className = "form-error";
            msg.textContent = err.message;
            toast(err.message || t("Terjadi kesalahan"), "error");
            setButtonLoading(btn, false);
          }
        });
      },
    });
  });
}

export async function renderResetPassword(root) {
  const token = (new URLSearchParams(location.search).get("token") || "").trim();
  const invalid = !token || token.length < 20;
  root.innerHTML = authShell({
    asideTitle: t("Atur ulang kata sandi"),
    asideText: t("Buat kata sandi baru yang kuat untuk mengamankan akun EazZy Apps Anda."),
    formHtml: invalid
      ? `<h1>${esc(t("Tautan tidak valid"))}</h1>
        <p>${esc(t("Tautan reset kata sandi tidak lengkap atau sudah kedaluwarsa. Minta tautan baru dari halaman masuk."))}</p>
        <div class="alert">${esc(t("Demi keamanan, tautan reset hanya berlaku sekali dan dalam waktu terbatas."))}</div>
        <a class="btn btn-primary btn-block" href="/masuk">${esc(t("Kembali ke Halaman Masuk"))}</a>`
      : `<h1>${esc(t("Reset Kata Sandi"))}</h1>
        <p>${esc(t("Masukkan kata sandi baru untuk akun Anda."))}</p>
        <form id="reset-password-form" class="stack" novalidate>
          <div id="reset-password-error" class="form-error hidden"></div>
          <div class="field">
            <label class="label" for="reset-password">${esc(t("Kata sandi baru"))} *</label>
            <input id="reset-password" class="input" type="password" name="password" autocomplete="new-password" required minlength="8" maxlength="128" data-label="${esc(t("Kata sandi baru"))}" placeholder="••••••••">
          </div>
          <div class="field">
            <label class="label" for="reset-password-confirm">${esc(t("Konfirmasi kata sandi baru"))} *</label>
            <input id="reset-password-confirm" class="input" type="password" name="confirm_password" autocomplete="new-password" required minlength="8" maxlength="128" data-label="${esc(t("Konfirmasi kata sandi baru"))}" data-match="#reset-password" placeholder="••••••••">
          </div>
          <button class="btn btn-primary btn-block" type="submit" id="reset-password-submit">${esc(t("Simpan kata sandi baru"))}</button>
          <div class="auth-links" style="justify-content:center">
            <span><a href="/masuk">${esc(t("Kembali ke Halaman Masuk"))}</a></span>
          </div>
        </form>`,
  });
  renderIcons(root);
  if (invalid) return;
  const form = root.querySelector("#reset-password-form");
  const errBox = root.querySelector("#reset-password-error");
  const submit = root.querySelector("#reset-password-submit");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errBox.classList.add("hidden");
    if (!validateForm(form)) return;
    const password = form.querySelector("#reset-password").value;
    setButtonLoading(submit, true, "Menyimpan...");
    try {
      const res = await api("/auth/reset-password", { method: "POST", body: { token, password } });
      state.user = null;
      state.store = null;
      toast(res.message || t("Kata sandi berhasil direset"), "success");
      root.querySelector(".auth-form").innerHTML = `<div class="text-center">
        <div class="feature-icon" style="margin:0 auto 1rem">${icon("check-circle-2", "h-6 w-6")}</div>
        <h1>${esc(t("Kata sandi diperbarui"))}</h1>
        <p>${esc(t("Kata sandi akun Anda berhasil direset. Silakan masuk kembali dengan kata sandi baru."))}</p>
        <a class="btn btn-primary btn-block" href="/masuk">${esc(t("Masuk sekarang"))}</a>
      </div>`;
      renderIcons(root);
    } catch (err) {
      const msg = err.message || t("Tautan reset tidak valid atau sudah kedaluwarsa");
      errBox.textContent = msg;
      errBox.classList.remove("hidden");
      toast(msg, "error");
      setButtonLoading(submit, false);
    }
  });
}

export async function renderRegister(root) {
  const businessCategories = await loadBusinessCategories();
  const categories = businessCategories.map((c) => c.name);
  root.innerHTML = authShell({
    asideTitle: t("Mulai toko online Anda"),
    asideText: t("Buat akun owner gratis dan langsung dapatkan dashboard toko serta halaman publik."),
    formHtml: `
      <h1>${esc(t("Daftar sebagai Owner"))}</h1>
      <p>${esc(t("Buat akun owner dan toko Anda dalam hitungan detik."))}</p>
      <form id="register-form" class="stack" novalidate>
        <div id="reg-error" class="form-error hidden"></div>
        <div class="form-grid">
          <div class="field">
            <label class="label">${esc(t("Nama lengkap"))} *</label>
            <input class="input" name="full_name" required minlength="2" maxlength="160" placeholder="Nama Anda">
          </div>
          <div class="field">
            <label class="label">${esc(t("Telepon"))}</label>
            <input class="input" name="phone" maxlength="40" placeholder="08xxxxxxxxxx">
          </div>
          <div class="field full">
            <label class="label">${esc(t("Email"))} *</label>
            <input class="input" type="email" name="email" required maxlength="255" placeholder="nama@email.com">
          </div>
          <div class="field">
            <label class="label">${esc(t("Nama toko"))} *</label>
            <input class="input" name="store_name" required minlength="2" maxlength="160" placeholder="Contoh: Kopi Nusantara">
            <span class="help">${esc(t("Nama toko akan menjadi alamat halaman publik toko Anda."))} <span id="store-slug-preview"></span></span>
          </div>
          <div class="field">
            <label class="label">${esc(t("Kategori usaha"))}</label>
            <select class="select" name="store_category">
              <option value="">${esc(t("Pilih kategori usaha"))}</option>
              ${categories.map((c) => `<option value="${esc(c)}">${esc(t(c))}</option>`).join("")}
            </select>
            <span class="help" id="store-cat-template"></span>
          </div>
          <div class="field">
            <label class="label">${esc(t("Subkategori usaha"))}</label>
            <select class="select" name="store_subcategory" disabled>
              <option value="">${esc(t("Pilih kategori usaha terlebih dahulu"))}</option>
            </select>
            <span class="help">${esc(t("Opsional, membantu pembeli memahami jenis usaha Anda."))}</span>
          </div>
          <div class="field">
            <label class="label">${esc(t("Kata sandi"))} *</label>
            <input class="input" type="password" name="password" required minlength="8" maxlength="128" placeholder="Minimal 8 karakter">
          </div>
          <div class="field">
            <label class="label">${esc(t("Konfirmasi kata sandi"))} *</label>
            <input class="input" type="password" name="password_confirm" required minlength="8" maxlength="128" data-match='[name="password"]' placeholder="Ulangi kata sandi">
          </div>
        </div>
        <button class="btn btn-primary btn-block" type="submit" id="reg-submit">${esc(t("Buat akun gratis"))}</button>
        <div id="google-auth-slot"></div>
        <div class="auth-links" style="justify-content:center">
          <span>${esc(t("Sudah punya akun?"))} <a href="/masuk">${esc(t("Masuk"))}</a></span>
        </div>
      </form>`,
  });
  renderIcons(root);
  const regCategorySelect = root.querySelector('#register-form select[name="store_category"]');
  const regSubcategorySelect = root.querySelector('#register-form select[name="store_subcategory"]');
  const regCategoryTemplate = root.querySelector("#store-cat-template");
  const updateRegCategoryTemplate = (value = regCategorySelect?.value || "") => {
    const selected = businessCategories.find((c) => c.name === value);
    if (regCategoryTemplate) {
      regCategoryTemplate.textContent = selected?.product_categories?.length
        ? `${t("Kategori produk awal")}: ${selected.product_categories.join(", ")}`
        : "";
    }
    if (regSubcategorySelect) {
      const subs = selected?.subcategories || [];
      setTomSelectOptions(
        regSubcategorySelect,
        [
          { value: "", label: subs.length ? t("Pilih subkategori") : t("Pilih kategori usaha terlebih dahulu") },
          ...subs.map((s) => ({ value: s, label: t(s) })),
        ],
        { value: "", disabled: !subs.length },
      );
    }
  };
  if (regCategorySelect) {
    regCategorySelect.addEventListener("change", () => updateRegCategoryTemplate());
    enhanceTomSelect(regCategorySelect, {
      placeholder: t("Pilih kategori usaha"),
      searchField: ["text"],
      onChange: (value) => updateRegCategoryTemplate(value),
    });
    if (regSubcategorySelect) {
      enhanceTomSelect(regSubcategorySelect, {
        placeholder: t("Pilih subkategori"),
        searchField: ["text"],
      });
    }
    updateRegCategoryTemplate();
  }
  showGoogleErrorFromQuery();
  setupGoogleAuth(root, "", "Daftar dengan Google");
  const form = root.querySelector("#register-form");
  const errBox = root.querySelector("#reg-error");
  const submit = root.querySelector("#reg-submit");
  const slugPreview = root.querySelector("#store-slug-preview");
  const updateSlugPreview = () => {
    const storeName = form.querySelector('[name="store_name"]').value.trim();
    if (!slugPreview) return;
    slugPreview.textContent = storeName ? `→ /toko/${slugify(storeName, "toko")}` : "";
  };
  form.querySelector('[name="store_name"]').addEventListener("input", updateSlugPreview);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errBox.classList.add("hidden");
    const fd = new FormData(form);
    const body = {
      full_name: String(fd.get("full_name") || "").trim(),
      email: String(fd.get("email") || "").trim(),
      phone: String(fd.get("phone") || "").trim() || null,
      store_name: String(fd.get("store_name") || "").trim(),
      store_category: String(fd.get("store_category") || "").trim() || null,
      store_subcategory: String(fd.get("store_subcategory") || "").trim() || null,
      password: String(fd.get("password") || ""),
    };
    const confirm = String(fd.get("password_confirm") || "");
    if (!body.full_name || !body.email || !body.store_name || !body.password) {
      const msg = t("Semua kolom wajib diisi");
      errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
    }
    if (body.password.length < 8) {
      const msg = t("Kata sandi minimal 8 karakter");
      errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
    }
    if (body.password !== confirm) {
      const msg = t("Konfirmasi kata sandi tidak cocok");
      errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
    }
    setButtonLoading(submit, true, "Memproses...");
    try {
      const data = await api("/auth/register", { method: "POST", body });
      state.user = data.user;
      state.store = data.store;
      toast(t("Akun berhasil dibuat"), "success");
      navigate("/app/ringkasan");
    } catch (err) {
      const msg = err.message || t("Terjadi kesalahan");
      errBox.textContent = msg;
      errBox.classList.remove("hidden");
      toast(msg, "error");
      setButtonLoading(submit, false);
    }
  });
}

/* ---------- Public Storefront ---------- */

function productImage(product) {
  return product.primary_image || (product.images && product.images[0]?.url) || "";
}

function productRatingHtml(product, { showEmpty = false } = {}) {
  const count = Number(product?.rating_count || 0);
  if (!count && !showEmpty) return "";
  return `<div class="product-rating">${ratingStars(product?.rating_average || 0, count, { showEmpty })}</div>`;
}

function reviewCardHtml(review) {
  return `<div class="review-card">
    <div class="review-head">
      <div class="user-avatar">${esc(initials(review.reviewer_name))}</div>
      <div class="grow min-w-0">
        <div class="flex items-center gap-1 flex-wrap">
          <span class="strong small">${esc(review.reviewer_name || t("Pembeli"))}</span>
          <span class="badge badge-success" style="font-size:.62rem;padding:.12rem .4rem">${esc(t("Pembeli Terverifikasi"))}</span>
        </div>
        <div class="tiny muted">${esc(formatDate(review.created_at))}</div>
      </div>
      <div>${ratingStars(review.rating, null)}</div>
    </div>
    ${review.comment ? `<p class="review-text">${esc(review.comment)}</p>` : ""}
  </div>`;
}

function storeShareUrl(slug) {
  return `${location.origin}/toko/${encodeURIComponent(slug)}`;
}

function productShareUrl(slug, product) {
  return `${location.origin}/toko/${encodeURIComponent(slug)}?product=${encodeURIComponent(product.id)}`;
}

function trackShareUrl(orderNumber) {
  return `${location.origin}/lacak?q=${encodeURIComponent(orderNumber)}`;
}

function trackStorefrontEvent(slug, event, payload = {}) {
  try {
    fetch(`/api/public/stores/${encodeURIComponent(slug)}/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, ...payload }),
      credentials: "same-origin",
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

function trackStorefrontOnce(key, slug, event, payload = {}) {
  try {
    const storageKey = `eaz-track:${key}`;
    if (sessionStorage.getItem(storageKey)) return;
    sessionStorage.setItem(storageKey, "1");
  } catch {}
  trackStorefrontEvent(slug, event, payload);
}

function storefrontPlainText(value, limit = 160) {
  const text = String(value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return "";
  return text.length > limit ? `${text.slice(0, limit - 1).trim()}…` : text;
}

function applyStorefrontSeo(store, layout, matchedProduct, slug) {
  const base = location.origin;
  const storeUrl = `${base}/toko/${encodeURIComponent(slug)}`;
  const absImage = (url) => {
    if (!url) return `${base}/assets/images/og-home.png?v=20270102c`;
    return /^https?:\/\//i.test(url) ? url : `${base}${url.startsWith("/") ? "" : "/"}${url}`;
  };
  const storeImage = absImage(store.banner_url || store.logo_url);
  const description = storefrontPlainText(layout.hero_subtitle)
    || storefrontPlainText(store.description)
    || `Kunjungi ${store.name} untuk melihat katalog produk dan informasi pembayaran.`;
  const storeKeywords = [store.category, store.subcategory].filter(Boolean).join(" • ");
  const storeLd = {
    "@type": "Store",
    name: store.name,
    description,
    url: storeUrl,
    image: storeImage,
    ...(storeKeywords ? { keywords: storeKeywords } : {}),
    ...(store.phone ? { telephone: store.phone } : {}),
    ...(store.email ? { email: store.email } : {}),
  };
  if (store.address || store.city || store.province || store.postal_code) {
    storeLd.address = {
      "@type": "PostalAddress",
      streetAddress: store.address || "",
      addressLocality: store.city || "",
      addressRegion: store.province || "",
      postalCode: store.postal_code || "",
      addressCountry: "ID",
    };
  }
  if (matchedProduct) {
    const productImg = absImage(productImage(matchedProduct));
    const productUrl = `${storeUrl}?product=${encodeURIComponent(matchedProduct.slug || matchedProduct.id)}`;
    const productDesc = storefrontPlainText(matchedProduct.description)
      || `${matchedProduct.name} tersedia di ${store.name}. Pesan langsung melalui halaman toko resmi.`;
    const productLd = {
      "@type": "Product",
      name: matchedProduct.name,
      description: productDesc,
      image: [productImg],
      sku: matchedProduct.sku || matchedProduct.slug || matchedProduct.id,
      brand: { "@type": "Brand", name: store.name },
      offers: {
        "@type": "Offer",
        url: productUrl,
        price: Number(matchedProduct.price || 0).toFixed(2),
        priceCurrency: "IDR",
        availability: matchedProduct.is_preorder
          ? "https://schema.org/PreOrder"
          : Number(matchedProduct.total_stock ?? matchedProduct.stock ?? 0) > 0
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
      },
    };
    if (Number(matchedProduct.rating_count || 0) > 0) {
      productLd.aggregateRating = {
        "@type": "AggregateRating",
        ratingValue: Number(matchedProduct.rating_average || 0).toFixed(1),
        reviewCount: Number(matchedProduct.rating_count || 0),
      };
    }
    applySeoMeta({
      title: `${matchedProduct.name} — ${store.name} | EazZy Apps`,
      description: productDesc,
      image: productImg,
      url: productUrl,
      type: "product",
      jsonLd: { "@context": "https://schema.org", "@graph": [storeLd, productLd] },
    });
    return;
  }
  applySeoMeta({
    title: `${store.name} — ${[t(store.category || ""), t(store.subcategory || "")].filter(Boolean).join(" • ") || "Toko Online"} | EazZy Apps`,
    description,
    image: storeImage,
    url: storeUrl,
    type: "website",
    jsonLd: { "@context": "https://schema.org", ...storeLd },
  });
}

const STORE_SOCIAL_ICONS = {
  tiktok: {
    label: "TikTok",
    path: "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.03 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z",
  },
  facebook: {
    label: "Facebook",
    path: "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z",
  },
  whatsapp: {
    label: "WhatsApp",
    path: "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z",
  },
  instagram: {
    label: "Instagram",
    path: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z",
  },
};

const STORE_SOCIAL_ALIASES = {
  ig: "instagram",
  fb: "facebook",
  wa: "whatsapp",
  "whats-app": "whatsapp",
  "tik-tok": "tiktok",
};

function storeSocialLinksHtml(socialLinks) {
  const entries = Object.entries(socialLinks || {}).filter(([, value]) => /^(https?:\/\/|mailto:)/i.test(String(value || "").trim()));
  if (!entries.length) return "";
  const links = entries.map(([rawKey, rawUrl]) => {
    const normalized = String(rawKey || "").trim().toLowerCase();
    const key = STORE_SOCIAL_ALIASES[normalized] || normalized;
    const meta = STORE_SOCIAL_ICONS[key];
    const label = meta?.label || String(rawKey || "").trim().replace(/^./, (char) => char.toUpperCase()) || "Link";
    const iconHtml = meta
      ? `<svg class="store-social-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="${meta.path}"></path></svg>`
      : icon("link", "store-social-icon");
    const keyClass = key.replace(/[^a-z0-9_-]/g, "") || "link";
    return `<a class="store-social-link store-social-link--${keyClass}" href="${esc(String(rawUrl).trim())}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}" title="${esc(label)}">${iconHtml}</a>`;
  }).join("");
  return `<dt>${esc(t("Media Sosial"))}</dt><dd class="store-social-links">${links}</dd>`;
}

export async function renderStorefront(root, ctx) {
  const slug = ctx.params.slug;
  root.innerHTML = `<div class="page-loader"><div class="spinner"></div></div>`;
  const pendingProduct = new URLSearchParams(location.search).get("product");
  const initialParams = new URLSearchParams({ page: "1", limit: "12" });
  if (pendingProduct) initialParams.set("product", pendingProduct);
  let data;
  try {
    data = await api(`/public/stores/${encodeURIComponent(slug)}?${initialParams.toString()}`);
  } catch (err) {
    root.innerHTML = `<div class="container" style="padding:4rem 1rem;text-align:center">
      <div class="feature-icon" style="margin:0 auto 1rem">${icon("store")}</div>
      <h1>${esc(t("Toko tidak ditemukan"))}</h1>
      <p class="muted">${esc(err.message || "")}</p>
      <a class="btn btn-primary" href="/">${esc(t("Kembali ke Beranda"))}</a>
    </div>`;
    renderIcons(root);
    toast(err.message || t("Toko tidak ditemukan"), "error");
    return;
  }

  const store = data.store;
  const layout = store.layout || {};
  const template = ["classic", "minimal", "bold"].includes(layout.template) ? layout.template : "classic";
  let catalogProducts = data.products || [];
  let catalogMeta = data.meta || { page: 1, limit: 12, total: catalogProducts.length, pages: 1 };
  let featuredProducts = data.featured || [];
  const matchedProduct = data.matched_product || null;
  applyStorefrontSeo(store, layout, matchedProduct, slug);
  trackStorefrontOnce(`visit:${slug}`, slug, "visit", { referrer: document.referrer || null });
  if (matchedProduct) {
    trackStorefrontOnce(
      `product:${slug}:${matchedProduct.id}`,
      slug,
      "product_view",
      { product: matchedProduct.slug || matchedProduct.id },
    );
  }
  const totalProductsCount = Number(data.meta?.total ?? catalogProducts.length);
  const categories = data.categories || [];
  const cartKey = `eaz-cart-${slug}`;
  let cart = [];
  try { cart = JSON.parse(localStorage.getItem(cartKey) || "[]"); if (!Array.isArray(cart)) cart = []; } catch { cart = []; }
  let activeCategory = "";
  let searchTerm = "";
  let sortTerm = "featured";
  let catalogPage = Number(catalogMeta.page || 1);
  let catalogLimit = Number(catalogMeta.limit || 12);
  let catalogSeq = 0;
  let catalogTimer = null;

  const saveCart = () => localStorage.setItem(cartKey, JSON.stringify(cart));
  const cartCount = () => cart.reduce((n, it) => n + it.quantity, 0);
  const cartSubtotal = () => cart.reduce((n, it) => n + it.price * it.quantity, 0);
  const cartPayload = () => cart.map((it) => ({ product_id: it.product_id, variant_id: it.variant_id, quantity: it.quantity }));
  const cartSig = () => JSON.stringify(cart.map((it) => [it.product_id, it.variant_id, it.quantity]));
  let autoPromoData = null;
  let autoPromoKey = "";
  let autoPromoSeq = 0;
  const ensureAutoPromo = async (cb) => {
    if (!cart.length) {
      autoPromoData = null;
      autoPromoKey = "";
      if (cb) cb(null);
      return;
    }
    const key = cartSig();
    if (autoPromoData && autoPromoKey === key) {
      if (cb) cb(autoPromoData);
      return;
    }
    const my = ++autoPromoSeq;
    let res = null;
    try {
      res = await api(`/public/stores/${encodeURIComponent(slug)}/promo/auto`, {
        method: "POST",
        body: { items: cartPayload() },
      });
    } catch {
      res = null;
    }
    if (my !== autoPromoSeq) return;
    autoPromoData = res;
    autoPromoKey = key;
    if (cb) cb(res);
  };
  const storePhone = (store.phone || "").replace(/[^0-9+]/g, "");
  const shareStore = () => openShareModal({
    title: t("Bagikan Toko"),
    url: storeShareUrl(slug),
    description: t("Pindai kode QR atau salin tautan toko ini."),
    filename: `qr-toko-${slug}`,
    text: t("Cek toko {name} di EazZy Apps:", { name: store.name }),
  });
  const shareProduct = (product) => openShareModal({
    title: t("Bagikan Produk"),
    url: productShareUrl(slug, product),
    description: `${product.name} • ${t("Pindai kode QR atau salin tautan produk ini.")}`,
    filename: `qr-produk-${slug}-${slugify(product.name)}`,
    text: t("Cek produk {name} di {store}:", { name: product.name, store: store.name }),
  });
  const heroImage = layout.hero_image_url || store.banner_url || "";
  let featuredSplide = null;
  captureCleanup(() => {
    try { featuredSplide?.destroy(); } catch {}
    featuredSplide = null;
    clearTimeout(catalogTimer);
    catalogSeq++;
  });
  const featuredCard = (p) => {
    const img = productImage(p);
    const isPreorder = Boolean(p.is_preorder);
    const out = !isPreorder && Number(p.total_stock ?? 0) <= 0;
    const hasVariant = (p.variants || []).length > 0;
    return `<li class="splide__slide">
      <article class="product-card" data-featured-product="${esc(p.id)}">
        <div class="product-thumb">
          ${img ? `<img src="${esc(img)}" alt="${esc(p.name)}" loading="lazy">` : `<div class="feature-icon" style="margin:0;background:transparent">${icon("image")}</div>`}
          ${p.is_featured ? `<span class="badge badge-primary">${esc(t("Unggulan"))}</span>` : ""}
          ${p.is_physical === false ? `<span class="badge badge-info ez-card-np">${esc(t("Non-fisik"))}</span>` : ""}
          ${isPreorder ? `<span class="badge badge-warning" style="left:auto;right:.55rem">${esc(t("Pre-order"))}</span>` : out ? `<span class="badge badge-danger" style="left:auto;right:.55rem">${esc(t("Habis"))}</span>` : ""}
        </div>
        <div class="product-card-body">
          <div class="product-cat">${esc(p.category?.name || store.name)}</div>
          <h3 class="product-name">${esc(p.name)}</h3>
          <div class="product-price">${rupiah(p.price)} ${p.compare_price && p.compare_price > p.price ? `<s>${rupiah(p.compare_price)}</s>` : ""}</div>
          ${isPreorder ? `<div class="small muted ez-preorder-line">${esc(t("Pre-order • Estimasi {days} hari", { days: Number(p.preorder_days || 7) }))}</div>` : ""}
          ${productRatingHtml(p)}
          <div class="product-card-foot">
            <button type="button" class="btn btn-secondary btn-sm grow" data-detail="${esc(p.id)}">${esc(t("Detail"))}</button>
            <button type="button" class="btn btn-secondary btn-sm" data-share="${esc(p.id)}" aria-label="${esc(t("Bagikan produk ini"))}" title="${esc(t("Bagikan Produk"))}">${icon("share-2")}</button>
            <button type="button" class="btn btn-primary btn-sm grow" data-add="${esc(p.id)}" ${out ? "disabled" : ""}>${icon("plus")} ${esc(hasVariant ? t("Pilih Varian") : t("Tambah"))}</button>
          </div>
        </div>
      </article>
    </li>`;
  };
  const logoHtml = store.logo_url
    ? `<img class="store-logo" src="${esc(store.logo_url)}" alt="${esc(store.name)}">`
    : `<div class="store-logo">${esc((store.name || "T").slice(0, 1).toUpperCase())}</div>`;

  const paymentMethods = data.payment_methods || store.payment_methods || [];
  const promos = data.promos || [];
  const voucherPromos = promos.filter((p) => p.code && (p.kind || "voucher") !== "duration");
  const promoValueText = (p) => p.discount_type === "percent" ? `${Number(p.discount_value || 0)}%` : rupiah(p.discount_value || 0);
  const storeFaqs = data.faqs || store.faqs || [];
  const disclaimer = data.disclaimer || store.payment_disclaimer || "";
  const policyItems = [
    ["shipping_policy", t("Kebijakan Pengiriman")],
    ["return_policy", t("Retur & Pengembalian Dana")],
    ["warranty_policy", t("Garansi")],
    ["cancellation_policy", t("Pembatalan Pesanan")],
    ["contact_hours", t("Jam Layanan & Kontak")],
  ].map(([key, label]) => ({ key, label, value: String(store[key] || "").trim() })).filter((item) => item.value);
  const paymentPreviewHtml = (method, compact = false) => `<div class="payment-method-card">
    <div class="flex justify-between items-center flex-wrap gap-1">
      <div class="strong">${esc(method.name)}</div>
      <span class="badge badge-primary">${esc(paymentMethodTypeLabel(method.method_type))}</span>
    </div>
    ${method.account_name ? `<div class="small"><span class="muted">${esc(t("Atas Nama"))}:</span> <strong>${esc(method.account_name)}</strong></div>` : ""}
    ${method.account_number ? `<div class="small"><span class="muted">${esc(t("Nomor Rekening / Akun"))}:</span> <span class="code">${esc(method.account_number)}</span></div>` : ""}
    ${method.instructions ? `<div class="small mt-1" style="white-space:pre-line">${esc(method.instructions)}</div>` : ""}
    ${method.qr_image_url ? `<div class="mt-2"><img src="${esc(method.qr_image_url)}" alt="${esc(t("Kode QR Pembayaran"))}" style="width:${compact ? 110 : 150}px;max-width:100%;height:auto;border:1px solid var(--border);border-radius:8px;background:#fff;padding:4px"></div>` : ""}
  </div>`;
  const paymentFaqPoliciesHtml = `<section class="scroll-mt-28 mt-10" id="pembayaran" aria-labelledby="heading-pembayaran">
    <div class="ez-db-section-head">
      <h2 class="ez-db-section-title" id="heading-pembayaran">${esc(t("Pembayaran Langsung ke Toko"))}</h2>
      <span class="ez-db-section-line" aria-hidden="true"></span>
    </div>
    <p class="ez-db-section-desc mt-3">${esc(t("Pembeli membayar langsung kepada penjual melalui metode pembayaran toko. EazZy Apps tidak menampung dana dan bukan pihak dalam transaksi."))}</p>
    <div class="ez-db-panel rounded-3xl border border-slate-200 bg-white shadow-xl mt-5">
      <div class="ez-db-panel-body p-5 sm:p-6 stack">
        ${paymentMethods.length ? `<div class="payment-method-grid">${paymentMethods.map((m) => paymentPreviewHtml(m)).join("")}</div>` : `<div class="alert">${esc(t("Penjual belum menambahkan metode pembayaran. Silakan hubungi penjual untuk informasi pembayaran."))}</div>`}
        ${disclaimer ? `<div class="small muted" style="line-height:1.55">${esc(disclaimer)}</div>` : ""}
      </div>
    </div>
    ${policyItems.length ? `<div class="ez-db-panel rounded-3xl border border-slate-200 bg-white shadow-xl mt-5">
      <div class="ez-db-panel-body p-5 sm:p-6 stack">
        <h3 style="margin:0;font-size:1.05rem">${esc(t("Kebijakan Toko"))}</h3>
        <div class="faq-list">${policyItems.map((item) => `<div class="policy-item"><div class="strong small">${esc(item.label)}</div><div class="small muted" style="white-space:pre-line;line-height:1.55">${esc(item.value)}</div></div>`).join("")}</div>
      </div>
    </div>` : ""}
    ${storeFaqs.length ? `<div class="ez-db-panel rounded-3xl border border-slate-200 bg-white shadow-xl mt-5" id="faq">
      <div class="ez-db-panel-body p-5 sm:p-6 stack">
        <h3 style="margin:0;font-size:1.05rem">${esc(t("Pertanyaan Umum"))}</h3>
        <div class="faq-list">${storeFaqs.map((f) => `<details class="faq-item"><summary>${esc(f.question)}</summary><div class="small muted" style="white-space:pre-line;line-height:1.55">${esc(f.answer)}</div></details>`).join("")}</div>
      </div>
    </div>` : ""}
  </section>`;
  const storeNav = `<a class="ez-header__link" href="#katalog">${esc(t("Katalog"))}</a>
    <a class="ez-header__link" href="#pembayaran">${esc(t("Pembayaran"))}</a>
    <a class="ez-header__link" href="#tentang">${esc(t("Tentang"))}</a>
    <a class="ez-header__link" href="/lacak">${esc(t("Lacak Pesanan"))}</a>`;
  const storeMobileNav = `<a class="ez-header__mobile-link" href="#katalog">${esc(t("Katalog"))}</a>
    <a class="ez-header__mobile-link" href="#pembayaran">${esc(t("Pembayaran"))}</a>
    <a class="ez-header__mobile-link" href="#tentang">${esc(t("Tentang"))}</a>
    <a class="ez-header__mobile-link" href="/lacak">${esc(t("Lacak Pesanan"))}</a>`;
  const cartBtn = `<button type="button" class="ez-header__icon-btn ez-header__cart-btn" id="header-cart-btn" aria-label="${esc(t("Keranjang"))}" title="${esc(t("Keranjang"))}">
    ${icon("shopping-cart", "ez-header__icon")}<span class="ez-cart-count" id="header-cart-count">0</span>
  </button>`;
  root.innerHTML = `<div class="store-page store-template-${esc(template)} flex min-h-screen flex-col">
    ${layout.announcement ? `<div class="announcement">${esc(layout.announcement)}</div>` : ""}
    ${officialHeader({
      brandHref: `/toko/${encodeURIComponent(slug)}`,
      brandText: store.name,
      brandLogo: store.logo_url || "/assets/images/logo.svg?v=20270102c",
      nav: storeNav,
      mobileNav: storeMobileNav,
      actions: cartBtn,
    })}

    <main class="ez-store flex-1">
      <div class="container mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 md:pt-10 lg:px-8">
        <header class="ez-db-hero store-hero relative overflow-hidden rounded-[2rem] border border-slate-800/80 bg-slate-950 text-white shadow-2xl shadow-slate-900/15">
          ${heroImage ? `<div class="store-hero-bg" style="background-image:url('${esc(heroImage)}')"></div>` : ""}
          <div class="ez-db-hero-grid pointer-events-none absolute inset-0 opacity-25"></div>
          <div class="ez-db-glow-blue pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full"></div>
          <div class="ez-db-glow-indigo pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full"></div>
          <div class="relative z-10 px-6 py-9 sm:px-10 md:py-12 lg:px-12">
            <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-2 text-xs text-slate-400 sm:text-sm">
              <a href="/" class="transition-colors hover:text-white">${esc(t("Beranda"))}</a>
              <i data-lucide="chevron-right" class="h-3.5 w-3.5" aria-hidden="true"></i>
              <span class="text-slate-200">${esc(store.name)}</span>
            </nav>
            <div class="mt-6 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div class="max-w-3xl">
                <p class="inline-flex items-center gap-2 rounded-full border border-blue-400/25 bg-blue-400/10 px-4 py-1.5 text-xs font-medium text-blue-200">
                  <span class="flex h-2 w-2 rounded-full bg-blue-400"></span>
                  ${esc([t(store.category || ""), t(store.subcategory || "")].filter(Boolean).join(" • ") || t("Toko Online"))}
                </p>
                <div class="mt-5 flex items-start gap-4">
                  ${logoHtml}
                  <div class="min-w-0">
                    <h1 class="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
                      <span class="ez-db-gradient-text">${esc(layout.hero_title || store.name)}</span>
                    </h1>
                    <p class="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">${esc(layout.hero_subtitle || store.description || t("Temukan produk pilihan kami."))}</p>
                  </div>
                </div>
                <ul class="mt-6 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  ${store.city ? `<li class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">${icon("map-pin", "h-3.5 w-3.5 text-blue-300")} ${esc(store.city)}</li>` : ""}
                  ${store.phone ? `<li class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">${icon("phone", "h-3.5 w-3.5 text-indigo-300")} ${esc(store.phone)}</li>` : ""}
                  <li class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">${icon("shopping-bag", "h-3.5 w-3.5 text-sky-300")} ${totalProductsCount} ${esc(t("produk"))}</li>
                </ul>
                <div class="mt-7 flex flex-wrap gap-3">
                  <a href="#katalog" class="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 transition-colors hover:bg-blue-400">${icon("shopping-bag", "h-4 w-4")} ${esc(t("Lihat Katalog"))}</a>
                  ${storePhone ? `<a href="https://wa.me/${esc(storePhone)}" target="_blank" rel="noopener" class="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-100 transition-colors hover:bg-white/10">${icon("message-circle", "h-4 w-4")} ${esc(t("Hubungi Penjual"))}</a>` : ""}
                  <button type="button" id="store-share-btn" class="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-100 transition-colors hover:bg-white/10">${icon("qr-code", "h-4 w-4")} ${esc(t("Bagikan Toko"))}</button>
                </div>
              </div>
            </div>
          </div>
        </header>

        ${voucherPromos.length ? `<section class="scroll-mt-28 mt-10" id="promo" aria-labelledby="heading-promo">
          <div class="ez-db-section-head">
            <h2 class="ez-db-section-title" id="heading-promo">${esc(t("Promo tersedia"))}</h2>
            <span class="ez-db-section-line" aria-hidden="true"></span>
          </div>
          <p class="ez-db-section-desc mt-3">${esc(t("Gunakan kode promo berikut saat checkout untuk mendapatkan potongan harga."))}</p>
          <div class="promo-grid mt-5">
            ${voucherPromos.map((p) => `<div class="promo-card">
              <div class="flex justify-between items-center gap-2 flex-wrap">
                <span class="promo-code code">${esc(p.code)}</span>
                <span class="badge badge-primary">${esc(promoValueText(p))}</span>
              </div>
              <div class="strong">${esc(p.name)}</div>
              ${p.description ? `<div class="small muted">${esc(p.description)}</div>` : ""}
              <div class="small muted">${esc(t("Min. belanja"))}: ${rupiah(p.min_purchase || 0)}${p.max_discount != null ? ` • ${esc(t("Maks. Diskon"))}: ${rupiah(p.max_discount)}` : ""}${p.ends_at ? ` • ${esc(t("Berakhir"))}: ${esc(formatDate(`${p.ends_at}T00:00:00`))}` : ""}${p.start_time && p.end_time ? ` • ${esc(t("Jam"))}: ${esc(p.start_time)}–${esc(p.end_time)} WIB` : ""}</div>
            </div>`).join("")}
          </div>
        </section>` : ""}

        ${featuredProducts.length ? `<section class="scroll-mt-28 mt-10" id="unggulan" aria-labelledby="heading-unggulan">
          <div class="ez-db-section-head">
            <h2 class="ez-db-section-title" id="heading-unggulan">${esc(t("Produk Pilihan"))}</h2>
            <span class="ez-db-section-line" aria-hidden="true"></span>
          </div>
          <p class="ez-db-section-desc mt-3">${esc(t("Geser untuk melihat produk pilihan dari {name}.", { name: store.name }))}</p>
          <div id="store-featured-slider" class="splide store-featured-slider mt-5" aria-label="${esc(t("Produk Pilihan"))}">
            <div class="splide__track"><ul class="splide__list">${featuredProducts.map(featuredCard).join("")}</ul></div>
          </div>
        </section>` : ""}

        <section class="scroll-mt-28 mt-10" id="katalog" aria-labelledby="heading-katalog">
          <div class="ez-db-section-head">
            <h2 class="ez-db-section-title" id="heading-katalog">${esc(t("Katalog Produk"))}</h2>
            <span class="ez-db-section-line" aria-hidden="true"></span>
          </div>
          <p class="ez-db-section-desc mt-3">${esc(t("Jelajahi produk {name} dan tambahkan ke keranjang.", { name: store.name }))}</p>
          <div class="ez-db-panel rounded-3xl border border-slate-200 bg-white shadow-xl mt-5">
            <div class="ez-db-panel-body p-5 sm:p-6">
              <div class="catalog-toolbar">
                <div class="search-box">
                  ${icon("search", "h-4 w-4")}
                  <input class="input" id="store-search" type="search" placeholder="${esc(t("Cari produk..."))}" aria-label="${esc(t("Cari produk..."))}">
                </div>
                <div class="category-pills" id="category-pills">
                  <button type="button" class="chip active" data-cat="">${esc(t("Semua Produk"))}</button>
                  ${categories.map((c) => `<button type="button" class="chip" data-cat="${esc(c.id)}">${esc(c.name)} <span class="muted">${c.product_count}</span></button>`).join("")}
                </div>
                <select class="select" id="store-sort" style="width:auto;min-width:170px" aria-label="${esc(t("Urutkan"))}">
                  <option value="featured">${esc(t("Unggulan"))}</option>
                  <option value="newest">${esc(t("Terbaru"))}</option>
                  <option value="price_asc">${esc(t("Harga Terendah"))}</option>
                  <option value="price_desc">${esc(t("Harga Tertinggi"))}</option>
                  <option value="rating">${esc(t("Rating Tertinggi"))}</option>
                </select>
              </div>
            </div>
          </div>
          <div id="product-grid" class="product-grid mt-5"></div>
          <div id="product-pager" class="public-pager"></div>
        </section>

        ${paymentFaqPoliciesHtml}

        <section class="scroll-mt-28 mt-10" id="tentang" aria-labelledby="heading-tentang">
          <div class="ez-db-panel rounded-3xl border border-slate-200 bg-white shadow-xl">
            <div class="ez-db-panel-head border-b border-slate-200 p-5 sm:p-6">
              <div class="ez-db-section-head">
                <h2 class="ez-db-section-title" id="heading-tentang">${esc(layout.about_title || t("Tentang {name}", { name: store.name }))}</h2>
                <span class="ez-db-section-line" aria-hidden="true"></span>
              </div>
            </div>
            <div class="ez-db-panel-body p-5 sm:p-6">
              <div class="grid grid-2" style="align-items:start">
                <div>
                  <div class="muted store-about-text">${layout.about_text ? sanitizeRichHtml(layout.about_text) : esc(store.description || t("Belum ada deskripsi toko."))}</div>
                  <div class="flex flex-wrap gap-1 mt-2">
                    ${store.category ? `<span class="badge badge-primary">${esc(t(store.category))}</span>` : ""}
                    ${store.subcategory ? `<span class="badge badge-neutral">${esc(t(store.subcategory))}</span>` : ""}
                    ${store.city ? `<span class="badge badge-neutral">${esc(store.city)}</span>` : ""}
                  </div>
                </div>
                <dl class="kv">
                  <dt>${esc(t("Alamat"))}</dt><dd>${esc(store.address || "-")}${store.city ? `, ${esc(store.city)}` : ""}${store.province ? `, ${esc(store.province)}` : ""}</dd>
                  <dt>${esc(t("Telepon"))}</dt><dd>${esc(store.phone || "-")}</dd>
                  <dt>${esc(t("Email"))}</dt><dd>${esc(store.email || "-")}</dd>
                  ${storeSocialLinksHtml(layout.social_links)}
                </dl>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
    ${officialFooter()}
    <button type="button" class="cart-fab" id="cart-fab" aria-label="${esc(t("Keranjang"))}">${icon("shopping-cart", "h-4 w-4")} ${esc(t("Keranjang"))} <span class="count" id="fab-count">0</span></button>
    <div id="cart-root"></div>
    <div id="modal-root"></div>
  </div>`;

  renderIcons(root);

  const featuredEl = root.querySelector("#store-featured-slider");
  if (featuredEl) {
    ensureVendor("splide").then((SplideCtor) => {
      if (!featuredEl.isConnected || !featuredEl.querySelector(".splide__slide")) return;
      featuredSplide = new SplideCtor(featuredEl, {
        type: "slide",
        perPage: 4,
        perMove: 1,
        gap: "1rem",
        arrows: true,
        pagination: true,
        drag: true,
        breakpoints: {
          1100: { perPage: 3 },
          860: { perPage: 2 },
          560: { perPage: 1 },
        },
      });
      featuredSplide.mount();
    }).catch((err) => console.warn("[splide]", err));
  }

  root.querySelector("#store-share-btn")?.addEventListener("click", shareStore);

  const grid = root.querySelector("#product-grid");
  const pagerEl = root.querySelector("#product-pager");

  const renderCatalog = () => {
    const list = catalogProducts;
    if (!list.length) {
      destroyMasonry(grid);
      grid.innerHTML = `<div style="grid-column:1/-1" class="card card-pad">${emptyState(t("Belum ada produk"), t("Coba ubah filter atau kata kunci pencarian."), "package-search")}</div>`;
      renderIcons(grid);
    } else {
      grid.innerHTML = list.map((p) => {
        const img = productImage(p);
        const stock = p.total_stock;
        const isPreorder = Boolean(p.is_preorder);
        const out = !isPreorder && stock <= 0;
        const hasVariant = (p.variants || []).length > 0;
        return `<article class="product-card" data-product-id="${esc(p.id)}">
          <div class="product-thumb">
            ${img ? `<img src="${esc(img)}" alt="${esc(p.name)}" loading="lazy">` : `<div class="feature-icon" style="margin:0;background:transparent">${icon("image")}</div>`}
            ${p.is_featured ? `<span class="badge badge-primary">${esc(t("Unggulan"))}</span>` : ""}
            ${p.is_physical === false ? `<span class="badge badge-info ez-card-np">${esc(t("Non-fisik"))}</span>` : ""}
            ${isPreorder ? `<span class="badge badge-warning" style="left:auto;right:.55rem">${esc(t("Pre-order"))}</span>` : out ? `<span class="badge badge-danger" style="left:auto;right:.55rem">${esc(t("Habis"))}</span>` : ""}
          </div>
          <div class="product-card-body">
            <div class="product-cat">${esc(p.category?.name || store.name)}</div>
            <h3 class="product-name">${esc(p.name)}</h3>
            <div class="product-price">${rupiah(p.price)} ${p.compare_price && p.compare_price > p.price ? `<s>${rupiah(p.compare_price)}</s>` : ""}</div>
            ${productRatingHtml(p)}
            <div class="small muted">${isPreorder ? esc(t("Pre-order • Estimasi {days} hari", { days: Number(p.preorder_days || 7) })) : out ? esc(t("Habis")) : hasVariant ? `${(p.variants || []).length} ${esc(t("Varian"))}` : `${esc(t("Stok"))}: ${stock}`}</div>
            <div class="product-card-foot">
              <button type="button" class="btn btn-secondary btn-sm grow" data-detail="${esc(p.id)}">${esc(t("Detail"))}</button>
              <button type="button" class="btn btn-secondary btn-sm" data-share="${esc(p.id)}" aria-label="${esc(t("Bagikan produk ini"))}" title="${esc(t("Bagikan Produk"))}">${icon("share-2")}</button>
              <button type="button" class="btn btn-primary btn-sm grow" data-add="${esc(p.id)}" ${out ? "disabled" : ""}>${icon("plus")} ${esc(hasVariant ? t("Pilih Varian") : t("Tambah"))}</button>
            </div>
          </div>
        </article>`;
      }).join("");
      renderIcons(grid);
      enhanceMasonry(grid, { itemSelector: ".product-card" });
    }
    if (pagerEl) {
      pagerEl.innerHTML = (catalogMeta.total || 0) > 0
        ? pagerHtml(catalogMeta, { pageSizes: [12, 24, 48, 96], label: t("produk") })
        : "";
      bindPager(pagerEl, catalogMeta, {
        onPage: (p) => { catalogPage = p; loadCatalog(); },
        onSize: (n) => { catalogLimit = n; catalogPage = 1; loadCatalog(); },
      });
    }
  };

  const loadCatalog = async () => {
    const seq = ++catalogSeq;
    const params = new URLSearchParams();
    params.set("page", String(catalogPage));
    params.set("limit", String(catalogLimit));
    if (searchTerm.trim()) params.set("q", searchTerm.trim());
    if (activeCategory) params.set("category_id", activeCategory);
    if (sortTerm) params.set("sort", sortTerm);
    destroyMasonry(grid);
    grid.innerHTML = `<div style="grid-column:1/-1" class="page-loader"><div class="spinner"></div></div>`;
    if (pagerEl) pagerEl.innerHTML = "";
    try {
      const res = await api(`/public/stores/${encodeURIComponent(slug)}?${params.toString()}`);
      if (seq !== catalogSeq) return;
      catalogProducts = res.products || [];
      catalogMeta = res.meta || { page: catalogPage, limit: catalogLimit, total: catalogProducts.length, pages: 1 };
      catalogPage = Number(catalogMeta.page || catalogPage);
      if (Array.isArray(res.featured)) featuredProducts = res.featured;
      renderCatalog();
    } catch (err) {
      if (seq !== catalogSeq) return;
      catalogProducts = [];
      catalogMeta = { page: 1, limit: catalogLimit, total: 0, pages: 1 };
      grid.innerHTML = `<div style="grid-column:1/-1" class="card card-pad">${emptyState(t("Gagal memuat produk"), err.message || t("Terjadi kesalahan"), "alert-triangle")}</div>`;
      renderIcons(grid);
      toast(err.message || t("Gagal memuat produk"), "error");
    }
  };

  const updateCartBadges = () => {
    const count = cartCount();
    root.querySelector("#header-cart-count").textContent = count;
    root.querySelector("#fab-count").textContent = count;
  };

  const findProduct = (id) => catalogProducts.find((p) => p.id === id) || featuredProducts.find((p) => p.id === id) || (matchedProduct?.id === id ? matchedProduct : null);
  const openProductModal = (product) => {
    trackStorefrontOnce(`product:${slug}:${product.id}`, slug, "product_view", { product: product.slug || product.id });
    const variants = product.variants || [];
    const images = product.images || [];
    if (!images.length && product.primary_image) images.push({ url: product.primary_image, alt: product.name });
    let selectedVariant = variants[0] || null;
    const priceOf = () => selectedVariant
      ? Number(selectedVariant.price ?? selectedVariant.price_override ?? product.price ?? 0)
      : Number(product.price ?? 0);
    const compareOf = () => {
      const raw = selectedVariant ? Number(selectedVariant.compare_price ?? 0) : Number(product.compare_price ?? 0);
      return raw > priceOf() ? raw : 0;
    };
    const basePriceOf = () => compareOf() || priceOf();
    const priceHtml = () => `${rupiah(priceOf())}${compareOf() ? ` <s>${rupiah(compareOf())}</s>` : ""}`;
    const stockOf = () => selectedVariant ? selectedVariant.stock : product.total_stock;
    const isPreorder = Boolean(product.is_preorder);
    const preorderDays = Number(product.preorder_days || 7);
    const stockInfoText = () => isPreorder
      ? `${t("Pre-order")} • ${t("Estimasi {days} hari", { days: preorderDays })}`
      : `${t("Stok")}: ${stockOf()}`;
    const modalHtml = `<div class="stack" style="gap:1.15rem">
      <div class="grid grid-2" style="gap:1.25rem">
        <div>
          <div class="product-thumb" style="border-radius:1rem;border:1px solid var(--border);overflow:hidden" id="modal-main-img">
            ${images.length ? `<img src="${esc(images[0].url)}" alt="${esc(product.name)}" id="modal-main-img-el" style="width:100%;height:100%;object-fit:cover">` : `<div class="feature-icon" style="margin:0;background:transparent">${icon("image")}</div>`}
          </div>
          ${images.length > 1 ? `<div class="image-thumbs">${images.map((im, i) => `<button type="button" class="image-thumb" data-img-index="${i}" style="border:2px solid ${i === 0 ? "var(--primary)" : "var(--border)"}"><img src="${esc(im.url)}" alt=""></button>`).join("")}</div>` : ""}
        </div>
        <div class="stack">
          <div class="product-cat">${esc(product.category?.name || store.name)}</div>
          <h2 style="margin:0;font-size:1.35rem">${esc(product.name)}</h2>
          <div class="flex items-center gap-2 flex-wrap">${ratingStars(product.rating_average || 0, product.rating_count || 0, { showEmpty: true })}</div>
          <div class="product-price" style="font-size:1.35rem" id="modal-price">${priceHtml()}</div>
          ${product.is_physical === false ? `<div class="flex gap-1 flex-wrap"><span class="badge badge-info">${esc(t("Non-fisik"))}</span><span class="small muted">${esc(t("Tanpa pengiriman (produk non-fisik)"))}</span></div>` : ""}
          ${isPreorder ? `<div class="ez-preorder-box">
            <div class="flex items-center gap-1 flex-wrap"><span class="badge badge-warning">${esc(t("Pre-order"))}</span><span class="small">${esc(t("Estimasi {days} hari", { days: preorderDays }))}</span></div>
            ${product.preorder_note ? `<div class="small muted" style="white-space:pre-line">${esc(product.preorder_note)}</div>` : ""}
          </div>` : ""}
          <p class="muted" style="margin:0;font-size:.88rem;white-space:pre-line">${esc(product.description || t("Belum ada deskripsi produk."))}</p>
          ${variants.length ? `<div class="field"><label class="label">${esc(t("Pilih Varian"))}</label>
            <select class="select" id="modal-variant">${variants.map((v) => {
              const vPrice = Number(v.price ?? v.price_override ?? product.price ?? 0);
              const vCompare = Number(v.compare_price ?? 0);
              const vStockLabel = isPreorder ? t("Pre-order") : v.stock <= 0 ? t("Habis") : `stok ${v.stock}`;
              return `<option value="${esc(v.id)}" ${!isPreorder && v.stock <= 0 ? "disabled" : ""}>${esc(v.name)} — ${rupiah(vPrice)}${vCompare > vPrice ? ` (${rupiah(vCompare)})` : ""} (${esc(vStockLabel)})</option>`;
            }).join("")}</select></div>` : ""}
          <div class="field"><label class="label">${esc(t("Jumlah"))} *</label>
            <input class="input" type="number" id="modal-qty" min="1" ${isPreorder ? `max="9999"` : ""} step="1" required value="1" style="max-width:120px"></div>
          <div class="small muted" id="modal-stock">${esc(stockInfoText())}</div>
          <div id="modal-error" class="form-error hidden"></div>
          <button type="button" class="btn btn-secondary btn-block" id="modal-share-btn">${icon("share-2")} ${esc(t("Bagikan Produk"))}</button>
          <button type="button" class="btn btn-primary btn-block" id="modal-add-btn" ${!isPreorder && stockOf() <= 0 ? "disabled" : ""}>${icon("shopping-cart")} ${esc(t("Tambah ke Keranjang"))}</button>
        </div>
      </div>
      <div class="divider"></div>
      <section class="stack" id="modal-reviews" aria-label="${esc(t("Rating & Ulasan Produk"))}">
        <div class="flex justify-between items-center flex-wrap gap-2">
          <div>
            <h3 style="margin:0;font-size:1.05rem">${esc(t("Rating & Ulasan"))}</h3>
            <div class="small muted">${esc(t("Ulasan pembeli terverifikasi untuk produk ini."))}</div>
          </div>
          <select class="select" id="modal-review-sort" style="width:auto;min-width:165px" aria-label="${esc(t("Urutkan Ulasan"))}">
            <option value="newest">${esc(t("Ulasan Terbaru"))}</option>
            <option value="highest">${esc(t("Rating Tertinggi"))}</option>
            <option value="lowest">${esc(t("Rating Terendah"))}</option>
          </select>
        </div>
        <div id="modal-reviews-summary"></div>
        <div id="modal-reviews-list" class="reviews-list"></div>
        <div id="modal-reviews-pager" class="public-pager"></div>
        <div class="alert small" style="margin:0">${esc(t("Pembeli dapat memberi rating setelah pesanan selesai melalui halaman Lacak Pesanan."))} <a class="link" href="/lacak">${esc(t("Lacak Pesanan"))}</a></div>
      </section>
    </div>`;
    showModal({
      title: t("Detail Produk"),
      body: modalHtml,
      size: "modal-lg",
      onMount(modal, close) {
        renderIcons(modal);
        const priceEl = modal.querySelector("#modal-price");
        const stockEl = modal.querySelector("#modal-stock");
        const variantSel = modal.querySelector("#modal-variant");
        const qtyInput = modal.querySelector("#modal-qty");
        const addBtn = modal.querySelector("#modal-add-btn");
        const errEl = modal.querySelector("#modal-error");
        const mainImg = modal.querySelector("#modal-main-img-el");
        modal.querySelector("#modal-share-btn")?.addEventListener("click", () => shareProduct(product));
        const reviewsSummaryEl = modal.querySelector("#modal-reviews-summary");
        const reviewsListEl = modal.querySelector("#modal-reviews-list");
        const reviewsPagerEl = modal.querySelector("#modal-reviews-pager");
        const reviewSortSel = modal.querySelector("#modal-review-sort");
        let reviewPage = 1;
        let reviewLimit = 5;
        let reviewSort = "newest";
        let reviewSeq = 0;
        const renderReviews = (res) => {
          if (!reviewsListEl || !reviewsSummaryEl) return;
          const summary = res.summary || { average: 0, count: 0, distribution: {} };
          const dist = summary.distribution || {};
          const count = Number(summary.count || 0);
          const avg = Number(summary.average || 0);
          const distRows = [5, 4, 3, 2, 1].map((star) => {
            const c = Number(dist[String(star)] || 0);
            const pct = count > 0 ? Math.round((c / count) * 100) : 0;
            return `<div class="review-dist-row"><span>${star} ★</span><div class="review-dist-bar"><span style="width:${pct}%"></span></div><span>${c}</span></div>`;
          }).join("");
          reviewsSummaryEl.innerHTML = `<div class="review-summary">
            <div class="review-score"><strong>${avg.toFixed(1)}</strong><span>/ 5</span></div>
            <div class="review-summary-main">
              ${ratingStars(avg, null)}
              <div class="small muted">${esc(t("{count} ulasan", { count }))}</div>
            </div>
            <div class="review-distribution">${distRows}</div>
          </div>`;
          const list = res.reviews || [];
          reviewsListEl.innerHTML = list.length
            ? list.map(reviewCardHtml).join("")
            : emptyState(t("Belum ada ulasan"), t("Jadilah yang pertama memberi rating setelah pesanan selesai."), "star");
          renderIcons(reviewsListEl);
          const meta = res.meta || { page: reviewPage, limit: reviewLimit, total: count, pages: 1 };
          if (reviewsPagerEl) {
            reviewsPagerEl.innerHTML = meta.total > reviewLimit
              ? pagerHtml(meta, { pageSizes: [5, 10, 20], label: t("ulasan") })
              : "";
            bindPager(reviewsPagerEl, meta, {
              onPage: (p) => { reviewPage = p; loadReviews(); },
              onSize: (n) => { reviewLimit = n; reviewPage = 1; loadReviews(); },
            });
          }
        };
        const loadReviews = async () => {
          const seq = ++reviewSeq;
          if (reviewsListEl) reviewsListEl.innerHTML = `<div class="page-loader"><div class="spinner"></div></div>`;
          try {
            const params = new URLSearchParams({ page: String(reviewPage), limit: String(reviewLimit), sort: reviewSort });
            const res = await api(`/public/products/${encodeURIComponent(product.id)}/reviews?${params.toString()}`);
            if (seq !== reviewSeq || !modal.isConnected) return;
            renderReviews(res);
          } catch (err) {
            if (seq !== reviewSeq || !modal.isConnected) return;
            if (reviewsListEl) {
              reviewsListEl.innerHTML = emptyState(t("Gagal memuat ulasan"), err.message || t("Terjadi kesalahan"), "alert-triangle");
              renderIcons(reviewsListEl);
            }
          }
        };
        if (reviewSortSel) {
          enhanceTomSelect(reviewSortSel, {
            controlInput: null,
            onChange: (value) => { reviewSort = value || "newest"; reviewPage = 1; loadReviews(); },
          });
        }
        loadReviews();
        const refresh = () => {
          priceEl.innerHTML = priceHtml();
          stockEl.textContent = stockInfoText();
          addBtn.disabled = !isPreorder && stockOf() <= 0;
          if (qtyInput) {
            qtyInput.max = isPreorder ? 9999 : Math.max(1, stockOf());
            if (qtyInput.dataset.touched) validateField(qtyInput);
          }
        };
        modal.querySelectorAll("[data-img-index]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const idx = Number(btn.dataset.imgIndex);
            if (mainImg && images[idx]) mainImg.src = images[idx].url;
            modal.querySelectorAll("[data-img-index]").forEach((b) => b.style.borderColor = "var(--border)");
            btn.style.borderColor = "var(--primary)";
          });
        });
        if (variantSel) {
          variantSel.addEventListener("change", () => {
            selectedVariant = variants.find((v) => v.id === variantSel.value) || null;
            qtyInput.value = 1;
            refresh();
          });
          const firstAvailable = isPreorder ? variants[0] : variants.find((v) => v.stock > 0);
          if (firstAvailable) {
            selectedVariant = firstAvailable;
            variantSel.value = firstAvailable.id;
          }
          enhanceTomSelect(variantSel, { placeholder: t("Pilih Varian"), searchField: ["text"] });
          refresh();
        }
        addBtn.addEventListener("click", () => {
          errEl.classList.add("hidden");
          if (!validateField(qtyInput)) { toast(qtyInput.dataset.error || t("Jumlah tidak valid"), "error"); return; }
          const qty = parseInt(qtyInput.value, 10);
          if (!Number.isFinite(qty) || qty < 1) { toast(t("Jumlah tidak valid"), "error"); return; }
          const stock = isPreorder ? 999999 : stockOf();
          if (!isPreorder) {
            if (stock <= 0) {
              const msg = t("Stok produk habis");
              errEl.textContent = msg; errEl.classList.remove("hidden"); toast(msg, "error"); return;
            }
            if (qty > stock) {
              const msg = t("Jumlah melebihi stok tersedia");
              errEl.textContent = msg; errEl.classList.remove("hidden"); toast(msg, "error"); return;
            }
          }
          const key = product.id + (selectedVariant ? `::${selectedVariant.id}` : "");
          const existing = cart.find((it) => it.key === key);
          const currentQty = existing ? existing.quantity : 0;
          if (!isPreorder && currentQty + qty > stock) {
            const msg = t("Jumlah di keranjang melebihi stok tersedia");
            errEl.textContent = msg; errEl.classList.remove("hidden"); toast(msg, "error"); return;
          }
          if (existing) existing.quantity += qty;
          else cart.push({
            key,
            product_id: product.id,
            variant_id: selectedVariant ? selectedVariant.id : null,
            name: product.name,
            variant_name: selectedVariant ? selectedVariant.name : null,
            price: basePriceOf(),
            quantity: qty,
            image: images[0]?.url || product.primary_image || "",
            stock,
            is_physical: product.is_physical !== false,
            is_preorder: isPreorder,
            preorder_days: isPreorder ? preorderDays : null,
            preorder_note: isPreorder ? (product.preorder_note || "") : "",
          });
          saveCart();
          updateCartBadges();
          close();
          toast(t("Produk berhasil ditambahkan ke keranjang"), "success");
        });
      },
    });
  };

  const addToCart = (product) => {
    if ((product.variants || []).length > 0) { openProductModal(product); return; }
    const isPreorder = Boolean(product.is_preorder);
    const stock = isPreorder ? 999999 : product.total_stock;
    if (!isPreorder && stock <= 0) { toast(t("Stok produk habis"), "error"); return; }
    const key = product.id;
    const existing = cart.find((it) => it.key === key);
    if (existing) {
      if (!isPreorder && existing.quantity + 1 > stock) { toast(t("Jumlah di keranjang melebihi stok tersedia"), "error"); return; }
      existing.quantity += 1;
      existing.is_physical = product.is_physical !== false;
      existing.is_preorder = isPreorder;
      existing.preorder_days = isPreorder ? Number(product.preorder_days || 7) : null;
      existing.preorder_note = isPreorder ? (product.preorder_note || "") : "";
    } else {
      const finalPrice = Number(product.price ?? 0);
      const rawCompare = Number(product.compare_price ?? 0);
      cart.push({
        key,
        product_id: product.id,
        variant_id: null,
        name: product.name,
        variant_name: null,
        price: rawCompare > finalPrice ? rawCompare : finalPrice,
        quantity: 1,
        image: productImage(product),
        stock,
        is_physical: product.is_physical !== false,
        is_preorder: isPreorder,
        preorder_days: isPreorder ? Number(product.preorder_days || 7) : null,
        preorder_note: isPreorder ? (product.preorder_note || "") : "",
      });
    }
    saveCart(); updateCartBadges();
    toast(t("Produk berhasil ditambahkan ke keranjang"), "success");
  };

  const openCart = () => {
    const cartRoot = root.querySelector("#cart-root");
    const renderCart = () => {
      const auto = autoPromoData && autoPromoKey === cartSig() ? autoPromoData : null;
      const autoDiscount = Number(auto?.discount || 0);
      const preDays = maxPreorderDays(cart);
      if (!cart.length) {
        cartRoot.innerHTML = `<div class="drawer-backdrop" data-close-cart>
          <aside class="drawer" role="dialog" aria-modal="true">
            <div class="drawer-head"><h3 style="margin:0">${esc(t("Keranjang"))}</h3><button class="icon-btn" data-close-cart>${icon("x")}</button></div>
            <div class="drawer-body">${emptyState(t("Keranjang kosong"), t("Tambahkan produk dari katalog."), "shopping-cart")}</div>
          </aside>
        </div>`;
      } else {
        cartRoot.innerHTML = `<div class="drawer-backdrop" data-close-cart>
          <aside class="drawer" role="dialog" aria-modal="true">
            <div class="drawer-head"><h3 style="margin:0">${esc(t("Keranjang"))} (${cartCount()})</h3><button class="icon-btn" data-close-cart>${icon("x")}</button></div>
            <div class="drawer-body">
              ${cart.map((it, idx) => {
                const lineDisc = Number(auto?.item_discounts?.[idx]?.discount || 0);
                const unitEff = Math.max(0, it.price - lineDisc / Math.max(1, it.quantity));
                return `<div class="cart-item" data-key="${esc(it.key)}">
                ${it.image ? `<img src="${esc(it.image)}" alt="">` : `<div class="thumb" style="width:56px;height:56px;display:grid;place-items:center">${icon("package")}</div>`}
                <div class="cart-item-info">
                  <strong>${esc(it.name)}${it.is_preorder ? ` <span class="badge badge-warning">${esc(t("Pre-order"))}</span>` : ""}${it.is_physical === false ? ` <span class="badge badge-info">${esc(t("Non-fisik"))}</span>` : ""}</strong>
                  ${it.variant_name ? `<span class="small muted">${esc(it.variant_name)}</span>` : ""}
                  ${it.is_preorder ? `<span class="tiny muted">${esc(t("Estimasi {days} hari", { days: Number(it.preorder_days || 7) }))}</span>` : ""}
                  <div class="small" style="color:var(--primary);font-weight:700">${rupiah(unitEff)} ${lineDisc > 0 ? `<s class="muted" style="font-weight:400">${rupiah(it.price)}</s>` : ""}</div>
                  <div class="flex items-center justify-between mt-1">
                    <div class="cart-qty">
                      <button type="button" data-qty="-1">−</button><span>${it.quantity}</span><button type="button" data-qty="1">+</button>
                    </div>
                    <button type="button" class="btn btn-ghost btn-sm" data-remove style="color:var(--danger)">${icon("trash-2")}</button>
                  </div>
                </div>
              </div>`;
              }).join("")}
            </div>
            <div class="drawer-foot">
              <div class="summary-row"><span>${esc(t("Subtotal"))}</span><span>${rupiah(cartSubtotal())}</span></div>
              <div class="summary-row" id="cart-discount-row" style="${autoDiscount > 0 ? "" : "display:none"}"><span>${esc(t("Promo Otomatis"))}${auto?.name ? ` (${esc(auto.name)})` : ""}</span><span>− ${rupiah(autoDiscount)}</span></div>
              <div class="summary-row total"><span>${esc(t("Total"))}</span><span>${rupiah(Math.max(0, cartSubtotal() - autoDiscount))}</span></div>
              ${preDays ? `<div class="small muted ez-cart-preorder">${icon("clock")} ${esc(t("Estimasi pre-order: {days} hari", { days: preDays }))}</div>` : ""}
              <button class="btn btn-primary btn-block mt-2" id="checkout-btn">${icon("credit-card")} ${esc(t("Checkout"))}</button>
            </div>
          </aside>
        </div>`;
      }
      renderIcons(cartRoot);
      cartRoot.querySelectorAll("[data-close-cart]").forEach((el) => {
        el.addEventListener("click", (e) => { if (e.target === el || el.tagName === "BUTTON") cartRoot.innerHTML = ""; });
      });
      cartRoot.querySelectorAll(".cart-item").forEach((row) => {
        const key = row.dataset.key;
        const item = cart.find((it) => it.key === key);
        if (!item) return;
        row.querySelectorAll("[data-qty]").forEach((btn) => btn.addEventListener("click", () => {
          const delta = Number(btn.dataset.qty);
          const next = item.quantity + delta;
          if (next <= 0) cart = cart.filter((it) => it.key !== key);
          else if (!item.is_preorder && next > (item.stock || 999999)) { toast(t("Jumlah melebihi stok tersedia"), "error"); return; }
          else item.quantity = next;
          saveCart(); updateCartBadges();
          renderCart();
          ensureAutoPromo(() => { if (cartRoot.isConnected && cart.length) renderCart(); });
        }));
        row.querySelector("[data-remove]")?.addEventListener("click", () => {
          cart = cart.filter((it) => it.key !== key);
          saveCart(); updateCartBadges(); renderCart();
          ensureAutoPromo(() => { if (cartRoot.isConnected && cart.length) renderCart(); });
          toast(t("Produk dihapus dari keranjang"), "info", 2200);
        });
      });
      cartRoot.querySelector("#checkout-btn")?.addEventListener("click", openCheckout);
    };
    renderCart();
    if (cart.length) ensureAutoPromo(() => { if (cartRoot.isConnected && cart.length) renderCart(); });
  };

  const openCheckout = () => {
    if (!cart.length) return;
    root.querySelector("#cart-root").innerHTML = "";
    const subtotal = cartSubtotal();
    const allNonPhysical = cart.length > 0 && cart.every((it) => it.is_physical === false);
    const checkoutPreDays = maxPreorderDays(cart);
    const summaryLine = (it, idx, data) => {
      const lineTotal = it.price * it.quantity;
      const disc = Number(data?.item_discounts?.[idx]?.discount || 0);
      return `<div class="summary-row"><span>${esc(it.name)}${it.variant_name ? ` (${esc(it.variant_name)})` : ""} × ${it.quantity}</span><span>${disc > 0 ? `<s class="muted">${rupiah(lineTotal)}</s> ` : ""}${rupiah(Math.max(0, lineTotal - disc))}</span></div>`;
    };
    const summary = cart.map((it, idx) => summaryLine(it, idx, null)).join("");
    const promoOptions = voucherPromos.map((p) => `<option value="${esc(p.code)}">${esc(p.code)} — ${esc(p.name)} (${esc(promoValueText(p))})</option>`).join("");
    showModal({
      title: t("Checkout"),
      size: "modal-lg",
      body: `<div class="grid grid-2" style="gap:1.25rem">
        <form id="checkout-form" class="stack" novalidate>
          <div id="checkout-error" class="form-error hidden"></div>
          <div class="field"><label class="label">${esc(t("Nama lengkap"))} *</label><input class="input" name="name" required maxlength="160" placeholder="${esc(t("Nama penerima"))}"></div>
          <div class="form-grid">
            <div class="field"><label class="label">${esc(t("Telepon"))} *</label><input class="input" name="phone" required maxlength="40" placeholder="08xxxxxxxxxx"></div>
            <div class="field"><label class="label">${esc(t("Email"))}</label><input class="input" type="email" name="email" placeholder="nama@email.com"></div>
          </div>
          ${allNonPhysical ? `<div class="alert small" style="margin:0">${esc(t("Alamat pengiriman tidak diperlukan untuk produk non-fisik."))}</div>` : ""}
          <div id="checkout-shipping-fields" class="stack${allNonPhysical ? " hidden" : ""}">
            <div class="field"><label class="label">${esc(t("Alamat pengiriman"))}</label><textarea class="textarea" name="address" rows="3" placeholder="${esc(t("Nama jalan, nomor rumah, RT/RW, kelurahan, kecamatan"))}"></textarea></div>
            <div class="form-grid">
              <div class="field"><label class="label">${esc(t("Kota"))}</label><input class="input" name="city"></div>
              <div class="field"><label class="label">${esc(t("Kode Pos"))}</label><input class="input" name="postal_code"></div>
            </div>
          </div>
          ${paymentMethods.length ? `<div class="field"><label class="label">${esc(t("Pilih Metode Pembayaran"))} *</label>
            <select class="select" name="payment_method_id" required>
              <option value="">${esc(t("Pilih salah satu metode pembayaran yang tersedia."))}</option>
              ${paymentMethods.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(paymentMethodTypeLabel(m.method_type))})</option>`).join("")}
            </select>
            <span class="help">${esc(t("Pembayaran langsung ke penjual"))}</span>
          </div>` : `<div class="alert">${esc(t("Penjual belum menambahkan metode pembayaran. Silakan hubungi penjual untuk informasi pembayaran."))}</div>`}
          ${voucherPromos.length ? `<div class="field"><label class="label">${esc(t("Kode Promo"))}</label>
            <select class="select" name="promo_code" id="checkout-promo">
              <option value="">${esc(t("Tanpa kode voucher"))}</option>
              ${promoOptions}
            </select>
            <span class="help">${esc(t("Pilih voucher yang tersedia (opsional). Promo otomatis toko tetap dihitung."))}</span>
          </div>` : ""}
          <div class="field"><label class="label">${esc(t("Pesan untuk penjual"))}</label><textarea class="textarea" name="notes" rows="2"></textarea></div>
        </form>
        <div>
          <div class="card card-pad" style="background:var(--surface-soft)">
            <h4 style="margin-bottom:.75rem">${esc(t("Ringkasan Pesanan"))}</h4>
            <div id="checkout-summary-items">${summary}</div>
            <div class="summary-row"><span>${esc(t("Subtotal"))}</span><span id="checkout-subtotal">${rupiah(subtotal)}</span></div>
            <div class="summary-row" id="checkout-discount-row" style="display:none"><span id="checkout-discount-label">${esc(t("Potongan Promo"))}</span><span id="checkout-discount">− ${rupiah(0)}</span></div>
            <div class="summary-row total"><span>${esc(t("Total"))}</span><span id="checkout-total">${rupiah(subtotal)}</span></div>
            ${checkoutPreDays ? `<div class="small muted ez-checkout-preorder">${icon("clock")} ${esc(t("Estimasi pre-order: {days} hari", { days: checkoutPreDays }))}</div>` : ""}
            <div id="checkout-payment-preview" class="mt-2"></div>
            <p class="small muted mt-2" style="margin-bottom:0">${esc(t("Pembayaran dilakukan langsung kepada penjual melalui metode pembayaran yang dipilih. EazZy Apps hanya menyediakan halaman toko dan pencatatan pesanan, tidak menampung dana, dan tidak mengambil potongan transaksi."))}</p>
          </div>
        </div>
      </div>`,
      footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
        <button type="button" class="btn btn-primary" id="submit-order-btn">${icon("check")} ${esc(t("Kirim Pesanan"))}</button>`,
      onMount(modal, close) {
        renderIcons(modal);
        const btn = modal.querySelector("#submit-order-btn");
        const errBox = modal.querySelector("#checkout-error");
        const paySelect = modal.querySelector('#checkout-form select[name="payment_method_id"]');
        const payPreview = modal.querySelector("#checkout-payment-preview");
        const updatePaymentPreview = () => {
          if (!payPreview) return;
          const id = paySelect?.value || "";
          const method = paymentMethods.find((m) => m.id === id);
          payPreview.innerHTML = method ? `<div class="label">${esc(t("Instruksi Pembayaran"))}</div>${paymentPreviewHtml(method, true)}` : "";
        };
        if (paySelect) {
          paySelect.addEventListener("change", updatePaymentPreview);
          enhanceTomSelect(paySelect, { controlInput: null, placeholder: t("Pilih Metode Pembayaran"), onChange: updatePaymentPreview }).then((ts) => {
            if (!ts) paySelect.addEventListener("change", updatePaymentPreview);
          });
          updatePaymentPreview();
        }
        const promoSelect = modal.querySelector("#checkout-promo");
        const discountRow = modal.querySelector("#checkout-discount-row");
        const discountLabel = modal.querySelector("#checkout-discount-label");
        const discountEl = modal.querySelector("#checkout-discount");
        const totalEl = modal.querySelector("#checkout-total");
        const summaryItemsEl = modal.querySelector("#checkout-summary-items");
        let promoSeq = 0;
        const promoState = { auto: null, voucher: null };
        const renderPromoState = () => {
          const auto = promoState.auto;
          const voucher = promoState.voucher;
          const voucherDiscount = Number(voucher?.discount || 0);
          const autoDiscount = Number(auto?.discount || 0);
          const applied = voucher && voucherDiscount >= autoDiscount
            ? voucher
            : (autoDiscount > 0 ? auto : null);
          const discount = Number(applied?.discount || 0);
          if (summaryItemsEl) summaryItemsEl.innerHTML = cart.map((it, idx) => summaryLine(it, idx, applied)).join("");
          if (discount > 0) {
            const isVoucher = applied && applied.code;
            if (discountLabel) {
              discountLabel.textContent = isVoucher
                ? `${t("Potongan Promo")} (${applied.code})`
                : `${t("Promo Otomatis")}${applied?.name ? ` (${applied.name})` : ""}`;
            }
            if (discountEl) discountEl.textContent = `− ${rupiah(discount)}`;
            if (discountRow) discountRow.style.display = "";
          } else if (discountRow) {
            discountRow.style.display = "none";
          }
          if (totalEl) totalEl.textContent = rupiah(Math.max(0, subtotal - discount));
        };
        const applyPromo = async (code) => {
          const my = ++promoSeq;
          const errBox = modal.querySelector("#checkout-error");
          if (!code) {
            promoState.voucher = null;
            renderPromoState();
            if (errBox && errBox.textContent) { errBox.textContent = ""; errBox.classList.add("hidden"); }
            return;
          }
          try {
            const res = await api(`/public/stores/${encodeURIComponent(slug)}/promo`, {
              method: "POST",
              body: { code, items: cartPayload() },
            });
            if (my !== promoSeq || !modal.isConnected) return;
            promoState.voucher = res;
            renderPromoState();
            if (errBox && errBox.textContent) { errBox.textContent = ""; errBox.classList.add("hidden"); }
          } catch (err) {
            if (my !== promoSeq || !modal.isConnected) return;
            promoState.voucher = null;
            renderPromoState();
            if (promoSelect?._tomSelect) {
              promoSelect._tomSelect.setValue("", true);
            } else if (promoSelect) {
              promoSelect.value = "";
            }
            const msg = err.message || t("Gagal memeriksa promo");
            if (errBox) { errBox.textContent = msg; errBox.classList.remove("hidden"); }
            toast(msg, "error");
          }
        };
        if (promoSelect) {
          enhanceTomSelect(promoSelect, {
            controlInput: null,
            placeholder: t("Tanpa kode voucher"),
            onChange: (value) => applyPromo(value || ""),
          });
        }
        ensureAutoPromo((res) => {
          if (!modal.isConnected) return;
          promoState.auto = res;
          renderPromoState();
        });
        btn.addEventListener("click", async () => {
          errBox.classList.add("hidden");
          const form = modal.querySelector("#checkout-form");
          if (!validateForm(form)) return;
          const fd = new FormData(form);
          const customer = {
            name: String(fd.get("name") || "").trim(),
            phone: String(fd.get("phone") || "").trim() || null,
            email: String(fd.get("email") || "").trim() || null,
            address: allNonPhysical ? null : (String(fd.get("address") || "").trim() || null),
            city: allNonPhysical ? null : (String(fd.get("city") || "").trim() || null),
            postal_code: allNonPhysical ? null : (String(fd.get("postal_code") || "").trim() || null),
          };
          const notes = String(fd.get("notes") || "").trim() || null;
          const paymentMethodId = String(fd.get("payment_method_id") || "").trim() || null;
          if (!customer.name || !customer.phone) {
            const msg = t("Nama dan nomor telepon wajib diisi");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
          }
          if (paymentMethods.length && !paymentMethodId) {
            const msg = t("Pilih salah satu metode pembayaran yang tersedia.");
            errBox.textContent = msg; errBox.classList.remove("hidden"); toast(msg, "error"); return;
          }
          setButtonLoading(btn, true, "Memproses...");
          try {
            const promoCode = String(fd.get("promo_code") || "").trim() || null;
            const res = await api(`/public/stores/${encodeURIComponent(slug)}/orders`, {
              method: "POST",
              body: { customer, notes, payment_method_id: paymentMethodId, promo_code: promoCode, items: cart.map((it) => ({ product_id: it.product_id, variant_id: it.variant_id, quantity: it.quantity })) },
            });
            cart = [];
            saveCart(); updateCartBadges();
            toast(t("Pesanan berhasil dibuat"), "success");
            close();
            const createdOrder = res.order;
            const successPayHtml = createdOrder.payment_method_name ? `<div class="card card-pad mt-3 text-left" style="background:var(--surface-soft)">
              <div class="label">${esc(t("Instruksi Pembayaran"))}</div>
              ${paymentPreviewHtml({
                name: createdOrder.payment_method_name,
                method_type: createdOrder.payment_method_type,
                account_name: createdOrder.payment_account_name,
                account_number: createdOrder.payment_account_number,
                instructions: createdOrder.payment_instructions,
                qr_image_url: createdOrder.payment_qr_url,
              }, true)}
            </div>` : "";
            const createdTrackUrl = trackShareUrl(res.order.order_number);
            showModal({
              title: t("Pesanan berhasil dibuat"),
              body: `<div class="text-center" style="padding:.5rem 0">
                <div class="feature-icon" style="margin:0 auto 1rem;background:var(--success-soft);color:var(--success)">${icon("check-circle-2")}</div>
                <p class="muted">${esc(res.message)}</p>
                <div class="code" style="font-size:1.05rem;padding:.45rem .8rem;display:inline-block">${esc(res.order.order_number)}</div>
                <div class="mt-2" style="font-size:1.2rem;font-weight:800">${rupiah(res.order.total)}</div>
                ${(res.order.promo_name || res.order.promo_code) ? `<div class="small muted mt-1">${esc(t("Promo"))}: ${res.order.promo_code ? `<span class="code">${esc(res.order.promo_code)}</span>` : esc(res.order.promo_name || t("Promo Otomatis"))} — ${esc(t("Potongan Promo"))} ${rupiah(res.order.promo_discount || 0)}</div>` : ""}
                <div class="order-success-qr">
                  <div id="order-success-qr-host" class="track-qr-box" role="img" aria-label="${esc(t("QR Lacak Pesanan"))}"></div>
                  <div class="small muted">${esc(t("Pindai QR untuk melacak pesanan"))}</div>
                  <div class="small muted">${esc(t("Pindai QR ini dengan kamera smartphone untuk membuka halaman pelacakan pesanan."))}</div>
                </div>
                ${successPayHtml}
                <p class="small muted mt-2">${esc(t("Simpan nomor pesanan ini untuk melacak status pesanan Anda."))}</p>
              </div>`,
              footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Tutup"))}</button>
                <button type="button" class="btn btn-secondary" id="order-success-share">${icon("share-2")} ${esc(t("Bagikan Pelacakan"))}</button>
                <a class="btn btn-primary" href="/lacak?q=${encodeURIComponent(res.order.order_number)}">${esc(t("Unggah Bukti Pembayaran"))}</a>`,
              onMount(modal) {
                renderIcons(modal);
                renderQrCode(modal.querySelector("#order-success-qr-host"), createdTrackUrl, {
                  size: 168,
                  filename: `qr-lacak-${res.order.order_number}`,
                });
                modal.querySelector("#order-success-share")?.addEventListener("click", () => openShareModal({
                  title: t("Bagikan Pelacakan"),
                  url: createdTrackUrl,
                  description: t("Pindai kode QR atau bagikan tautan untuk melacak pesanan ini."),
                  filename: `qr-lacak-${res.order.order_number}`,
                  text: t("Lacak pesanan {number} di EazZy Apps:", { number: res.order.order_number }),
                }));
              },
            });
            loadCatalog();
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

  root.querySelector("#header-cart-btn")?.addEventListener("click", openCart);
  root.querySelector("#cart-fab")?.addEventListener("click", openCart);
  root.querySelector("#store-search")?.addEventListener("input", (e) => {
    searchTerm = e.target.value;
    clearTimeout(catalogTimer);
    catalogTimer = setTimeout(() => { catalogPage = 1; loadCatalog(); }, 300);
  });
  root.querySelector("#store-sort")?.addEventListener("change", (e) => {
    sortTerm = e.target.value;
    catalogPage = 1;
    loadCatalog();
  });
  const storeSortSelect = root.querySelector("#store-sort");
  if (storeSortSelect) enhanceTomSelect(storeSortSelect, { controlInput: null });
  const storeSearchInput = root.querySelector("#store-search");
  if (storeSearchInput) {
    attachSearchSuggest(storeSearchInput, {
      fetcher: async (q, signal) => {
        const res = await api(`/public/stores/${encodeURIComponent(slug)}?q=${encodeURIComponent(q)}&limit=5`, { signal });
        return (res.products || []).map((p) => ({
          label: p.name,
          sublabel: [p.category?.name, rupiah(p.price), p.is_preorder ? t("Pre-order") : `${t("Stok")}: ${p.total_stock ?? 0}`].filter(Boolean).join(" • "),
          value: p.name,
        }));
      },
    });
  }
  root.querySelectorAll("#category-pills [data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeCategory = btn.dataset.cat;
      root.querySelectorAll("#category-pills [data-cat]").forEach((b) => b.classList.toggle("active", b === btn));
      catalogPage = 1;
      loadCatalog();
    });
  });
  const handleProductClick = (e) => {
    const detail = e.target.closest("[data-detail]");
    const add = e.target.closest("[data-add]");
    const share = e.target.closest("[data-share]");
    if (detail) { const p = findProduct(detail.dataset.detail); if (p) openProductModal(p); }
    else if (add) { const p = findProduct(add.dataset.add); if (p) addToCart(p); }
    else if (share) { const p = findProduct(share.dataset.share); if (p) shareProduct(p); }
  };
  grid.addEventListener("click", handleProductClick);
  root.querySelector("#store-featured-slider")?.addEventListener("click", handleProductClick);
  updateCartBadges();
  renderCatalog();
  if (location.hash) scrollToHash(location.hash);
  if (pendingProduct) {
    const target = matchedProduct || findProduct(pendingProduct) || catalogProducts.find((p) => p.slug === pendingProduct || p.id === pendingProduct);
    if (target) requestAnimationFrame(() => openProductModal(target));
    else toast(t("Produk tidak ditemukan di toko ini"), "error");
  }
}

/* ---------- Tracking ---------- */

function extractQrTarget(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;
  try {
    const url = new URL(text, location.origin);
    if (url.pathname.startsWith("/lacak")) {
      const q = url.searchParams.get("q");
      if (q && q.trim()) return { type: "track", value: q.trim() };
    }
    if (url.pathname.startsWith("/toko/") && (url.origin === location.origin || /eaz-zy\.site$/i.test(url.hostname))) {
      return { type: "url", value: url.href };
    }
  } catch {}
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{2,}$/.test(text)) return { type: "track", value: text };
  return null;
}

function openQrScanner(onResult) {
  const supported = "BarcodeDetector" in window && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function";
  if (!supported) {
    toast(t("Browser ini belum mendukung pemindaian QR kamera. Gunakan kamera ponsel untuk memindai QR atau ketik nomor pesanan."), "info", 6500);
    return;
  }
  let stream = null;
  let raf = 0;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    try { stream?.getTracks().forEach((track) => track.stop()); } catch {}
    stream = null;
  };
  captureCleanup(stop);
  showModal({
    title: t("Scan QR"),
    body: `<div class="qr-scan">
      <div class="qr-scan__stage">
        <video id="qr-scan-video" playsinline muted></video>
        <div class="qr-scan__frame" aria-hidden="true"></div>
      </div>
      <p class="small muted" style="margin:0">${esc(t("Arahkan kamera ke kode QR pesanan atau tautan toko."))}</p>
      <div class="qr-scan__status" id="qr-scan-status">${esc(t("Meminta akses kamera..."))}</div>
    </div>`,
    footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Tutup kamera"))}</button>`,
    onMount(modal, closeFn) {
      renderIcons(modal);
      const video = modal.querySelector("#qr-scan-video");
      const status = modal.querySelector("#qr-scan-status");
      let settled = false;
      const finish = (target) => {
        if (settled) return;
        settled = true;
        stop();
        closeFn();
        onResult(target);
      };
      (async () => {
        try {
          const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
          if (stopped || settled || !modal.isConnected) { stop(); return; }
          video.srcObject = stream;
          await video.play().catch(() => {});
          if (status) status.textContent = t("Arahkan kamera ke kode QR pesanan atau tautan toko.");
          const tick = async () => {
            if (stopped || !modal.isConnected) { stop(); return; }
            try {
              if (video.readyState >= 2 && video.videoWidth > 0) {
                const codes = await detector.detect(video);
                const raw = codes?.[0]?.rawValue || "";
                if (raw) {
                  const target = extractQrTarget(raw);
                  if (target) { finish(target); return; }
                  if (status) status.textContent = t("QR tidak dikenali. Pastikan kode QR berasal dari EazZy Apps.");
                }
              }
            } catch {}
            raf = requestAnimationFrame(tick);
          };
          raf = requestAnimationFrame(tick);
        } catch {
          if (!stopped && !settled) {
            if (status) status.textContent = t("Kamera tidak dapat diakses");
            toast(t("Kamera tidak dapat diakses"), "error");
          }
        }
      })();
    },
  });
}

export async function renderTrack(root) {
  const params = new URLSearchParams(location.search);
  let q = params.get("q") || "";
  root.innerHTML = `<div class="ez-track-page flex min-h-screen flex-col">
    ${publicHeader()}
    <main class="ez-track flex-1">
      <div class="container mx-auto max-w-4xl px-4 pb-16 pt-6 sm:px-6 md:pt-10">
        <header class="ez-db-hero animate__animated animate__fadeIn relative overflow-hidden rounded-[2rem] border border-slate-800/80 bg-slate-950 text-white shadow-2xl shadow-slate-900/15">
          <div class="ez-db-hero-grid pointer-events-none absolute inset-0 opacity-25"></div>
          <div class="ez-db-glow-blue pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full"></div>
          <div class="ez-db-glow-indigo pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full"></div>
          <div class="relative z-10 px-6 py-9 sm:px-10 md:py-12 lg:px-12">
            <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-2 text-xs text-slate-400 sm:text-sm">
              <a href="/" class="transition-colors hover:text-white">${esc(t("Beranda"))}</a>
              <i data-lucide="chevron-right" class="h-3.5 w-3.5" aria-hidden="true"></i>
              <span class="text-slate-200">${esc(t("Lacak Pesanan"))}</span>
            </nav>
            <div class="mt-6">
              <p class="inline-flex items-center gap-2 rounded-full border border-blue-400/25 bg-blue-400/10 px-4 py-1.5 text-xs font-medium text-blue-200">
                <span class="flex h-2 w-2 rounded-full bg-blue-400"></span> EazZy Apps &bull; ${esc(t("Lacak Resi"))}
              </p>
              <div class="mt-5 flex items-start gap-4">
                <span class="ez-db-hero-icon hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/30 sm:flex">${icon("package-search", "h-7 w-7")}</span>
                <div class="min-w-0">
                  <h1 class="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl"><span class="ez-db-gradient-text">${esc(t("Lacak Pesanan"))}</span></h1>
                  <p class="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">${esc(t("Masukkan nomor pesanan atau nomor resi untuk melihat status pengiriman."))}</p>
                </div>
              </div>
            </div>
          </div>
        </header>
        <section class="mt-8" aria-labelledby="heading-track">
          <div class="ez-db-panel rounded-3xl border border-slate-200 bg-white shadow-xl">
            <div class="ez-db-panel-head border-b border-slate-200 p-5 sm:p-6">
              <div class="ez-db-section-head">
                <h2 class="ez-db-section-title" id="heading-track">${esc(t("Cari Pesanan"))}</h2>
                <span class="ez-db-section-line" aria-hidden="true"></span>
              </div>
            </div>
            <div class="ez-db-panel-body p-5 sm:p-6">
              <form id="track-form" class="flex flex-wrap gap-2 items-start" novalidate>
                <div class="field grow" style="min-width:220px"><input class="input" id="track-q" name="q" minlength="3" required data-label="${esc(t("Nomor pesanan atau resi"))}" aria-label="${esc(t("Nomor pesanan atau resi"))}" placeholder="${esc(t("Cari nomor pesanan atau resi"))}" value="${esc(q)}"></div>
                <div class="field grow" style="min-width:220px"><input class="input" id="track-contact" name="contact" minlength="3" maxlength="255" required data-label="${esc(t("Nomor telepon atau email pemesan"))}" aria-label="${esc(t("Nomor telepon atau email pemesan"))}" placeholder="${esc(t("Masukkan nomor telepon atau email pemesan"))}" autocomplete="email"></div>
                <button class="btn btn-primary" type="submit">${icon("search", "h-4 w-4")} ${esc(t("Lacak"))}</button>
                <button class="btn btn-secondary" type="button" id="track-scan-btn">${icon("scan-line", "h-4 w-4")} ${esc(t("Scan QR"))}</button>
              </form>
            </div>
          </div>
          <div id="track-result" class="mt-6"></div>
        </section>
      </div>
    </main>
    ${officialFooter()}
  </div>`;
  renderIcons(root);
  const form = root.querySelector("#track-form");
  const result = root.querySelector("#track-result");
  const contactInput = root.querySelector("#track-contact");
  let activeContext = { query: q, contact: "" };
  const search = async (value, contactValue) => {
    const query = String(value || "").trim();
    const contact = String(contactValue || "").trim();
    if (query.length < 3) { toast(t("Masukkan minimal 3 karakter"), "error"); return; }
    if (contact.length < 3) {
      toast(t("Masukkan nomor telepon atau email pemesan"), "error");
      contactInput?.focus();
      return;
    }
    result.innerHTML = `<div class="card card-pad text-center"><div class="spinner" style="margin:0 auto"></div></div>`;
    try {
      const data = await api(`/public/track?q=${encodeURIComponent(query)}&contact=${encodeURIComponent(contact)}`);
      activeContext = { query, contact };
      renderTrackResult(result, data, activeContext);
      toast(t("Pesanan ditemukan"), "success");
    } catch (err) {
      const msg = err.message || t("Pesanan tidak ditemukan");
      result.innerHTML = `<div class="card card-pad">${emptyState(t("Pesanan tidak ditemukan"), msg, "package-x")}</div>`;
      renderIcons(result);
      toast(msg, "error");
    }
  };
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = root.querySelector("#track-q").value;
    const contact = contactInput?.value || "";
    history.replaceState({}, "", `/lacak?q=${encodeURIComponent(val.trim())}`);
    window.dispatchEvent(new Event("eaz:contextchange"));
    search(val, contact);
  });
  root.querySelector("#track-scan-btn")?.addEventListener("click", () => {
    openQrScanner((target) => {
      if (target.type === "url") { location.href = target.value; return; }
      const input = root.querySelector("#track-q");
      if (input) input.value = target.value;
      history.replaceState({}, "", `/lacak?q=${encodeURIComponent(target.value)}`);
      window.dispatchEvent(new Event("eaz:contextchange"));
      search(target.value, contactInput?.value || "");
    });
  });
  if (q) contactInput?.focus();
}

function openReviewModal(order, item, onSaved, defaultContact = "") {
  const existing = item.review || null;
  let selectedRating = Number(existing?.rating || 0);
  const contactDefault = String(defaultContact || "").trim();
  const body = `<form id="review-form" class="stack" novalidate>
    <div class="card card-pad" style="background:var(--surface-soft)">
      <div class="small muted">${esc(t("Produk"))}</div>
      <div class="strong">${esc(item.product_name)}${item.variant_name ? ` (${esc(item.variant_name)})` : ""}</div>
    </div>
    <div class="field">
      <label class="label">${esc(t("Nomor telepon atau email pemesan"))} *</label>
      <input class="input" name="contact" required maxlength="255" data-label="${esc(t("Nomor telepon atau email pemesan"))}" value="${esc(contactDefault)}">
      <span class="help">${esc(t("Nomor telepon atau email harus sesuai dengan data pesanan."))}</span>
    </div>
    <div class="field">
      <label class="label">${esc(t("Rating"))} *</label>
      <div class="star-picker" id="review-star-picker" role="radiogroup" aria-label="${esc(t("Pilih rating bintang"))}">
        ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="star-btn ${n <= selectedRating ? "active" : ""}" data-star="${n}" role="radio" aria-checked="${n === selectedRating}" aria-label="${esc(t("{count} bintang", { count: n }))}">★</button>`).join("")}
      </div>
      <div class="small muted" id="review-rating-label">${esc(selectedRating ? t("{count} dari 5 bintang", { count: selectedRating }) : t("Pilih 1 sampai 5 bintang"))}</div>
      <div class="form-error hidden" id="review-rating-error" role="alert"></div>
    </div>
    <div class="field">
      <label class="label">${esc(t("Ulasan"))}</label>
      <textarea class="textarea" name="comment" rows="3" maxlength="1000" placeholder="${esc(t("Ceritakan pengalaman Anda tentang produk ini (opsional)"))}">${esc(existing?.comment || "")}</textarea>
      <span class="help">${esc(t("Opsional, maksimal 1000 karakter."))}</span>
    </div>
    <div id="review-form-error" class="form-error hidden"></div>
    <div class="flex justify-end gap-1">
      <button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
      <button type="submit" class="btn btn-primary" id="review-submit-btn">${icon("star")} ${esc(existing ? t("Simpan Rating") : t("Kirim Rating"))}</button>
    </div>
  </form>`;
  showModal({
    title: t("Nilai Produk"),
    body,
    onMount(modal, close) {
      renderIcons(modal);
      const form = modal.querySelector("#review-form");
      const picker = modal.querySelector("#review-star-picker");
      const ratingLabel = modal.querySelector("#review-rating-label");
      const ratingError = modal.querySelector("#review-rating-error");
      const formError = modal.querySelector("#review-form-error");
      const submit = modal.querySelector("#review-submit-btn");
      const stars = [...modal.querySelectorAll("#review-star-picker [data-star]")];
      const syncStars = () => {
        stars.forEach((btn) => {
          const n = Number(btn.dataset.star);
          btn.classList.toggle("active", n <= selectedRating);
          btn.setAttribute("aria-checked", n === selectedRating ? "true" : "false");
        });
        if (ratingLabel) {
          ratingLabel.textContent = selectedRating ? t("{count} dari 5 bintang", { count: selectedRating }) : t("Pilih 1 sampai 5 bintang");
        }
      };
      stars.forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedRating = Number(btn.dataset.star);
          syncStars();
          if (ratingError) { ratingError.textContent = ""; ratingError.classList.add("hidden"); }
        });
      });
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        formError.classList.add("hidden");
        const contactOk = validateForm(form);
        let ratingOk = true;
        if (selectedRating < 1 || selectedRating > 5) {
          ratingOk = false;
          const msg = t("Pilih rating 1 sampai 5 bintang");
          if (ratingError) { ratingError.textContent = msg; ratingError.classList.remove("hidden"); }
          toast(msg, "error");
          const firstStar = stars[0];
          if (firstStar) firstStar.focus();
        } else if (ratingError) {
          ratingError.textContent = ""; ratingError.classList.add("hidden");
        }
        if (!contactOk || !ratingOk) return;
        const fd = new FormData(form);
        setButtonLoading(submit, true);
        try {
          const res = await api(`/public/orders/${encodeURIComponent(order.order_number)}/reviews`, {
            method: "POST",
            body: {
              contact: String(fd.get("contact") || "").trim(),
              product_id: item.product_id,
              rating: selectedRating,
              comment: String(fd.get("comment") || "").trim() || null,
            },
          });
          toast(res.message || t("Rating produk berhasil dikirim"), "success");
          close();
          if (onSaved) await onSaved(res);
        } catch (err) {
          const msg = err.message || t("Terjadi kesalahan");
          formError.textContent = msg;
          formError.classList.remove("hidden");
          toast(msg, "error");
          setButtonLoading(submit, false);
        }
      });
    },
  });
}

function renderTrackResult(container, data, ctx = {}) {
  const order = data.order;
  const store = data.store;
  const trackContact = String(ctx.contact || "").trim();
  const trackQuery = String(ctx.query || order.order_number || "").trim();
  const hasPhysical = orderHasPhysicalItems(order);
  const paid = order.payment_status === "paid";
  const trackSteps = [
    ["pending", "Pesanan Diterima"],
    ["confirmed", "Dikonfirmasi"],
    ["processing", orderHasPreorder(order) ? "Diproses / Produksi" : "Diproses"],
  ];
  const steps = hasPhysical
    ? [...trackSteps, ["shipped", "Dikirim"], ["completed", "Selesai"]]
    : [...trackSteps, ["completed", "Selesai"]];
  const idx = steps.findIndex(([s]) => s === order.status);
  const cancelled = order.status === "cancelled";
  const reviewItems = [];
  const seenReviewProducts = new Set();
  for (const it of order.items || []) {
    if (it.product_id && !seenReviewProducts.has(it.product_id)) {
      seenReviewProducts.add(it.product_id);
      reviewItems.push(it);
    }
  }
  const reviewsSection = order.status === "completed" && reviewItems.length
    ? `<div class="divider"></div>
      <div class="stack" id="order-reviews">
        <div>
          <h4 style="margin-bottom:.35rem">${esc(t("Rating Produk"))}</h4>
          <p class="small muted" style="margin:0">${esc(t("Pesanan selesai! Beri rating dan ulasan untuk produk yang Anda terima."))}</p>
        </div>
        ${reviewItems.map((it) => {
          const rv = it.review;
          return `<div class="review-item-card">
            <div class="flex justify-between items-center flex-wrap gap-1">
              <div class="strong small">${esc(it.product_name)}${it.variant_name ? ` (${esc(it.variant_name)})` : ""}</div>
              <button type="button" class="btn ${rv ? "btn-secondary" : "btn-primary"} btn-sm" data-review-product="${esc(it.product_id)}">${icon("star")} ${esc(rv ? t("Ubah Rating") : t("Beri Rating"))}</button>
            </div>
            ${rv ? `<div class="flex items-center gap-1 flex-wrap">${ratingStars(rv.rating, null)}<span class="tiny muted">${esc(formatDate(rv.updated_at || rv.created_at))}</span></div>${rv.comment ? `<div class="small muted" style="white-space:pre-line">${esc(rv.comment)}</div>` : ""}` : `<div class="small muted">${esc(t("Belum diberi rating"))}</div>`}
          </div>`;
        }).join("")}
      </div>`
    : "";
  container.innerHTML = `<div class="ez-db-panel">
    <div class="ez-db-panel-head card-head">
      <div>
        <div class="small muted">${esc(t("Nomor pesanan"))}</div>
        <h3>${esc(order.order_number)}</h3>
      </div>
      <div class="flex gap-1 items-center flex-wrap">${statusBadge(order.status, order)} ${paymentBadge(order.payment_status)}<button type="button" class="btn btn-secondary btn-sm" id="track-doc-btn">${icon("printer")} ${esc(t("Cetak / Ekspor Dokumen"))}</button>${store?.slug ? `<a class="btn btn-secondary btn-sm" href="/toko/${encodeURIComponent(store.slug)}">${icon("store")} ${esc(t("Kembali ke Toko"))}</a>` : ""}</div>
    </div>
    <div class="ez-db-panel-body card-body stack">
      ${cancelled ? `<div class="form-error">${esc(t("Pesanan ini telah dibatalkan."))}</div>` : `<div class="timeline">
        ${steps.map(([s, label], i) => `<div class="timeline-item ${i < idx ? "done" : i === idx ? "current" : ""}">
          <div class="timeline-dot"></div>
          <div class="timeline-body"><strong>${esc(t(label))}</strong><span>${i === idx ? esc(t("Status saat ini")) : i < idx ? esc(t("Selesai")) : esc(t("Menunggu"))}</span></div>
        </div>`).join("")}
      </div>`}
      <div class="track-qr-card">
        <div id="track-qr-host" class="track-qr-box" role="img" aria-label="${esc(t("QR Lacak Pesanan"))}"></div>
        <div class="stack" style="gap:.4rem">
          <div class="strong">${esc(t("Pindai QR untuk melacak pesanan"))}</div>
          <div class="small muted">${esc(t("Pindai QR ini dengan kamera smartphone untuk membuka halaman pelacakan pesanan."))}</div>
          <div class="flex gap-1 flex-wrap">
            <button type="button" class="btn btn-secondary btn-sm" id="track-share-btn">${icon("share-2")} ${esc(t("Bagikan Pelacakan"))}</button>
            <button type="button" class="btn btn-secondary btn-sm" id="track-qr-download" disabled>${icon("download")} ${esc(t("Unduh QR"))}</button>
          </div>
        </div>
      </div>
      <div class="divider"></div>
      <div class="grid grid-2" style="gap:1rem">
        <div>
          <div class="small muted mb-1">${esc(t("Toko"))}</div>
          <div class="strong">${esc(store?.name || "-")}</div>
          ${store?.slug ? `<a class="link small" href="/toko/${encodeURIComponent(store.slug)}">${esc(t("Kunjungi Toko"))}</a>` : ""}
          ${store?.phone ? `<div class="small muted mt-1">${esc(store.phone)}</div>` : ""}
        </div>
        <div>
          <div class="small muted mb-1">${esc(t("Penerima"))}</div>
          <div class="strong">${esc(order.customer?.name || order.shipping_name || "-")}</div>
          <div class="small muted">${esc(order.shipping_phone || order.customer?.phone || "")}</div>
          ${hasPhysical
            ? `<div class="small muted">${esc([order.shipping_address, order.shipping_city, order.shipping_postal_code].filter(Boolean).join(", "))}</div>`
            : `<div class="small muted">${esc(t("Pesanan non-fisik tidak memerlukan pengiriman."))}</div>`}
        </div>
      </div>
      <div class="divider"></div>
      <div>
        <h4 style="margin-bottom:.65rem">${esc(t("Ringkasan Pesanan"))}</h4>
        ${order.items.map((it) => {
          const flags = `${it.is_preorder ? ` <span class="badge badge-warning">${esc(t("Pre-order"))}${it.preorder_days ? ` • ${Number(it.preorder_days)} ${esc(t("hari"))}` : ""}</span>` : ""}${it.is_physical === false ? ` <span class="badge badge-info">${esc(t("Non-fisik"))}</span>` : ""}`;
          const extras = [];
          if (it.is_preorder) {
            const ready = it.preorder_ready_at ? formatDate(it.preorder_ready_at) : "-";
            extras.push(`<div class="small muted" style="margin-top:.25rem">${esc(t("Perkiraan selesai"))}: ${esc(ready)}${it.preorder_note ? ` • ${esc(t("Catatan pre-order"))}: ${esc(it.preorder_note)}` : ""}</div>`);
          }
          if (it.is_physical === false) {
            if (it.non_physical_info) {
              extras.push(`<div class="ez-order-np"><div class="label tiny">${esc(t("Informasi untuk Pembeli"))}</div>${nonPhysicalInfoHtml(it.non_physical_info)}</div>`);
            } else if (!paid) {
              extras.push(`<div class="ez-order-np"><div class="label tiny">${esc(t("Informasi untuk Pembeli"))}</div><div class="small muted">${esc(t("Informasi produk akan tersedia setelah pembayaran dikonfirmasi."))}</div></div>`);
            }
          }
          return `<div class="ez-order-item">
            <div class="summary-row" style="margin:0;border:0;padding:0"><span>${esc(it.product_name)}${it.variant_name ? ` (${esc(it.variant_name)})` : ""} × ${it.quantity}${flags}</span><span>${rupiah(it.subtotal)}</span></div>
            ${extras.join("")}
          </div>`;
        }).join("")}
        ${order.shipping_cost ? `<div class="summary-row"><span>${esc(t("Ongkos Kirim"))}</span><span>${rupiah(order.shipping_cost)}</span></div>` : ""}
        ${order.discount ? `<div class="summary-row"><span>${esc(t("Diskon"))}${order.promo_code ? ` (${esc(order.promo_code)})` : ""}</span><span>− ${rupiah(order.discount)}</span></div>` : ""}
        <div class="summary-row total"><span>${esc(t("Total"))}</span><span>${rupiah(order.total)}</span></div>
        ${order.promo_code ? `<div class="small muted" style="margin-top:.35rem">${esc(t("Promo"))}: <span class="code">${esc(order.promo_code)}</span>${order.promo_name ? ` — ${esc(order.promo_name)}` : ""}</div>` : ""}
      </div>
      ${reviewsSection}
      <div class="divider"></div>
      ${order.payment_method_name || order.payment_proof_url ? `<div class="stack">
        <div class="flex justify-between items-center flex-wrap gap-1">
          <h4 style="margin:0">${esc(t("Instruksi Pembayaran"))}</h4>
          ${order.payment_status === "paid" ? `<span class="badge badge-success">${esc(t("Pembayaran Dikonfirmasi"))}</span>` : `<span class="badge badge-neutral">${esc(t("Belum dikonfirmasi"))}</span>`}
        </div>
        ${order.payment_method_name ? `<div><div class="strong">${esc(order.payment_method_name)}</div><div class="small muted">${esc(order.payment_method_type ? paymentMethodTypeLabel(order.payment_method_type) : "")}</div></div>` : ""}
        ${order.payment_account_name ? `<div class="small">${esc(t("Atas Nama"))}: <strong>${esc(order.payment_account_name)}</strong></div>` : ""}
        ${order.payment_account_number ? `<div class="small">${esc(t("Nomor Rekening / Akun"))}: <span class="code">${esc(order.payment_account_number)}</span></div>` : ""}
        ${order.payment_instructions ? `<div class="small" style="white-space:pre-line">${esc(order.payment_instructions)}</div>` : ""}
        ${order.payment_qr_url ? `<div><img src="${esc(order.payment_qr_url)}" alt="${esc(t("Kode QR Pembayaran"))}" style="width:160px;max-width:100%;height:auto;border:1px solid var(--border);border-radius:8px;background:#fff;padding:4px"></div>` : ""}
        ${order.payment_proof_url ? `<div><div class="label">${esc(t("Bukti Pembayaran"))}</div><div class="flex items-center gap-2 flex-wrap"><a href="${esc(order.payment_proof_url)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${icon("external-link")} ${esc(t("Lihat Bukti"))}</a>${order.payment_proof_uploaded_at ? `<span class="small muted">${esc(formatDate(order.payment_proof_uploaded_at, true))}</span>` : ""}</div><div class="mt-1"><img src="${esc(order.payment_proof_url)}" alt="${esc(t("Bukti Pembayaran"))}" style="max-width:220px;max-height:170px;object-fit:contain;border:1px solid var(--border);border-radius:8px;background:#fff;padding:4px"></div></div>` : ""}
        ${order.payment_confirmed_at ? `<div class="small muted">${esc(t("Pembayaran Dikonfirmasi"))}: ${esc(formatDate(order.payment_confirmed_at, true))}</div>` : ""}
        ${order.payment_status !== "paid" && order.status !== "cancelled" ? `<div class="card card-pad" style="background:var(--surface-soft)">
          <form id="proof-form" class="stack" novalidate>
            <div class="strong">${esc(t("Unggah Bukti Pembayaran"))}</div>
            <div class="small muted">${esc(t("Nomor telepon atau email harus sesuai dengan data pesanan."))}</div>
            <div class="field"><label class="label">${esc(t("Nomor telepon atau email pemesan"))} *</label><input class="input" name="contact" required maxlength="255" data-label="${esc(t("Nomor telepon atau email pemesan"))}" value="${esc(trackContact)}"></div>
            <div class="field"><label class="label">${esc(t("Bukti Pembayaran"))} *</label><input class="input" id="proof-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-no-validate><span class="help" id="proof-file-name">${esc(t("Format gambar JPG, PNG, WEBP, atau GIF"))} · ${esc(t("Gambar otomatis dikonversi ke WebP di bawah 500 KB."))}</span></div>
            <div class="flex justify-end"><button type="submit" class="btn btn-primary btn-sm" id="proof-upload-btn">${icon("upload")} ${esc(t("Unggah Bukti Pembayaran"))}</button></div>
          </form>
        </div>` : ""}
      </div>` : ""}
      ${hasPhysical ? `<div class="divider"></div>
      <div>
        <h4 style="margin-bottom:.65rem">${esc(t("Riwayat Pengiriman"))}</h4>
        ${(order.shipments || []).length ? order.shipments.map((s) => `<div class="card card-pad mb-2" style="background:var(--surface-soft)">
          <div class="flex items-center justify-between flex-wrap gap-1">
            <div><span class="strong">${esc(s.courier)}</span> ${s.tracking_number ? `• <span class="code">${esc(s.tracking_number)}</span>` : ""}</div>
            ${shipBadge(s.status)}
          </div>
          ${s.shipped_at ? `<div class="small muted mt-1">${esc(t("Dikirim"))}: ${formatDate(s.shipped_at, true)}</div>` : ""}
          ${s.delivered_at ? `<div class="small muted">${esc(t("Terkirim"))}: ${formatDate(s.delivered_at, true)}</div>` : ""}
          ${s.notes ? `<div class="small mt-1">${esc(s.notes)}</div>` : ""}
        </div>`).join("") : `<div class="alert">${esc(t("Belum ada pengiriman"))}</div>`}
      </div>` : ""}
      ${(() => {
        const policies = [
          ["shipping_policy", t("Kebijakan Pengiriman")],
          ["return_policy", t("Retur & Pengembalian Dana")],
          ["warranty_policy", t("Garansi")],
          ["cancellation_policy", t("Pembatalan Pesanan")],
          ["contact_hours", t("Jam Layanan & Kontak")],
        ].map(([key, label]) => ({ label, value: String(store?.[key] || "").trim() })).filter((item) => item.value);
        const disclaimer = data.disclaimer || store?.payment_disclaimer || "";
        if (!policies.length && !disclaimer) return "";
        return `<div class="divider"></div>
          <div class="stack">
            ${policies.length ? `<div><h4 style="margin-bottom:.65rem">${esc(t("Kebijakan Toko"))}</h4><div class="faq-list">${policies.map((item) => `<div class="policy-item"><div class="strong small">${esc(item.label)}</div><div class="small muted" style="white-space:pre-line;line-height:1.55">${esc(item.value)}</div></div>`).join("")}</div></div>` : ""}
            ${disclaimer ? `<div class="small muted" style="line-height:1.55;font-style:italic">${esc(disclaimer)}</div>` : ""}
          </div>`;
      })()}
    </div>
  </div>`;
  renderIcons(container);
  const trackUrl = trackShareUrl(order.order_number);
  renderQrCode(container.querySelector("#track-qr-host"), trackUrl, {
    size: 168,
    filename: `qr-lacak-${order.order_number}`,
  }).then((result) => {
    const dl = container.querySelector("#track-qr-download");
    if (!result || !dl || !dl.isConnected) return;
    dl.disabled = false;
    dl.addEventListener("click", () => {
      try { result.qr.download({ name: result.filename, extension: "png" }); }
      catch { toast(t("Gagal mengunduh QR"), "error"); }
    });
  });
  container.querySelector("#track-share-btn")?.addEventListener("click", () => openShareModal({
    title: t("Bagikan Pelacakan"),
    url: trackUrl,
    description: t("Pindai kode QR atau bagikan tautan untuk melacak pesanan ini."),
    filename: `qr-lacak-${order.order_number}`,
    text: t("Lacak pesanan {number} di EazZy Apps:", { number: order.order_number }),
  }));
  container.querySelector("#track-doc-btn")?.addEventListener("click", async () => {
    try {
      const { openOrderDocumentModal } = await import("./export.js?v=20270102c");
      openOrderDocumentModal({ order, store: data.store || {}, docType: "invoice" });
    } catch (err) {
      toast(err?.message || t("Terjadi kesalahan"), "error");
    }
  });
  container.querySelectorAll("[data-review-product]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = reviewItems.find((it) => it.product_id === btn.dataset.reviewProduct);
      if (item) openReviewModal(order, item, async () => {
        try {
          const fresh = await api(`/public/track?q=${encodeURIComponent(trackQuery)}&contact=${encodeURIComponent(trackContact)}`);
          const nextCtx = { query: trackQuery, contact: trackContact };
          renderTrackResult(container, fresh, nextCtx);
        } catch (err) {
          toast(err.message || t("Terjadi kesalahan"), "error");
        }
      }, trackContact);
    });
  });
  const proofForm = container.querySelector("#proof-form");
  if (proofForm) {
    const fileInput = container.querySelector("#proof-file");
    const fileName = container.querySelector("#proof-file-name");
    fileInput?.addEventListener("change", () => {
      const f = fileInput.files?.[0];
      if (fileName) fileName.textContent = f ? f.name : t("Format gambar JPG, PNG, WEBP, atau GIF");
    });
    proofForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!validateForm(proofForm)) return;
      const file = fileInput?.files?.[0];
      if (!file) { toast(t("Pilih file gambar bukti pembayaran"), "error"); return; }
      const fd = new FormData();
      const usedContact = String(proofForm.querySelector('[name="contact"]')?.value || "").trim();
      fd.append("contact", usedContact);
      fd.append("file", file);
      const btn = container.querySelector("#proof-upload-btn");
      setButtonLoading(btn, true);
      try {
        const res = await api(`/public/orders/${encodeURIComponent(order.order_number)}/payment-proof`, { method: "POST", body: fd });
        const proofMsg = res.message || t("Bukti pembayaran berhasil diunggah. Penjual akan memeriksa dan mengonfirmasi pembayaran Anda.");
        toast(res.payment_proof_size_bytes ? `${proofMsg} (${formatFileSize(res.payment_proof_size_bytes)})` : proofMsg, "success");
        const fresh = await api(`/public/track?q=${encodeURIComponent(trackQuery)}&contact=${encodeURIComponent(usedContact)}`);
        renderTrackResult(container, fresh, { query: trackQuery, contact: usedContact });
        toast(t("Pesanan ditemukan"), "success");
      } catch (err) {
        toast(err.message || t("Terjadi kesalahan"), "error");
        setButtonLoading(btn, false);
      }
    });
  }
}

export async function renderNotFound(root) {
  root.innerHTML = `<div class="flex min-h-screen flex-col">
    ${publicHeader()}
    <main class="ez-notfound flex-1">
      <div class="container mx-auto max-w-3xl px-4 py-12 sm:px-6 md:py-16">
        <header class="ez-db-hero animate__animated animate__fadeIn relative overflow-hidden rounded-[2rem] border border-slate-800/80 bg-slate-950 text-white shadow-2xl shadow-slate-900/15 text-center">
          <div class="ez-db-hero-grid pointer-events-none absolute inset-0 opacity-25"></div>
          <div class="ez-db-glow-blue pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full"></div>
          <div class="ez-db-glow-indigo pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full"></div>
          <div class="relative z-10 px-6 py-12 sm:px-10 md:py-16">
            <p class="text-6xl font-extrabold tracking-tight sm:text-7xl"><span class="ez-db-gradient-text">404</span></p>
            <h1 class="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">${esc(t("Halaman tidak ditemukan"))}</h1>
            <p class="mx-auto mt-3 max-w-md text-sm text-slate-300 sm:text-base">${esc(t("Halaman yang Anda cari tidak tersedia."))}</p>
            <div class="mt-7 flex justify-center">
              <a class="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 transition-colors hover:bg-blue-400" href="/">${esc(t("Kembali ke Beranda"))}</a>
            </div>
          </div>
        </header>
      </div>
    </main>
    ${officialFooter()}
  </div>`;
  renderIcons(root);
}
