// Page logic. The buttons, the form and the assistant all call the same methods on App.page.
import { SiteData } from "./js/site-data.js";

const THEME_STORAGE_KEY = "jg-theme";

function applyTheme(doc, theme, persist) {
  const mode = theme === "dark" ? "dark" : "light";
  doc.documentElement.setAttribute("data-theme", mode);
  if (persist) {
    try { localStorage.setItem(THEME_STORAGE_KEY, mode); } catch { /* storage unavailable */ }
  }
  const btn = doc.getElementById("theme-toggle");
  if (!btn) return;
  const isDark = mode === "dark";
  btn.setAttribute("aria-pressed", String(isDark));
  btn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
  const icon = btn.querySelector(".theme-icon");
  const label = btn.querySelector(".theme-label");
  if (icon) icon.textContent = isDark ? "☀" : "☾";
  if (label) label.textContent = isDark ? "Light" : "Dark";
}

function initThemeToggle(doc) {
  if (!doc.documentElement) return;
  const current = doc.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  applyTheme(doc, current, false);
  doc.getElementById("theme-toggle")?.addEventListener("click", () => {
    const next = doc.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(doc, next, true);
  });
  const mq = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  mq?.addEventListener?.("change", (e) => {
    let saved = null;
    try { saved = localStorage.getItem(THEME_STORAGE_KEY); } catch { /* ignore */ }
    if (saved !== "light" && saved !== "dark") applyTheme(doc, e.matches ? "dark" : "light", false);
  });
}

export class App {
  static page = null;
  static TODAY = () => new Date(); // tests replace this hook

  constructor(doc) {
    this.doc = doc; this.size = "medium"; this.selected = []; this.version = 0; this.request = null; this.counter = 0;
  }

  getState() {
    const est = this.selected.length ? SiteData.estimate(this.selected, this.size) : null;
    return {
      business: SiteData.NAME, catalog: SiteData.CATALOG, vehicleSizes: SiteData.SIZES, hours: SiteData.HOURS.label,
      serviceArea: SiteData.AREA, bundleDiscount: `${SiteData.BUNDLE_DISCOUNT.percent}% off when you pick ${SiteData.BUNDLE_DISCOUNT.minServices} or more services`,
      notSupported: SiteData.NOT_SUPPORTED, selection: { size: this.size, services: [...this.selected], estimate: est }, version: this.version,
      partnerSite: SiteData.PARTNER, latestRequest: this.request,
    };
  }
  catalogIds() { return SiteData.ids(); }

  /** Replace the visible selection. Reversible: the visitor can change it on the page. */
  setSelection(serviceIds, size = this.size) {
    const est = SiteData.estimate(serviceIds, size);
    if (!est.ok) return est;
    this.selected = est.lines.map((l) => l.id); this.size = size; this.version += 1; this.render();
    return this.getState();
  }
  toggle(id) { return this.setSelection(this.selected.includes(id) ? this.selected.filter((x) => x !== id) : [...this.selected, id]); }

  /** Read-only check used by the confirmation dialog and by requestBooking. */
  checkBooking(args) {
    if (!this.selected.length) return { ok: false, reason: "Pick at least one service first." };
    if (args.expectedVersion !== this.version) return { ok: false, reason: "The selection changed since you last read it. Read the page state again." };
    if (!args.customerName || !args.customerName.trim()) return { ok: false, reason: "A name is required.", field: "customerName" };
    const est = SiteData.estimate(this.selected, this.size);
    const slot = SiteData.checkSlot(args.date, args.time, est.minutes, App.TODAY());
    if (!slot.ok) return slot;
    return { ok: true, estimate: est };
  }

  /** Irreversible demo: records a booking REQUEST in memory. No data leaves the page, no payment. */
  requestBooking(args) {
    const check = this.checkBooking(args);
    if (!check.ok) return check;
    this.counter += 1;
    this.request = { code: `NG-${String(this.counter).padStart(4, "0")}`, name: args.customerName.trim(), date: args.date, time: args.time, size: this.size, services: [...this.selected], total: check.estimate.total, status: "requested (demo, nothing is charged or sent)" };
    this.version += 1; this.render();
    return { ok: true, receipt: this.request };
  }

  /** Tomorrow's local date as YYYY-MM-DD, for the date input's min. */
  static tomorrowISO(today = App.TODAY()) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  /** Live bundle progress text. The real rule is 10% off for 3 or more services. */
  static bundleHint(count) {
    const need = SiteData.BUNDLE_DISCOUNT.minServices;
    if (count <= 0) return `Pick ${need} or more services for ${SiteData.BUNDLE_DISCOUNT.percent}% off.`;
    if (count >= need) return `${SiteData.BUNDLE_DISCOUNT.percent}% multi-service bundle applied`;
    const left = need - count;
    return `Add ${left} more service${left === 1 ? "" : "s"} for ${SiteData.BUNDLE_DISCOUNT.percent}% off`;
  }

  static setResultStatus(node, kind) {
    if (!node) return;
    const base = (node.className || "").split(/\s+/).filter((c) => c && c !== "status-ok" && c !== "status-err");
    if (kind === "ok") base.push("status-ok");
    if (kind === "err") base.push("status-err");
    node.className = base.join(" ");
  }

  static revealResult(node) {
    if (!node) return;
    node.setAttribute?.("tabindex", "-1");
    try { node.focus?.({ preventScroll: true }); } catch { /* focus optional */ }
    try { node.scrollIntoView?.({ block: "nearest" }); } catch { /* scroll optional */ }
  }

  // --- DOM -------------------------------------------------------------------------
  render() {
    const d = this.doc; if (!d) return;
    const el = (id) => d.getElementById(id);
    for (const s of SiteData.CATALOG) {
      const b = el(`svc-${s.id}`); if (!b) continue;
      b.setAttribute("aria-pressed", String(this.selected.includes(s.id)));
      const p = el(`price-${s.id}`); if (p) p.textContent = `$${s.prices[this.size]}`;
    }
    const sizeSelect = el("size"); if (sizeSelect && sizeSelect.value !== this.size) sizeSelect.value = this.size;
    for (const size of ["small", "medium", "large"]) {
      const radio = el(`size-${size}`);
      if (radio && "checked" in radio) radio.checked = size === this.size;
    }
    const est = this.selected.length ? SiteData.estimate(this.selected, this.size) : null;
    el("estimate-lines").textContent = est ? est.lines.map((l) => `${l.name}: $${l.price}`).join("\n") : "Nothing selected yet.";
    el("estimate-total").textContent = est ? `$${est.total.toFixed(2)}${est.discount ? ` (bundle discount −$${est.discount.toFixed(2)})` : ""} · about ${est.minutes} min` : "$0";
    const r = el("request-result"); r.textContent = this.request ? `Request ${this.request.code} for ${this.request.date} at ${this.request.time}: ${this.request.status}` : "";
    App.setResultStatus(r, this.request ? "ok" : "");
    const clear = el("clear-selection");
    if (clear) clear.disabled = this.selected.length === 0;
    const hint = el("bundle-hint");
    if (hint) hint.textContent = App.bundleHint(this.selected.length);
  }

  static boot() {
    const d = document; App.page = new App(d);
    const p = App.page;
    initThemeToggle(d);
    const dateInput = d.getElementById("date");
    if (dateInput) dateInput.min = App.tomorrowISO();
    d.getElementById("clear-selection")?.addEventListener("click", () => { if (p.selected.length) p.setSelection([], p.size); });
    for (const s of SiteData.CATALOG) d.getElementById(`svc-${s.id}`)?.addEventListener("click", () => p.toggle(s.id));
    d.getElementById("size")?.addEventListener("change", (e) => p.setSelection(p.selected, e.target.value));
    for (const size of ["small", "medium", "large"]) {
      d.getElementById(`size-${size}`)?.addEventListener("change", (e) => {
        if (e.target.checked) p.setSelection(p.selected, size);
      });
    }
    d.getElementById("booking-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const r = p.requestBooking({ customerName: d.getElementById("name").value, date: d.getElementById("date").value, time: d.getElementById("time").value, expectedVersion: p.version });
      const out = d.getElementById("request-result");
      out.textContent = r.ok ? `Request ${r.receipt.code} for ${r.receipt.date} at ${r.receipt.time}: ${r.receipt.status}` : r.reason;
      App.setResultStatus(out, r.ok ? "ok" : "err");
      App.revealResult(out);
    });
    p.render();
  }
}
if (typeof window !== "undefined") App.boot(); else App.page = new App(null);
