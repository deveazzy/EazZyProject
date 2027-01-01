import { ContentTranslator } from "./content-translator.js?v=20270102c";

const SUPPORTED_LANGUAGES = ["id", "en"];
const DEFAULT_LANGUAGE = "id";

class I18n {
  constructor({ translations, storageKey = "eaz-lang" } = {}) {
    this.translations = translations || {};
    this.storageKey = storageKey;
    this.lang = DEFAULT_LANGUAGE;
    this.root = document.documentElement;
    this.contentTranslator = new ContentTranslator({ language: this.lang });
  }

  init() {
    this.lang = this.resolveInitialLanguage();
    this.root.setAttribute("lang", this.lang);
    this.bindLanguageSwitch();
    this.bindStorageSync();
    this.apply();
    return this;
  }

  isSupported(lang) {
    return SUPPORTED_LANGUAGES.includes(lang) && Boolean(this.translations[lang]);
  }

  resolveInitialLanguage() {
    const queryLang = new URLSearchParams(window.location.search).get("lang");
    if (this.isSupported(queryLang)) {
      this.save(queryLang);
      return queryLang;
    }

    const currentLang = this.root.getAttribute("lang");
    if (this.isSupported(currentLang)) {
      return currentLang;
    }

    const storedLang = this.read();
    return this.isSupported(storedLang) ? storedLang : DEFAULT_LANGUAGE;
  }

  read() {
    try {
      return window.localStorage.getItem(this.storageKey);
    } catch {
      return null;
    }
  }

  save(lang) {
    try {
      window.localStorage.setItem(this.storageKey, lang);
    } catch {
      return;
    }
  }

  setLanguage(lang) {
    if (!this.isSupported(lang) || lang === this.lang) return;
    this.lang = lang;
    this.save(lang);
    this.root.setAttribute("lang", lang);
    this.apply();
  }

  t(key, fallback = "") {
    const value = key.split(".").reduce((current, part) => {
      if (current && typeof current === "object" && part in current) {
        return current[part];
      }
      return undefined;
    }, this.translations[this.lang]);

    if (typeof value === "string") return value;
    return fallback || key;
  }

  label(text) {
    const labels = this.translations[this.lang]?.labels || {};
    return labels[text] || text;
  }

  apply(rootNode = document) {
    rootNode.querySelectorAll("[data-i18n]").forEach((element) => {
      element.textContent = this.t(element.dataset.i18n, element.textContent);
    });

    rootNode.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
      element.setAttribute(
        "aria-label",
        this.t(element.dataset.i18nAriaLabel, element.getAttribute("aria-label") || "")
      );
    });

    rootNode.querySelectorAll("[data-i18n-title]").forEach((element) => {
      element.setAttribute(
        "title",
        this.t(element.dataset.i18nTitle, element.getAttribute("title") || "")
      );
    });

    rootNode.querySelectorAll("[data-nav-label]").forEach((element) => {
      element.textContent = this.label(element.dataset.navLabel);
    });

    this.syncSwitchers();
    this.contentTranslator.setLanguage(this.lang);
    document.dispatchEvent(
      new CustomEvent("eaz:languagechange", { detail: { lang: this.lang } })
    );
  }

  syncSwitchers() {
    document.querySelectorAll("[data-lang]").forEach((button) => {
      const isActive = button.dataset.lang === this.lang;
      button.setAttribute("aria-pressed", isActive ? "true" : "false");
      button.classList.toggle("is-active", isActive);
    });
  }

  bindLanguageSwitch() {
    document.addEventListener("click", (event) => {
      const button = event.target.closest("[data-lang]");
      if (!button) return;
      this.setLanguage(button.dataset.lang);
    });
  }

  bindStorageSync() {
    window.addEventListener("storage", (event) => {
      if (event.key !== this.storageKey || !this.isSupported(event.newValue)) return;
      this.lang = event.newValue;
      this.root.setAttribute("lang", this.lang);
      this.apply();
    });
  }
}

export { I18n };
