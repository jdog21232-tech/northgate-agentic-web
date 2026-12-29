// Pure business data and rules for Northgate Mobile Detailing (a fictional demo business
// owned by JustGreen Technology). No DOM, so the page, the actions and the bridge share it.
export class SiteData {
  static NAME = "Northgate Mobile Detailing";
  static SIZES = { small: "Small (coupe, hatchback)", medium: "Medium (sedan, small SUV)", large: "Large (truck, full SUV, van)" };
  static CATALOG = [
    { id: "express_wash", name: "Express hand wash", minutes: 45, prices: { small: 45, medium: 55, large: 70 }, includes: "Hand wash, wheels, windows, tire shine" },
    { id: "interior_clean", name: "Interior deep clean", minutes: 90, prices: { small: 95, medium: 115, large: 145 }, includes: "Vacuum, steam clean seats and mats, dash and door panels, glass" },
    { id: "wax_seal", name: "Wax and paint seal", minutes: 60, prices: { small: 70, medium: 85, large: 110 }, includes: "Clay bar, hand wax, 3-month paint sealant" },
    { id: "pet_hair", name: "Pet hair removal", minutes: 40, prices: { small: 40, medium: 50, large: 65 }, includes: "Rubber-tool and vacuum pet hair removal" },
    { id: "headlight_restore", name: "Headlight restoration", minutes: 50, prices: { small: 60, medium: 60, large: 60 }, includes: "Both headlights sanded, polished and sealed" },
  ];
  static HOURS = { open: 8, close: 17, days: [1, 2, 3, 4, 5, 6], label: "Monday to Saturday, 8:00 am to 5:00 pm. Closed Sunday." };
  static AREA = "Within 15 miles of downtown Northgate (fictional demo town).";
  static BUNDLE_DISCOUNT = { minServices: 3, percent: 10 };
  static PARTNER = { name: "Prairie Glass & Ceramic", services: "windshield repair, glass coating and ceramic tint", url: "https://prairie-glass-ceramic.onrender.com/" };
  static NOT_SUPPORTED = ["payment or deposits", "coupons", "recurring plans", "rescheduling or cancelling a request", "fleet quotes"];

  static ids() { return SiteData.CATALOG.map((s) => s.id); }
  static find(id) { return SiteData.CATALOG.find((s) => s.id === id); }

  /** Price a selection. Returns {ok:false, reason} for bad input, else lines and totals. */
  static estimate(serviceIds, size) {
    if (!SiteData.SIZES[size]) return { ok: false, reason: `Unknown vehicle size "${size}". Use small, medium or large.` };
    const unique = [...new Set(serviceIds)];
    const lines = [];
    for (const id of unique) {
      const s = SiteData.find(id);
      if (!s) return { ok: false, reason: `Unknown service "${id}".` };
      lines.push({ id, name: s.name, price: s.prices[size], minutes: s.minutes });
    }
    const subtotal = lines.reduce((a, l) => a + l.price, 0);
    const discount = lines.length >= SiteData.BUNDLE_DISCOUNT.minServices ? Math.round(subtotal * SiteData.BUNDLE_DISCOUNT.percent) / 100 : 0;
    return { ok: true, size, lines, subtotal, discount, total: subtotal - discount, minutes: lines.reduce((a, l) => a + l.minutes, 0) };
  }

  /** Check a requested slot against opening hours and lead time. today is a Date. */
  static checkSlot(dateStr, timeStr, minutes, today) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || "")) return { ok: false, reason: "Date must look like 2027-02-03.", field: "date" };
    if (!/^\d{2}:\d{2}$/.test(timeStr || "")) return { ok: false, reason: "Time must look like 14:30.", field: "time" };
    const [yy, mo, dd] = dateStr.split("-").map(Number);
    const d = new Date(yy, mo - 1, dd);
    if (d.getFullYear() !== yy || d.getMonth() !== mo - 1 || d.getDate() !== dd) return { ok: false, reason: "That date does not exist.", field: "date" };
    const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (d < new Date(t0.getTime() + 86400000)) return { ok: false, reason: "Requests need at least one day's notice.", field: "date" };
    if (!SiteData.HOURS.days.includes(d.getDay())) return { ok: false, reason: "We are closed on Sundays.", field: "date" };
    const [h, m] = timeStr.split(":").map(Number);
    const start = h + m / 60, end = start + minutes / 60;
    if (start < SiteData.HOURS.open || end > SiteData.HOURS.close) return { ok: false, reason: `The job must start and finish between ${SiteData.HOURS.open}:00 and ${SiteData.HOURS.close}:00 (this one needs ${minutes} minutes).`, field: "time" };
    return { ok: true };
  }
}
