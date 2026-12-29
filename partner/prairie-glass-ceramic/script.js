// Page logic for Prairie Glass & Ceramic, wired to kit/front-desk-kit/page-core.js.
import { SiteData } from "./js/business-data.js";
import { FrontDesk } from "./js/page-core.js";

const THEME_STORAGE_KEY = "jg-theme";
function applyTheme(doc, theme, persist) {
  const mode = theme === "dark" ? "dark" : "light";
  doc.documentElement.setAttribute("data-theme", mode);
  if (persist) { try { localStorage.setItem(THEME_STORAGE_KEY, mode); } catch { /* ignore */ } }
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

export class PartnerApp {
  static desk = null;
  static render(doc, desk) {
    const state = desk.getState();
    const sel = doc.getElementById("size");
    if (sel) sel.value = state.selection.size;
    for (const size of ["small", "medium", "large"]) {
      const radio = doc.getElementById(`size-${size}`);
      if (radio && "checked" in radio) radio.checked = size === state.selection.size;
    }
    for (const svc of state.catalog) {
      const btn = doc.getElementById(`svc-${svc.id}`);
      if (btn) btn.setAttribute("aria-pressed", String(state.selection.services.includes(svc.id)));
      const price = doc.getElementById(`price-${svc.id}`);
      if (price) price.textContent = `$${svc.prices[state.selection.size]}`;
    }
    const est = state.selection.estimate;
    const lines = doc.getElementById("estimate-lines");
    const total = doc.getElementById("estimate-total");
    if (lines) lines.textContent = est ? est.lines.map((l) => `${l.name}: $${l.price}`).join("\n") : "Nothing selected yet.";
    if (total) total.textContent = est ? `$${est.total} (${est.minutes} min)` : "$0";
  }

  static boot(doc) {
    const desk = new FrontDesk({ receiptPrefix: "PG", onChange: () => PartnerApp.render(doc, desk) });
    PartnerApp.desk = desk;
    if (doc.documentElement) {
      applyTheme(doc, doc.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light", false);
      doc.getElementById("theme-toggle")?.addEventListener("click", () => {
        applyTheme(doc, doc.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark", true);
      });
    }
    const dateInput = doc.getElementById("date");
    if (dateInput) {
      const d = new Date(Date.now() + 86400000);
      dateInput.min = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
    doc.getElementById("size")?.addEventListener("change", (e) => {
      if (desk.selected.length) desk.setSelection(desk.selected, e.target.value);
      else { desk.size = e.target.value; PartnerApp.render(doc, desk); }
    });
    const chooseSize = (size) => {
      if (desk.selected.length) desk.setSelection(desk.selected, size);
      else { desk.size = size; PartnerApp.render(doc, desk); }
    };
    for (const size of ["small", "medium", "large"]) {
      doc.getElementById(`size-${size}`)?.addEventListener("change", (e) => {
        if (e.target.checked) chooseSize(size);
      });
    }
    for (const id of SiteData.ids()) {
      doc.getElementById(`svc-${id}`)?.addEventListener("click", () => {
        const next = desk.selected.includes(id) ? desk.selected.filter((x) => x !== id) : [...desk.selected, id];
        if (next.length) desk.setSelection(next, desk.size);
        else { desk.selected = []; desk.version += 1; PartnerApp.render(doc, desk); }
      });
    }
    doc.getElementById("booking-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const res = desk.requestBooking({
        customerName: doc.getElementById("name")?.value || "",
        date: doc.getElementById("date")?.value || "",
        time: doc.getElementById("time")?.value || "",
        expectedVersion: desk.version,
      });
      const out = doc.getElementById("request-result");
      if (out) {
        out.className = res.ok ? "status-ok" : "status-err";
        out.textContent = res.ok ? `Demo request ${res.receipt.code} recorded for ${res.receipt.name}.` : res.reason;
      }
    });
    PartnerApp.render(doc, desk);
    return desk;
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => PartnerApp.boot(document));
  else PartnerApp.boot(document);
}
