const DICTIONARY_VERSION = "20261231-06";

const SKIP_SELECTOR = [
  "script",
  "style",
  "noscript",
  "code",
  "pre",
  "kbd",
  "samp",
  "textarea",
  "canvas",
  "iframe",
  "[contenteditable]:not([contenteditable='false'])",
  "[translate='no']",
  "[data-no-translate]",
  ".notranslate",
  "[data-i18n]",
  "[data-nav-label]",
  ".ez-header",
  ".hljs",
  ".CodeMirror",
  ".tox-tinymce",
  "[class*='language-']",
].join(", ");

const ATTRIBUTES = ["placeholder", "title", "aria-label", "alt", "value"];
const ATTRIBUTE_SELECTOR =
  "[placeholder], [title], [aria-label], [alt], input[type='submit'], input[type='button'], input[type='reset']";
const META_SELECTOR = [
  'meta[name="description"]',
  'meta[name="keywords"]',
  'meta[property="og:title"]',
  'meta[property="og:description"]',
  'meta[property="og:image:alt"]',
  'meta[property="twitter:title"]',
  'meta[name="twitter:title"]',
  'meta[property="twitter:description"]',
  'meta[name="twitter:description"]',
  'meta[property="twitter:image:alt"]',
  'meta[name="twitter:image:alt"]',
].join(", ");

class ContentTranslator {
  constructor({ language = "id", version = DICTIONARY_VERSION } = {}) {
    this.language = language;
    this.version = version;
    this.dictionary = null;
    this.patterns = [];
    this.contextRules = [];
    this.loading = null;
    this.observer = null;
    this.isApplying = false;
    this.textState = new WeakMap();
    this.translatedTextNodes = new Set();
    this.attributeState = new WeakMap();
    this.translatedAttrElements = new Set();
    this.metaState = new Map();
  }

  async setLanguage(lang) {
    this.language = lang;
    if (lang === "en") {
      await this.ensureDictionary();
      if (this.language !== "en") return;
      this.apply();
      return;
    }
    this.restore();
  }

  async ensureDictionary() {
    if (this.dictionary) return;
    if (!this.loading) {
      const url = `../data/content-translations.js?v=${encodeURIComponent(this.version)}`;
      this.loading = import(url)
        .then((module) => {
          this.dictionary = module.contentTranslations || {};
          this.patterns = module.contentPatterns || [];
          this.contextRules = module.contentContextTranslations || [];
        })
        .catch((error) => {
          console.error("[i18n] Failed to load content translations:", error);
          this.dictionary = {};
          this.patterns = [];
          this.contextRules = [];
        });
    }
    await this.loading;
  }

  apply() {
    if (this.language !== "en" || !this.dictionary) return;
    this.stopObserver();
    this.isApplying = true;
    try {
      this.translateTree(document.body);
      this.translateMeta();
    } finally {
      this.isApplying = false;
      this.startObserver();
    }
  }

  restore() {
    this.stopObserver();
    this.isApplying = true;
    try {
      this.restoreText();
      this.restoreAttributes();
      this.restoreMeta();
    } finally {
      this.isApplying = false;
      this.stopObserver();
    }
  }

  translateTree(root) {
    if (!root) return;
    if (root.nodeType === Node.TEXT_NODE) {
      if (!this.isSkippedTextParent(root.parentElement)) this.applyTextNode(root);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) {
      return;
    }
    if (root.nodeType === Node.ELEMENT_NODE || root.nodeType === Node.DOCUMENT_NODE) {
      this.translateAttributesIn(root);
    }
    const walkerRoot = root.nodeType === Node.DOCUMENT_NODE ? document.body : root;
    if (!walkerRoot) return;
    const walker = document.createTreeWalker(walkerRoot, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent || this.isSkippedTextParent(parent)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    let current = walker.nextNode();
    while (current) {
      nodes.push(current);
      current = walker.nextNode();
    }
    nodes.forEach((node) => this.applyTextNode(node));
  }

  applyTextNode(node) {
    const raw = node.nodeValue;
    if (!raw || !raw.trim()) return;
    const stored = this.textState.get(node);
    if (stored) {
      if (raw === stored.translated) return;
      if (raw === stored.source) {
        node.nodeValue = stored.translated;
        return;
      }
      this.textState.delete(node);
      this.translatedTextNodes.delete(node);
    }
    const translated = this.translateValue(raw, node.parentElement);
    if (translated === raw) return;
    this.textState.set(node, { source: raw, translated });
    this.translatedTextNodes.add(node);
    node.nodeValue = translated;
  }

  restoreText() {
    this.translatedTextNodes.forEach((node) => {
      const stored = this.textState.get(node);
      if (stored && node.nodeValue === stored.translated) {
        node.nodeValue = stored.source;
      }
      this.textState.delete(node);
    });
    this.translatedTextNodes.clear();
  }

  translateAttributesIn(root) {
    const scope = root.nodeType === Node.ELEMENT_NODE ? root : document.body;
    if (!scope || typeof scope.querySelectorAll !== "function") return;
    const elements = [];
    if (scope.matches && scope.matches(ATTRIBUTE_SELECTOR)) elements.push(scope);
    elements.push(...scope.querySelectorAll(ATTRIBUTE_SELECTOR));
    elements.forEach((element) => {
      ATTRIBUTES.forEach((attribute) => this.applyAttribute(element, attribute));
    });
  }

  applyAttribute(element, attribute) {
    if (!this.canTranslateAttribute(element, attribute)) return;
    const current = element.getAttribute(attribute);
    if (!current || !current.trim()) return;
    let states = this.attributeState.get(element);
    const stored = states ? states.get(attribute) : null;
    if (stored) {
      if (current === stored.translated) return;
      if (current === stored.source) {
        element.setAttribute(attribute, stored.translated);
        return;
      }
      states.delete(attribute);
    }
    const translated = this.translateValue(current, element);
    if (translated === current) return;
    if (!states) {
      states = new Map();
      this.attributeState.set(element, states);
    }
    states.set(attribute, { source: current, translated });
    this.translatedAttrElements.add(element);
    element.setAttribute(attribute, translated);
  }

  canTranslateAttribute(element, attribute) {
    if (!element || element.nodeType !== Node.ELEMENT_NODE) return false;
    if (!element.hasAttribute(attribute)) return false;
    const skipAncestor = element.closest(SKIP_SELECTOR);
    const isTextareaPlaceholder =
      attribute === "placeholder" && element.tagName === "TEXTAREA" && skipAncestor === element;
    if (skipAncestor && !isTextareaPlaceholder) return false;
    if (element.closest("svg")) return false;
    if (attribute === "aria-label" && element.hasAttribute("data-i18n-aria-label")) return false;
    if (attribute === "title" && element.hasAttribute("data-i18n-title")) return false;
    if (attribute === "value") {
      const tag = element.tagName.toLowerCase();
      if (tag !== "input") return false;
      const type = (element.getAttribute("type") || "text").toLowerCase();
      return ["submit", "button", "reset"].includes(type);
    }
    return true;
  }

  restoreAttributes() {
    this.translatedAttrElements.forEach((element) => {
      const states = this.attributeState.get(element);
      if (states) {
        states.forEach((stored, attribute) => {
          if (element.getAttribute(attribute) === stored.translated) {
            element.setAttribute(attribute, stored.source);
          }
        });
      }
      this.attributeState.delete(element);
    });
    this.translatedAttrElements.clear();
  }

  translateMeta() {
    document.querySelectorAll(META_SELECTOR).forEach((element) => {
      const current = element.getAttribute("content");
      if (!current || !current.trim()) return;
      const stored = this.metaState.get(element);
      if (stored) {
        if (current === stored.translated) return;
        if (current === stored.source) {
          element.setAttribute("content", stored.translated);
          return;
        }
        this.metaState.delete(element);
      }
      const translated = this.translateValue(current, null);
      if (translated === current) return;
      this.metaState.set(element, { source: current, translated });
      element.setAttribute("content", translated);
    });
  }

  restoreMeta() {
    this.metaState.forEach((stored, element) => {
      if (element.getAttribute("content") === stored.translated) {
        element.setAttribute("content", stored.source);
      }
    });
    this.metaState.clear();
  }

  translateValue(raw, element) {
    const parts = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!parts) return raw;
    const [, leading, body, trailing] = parts;
    const normalized = body.replace(/\s+/g, " ").trim();
    if (!normalized) return raw;
    const translated = this.lookup(normalized, element);
    if (translated === null || translated === undefined || translated === normalized) return raw;
    return `${leading}${translated}${trailing}`;
  }

  lookup(text, element) {
    for (const rule of this.contextRules) {
      if (!element || typeof element.closest !== "function") continue;
      if (!element.closest(rule.selector)) continue;
      const value = rule.translations?.[text];
      if (typeof value === "string") return value;
    }
    if (this.dictionary && Object.prototype.hasOwnProperty.call(this.dictionary, text)) {
      return this.dictionary[text];
    }
    for (const [pattern, replacement] of this.patterns) {
      const match = pattern.exec(text);
      if (!match) continue;
      if (typeof replacement === "function") {
        return replacement(match, (value) => this.lookupDictionary(value));
      }
      return text.replace(pattern, replacement);
    }
    return null;
  }

  lookupDictionary(text) {
    if (this.dictionary && Object.prototype.hasOwnProperty.call(this.dictionary, text)) {
      return this.dictionary[text];
    }
    return text;
  }

  isSkippedTextParent(parent) {
    if (!parent || parent.nodeType !== Node.ELEMENT_NODE) return true;
    if (parent.closest(SKIP_SELECTOR)) return true;
    if (parent.closest("svg") && !parent.closest("text, tspan")) return true;
    return false;
  }

  startObserver() {
    if (this.observer || typeof MutationObserver === "undefined" || !document.body) return;
    this.observer = new MutationObserver((mutations) => this.handleMutations(mutations));
    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRIBUTES,
    });
  }

  stopObserver() {
    if (!this.observer) return;
    this.observer.disconnect();
    this.observer = null;
  }

  handleMutations(mutations) {
    if (this.language !== "en" || !this.dictionary || this.isApplying) return;
    this.stopObserver();
    this.isApplying = true;
    try {
      mutations.forEach((mutation) => {
        if (mutation.type === "childList") {
          mutation.addedNodes.forEach((node) => {
            if (node.nodeType === Node.TEXT_NODE) {
              if (!this.isSkippedTextParent(node.parentElement)) this.applyTextNode(node);
            } else if (node.nodeType === Node.ELEMENT_NODE) {
              this.translateTree(node);
            }
          });
          return;
        }
        if (mutation.type === "characterData") {
          const node = mutation.target;
          if (node.nodeType === Node.TEXT_NODE && !this.isSkippedTextParent(node.parentElement)) {
            this.applyTextNode(node);
          }
          return;
        }
        if (mutation.type === "attributes") {
          this.applyAttribute(mutation.target, mutation.attributeName);
        }
      });
    } finally {
      this.isApplying = false;
      this.startObserver();
    }
  }
}

export { ContentTranslator };
