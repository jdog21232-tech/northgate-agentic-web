// Page logic. The buttons, the form and the assistant all call the same methods on App.page.
import { SiteData } from "./js/site-data.js";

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
      latestRequest: this.request,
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

  // --- DOM -------------------------------------------------------------------------
  render() {
    const d = this.doc; if (!d) return;
    const el = (id) => d.getElementById(id);
    for (const s of SiteData.CATALOG) {
      const b = el(`svc-${s.id}`); if (!b) continue;
      b.setAttribute("aria-pressed", String(this.selected.includes(s.id)));
      const p = el(`price-${s.id}`); if (p) p.textContent = `$${s.prices[this.size]}`;
    }
    const est = this.selected.length ? SiteData.estimate(this.selected, this.size) : null;
    el("estimate-lines").textContent = est ? est.lines.map((l) => `${l.name}: $${l.price}`).join("\n") : "Nothing selected yet.";
    el("estimate-total").textContent = est ? `$${est.total.toFixed(2)}${est.discount ? ` (bundle discount −$${est.discount.toFixed(2)})` : ""} · about ${est.minutes} min` : "$0";
    const r = el("request-result"); r.textContent = this.request ? `Request ${this.request.code} for ${this.request.date} at ${this.request.time}: ${this.request.status}` : "";
  }

  static boot() {
    const d = document; App.page = new App(d);
    const p = App.page;
    for (const s of SiteData.CATALOG) d.getElementById(`svc-${s.id}`)?.addEventListener("click", () => p.toggle(s.id));
    d.getElementById("size")?.addEventListener("change", (e) => p.setSelection(p.selected, e.target.value));
    d.getElementById("booking-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const r = p.requestBooking({ customerName: d.getElementById("name").value, date: d.getElementById("date").value, time: d.getElementById("time").value, expectedVersion: p.version });
      d.getElementById("request-result").textContent = r.ok ? `Request ${r.receipt.code} for ${r.receipt.date} at ${r.receipt.time}: ${r.receipt.status}` : r.reason;
    });
    p.render();
  }
}
if (typeof window !== "undefined") App.boot(); else App.page = new App(null);
