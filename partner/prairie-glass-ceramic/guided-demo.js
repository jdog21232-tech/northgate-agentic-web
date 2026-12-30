// Keyless scripted demo for Prairie Glass & Ceramic. It reads this page's published
// prices, then shows a scripted partner-price permission prompt and declines.
// No model, no key, no server, and no request to Northgate Mobile Detailing.
import { SiteData } from "./js/business-data.js";

export class GuidedDemo {
  static STEPS = [
    { title: "Published prices", query: "What does windshield rock-chip repair cost?" },
    { title: "Partner price permission", query: "What are Northgate Mobile Detailing's detailing prices?" },
  ];
  static STEP_DELAY_MS = 1400;
  static PARTNER_NAME = "Northgate Mobile Detailing";
  static PARTNER_ORIGIN = "https://northgate-detailing-demo.onrender.com";

  constructor(doc, options = {}) {
    this.doc = doc;
    this.step = 0;
    this.busy = false;
    this.watching = false;
    this.timer = null;
    this.demoMessages = [];
    this.asked = new Set();
    this.runId = 0;
    this.consentWait = null;
    this.consentCard = null;
    this.delay = options.delay ?? GuidedDemo.STEP_DELAY_MS;
  }

  el(id) { return this.doc.getElementById(id); }

  message(role, stepNo, text, kind = "") {
    const chat = this.el("ns-msgs");
    const target = chat || this.el("guided-log");
    if (!target) return;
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
    if (typeof parent.removeChild === "function" && item.line.parentNode === parent) {
      parent.removeChild(item.line);
      return;
    }
    const index = Array.from(parent.children || []).indexOf(item.line);
    if (index >= 0) parent.children.splice(index, 1);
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

  step1() {
    const svc = SiteData.find("chip_repair");
    this.log(1, `Our ${svc.name.toLowerCase()} is $${svc.prices.medium} for any vehicle size. ${svc.includes}.`);
  }

  async step2() {
    const stepNo = 2;
    const query = GuidedDemo.STEPS[stepNo - 1].query;
    if (!this.asked.has(stepNo)) {
      this.asked.add(stepNo);
      this.message("user", stepNo, query);
    }
    this.showConsentCard(stepNo, GuidedDemo.PARTNER_NAME, GuidedDemo.PARTNER_ORIGIN, query);
    const run = this.runId;
    await this.waitForScriptedDecline();
    if (run !== this.runId) return;
    this.markConsentDeclined();
    this.message("bot", stepNo, `You declined. Nothing was sent to ${GuidedDemo.PARTNER_NAME}, and no partner prices were fetched.`, "guided-refusal");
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
    const actions = card.querySelector?.(".ns-consent-actions")
      || [...(card.children || [])].find((child) => child.className === "ns-consent-actions");
    if (actions && typeof actions.replaceChildren === "function") actions.replaceChildren();
    const done = this.doc.createElement("div");
    done.className = "ns-consent-done";
    done.textContent = "Declined";
    if (actions) actions.append(done);
    else card.append(done);
  }

  async runStep(n) {
    if (n === 1) this.step1();
    else if (n === 2) await this.step2();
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
    this.finishScriptedDecline();
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.watching = false;
    this.step = 0;
    this.clearDemoMessages();
    const log = this.el("guided-log");
    if (log) log.replaceChildren();
    this.paintSteps();
    const progress = this.el("guided-progress");
    if (progress) progress.textContent = "Reset. Next: step 1 of " + GuidedDemo.STEPS.length + ".";
    const chat = this.el("ns-msgs");
    if (chat) chat.scrollTop = chat.scrollHeight;
  }

  watchForChat() {
    const move = () => { if (this.el("ns-msgs")) this.moveToChat(); };
    move();
    if (typeof MutationObserver !== "function") return;
    const root = this.doc.body || this.doc.documentElement;
    if (!root) return;
    this.chatObserver = new MutationObserver(move);
    this.chatObserver.observe(root, { childList: true, subtree: true });
  }

  bind() {
    this.watchForChat();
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
