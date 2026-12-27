// Keyless guided judge demo. A transparent scripted replay of the four sample questions.
// It calls the page's own methods (App.page) and opens the page's own confirmation dialog
// (AssistantMount). No model, no key, no server.
import { App } from "./script.js";
import { AssistantMount } from "./site.js";
import { SiteData } from "./js/site-data.js";

export class GuidedDemo {
  static STEPS = [
    { title: "Catalog read", query: "What does the interior deep clean include and what does it cost for an SUV?" },
    { title: "Live page change", query: "Pick an express wash and wax for my small hatchback." },
    { title: "Booking with confirmation", query: "Request a booking for that on the next open day at 10:00 under the name Sam." },
    { title: "Honest refusal", query: "Can I pay a deposit or get a coupon?" },
  ];
  static STEP_DELAY_MS = 1400;

  constructor(doc, options = {}) {
    this.doc = doc;
    this.step = 0; // number of completed steps
    this.busy = false;
    this.watching = false;
    this.waitingForDialog = false;
    this.timer = null;
    // The same confirmation dialog helper the assistant uses (AssistantMount.review calls it
    // for request_booking), without moving focus into the chat afterwards.
    this.review = options.review || ((item) => GuidedDemo.openRealDialog(item));
    this.delay = options.delay ?? GuidedDemo.STEP_DELAY_MS;
  }

  /** Show the page's real confirmation dialog for one booking call. Resolves true only on "Send the request". */
  static async openRealDialog(item) {
    const content = AssistantMount.dialogContent(item);
    if (content.refusal) throw new Error(content.refusal);
    return new Promise(AssistantMount.openDialog.bind(null, content));
  }

  el(id) { return this.doc.getElementById(id); }

  log(stepNo, text, kind = "") {
    const log = this.el("guided-log");
    if (!log) return;
    const line = this.doc.createElement("p");
    line.className = "guided-line" + (kind ? " " + kind : "");
    const tag = this.doc.createElement("b");
    tag.textContent = stepNo ? `Step ${stepNo} of 4: ` : "";
    line.append(tag);
    const body = this.doc.createElement("span");
    body.textContent = text;
    line.append(body);
    log.append(line);
  }

  paintSteps() {
    for (let i = 1; i <= GuidedDemo.STEPS.length; i += 1) {
      const item = this.el(`guided-step-${i}`);
      if (!item) continue;
      const state = i <= this.step ? "done" : i === this.step + 1 ? "current" : "todo";
      item.setAttribute("data-state", state);
      if (state === "current") item.setAttribute("aria-current", "step"); else item.removeAttribute("aria-current");
    }
    const locked = this.busy || this.step >= GuidedDemo.STEPS.length;
    const next = this.el("guided-next");
    if (next) next.disabled = locked;
    const watch = this.el("guided-watch");
    if (watch) watch.disabled = locked || this.watching;
    const progress = this.el("guided-progress");
    if (progress) progress.textContent = this.step >= 4 ? "All 4 steps done" : `Next: step ${this.step + 1} of 4`;
  }

  /** Next open weekday at least one day ahead, as local YYYY-MM-DD. */
  static nextOpenDate(today = App.TODAY()) {
    for (let add = 1; add <= 8; add += 1) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + add);
      if (SiteData.HOURS.days.includes(d.getDay())) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      }
    }
    return null;
  }

  step1() {
    const state = App.page.getState();
    const svc = state.catalog.find((s) => s.id === "interior_clean");
    this.log(1, `"${GuidedDemo.STEPS[0].query}" Read the page with getState(). ${svc.name}: ${svc.includes}. ${state.vehicleSizes.medium}: $${svc.prices.medium}.`);
  }

  step2() {
    const state = App.page.setSelection(["express_wash", "wax_seal"], "small");
    const est = state.selection.estimate;
    const names = est.lines.map((l) => `${l.name} $${l.price}`).join(", ");
    this.log(2, `"${GuidedDemo.STEPS[1].query}" Called setSelection(["express_wash", "wax_seal"], "small"). The page now shows ${names} for a ${state.vehicleSizes.small.toLowerCase()}. Estimate $${est.total.toFixed(2)}.`);
  }

  /** Opens the real confirmation dialog and waits for the judge. Returns a promise. */
  async step3() {
    const page = App.page;
    if (!page.selected.length) page.setSelection(["express_wash", "wax_seal"], "small");
    const date = GuidedDemo.nextOpenDate();
    const args = { customerName: "Sam", date, time: "10:00", expectedVersion: page.version };
    const origin = new URL(this.doc.URL).origin;
    this.waitingForDialog = true;
    this.log(3, `"${GuidedDemo.STEPS[2].query}" Opening the real confirmation dialog for ${date} at 10:00 under the name Sam. Choose "Send the request" or "Don't send".`);
    let confirmed = false;
    try {
      confirmed = await this.review({ action: "request_booking", origin, effect: "irreversible", arguments: args });
    } catch (error) {
      this.waitingForDialog = false;
      this.log(3, `The site did not open the dialog: ${error.message}`, "guided-refusal");
      return;
    }
    this.waitingForDialog = false;
    if (!confirmed) {
      this.log(3, "You chose not to send. Nothing changed on the page.", "guided-refusal");
      return;
    }
    const result = page.requestBooking(args);
    if (result.ok) this.log(3, `You confirmed. The page recorded request ${result.receipt.code} for ${result.receipt.date} at ${result.receipt.time}: ${result.receipt.status}.`, "guided-ok");
    else this.log(3, `The site refused: ${result.reason}`, "guided-refusal");
  }

  step4() {
    const list = App.page.getState().notSupported;
    this.log(4, `"${GuidedDemo.STEPS[3].query}" Read notSupported from the page: ${list.join("; ")}. This site cannot take deposits or apply coupon codes. You can still pick services and send a booking request.`, "guided-refusal");
  }

  async runStep(n) {
    if (n === 1) this.step1();
    else if (n === 2) this.step2();
    else if (n === 3) await this.step3();
    else if (n === 4) this.step4();
  }

  async next() {
    if (this.busy || this.step >= GuidedDemo.STEPS.length) return this.step;
    this.busy = true; this.paintSteps();
    const n = this.step + 1;
    try { await this.runStep(n); } finally { this.step = n; this.busy = false; this.paintSteps(); }
    return this.step;
  }

  async watch() {
    if (this.watching || this.busy || this.step >= GuidedDemo.STEPS.length) return;
    this.watching = true; this.paintSteps();
    try {
      while (this.step < GuidedDemo.STEPS.length && this.watching) {
        await this.next();
        if (this.step < GuidedDemo.STEPS.length && this.watching && this.delay > 0) {
          await new Promise((resolve) => { this.timer = setTimeout(resolve, this.delay); });
        }
      }
    } finally { this.watching = false; this.timer = null; this.paintSteps(); }
  }

  reset() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.watching = false;
    this.step = 0;
    const log = this.el("guided-log");
    if (log) log.replaceChildren();
    App.page.setSelection([], "medium");
    this.paintSteps();
    this.log(0, "Reset. The guided demo is back at step 1 and the selection is cleared. Any recorded demo request stays on the page.");
  }

  bind() {
    this.el("guided-watch")?.addEventListener("click", () => { this.watch(); });
    this.el("guided-next")?.addEventListener("click", () => { this.watching = false; this.next(); });
    this.el("guided-reset")?.addEventListener("click", () => { this.reset(); });
    this.paintSteps();
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  GuidedDemo.instance = new GuidedDemo(document);
  GuidedDemo.instance.bind();
}
