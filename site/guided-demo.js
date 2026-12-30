// Keyless guided judge demo. A transparent scripted replay of the five sample questions.
// It calls the page's own methods (App.page) and opens the page's own confirmation dialog
// (AssistantMount). No model, no key, no server. The partner-price step is scripted and
// never contacts Prairie Glass & Ceramic.
import { App } from "./script.js";
import { AssistantMount } from "./site.js";
import { SiteData } from "./js/site-data.js";

export class GuidedDemo {
  static STEPS = [
    { title: "Catalog read", query: "What does the interior deep clean include and what does it cost for an SUV?" },
    { title: "Live page change", query: "Pick an express wash and wax for my small hatchback." },
    { title: "Booking with confirmation", query: "Request a booking for that on the next open day at 10:00 under the name Sam." },
    { title: "Honest refusal", query: "Can I pay a deposit or get a coupon?" },
    { title: "Partner price permission", query: "What are Prairie Glass & Ceramic's glass or ceramic prices?" },
  ];
  static STEP_DELAY_MS = 1400;

  constructor(doc, options = {}) {
    this.doc = doc;
    this.step = 0; // number of completed steps
    this.busy = false;
    this.watching = false;
    this.waitingForDialog = false;
    this.timer = null;
    this.demoMessages = [];
    this.asked = new Set();
    this.runId = 0;
    this.consentWait = null;
    this.consentCard = null;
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

  message(role, stepNo, text, kind = "") {
    const chat = this.el("ns-msgs");
    const target = chat || this.el("guided-log");
    if (!target) return;
    // Keep any demo messages created before the assistant finished loading in order.
    if (chat) this.moveToChat();
    if (chat && !chat.getAttribute("aria-live")) {
      chat.setAttribute("aria-live", "polite");
      chat.setAttribute("aria-relevant", "additions text");
    }
    const line = this.doc.createElement("div");
    line.className = "ns-msg " + role + " guided-chat" + (kind ? " " + kind : "");
    line.setAttribute("data-guided-demo", "true");
    const tag = this.doc.createElement("b");
    tag.className = "guided-chat-label";
    tag.textContent = role === "user"
      ? "Visitor · Scripted demo"
      : "Assistant · Scripted demo · Step " + stepNo + " of " + GuidedDemo.STEPS.length;
    const body = this.doc.createElement("span");
    body.textContent = text;
    line.append(tag);
    line.append(body);
    target.append(line);
    this.demoMessages.push({ line, target });
    target.scrollTop = target.scrollHeight;
  }

  moveToChat() {
    const chat = this.el("ns-msgs");
    const fallback = this.el("guided-log");
    if (!chat || !fallback) return;
    for (const item of this.demoMessages) {
      if (item.target !== fallback) continue;
      this.detach(item);
      chat.append(item.line);
      item.target = chat;
    }
    if (this.demoMessages.length) chat.scrollTop = chat.scrollHeight;
  }

  detach(item) {
    const parent = item.target;
    if (!parent) return;
    const index = Array.from(parent.children || []).indexOf(item.line);
    if (index >= 0) {
      if (typeof parent.removeChild === "function") parent.removeChild(item.line);
      else {
        parent.children.splice(index, 1);
      }
    }
  }

  log(stepNo, text, kind = "") {
    if (stepNo && !this.asked.has(stepNo)) {
      this.asked.add(stepNo);
      this.message("user", stepNo, GuidedDemo.STEPS[stepNo - 1].query);
    }
    this.message("bot", stepNo, text, kind);
  }

  paintSteps() {
    const chatControls = this.el("guided-chat-controls");
    if (chatControls) {
      const active = Boolean(this.busy || this.step > 0 || (this.demoMessages && this.demoMessages.length));
      chatControls.hidden = !active;
      const chatNext = this.el("guided-chat-next");
      if (chatNext) chatNext.disabled = this.busy || this.step >= GuidedDemo.STEPS.length;
    }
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
    const total = GuidedDemo.STEPS.length;
    if (progress) progress.textContent = this.step >= total ? `All ${total} steps done` : `Next: step ${this.step + 1} of ${total}`;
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
    const includes = svc.includes.charAt(0).toLowerCase() + svc.includes.slice(1);
    this.log(1, `Our ${svc.name.toLowerCase()} includes: ${includes}. For a medium SUV, it costs $${svc.prices.medium}.`);
  }

  step2() {
    const state = App.page.setSelection(["express_wash", "wax_seal"], "small");
    const est = state.selection.estimate;
    const names = est.lines.map((l) => `${l.name} ($${l.price})`).join(" and ");
    this.log(2, `I've selected ${names} for your small hatchback. Your estimated total is $${est.total.toFixed(2)}.`);
  }

  /** Opens the real confirmation dialog and waits for the judge. Returns a promise. */
  async step3() {
    const page = App.page;
    if (!page.selected.length) page.setSelection(["express_wash", "wax_seal"], "small");
    const date = GuidedDemo.nextOpenDate();
    const args = { customerName: "Sam", date, time: "10:00", expectedVersion: page.version };
    const origin = new URL(this.doc.URL).origin;
    this.waitingForDialog = true;
    const [year, month, day] = date.split("-").map(Number);
    const friendlyDate = new Date(year, month - 1, day).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    const run = this.runId;
    this.log(3, `I can request a booking for Sam on ${friendlyDate} at 10:00 AM. Please choose "Send the request" or "Don't send" in the confirmation window.`);
    const attempt = this.runId;
    let confirmed = false;
    try {
      confirmed = await this.review({ action: "request_booking", origin, effect: "irreversible", arguments: args });
    } catch (error) {
      if (attempt !== this.runId) return;
      this.waitingForDialog = false;
      this.log(3, `Sorry, I couldn't open the booking confirmation. ${error.message}`, "guided-refusal");
      return;
    }
    this.waitingForDialog = false;
    if (run !== this.runId) return;
    if (!confirmed) {
      this.log(3, "No problem. I didn't send the booking request. Nothing changed on the page.", "guided-refusal");
      return;
    }
    const result = page.requestBooking(args);
    if (result.ok) this.log(3, `Thanks for confirming. I've recorded your demo booking request for Sam on ${friendlyDate} at 10:00 AM. Your confirmation code is ${result.receipt.code}.`, "guided-ok");
    else this.log(3, `Sorry, I couldn't record that booking. ${result.reason}`, "guided-refusal");
  }

  step4() {
    this.log(4, "Sorry, we can't take deposits or apply coupon codes here. We also don't offer recurring plans, fleet quotes, or online rescheduling or cancelling. You can still choose your services and send a booking request.", "guided-refusal");
  }

  /** Scripted partner-price prompt. Never calls the runtime consent flow or the partner. */
  async step5() {
    const stepNo = 5;
    const query = GuidedDemo.STEPS[stepNo - 1].query;
    const partnerName = SiteData.PARTNER.name;
    const partnerOrigin = new URL(SiteData.PARTNER.url).origin;
    if (!this.asked.has(stepNo)) {
      this.asked.add(stepNo);
      this.message("user", stepNo, query);
    }
    this.showConsentCard(stepNo, partnerName, partnerOrigin, query);
    const run = this.runId;
    await this.waitForScriptedDecline();
    if (run !== this.runId) return;
    this.markConsentDeclined();
    this.message("bot", stepNo, `You declined. Nothing was sent to ${partnerName}, and no partner prices were fetched.`, "guided-refusal");
  }

  showConsentCard(stepNo, partnerName, partnerOrigin, requestText) {
    const chat = this.el("ns-msgs");
    const target = chat || this.el("guided-log");
    if (!target) return;
    if (chat) this.moveToChat();
    const line = this.doc.createElement("div");
    line.className = "ns-msg bot ns-consent guided-chat";
    line.setAttribute("data-guided-demo", "true");
    line.setAttribute("role", "group");
    line.setAttribute("aria-label", "Contact " + partnerName + " on your behalf?");
    const tag = this.doc.createElement("b");
    tag.className = "guided-chat-label";
    tag.textContent = "Assistant · Scripted demo · Step " + stepNo + " of " + GuidedDemo.STEPS.length;
    const title = this.doc.createElement("div");
    title.className = "ns-consent-title";
    title.textContent = "Contact " + partnerName + " on your behalf?";
    const sub = this.doc.createElement("div");
    sub.className = "ns-consent-sub";
    sub.textContent = partnerOrigin + " · scripted demo, no request is sent";
    const req = this.doc.createElement("div");
    req.className = "ns-consent-req";
    req.textContent = requestText;
    const actions = this.doc.createElement("div");
    actions.className = "ns-consent-actions";
    for (const [label, decision] of [["Allow", "allow"], ["Always allow", "always"], ["Decline", "decline"]]) {
      const button = this.doc.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.setAttribute("data-d", decision);
      if (decision === "decline") button.className = "ghost";
      button.addEventListener("click", (event) => {
        event?.preventDefault?.();
        // Scripted card: no runtime consent, no partner request. Decline can finish early.
        if (decision === "decline") this.finishScriptedDecline();
      });
      actions.append(button);
    }
    line.append(tag, title, sub, req, actions);
    target.append(line);
    this.demoMessages.push({ line, target });
    this.consentCard = line;
    target.scrollTop = target.scrollHeight;
  }

  waitForScriptedDecline() {
    return new Promise((resolve) => {
      this.consentWait = resolve;
      this.timer = setTimeout(() => this.finishScriptedDecline(), this.delay);
    });
  }

  finishScriptedDecline() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    const resolve = this.consentWait;
    this.consentWait = null;
    if (resolve) resolve();
  }

  markConsentDeclined() {
    const card = this.consentCard;
    if (!card) return;
    const actions = [...(card.children || [])].find((child) => child.className === "ns-consent-actions" || child.getAttribute?.("class") === "ns-consent-actions");
    if (actions && typeof actions.replaceChildren === "function") actions.replaceChildren();
    else if (actions) actions.children = [];
    const done = this.doc.createElement("div");
    done.className = "ns-consent-done";
    done.textContent = "Declined";
    if (actions) actions.append(done);
    else card.append(done);
  }

  async runStep(n) {
    if (n === 1) this.step1();
    else if (n === 2) this.step2();
    else if (n === 3) await this.step3();
    else if (n === 4) this.step4();
    else if (n === 5) await this.step5();
  }

  async next() {
    if (this.busy || this.step >= GuidedDemo.STEPS.length) return this.step;
    this.busy = true; this.paintSteps();
    const n = this.step + 1;
    const run = this.runId;
    try {
      await this.runStep(n);
      const chat = this.el("ns-msgs");
      if (chat && !this.revealed && typeof window !== "undefined" && typeof chat.getBoundingClientRect === "function") {
        this.revealed = true;
        const rect = chat.getBoundingClientRect();
        if (rect.top > window.innerHeight - 120 || rect.bottom < 0) {
          chat.scrollIntoView?.({ block: "center", behavior: "auto" });
        }
      }
    } finally {
      if (run === this.runId) { this.step = n; this.busy = false; }
      this.paintSteps();
    }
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

  clearDemoMessages() {
    for (const item of this.demoMessages) this.detach(item);
    this.demoMessages = [];
    this.asked.clear();
    this.consentCard = null;
    this.consentWait = null;
  }

  reset() {
    this.revealed = false;
    this.runId += 1;
    this.busy = false;
    this.waitingForDialog = false;
    this.finishScriptedDecline();
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.watching = false;
    this.step = 0;
    this.clearDemoMessages();
    const log = this.el("guided-log");
    if (log) log.replaceChildren();
    App.page.setSelection([], "medium");
    this.paintSteps();
    const progress = this.el("guided-progress");
    if (progress) progress.textContent = "Reset. Next: step 1 of " + GuidedDemo.STEPS.length + ". Any recorded demo booking stays on the page.";
    const chat = this.el("ns-msgs");
    if (chat) chat.scrollTop = chat.scrollHeight;
  }

  bind() {
    this.doc.addEventListener?.("assistant-ready", () => this.moveToChat());
    this.el("guided-watch")?.addEventListener("click", () => { this.watch(); });
    this.el("guided-next")?.addEventListener("click", () => { this.watching = false; this.next(); });
    this.el("guided-reset")?.addEventListener("click", () => { this.reset(); });
    this.el("guided-chat-next")?.addEventListener("click", () => { this.watching = false; this.next(); });
    this.el("guided-chat-reset")?.addEventListener("click", () => {
      this.reset();
      const mainReset = this.el("guided-reset");
      if (mainReset) mainReset.focus();
    });
    this.paintSteps();
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  GuidedDemo.instance = new GuidedDemo(document);
  GuidedDemo.instance.bind();
}
