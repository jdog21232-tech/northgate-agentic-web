// A small HTML document for Node, so partner/prairie-glass-ceramic/site.js can boot the
// real runtime in npm test without a browser or an extra dependency.
// It parses the page HTML, keeps a real element tree, parses innerHTML, and matches the
// CSS selectors the runtime uses (tags, #id, .class, [attr], [attr="value"], :checked,
// descendant and child chains, and comma lists).

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const RAW_TEXT_TAGS = new Set(["script", "style", "textarea", "title"]);

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };
function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return Object.hasOwn(ENTITIES, body.toLowerCase()) ? ENTITIES[body.toLowerCase()] : whole;
  });
}
function escapeText(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeAttr(text) {
  return escapeText(text).replace(/"/g, "&quot;");
}

class ClassList {
  constructor(el) { this.el = el; }
  list() { return (this.el.getAttribute("class") || "").split(/\s+/).filter(Boolean); }
  write(items) { this.el.setAttribute("class", items.join(" ")); }
  contains(name) { return this.list().includes(name); }
  add(...names) { const items = this.list(); for (const n of names) if (!items.includes(n)) items.push(n); this.write(items); }
  remove(...names) { this.write(this.list().filter((n) => !names.includes(n))); }
  toggle(name, force) {
    const has = this.contains(name);
    const on = force === undefined ? !has : Boolean(force);
    if (on && !has) this.add(name);
    if (!on && has) this.remove(name);
    return on;
  }
}

class Style {
  constructor() { this.props = new Map(); }
  setProperty(name, value) { this.props.set(name, String(value)); }
  getPropertyValue(name) { return this.props.get(name) || ""; }
  removeProperty(name) { const old = this.getPropertyValue(name); this.props.delete(name); return old; }
}

export class MiniText {
  constructor(text, doc) { this.nodeType = 3; this.data = text; this.parentNode = null; this.ownerDocument = doc; }
  get textContent() { return this.data; }
  set textContent(v) { this.data = String(v); }
}

export class MiniElement {
  constructor(tag, doc) {
    this.nodeType = 1;
    this.tagName = String(tag).toUpperCase();
    this.localName = String(tag).toLowerCase();
    this.ownerDocument = doc;
    this.parentNode = null;
    this.childNodes = [];
    this.attrs = new Map();
    this.listeners = new Map();
    this.style = new Style();
    this.classList = new ClassList(this);
    this.dataset = new Proxy({}, {
      get: (_, key) => {
        const attr = "data-" + String(key).replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
        return this.attrs.has(attr) ? this.attrs.get(attr) : undefined;
      },
      set: (_, key, value) => {
        const attr = "data-" + String(key).replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
        this.attrs.set(attr, String(value));
        return true;
      },
    });
    this.hidden = false;
    this._value = undefined;
    this._checked = undefined;
    this.scrollTop = 0;
    this.scrollHeight = 0;
    this.clientWidth = 800;
    this.open = false;
  }

  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get firstChild() { return this.childNodes[0] || null; }
  get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
  get isConnected() {
    let n = this;
    while (n.parentNode) n = n.parentNode;
    return n === this.ownerDocument || n.nodeType === 9;
  }
  get id() { return this.getAttribute("id") || ""; }
  set id(v) { this.setAttribute("id", v); }
  get className() { return this.getAttribute("class") || ""; }
  set className(v) { this.setAttribute("class", String(v)); }

  setAttribute(name, value) {
    name = String(name).toLowerCase();
    this.attrs.set(name, String(value));
    if (name === "hidden") this.hidden = true;
    if (name === "open") this.open = true;
  }
  getAttribute(name) { name = String(name).toLowerCase(); return this.attrs.has(name) ? this.attrs.get(name) : null; }
  hasAttribute(name) { return this.attrs.has(String(name).toLowerCase()); }
  removeAttribute(name) {
    name = String(name).toLowerCase();
    this.attrs.delete(name);
    if (name === "hidden") this.hidden = false;
    if (name === "open") this.open = false;
  }
  toggleAttribute(name, force) {
    const has = this.hasAttribute(name);
    const on = force === undefined ? !has : Boolean(force);
    if (on) this.setAttribute(name, ""); else this.removeAttribute(name);
    return on;
  }

  // Reflected properties the runtime reads and writes.
  get type() { return this.getAttribute("type") || (this.localName === "button" ? "submit" : this.localName === "input" ? "text" : ""); }
  set type(v) { this.setAttribute("type", v); }
  get name() { return this.getAttribute("name") || ""; }
  set name(v) { this.setAttribute("name", v); }
  get disabled() { return this.hasAttribute("disabled"); }
  set disabled(v) { if (v) this.setAttribute("disabled", ""); else this.removeAttribute("disabled"); }
  get required() { return this.hasAttribute("required"); }
  set required(v) { if (v) this.setAttribute("required", ""); else this.removeAttribute("required"); }
  get placeholder() { return this.getAttribute("placeholder") || ""; }
  set placeholder(v) { this.setAttribute("placeholder", v); }
  get title() { return this.getAttribute("title") || ""; }
  set title(v) { this.setAttribute("title", v); }
  get href() { return this.getAttribute("href") || ""; }
  set href(v) { this.setAttribute("href", v); }
  get tabIndex() { return Number(this.getAttribute("tabindex") || -1); }
  set tabIndex(v) { this.setAttribute("tabindex", v); }

  get value() {
    if (this._value !== undefined) return this._value;
    if (this.localName === "textarea") return this.textContent;
    if (this.localName === "select") {
      const opts = this.querySelectorAll("option");
      const chosen = opts.find((o) => o.hasAttribute("selected")) || opts[0];
      return chosen ? chosen.value : "";
    }
    if (this.localName === "option") return this.hasAttribute("value") ? this.getAttribute("value") : this.textContent;
    return this.getAttribute("value") || "";
  }
  set value(v) { this._value = String(v); }
  get checked() {
    if (this._checked !== undefined) return this._checked;
    return this.hasAttribute("checked");
  }
  set checked(v) { this._checked = Boolean(v); }
  get options() { return this.querySelectorAll("option"); }
  get selectedIndex() { return this.options.findIndex((o) => o.value === this.value); }
  get form() { return this.closest("form"); }
  get labels() {
    const id = this.id;
    const out = [];
    if (id) for (const l of this.ownerDocument.querySelectorAll("label")) if (l.getAttribute("for") === id) out.push(l);
    const parentLabel = this.closest("label");
    if (parentLabel && !out.includes(parentLabel)) out.push(parentLabel);
    return out;
  }
  get elements() {
    const out = this.querySelectorAll("input,select,textarea,button");
    for (const el of out) if (el.name) out[el.name] = el;
    return out;
  }

  get textContent() { return this.childNodes.map((n) => n.textContent).join(""); }
  set textContent(v) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    if (v !== "" && v !== null && v !== undefined) this.appendChild(new MiniText(String(v), this.ownerDocument));
  }
  get innerHTML() { return this.childNodes.map(serialize).join(""); }
  set innerHTML(html) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    for (const node of parseFragment(String(html), this.ownerDocument)) this.appendChild(node);
  }
  get outerHTML() { return serialize(this); }
  set outerHTML(html) {
    const parent = this.parentNode;
    if (!parent) return;
    const nodes = parseFragment(String(html), this.ownerDocument);
    const index = parent.childNodes.indexOf(this);
    parent.childNodes.splice(index, 1, ...nodes);
    for (const n of nodes) n.parentNode = parent;
    this.parentNode = null;
  }
  insertAdjacentHTML(position, html) {
    const nodes = parseFragment(String(html), this.ownerDocument);
    if (position === "beforeend") { for (const n of nodes) this.appendChild(n); return; }
    if (position === "afterbegin") {
      for (const n of [...nodes].reverse()) { n.parentNode = this; this.childNodes.unshift(n); }
      return;
    }
    const parent = this.parentNode;
    if (!parent) return;
    const index = parent.childNodes.indexOf(this) + (position === "afterend" ? 1 : 0);
    parent.childNodes.splice(index, 0, ...nodes);
    for (const n of nodes) n.parentNode = parent;
  }

  appendChild(node) {
    if (node.parentNode) node.parentNode.removeChild(node);
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }
  removeChild(node) {
    const i = this.childNodes.indexOf(node);
    if (i >= 0) this.childNodes.splice(i, 1);
    node.parentNode = null;
    return node;
  }
  insertBefore(node, ref) {
    if (!ref) return this.appendChild(node);
    if (node.parentNode) node.parentNode.removeChild(node);
    const i = this.childNodes.indexOf(ref);
    node.parentNode = this;
    this.childNodes.splice(i < 0 ? this.childNodes.length : i, 0, node);
    return node;
  }
  toNode(item) { return item instanceof MiniElement || item instanceof MiniText ? item : new MiniText(String(item), this.ownerDocument); }
  append(...items) { for (const item of items) this.appendChild(this.toNode(item)); }
  prepend(...items) {
    const nodes = items.map((i) => this.toNode(i));
    for (const n of nodes.reverse()) {
      if (n.parentNode) n.parentNode.removeChild(n);
      n.parentNode = this;
      this.childNodes.unshift(n);
    }
  }
  replaceChildren(...items) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    this.append(...items);
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  replaceWith(...items) {
    const parent = this.parentNode;
    if (!parent) return;
    const nodes = items.map((i) => parent.toNode(i));
    const index = parent.childNodes.indexOf(this);
    parent.childNodes.splice(index, 1, ...nodes);
    for (const n of nodes) n.parentNode = parent;
    this.parentNode = null;
  }
  cloneNode(deep = false) {
    const copy = new MiniElement(this.localName, this.ownerDocument);
    for (const [k, v] of this.attrs) copy.attrs.set(k, v);
    if (deep) for (const c of this.childNodes) copy.appendChild(c.cloneNode(true));
    return copy;
  }
  contains(node) {
    for (let n = node; n; n = n.parentNode) if (n === this) return true;
    return false;
  }

  descendants() {
    const out = [];
    const walk = (el) => { for (const c of el.childNodes) if (c.nodeType === 1) { out.push(c); walk(c); } };
    walk(this);
    return out;
  }
  querySelectorAll(selector) { return this.descendants().filter((el) => matchesSelector(el, selector)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  matches(selector) { return matchesSelector(this, selector); }
  closest(selector) {
    for (let n = this; n && n.nodeType === 1; n = n.parentNode) if (matchesSelector(n, selector)) return n;
    return null;
  }

  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(handler);
  }
  removeEventListener(type, handler) {
    const list = this.listeners.get(type) || [];
    this.listeners.set(type, list.filter((h) => h !== handler));
  }
  dispatchEvent(event) {
    event.target = event.target || this;
    for (const h of [...(this.listeners.get(event.type) || [])]) {
      if (typeof h === "function") h.call(this, event);
      else if (h && typeof h.handleEvent === "function") h.handleEvent(event);
    }
    if (event.bubbles && this.parentNode && this.parentNode.dispatchEvent) this.parentNode.dispatchEvent(event);
    return !event.defaultPrevented;
  }
  click() { this.dispatchEvent({ type: "click", bubbles: true, preventDefault() {}, target: this }); }
  focus() { this.ownerDocument.activeElement = this; }
  blur() { if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = null; }
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatchEvent({ type: "close", target: this }); }
  getBoundingClientRect() { return { x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 600, width: 800, height: 600 }; }
  scrollIntoView() {}
  setCustomValidity(message) { this.validationMessage = message; }
  checkValidity() { return !this.validationMessage; }
  reportValidity() { return this.checkValidity(); }
}

function serialize(node) {
  if (node.nodeType === 3) return escapeText(node.data);
  const attrs = [...node.attrs].map(([k, v]) => ` ${k}="${escapeAttr(v)}"`).join("");
  if (VOID_TAGS.has(node.localName)) return `<${node.localName}${attrs}>`;
  return `<${node.localName}${attrs}>${node.childNodes.map(serialize).join("")}</${node.localName}>`;
}

// Selector matching
function splitTop(selector, sep) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let cur = "";
  for (const ch of selector) {
    if (quote) { cur += ch; if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === "[" || ch === "(") depth++;
    if (ch === "]" || ch === ")") depth--;
    if (depth === 0 && (sep === " " ? /\s/.test(ch) : ch === sep)) { parts.push(cur); cur = ""; continue; }
    cur += ch;
  }
  parts.push(cur);
  return parts;
}

function parseCompound(text) {
  const compound = { tag: null, id: null, classes: [], attrs: [], checked: false };
  const re = /(\*)|([a-zA-Z][\w-]*)|#([\w-]+)|\.([\w-]+)|\[\s*([\w-]+)\s*(?:([~^$*|]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]*))\s*)?\]|:(checked)|:([\w-]+(?:\([^)]*\))?)/g;
  let m;
  let consumed = 0;
  while ((m = re.exec(text))) {
    if (m.index !== consumed) throw new Error(`mini DOM cannot parse selector "${text}"`);
    consumed = re.lastIndex;
    if (m[2]) compound.tag = m[2].toLowerCase();
    else if (m[3]) compound.id = m[3];
    else if (m[4]) compound.classes.push(m[4]);
    else if (m[5]) compound.attrs.push({ name: m[5].toLowerCase(), op: m[6] || null, value: m[7] ?? m[8] ?? m[9] });
    else if (m[10]) compound.checked = true;
    else if (m[11]) throw new Error(`mini DOM does not support :${m[11]} in "${text}"`);
  }
  if (consumed !== text.length) throw new Error(`mini DOM cannot parse selector "${text}"`);
  return compound;
}

function matchesCompound(el, c) {
  if (c.tag && el.localName !== c.tag) return false;
  if (c.id && el.id !== c.id) return false;
  for (const cls of c.classes) if (!el.classList.contains(cls)) return false;
  for (const a of c.attrs) {
    if (!el.attrs.has(a.name)) return false;
    if (a.op === "=" && el.attrs.get(a.name) !== a.value) return false;
  }
  if (c.checked && !el.checked) return false;
  return true;
}

function matchesComplex(el, complex) {
  // Tokenize into compounds and combinators.
  const tokens = [];
  let depth = 0;
  let quote = null;
  let cur = "";
  const text = complex.trim();
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) { cur += ch; if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === "[") depth++;
    if (ch === "]") depth--;
    if (depth === 0 && (/\s/.test(ch) || ch === ">")) {
      if (cur) { tokens.push(cur); cur = ""; }
      let j = i;
      let comb = " ";
      while (j < text.length && (/\s/.test(text[j]) || text[j] === ">")) { if (text[j] === ">") comb = ">"; j++; }
      tokens.push(comb);
      i = j - 1;
      continue;
    }
    cur += ch;
  }
  if (cur) tokens.push(cur);
  let idx = tokens.length - 1;
  if (!matchesCompound(el, parseCompound(tokens[idx]))) return false;
  let node = el;
  idx--;
  while (idx >= 0) {
    const comb = tokens[idx];
    const compound = parseCompound(tokens[idx - 1]);
    if (comb === ">") {
      node = node.parentElement;
      if (!node || !matchesCompound(node, compound)) return false;
    } else {
      let p = node.parentElement;
      while (p && !matchesCompound(p, compound)) p = p.parentElement;
      if (!p) return false;
      node = p;
    }
    idx -= 2;
  }
  return true;
}

export function matchesSelector(el, selector) {
  return splitTop(String(selector), ",").map((s) => s.trim()).filter(Boolean).some((s) => matchesComplex(el, s));
}

// HTML parsing
function parseFragment(html, doc) {
  const root = new MiniElement("#fragment", doc);
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>|[^<]+|</g;
  let m;
  while ((m = re.exec(html))) {
    const top = stack[stack.length - 1];
    const tok = m[0];
    if (tok.startsWith("<!")) continue;
    if (m[1]) {
      const name = m[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].localName === name) { stack.length = i; break; }
      }
      continue;
    }
    if (m[2]) {
      const name = m[2].toLowerCase();
      const el = new MiniElement(name, doc);
      const attrRe = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let a;
      while ((a = attrRe.exec(m[3] || ""))) {
        el.setAttribute(a[1], decodeEntities(a[2] ?? a[3] ?? a[4] ?? ""));
      }
      top.appendChild(el);
      if (VOID_TAGS.has(name) || m[4] === "/") continue;
      if (RAW_TEXT_TAGS.has(name)) {
        const close = new RegExp(`</${name}\\s*>`, "ig");
        close.lastIndex = re.lastIndex;
        const found = close.exec(html);
        const end = found ? found.index : html.length;
        const raw = html.slice(re.lastIndex, end);
        if (raw) el.appendChild(new MiniText(name === "textarea" || name === "title" ? decodeEntities(raw) : raw, doc));
        re.lastIndex = found ? close.lastIndex : html.length;
        continue;
      }
      stack.push(el);
      continue;
    }
    top.appendChild(new MiniText(decodeEntities(tok), doc));
  }
  return [...root.childNodes];
}

export class MiniDocument extends MiniElement {
  constructor(html, url) {
    super("#document", null);
    this.nodeType = 9;
    this.ownerDocument = this;
    this.URL = url;
    this.baseURI = url;
    this.cookie = "";
    this.readyState = "complete";
    this.activeElement = null;
    for (const node of parseFragment(html, this)) this.appendChild(node);
    if (!this.querySelector("html")) {
      const htmlEl = new MiniElement("html", this);
      this.appendChild(htmlEl);
    }
  }
  get documentElement() { return this.querySelector("html"); }
  get head() {
    let head = this.querySelector("head");
    if (!head) { head = new MiniElement("head", this); this.documentElement.prepend(head); }
    return head;
  }
  get body() {
    let body = this.querySelector("body");
    if (!body) { body = new MiniElement("body", this); this.documentElement.append(body); }
    return body;
  }
  getElementById(id) { return this.descendants().find((el) => el.id === id) || null; }
  createElement(tag) { return new MiniElement(tag, this); }
  createElementNS(_ns, tag) { return new MiniElement(tag, this); }
  createTextNode(text) { return new MiniText(String(text), this); }
  cloneNode(deep = false) {
    const doc = new MiniDocument("", this.URL);
    if (deep) {
      for (const c of [...doc.childNodes]) doc.removeChild(c);
      for (const c of this.childNodes) doc.appendChild(c.cloneNode(true));
    }
    return doc;
  }
}
