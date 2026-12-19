import { setLangPref } from "../src/i18n.js";
setLangPref("zh-CN", { persistLocal: false, silent: true });

class MockElement {
  constructor(tagName, attrs = {}, text = "") {
    this.tagName = tagName.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this.children = [];
    this.parentElement = null;
    this._ownText = text;
    this._rect = { left: 100, top: 100, width: 320, height: 120, right: 420, bottom: 220 };
    this._shadow = null;
    this._styleProps = new Map();
    const styleProps = this._styleProps;
    this.style = {
      cssText: "",
      setProperty: (k, v) => styleProps.set(k, String(v)),
      getPropertyValue: (k) => styleProps.get(k) || "",
      removeProperty: (k) => styleProps.delete(k),
    };
  }

  get className() {
    return this.getAttribute("class") || "";
  }

  set className(val) {
    this.attrs.set("class", String(val));
  }

  get isConnected() {
    return true;
  }

  get nodeType() {
    return 1;
  }

  get firstChild() {
    return this.children[0] ?? null;
  }

  focus() {}

  dispatchEvent(ev) {
    const type = ev?.type;
    if (!type) return true;
    for (const fn of [...(this._listeners?.get(type) ?? [])]) fn(ev);
    return true;
  }

  get nextSibling() {
    if (!this.parentElement) return null;
    const idx = this.parentElement.children.indexOf(this);
    return idx >= 0 ? (this.parentElement.children[idx + 1] ?? null) : null;
  }

  append(...nodes) {
    for (const n of nodes) {
      if (n === undefined || n === null || n === false) continue;
      if (typeof n === "string") {
        this._ownText += n;
        continue;
      }
      if (n.parentElement && n.parentElement !== this) {
        n.remove();
      }
      n.parentElement = this;
      this.children.push(n);
    }
    return this;
  }

  insertBefore(node, ref) {
    if (node.parentElement) node.remove();
    node.parentElement = this;
    const idx = ref ? this.children.indexOf(ref) : -1;
    if (idx >= 0) this.children.splice(idx, 0, node);
    else this.children.push(node);
    return node;
  }

  replaceChildren(...nodes) {
    for (const ch of this.children) ch.parentElement = null;
    this.children = [];
    this._ownText = "";
    this.append(...nodes);
  }

  remove() {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx >= 0) this.parentElement.children.splice(idx, 1);
    this.parentElement = null;
  }

  attachShadow() {
    this._shadow = new MockElement("shadow-root");
    return this._shadow;
  }

  addEventListener(type, fn) {
    if (!this._listeners) this._listeners = new Map();
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    const arr = this._listeners?.get(type);
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx >= 0) arr.splice(idx, 1);
  }
  click() {
    const ev = { target: this, stopPropagation() {}, preventDefault() {} };
    for (const fn of [...(this._listeners?.get("click") ?? [])]) fn(ev);
  }
  setAttribute(name, val) {
    this.attrs.set(name, String(val));
  }
  removeAttribute(name) {
    this.attrs.delete(name);
  }

  get textContent() {
    if (this.children.length === 0) return this._ownText;
    return [this._ownText, ...this.children.map((c) => c.textContent)].filter(Boolean).join(" ");
  }

  set textContent(val) {
    this.children = [];
    this._ownText = String(val ?? "");
  }

  get innerText() {
    return this.textContent;
  }

  getAttribute(name) {
    return this.attrs.has(name) ? String(this.attrs.get(name)) : null;
  }

  hasAttribute(name) {
    return this.attrs.has(name);
  }

  getBoundingClientRect() {
    return this._rect;
  }

  contains(other) {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  matches(selector) {
    return selector.split(",").some((part) => {
      const s = part.trim();
      if (!s) return false;
      if (s.startsWith(".")) {
        return this.className.split(/\s+/).includes(s.slice(1));
      }
      if (s === "button") return this.tagName === "BUTTON";
      const attrs = s.match(/\[[^\]]+\]/g);
      if (attrs?.length > 1 && attrs.join("") === s) return attrs.every((attr) => this.matches(attr));
      const attrEq = s.match(/^\[([a-z0-9_-]+)(\*?=)"([^"]+)"\]$/i);
      if (attrEq) {
        const value = this.getAttribute(attrEq[1]);
        return attrEq[2] === "*=" ? Boolean(value?.includes(attrEq[3])) : value === attrEq[3];
      }
      const attrOnly = s.match(/^([a-z0-9_-]+)?\[([a-z0-9_-]+)\]$/i);
      if (attrOnly) return (!attrOnly[1] || this.matches(attrOnly[1])) && this.hasAttribute(attrOnly[2]);
      return this.tagName.toLowerCase() === s.toLowerCase();
    });
  }

  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const ch of node.children) {
        if (ch.matches(selector)) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

function makeBtn(label) {
  const b = new MockElement("button", {}, label);
  b._rect = { left: 120, top: 180, width: 78, height: 32, right: 198, bottom: 212 };
  return b;
}

// 补齐浏览器全局对象供 consent_detector 与 bridge_overlay 使用
globalThis.HTMLElement = MockElement;
globalThis.Element = MockElement;
globalThis.getComputedStyle = () => ({ display: "block", visibility: "visible", opacity: "1", backgroundColor: "rgb(14, 16, 21)" });
globalThis.window = {
  innerWidth: 1440,
  innerHeight: 900,
  addEventListener() {},
  removeEventListener() {},
};
globalThis.location = { pathname: "/app/test" };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
globalThis.MutationObserver = class {
  observe() {}
  disconnect() {}
};

function makeDoc(...cards) {
  const head = new MockElement("head");
  const body = new MockElement("body");
  body._rect = { left: 0, top: 0, width: 1440, height: 900, right: 1440, bottom: 900 };
  const main = new MockElement("main");
  main._rect = { left: 260, top: 0, width: 1180, height: 900, right: 1440, bottom: 900 };
  main.append(...cards);
  body.append(main);
  const docListeners = new Map();
  const doc = {
    head,
    body,
    documentElement: body,
    hidden: false,
    _listeners: docListeners,
    createElement: (tag) => new MockElement(tag),
    createElementNS: (_ns, tag) => new MockElement(tag),
    createTextNode: (txt) => String(txt),
    getElementById: (id) => head.querySelector(`[id="${id}"]`) || body.querySelector(`[id="${id}"]`),
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    querySelector: (sel) => body.querySelector(sel),
  };
  globalThis.document = doc;
  return doc;
}

export { MockElement, makeBtn, makeDoc };
