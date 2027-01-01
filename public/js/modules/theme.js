const SUPPORTED_THEMES = ["light", "dark"];
const DARK_QUERY = "(prefers-color-scheme: dark)";

class ThemeManager {
  constructor({ i18n, storageKey = "eaz-theme", toggleButton = null } = {}) {
    this.i18n = i18n;
    this.storageKey = storageKey;
    this.toggleButton = toggleButton;
    this.root = document.documentElement;
    this.theme = "light";
  }

  init() {
    this.theme = this.resolveInitialTheme();
    this.apply({ persist: false, notify: false });
    this.bindToggle();
    this.bindStorageSync();
    document.addEventListener("eaz:languagechange", () => this.syncToggle());
    return this;
  }

  isSupported(theme) {
    return SUPPORTED_THEMES.includes(theme);
  }

  systemTheme() {
    return window.matchMedia && window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
  }

  resolveInitialTheme() {
    const currentTheme = this.root.getAttribute("data-theme");
    if (this.isSupported(currentTheme)) return currentTheme;

    const storedTheme = this.read();
    if (this.isSupported(storedTheme)) return storedTheme;

    return this.systemTheme();
  }

  read() {
    try {
      return window.localStorage.getItem(this.storageKey);
    } catch {
      return null;
    }
  }

  save(theme) {
    try {
      window.localStorage.setItem(this.storageKey, theme);
    } catch {
      return;
    }
  }

  toggle() {
    this.theme = this.theme === "dark" ? "light" : "dark";
    this.apply({ persist: true, notify: true });
  }

  apply({ persist = true, notify = true } = {}) {
    this.root.setAttribute("data-theme", this.theme);
    this.root.classList.toggle("dark", this.theme === "dark");
    if (persist) this.save(this.theme);
    this.syncThemeColor();
    this.syncToggle();
    if (notify) {
      document.dispatchEvent(
        new CustomEvent("eaz:themechange", { detail: { theme: this.theme } })
      );
    }
  }

  syncThemeColor() {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", this.theme === "dark" ? "#020617" : "#ffffff");
    }
  }

  syncToggle() {
    if (!this.toggleButton) return;
    const key = this.theme === "dark" ? "header.themeToLight" : "header.themeToDark";
    const label = this.i18n
      ? this.i18n.t(key, this.theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap")
      : key;
    this.toggleButton.setAttribute("aria-label", label);
    this.toggleButton.setAttribute("title", label);
    this.toggleButton.setAttribute("aria-pressed", this.theme === "dark" ? "true" : "false");
  }

  bindToggle() {
    if (!this.toggleButton) return;
    this.toggleButton.addEventListener("click", () => this.toggle());
  }

  bindStorageSync() {
    window.addEventListener("storage", (event) => {
      if (event.key !== this.storageKey || !this.isSupported(event.newValue)) return;
      this.theme = event.newValue;
      this.apply({ persist: false, notify: true });
    });
  }
}

export { ThemeManager };
