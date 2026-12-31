// Business data for Prairie Glass & Ceramic (fictional partner demo built from kit/front-desk-kit/).
// Owned by JustGreen Technology. No DOM, so the page, actions and bridge share it.
export class SiteData {
  static NAME = "Prairie Glass & Ceramic";
  static SIZES = {
    small: "Small (coupe, hatchback)",
    medium: "Medium (sedan, small SUV)",
    large: "Large (truck, full SUV, van)",
  };
  static CATALOG = [
    { id: "chip_repair", name: "Windshield rock-chip repair", minutes: 35, prices: { small: 65, medium: 65, large: 65 }, includes: "Resin fill, UV cure, optical polish for one star or bullseye chip" },
    { id: "glass_coating", name: "Hydrophobic glass coating", minutes: 45, prices: { small: 75, medium: 85, large: 95 }, includes: "Deep glass decon and rain-repellent coating on all exterior windows" },
    { id: "ceramic_tint", name: "Ceramic window tint (front two)", minutes: 75, prices: { small: 160, medium: 180, large: 200 }, includes: "Heat-rejecting ceramic film matched to legal front-side shade" },
    { id: "ceramic_seal", name: "1-year ceramic paint coat", minutes: 120, prices: { small: 290, medium: 340, large: 410 }, includes: "Prep wash, iron decon, panel wipe, 1-year SiO2 ceramic coat" },
  ];
  static HOURS = { open: 8, close: 17, days: [1, 2, 3, 4, 5, 6], label: "Monday to Saturday, 8:00 am to 5:00 pm. Closed Sunday." };
  static AREA = "Northgate metro area (fictional demo town), in-bay or covered driveway.";
  static BUNDLE_DISCOUNT = { minServices: 2, percent: 10 };
  static PARTNER = { name: "Northgate Mobile Detailing", services: "express wash, interior clean, wax, pet hair removal and headlight restoration", url: "https://northgate-detailing-demo.onrender.com/" };
  static NOT_SUPPORTED = ["payment or deposits", "insurance billing", "coupons", "windshield replacement glass ordering", "fleet quotes"];

  static ids() { return SiteData.CATALOG.map((s) => s.id); }
  static find(id) { return SiteData.CATALOG.find((s) => s.id === id); }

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
    const discount = lines.length >= SiteData.BUNDLE_DISCOUNT.minServices
      ? Math.round(subtotal * SiteData.BUNDLE_DISCOUNT.percent) / 100 : 0;
    return {
      ok: true, size, lines, subtotal, discount, total: subtotal - discount,
      minutes: lines.reduce((a, l) => a + l.minutes, 0),
    };
  }

  static checkSlot(dateStr, timeStr, minutes, today) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || "")) return { ok: false, reason: "Date must look like 2027-02-03.", field: "date" };
    if (!/^\d{2}:\d{2}$/.test(timeStr || "")) return { ok: false, reason: "Time must look like 14:30.", field: "time" };
    const [yy, mo, dd] = dateStr.split("-").map(Number);
    const d = new Date(yy, mo - 1, dd);
    if (d.getFullYear() !== yy || d.getMonth() !== mo - 1 || d.getDate() !== dd) return { ok: false, reason: "That date does not exist.", field: "date" };
    const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (d < new Date(t0.getTime() + 86400000)) return { ok: false, reason: "Requests need at least one day's notice.", field: "date" };
    if (!SiteData.HOURS.days.includes(d.getDay())) return { ok: false, reason: "Closed on Sundays.", field: "date" };
    const [h, m] = timeStr.split(":").map(Number);
    const start = h + m / 60, end = start + minutes / 60;
    if (start < SiteData.HOURS.open || end > SiteData.HOURS.close) {
      return { ok: false, reason: `The job must start and finish between ${SiteData.HOURS.open}:00 and ${SiteData.HOURS.close}:00 (this one needs ${minutes} minutes).`, field: "time" };
    }
    return { ok: true };
  }
}
