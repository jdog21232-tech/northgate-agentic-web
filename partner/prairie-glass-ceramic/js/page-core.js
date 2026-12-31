// STEP 2 of the kit: one object that the buttons, the form AND the assistant all call.
// Business rules live here once, so the assistant can never do something the page would refuse.
// No DOM: pass onChange to redraw your page after every change.
import { SiteData } from "./business-data.js";

export class FrontDesk {
  /**
   * :param options.today: function returning "now" (tests pin it).
   * :param options.onChange: called after every change, to redraw the page.
   * :param options.receiptPrefix: prefix for request codes, e.g. "NG".
   */
  constructor({ today = () => new Date(), onChange = () => {}, receiptPrefix = "REQ" } = {}) {
    this.today = today; this.onChange = onChange; this.prefix = receiptPrefix;
    this.size = Object.keys(SiteData.SIZES)[1] || Object.keys(SiteData.SIZES)[0];
    this.selected = []; this.version = 0; this.request = null; this.counter = 0;
  }

  /** Everything the assistant may know: real data only, plus what the site cannot do. */
  getState() {
    const est = this.selected.length ? SiteData.estimate(this.selected, this.size) : null;
    return {
      business: SiteData.NAME, catalog: SiteData.CATALOG, sizes: SiteData.SIZES, hours: SiteData.HOURS.label,
      serviceArea: SiteData.AREA,
      bundleDiscount: `${SiteData.BUNDLE_DISCOUNT.percent}% off when you pick ${SiteData.BUNDLE_DISCOUNT.minServices} or more services`,
      notSupported: SiteData.NOT_SUPPORTED,
      partnerSite: SiteData.PARTNER,
      selection: { size: this.size, services: [...this.selected], estimate: est },
      version: this.version, latestRequest: this.request,
    };
  }

  catalogIds() { return SiteData.ids(); }

  /** Reversible: replace the visible selection. Every change bumps the version. */
  setSelection(serviceIds, size = this.size) {
    const est = SiteData.estimate(serviceIds, size);
    if (!est.ok) return est;
    this.selected = est.lines.map((l) => l.id); this.size = size; this.version += 1; this.onChange(this);
    return this.getState();
  }

  /** Read-only check, used by the confirmation dialog and by requestBooking. */
  checkBooking(args) {
    if (!this.selected.length) return { ok: false, reason: "Pick at least one service first." };
    if (args.expectedVersion !== this.version) {
      return { ok: false, reason: "The selection changed since you last read it. Read the page state again." };
    }
    if (!args.customerName || !String(args.customerName).trim()) return { ok: false, reason: "A name is required.", field: "customerName" };
    const est = SiteData.estimate(this.selected, this.size);
    const slot = SiteData.checkSlot(args.date, args.time, est.minutes, this.today());
    if (!slot.ok) return slot;
    return { ok: true, estimate: est };
  }

  /** Irreversible: records a booking REQUEST. Wire your own sending (email, form service) here. */
  requestBooking(args) {
    const check = this.checkBooking(args);
    if (!check.ok) return check;
    this.counter += 1;
    this.request = {
      code: `${this.prefix}-${String(this.counter).padStart(4, "0")}`, name: String(args.customerName).trim(),
      date: args.date, time: args.time, size: this.size, services: [...this.selected], total: check.estimate.total,
      status: "requested (the business confirms later; nothing is charged)",
    };
    this.version += 1; this.onChange(this);
    return { ok: true, receipt: this.request };
  }
}
