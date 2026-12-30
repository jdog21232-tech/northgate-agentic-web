// Guided demo, date min, result badges, clear selection and bundle hint. Offline.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), "utf8");
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

globalThis.document = StubDocument.fromHtml(await read("index.html"), "http://localhost:8080/");
globalThis.document.knownIds.add("ns-msgs");
globalThis.Option = StubOption;
const { App } = await import("../script.js");
const { GuidedDemo } = await import("../guided-demo.js");
const { AssistantMount } = await import("../site.js");

// Friday 15 January 2027, so "tomorrow" and the next open day are fixed.
App.TODAY = () => new Date(2027, 0, 15);
const doc = globalThis.document;

function freshPage() {
  doc.getElementById("ns-msgs").replaceChildren();
  App.page = new App(doc);
  App.page.selected = []; App.page.size = "medium"; App.page.version = 0; App.page.request = null; App.page.counter = 0;
  App.page.render();
  return App.page;
}
function logText() {
  return doc.getElementById("ns-msgs").children.map((line) => line.children.map((c) => c.textContent).join("")).join("\n");
}
function answerOpenDialog(label) {
  const dialog = doc.body.children.at(-1);
  assert.equal(dialog?.open, true, "the real confirmation dialog did not open");
  const labels = dialog.querySelectorAll("button").map((b) => b.textContent);
  assert.ok(labels.includes("Send the request") && labels.includes("Don't send"), `dialog buttons: ${labels.join(", ")}`);
  for (const b of dialog.querySelectorAll("button")) if (b.textContent === label) { b.dispatch("click"); return; }
  throw new Error("no button " + label);
}

test("guided demo controls and the Scripted replay label are in index.html, above the assistant", async () => {
  const html = await read("index.html");
  assert.match(html, /Guided demo \(scripted, no key needed\)/);
  assert.match(html, /class="replay-pill">Scripted replay</);
  assert.match(html, /id="guided-watch"[^>]*>Watch a guided run - no key needed</);
  assert.match(html, /id="guided-next"[^>]*>Next step</);
  assert.match(html, /id="guided-reset"[^>]*>Reset</);
  assert.match(html, /id="guided-log"[^>]*aria-live="polite"/);
  assert.ok(html.indexOf('id="guided-demo"') < html.indexOf('id="agent-app"'), "guided demo sits above #agent-app");
  assert.match(html, /<script type="module" src="guided-demo.js"><\/script>/);
  assert.match(html, /five sample questions/);
  assert.match(html, /id="guided-progress"[^>]*>Next: step 1 of 5</);
  for (let i = 1; i <= 5; i += 1) assert.match(html, new RegExp(`id="guided-step-${i}"`));
  assert.match(html, /id="guided-step-5"[^>]*>5\. Partner price permission</);
});

test("step 1 reads the real page state and reports the Interior deep clean for a Medium SUV", async () => {
  freshPage();
  const demo = new GuidedDemo(doc, { delay: 0 });
  await demo.next();
  const text = logText();
  assert.match(text, /Step 1 of 5/);
  assert.match(text, /interior deep clean includes: vacuum, steam clean seats and mats/);
  assert.match(text, /\$115/);
  assert.equal(demo.step, 1);
  assert.equal(doc.getElementById("guided-step-1").getAttribute("data-state"), "done");
  assert.equal(doc.getElementById("guided-step-2").getAttribute("data-state"), "current");
});

test("step 2 changes the real selection through setSelection and syncs the size selector", async () => {
  const page = freshPage();
  const demo = new GuidedDemo(doc, { delay: 0 });
  await demo.next(); await demo.next();
  assert.deepEqual(page.selected, ["express_wash", "wax_seal"]);
  assert.equal(page.size, "small");
  assert.equal(doc.getElementById("size").value, "small");
  assert.equal(doc.getElementById("svc-express_wash").getAttribute("aria-pressed"), "true");
  assert.equal(doc.getElementById("svc-wax_seal").getAttribute("aria-pressed"), "true");
  assert.equal(page.getState().selection.estimate.total, 115);
  assert.match(logText(), /Step 2 of 5/);
});

test("step 3 opens the real confirmation dialog; confirming records NG-0001, declining changes nothing", async () => {
  const page = freshPage();
  const demo = new GuidedDemo(doc, { delay: 0 });
  await demo.next(); await demo.next();
  const pending = demo.next();
  await new Promise((r) => setTimeout(r, 0));
  answerOpenDialog("Send the request");
  await pending;
  assert.equal(page.request?.code, "NG-0001");
  assert.equal(page.request.name, "Sam");
  assert.equal(page.request.time, "10:00");
  assert.equal(page.request.date, "2027-01-16");
  assert.match(logText(), /recorded your demo booking request.*NG-0001/);
  assert.match(doc.getElementById("request-result").className, /status-ok/);

  const page2 = freshPage();
  page2.request = null;
  const demo2 = new GuidedDemo(doc, { delay: 0 });
  await demo2.next(); await demo2.next();
  const before = JSON.stringify(page2.getState().selection);
  const pending2 = demo2.next();
  await new Promise((r) => setTimeout(r, 0));
  answerOpenDialog("Don't send");
  await pending2;
  assert.equal(page2.request, null);
  assert.equal(JSON.stringify(page2.getState().selection), before);
  assert.match(logText(), /Nothing changed on the page/);
  assert.equal(typeof AssistantMount.openDialog, "function");
});

test("step 4 reads notSupported and refuses deposits and coupons; watch runs all five steps", async () => {
  freshPage();
  const demo = new GuidedDemo(doc, { delay: 0 });
  const watching = demo.watch();
  // Steps 1 and 2 run, then step 3 waits on the dialog.
  for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0));
  answerOpenDialog("Send the request");
  await watching;
  assert.equal(demo.step, 5);
  assert.equal(App.page.request?.code, "NG-0001", "confirming in the dialog records the request");
  const text = logText();
  assert.match(text, /Step 4 of 5/);
  assert.match(text, /can't take deposits/);
  assert.match(text, /coupon/);
  assert.match(text, /Step 5 of 5/);
  assert.equal(doc.getElementById("guided-next").disabled, true);
  assert.equal(doc.getElementById("guided-progress").textContent, "All 5 steps done");
});

test("Reset returns to step 1, clears the transcript and clears the selection", async () => {
  const page = freshPage();
  const demo = new GuidedDemo(doc, { delay: 0 });
  await demo.next(); await demo.next();
  assert.equal(page.selected.length, 2);
  demo.reset();
  assert.equal(demo.step, 0);
  assert.deepEqual(page.selected, []);
  assert.equal(page.size, "medium");
  assert.match(doc.getElementById("guided-progress").textContent, /Reset/);
  assert.equal(logText(), "");
  assert.equal(doc.getElementById("guided-step-1").getAttribute("data-state"), "current");
});

test("boot sets the #date min to tomorrow and wires Clear selection", async () => {
  globalThis.window = globalThis.window || {};
  App.boot();
  assert.equal(doc.getElementById("date").min, "2027-01-16");
  assert.equal(App.tomorrowISO(new Date(2027, 0, 31)), "2027-02-01");
  const page = App.page;
  page.setSelection(["express_wash"], "medium");
  assert.equal(doc.getElementById("clear-selection").disabled, false);
  doc.getElementById("clear-selection").dispatch("click");
  assert.deepEqual(page.selected, []);
  assert.equal(doc.getElementById("clear-selection").disabled, true);
});

test("bundle hint follows the real 3-service rule and Clear selection resets it", async () => {
  const page = freshPage();
  const hint = () => doc.getElementById("bundle-hint").textContent;
  assert.match(hint(), /Pick 3 or more services for 10% off/);
  page.setSelection(["express_wash"], "medium");
  assert.equal(hint(), "Add 2 more services for 10% off");
  page.setSelection(["express_wash", "wax_seal"], "medium");
  assert.equal(hint(), "Add 1 more service for 10% off");
  page.setSelection(["express_wash", "wax_seal", "pet_hair"], "medium");
  assert.equal(hint(), "10% multi-service bundle applied");
  assert.ok(page.getState().selection.estimate.discount > 0);
  page.setSelection([], "medium");
  assert.match(hint(), /Pick 3 or more services/);
  assert.equal(doc.getElementById("clear-selection").disabled, true);
});

test("booking form marks #request-result ok or err, and the badges meet WCAG AA in Light and Dark", async () => {
  globalThis.window = globalThis.window || {};
  App.boot();
  const page = App.page;
  const out = doc.getElementById("request-result");
  doc.getElementById("booking-form").dispatch("submit");
  assert.match(out.className, /status-err/);
  assert.ok(!/status-ok/.test(out.className));
  page.setSelection(["express_wash"], "medium");
  doc.getElementById("name").value = "Sam";
  doc.getElementById("date").value = "2027-01-16";
  doc.getElementById("time").value = "10:00";
  doc.getElementById("booking-form").dispatch("submit");
  assert.match(out.className, /status-ok/);
  assert.ok(!/status-err/.test(out.className));

  const css = await read("styles.css");
  const light = css.match(/:root\{([^}]*--ok-bg[^}]*)\}/)[1];
  const dark = css.match(/\[data-theme="dark"\]\{([^}]*--ok-bg[^}]*)\}/)[1];
  const tok = (b, n) => b.match(new RegExp(n + ":(#[0-9a-f]{6})", "i"))[1];
  for (const [mode, block] of [["light", light], ["dark", dark]]) {
    for (const k of ["ok", "err"]) {
      const r = ratio(tok(block, `--${k}-fg`), tok(block, `--${k}-bg`));
      assert.ok(r >= 4.5, `${mode} ${k} badge contrast ${r.toFixed(2)}`);
    }
  }
  assert.match(css, /#request-result\.status-ok/);
  assert.match(css, /#request-result\.status-err/);
});

test("guided demo and badge styles keep 44px targets and avoid off-brand colours", async () => {
  const css = await read("styles.css");
  assert.match(css, /\.guided-controls \.btn\{min-height:44px\}/);
  assert.match(css, /\.clear-selection\{min-height:44px/);
  assert.ok(!/#2563eb|magenta|fuchsia/i.test(css));
});

test("guided demo plays labeled visitor questions and assistant replies in the assistant chat", async () => {
  freshPage();
  const chat = doc.getElementById("ns-msgs");
  chat.replaceChildren();
  doc.getElementById("guided-log").replaceChildren();
  const real = doc.createElement("div");
  real.className = "ns-msg user";
  real.textContent = "My own earlier message";
  chat.append(real);
  const demo = new GuidedDemo(doc, { delay: 0, review: async () => false });
  await demo.next(); await demo.next(); await demo.next(); await demo.next(); await demo.next();
  assert.equal(doc.getElementById("guided-log").children.length, 0);
  assert.equal(chat.children[0], real);
  const messages = chat.children.slice(1);
  assert.deepEqual(messages.map((m) => m.className.split(" ")[1]), [
    "user", "bot", "user", "bot", "user", "bot", "bot", "user", "bot", "user", "bot", "bot",
  ]);
  const text = (m) => m.children.map((c) => c.textContent).join(" ");
  messages.forEach((m) => {
    assert.equal(m.getAttribute("data-guided-demo"), "true");
    assert.match(text(m), /Scripted demo/);
  });
  assert.deepEqual(messages.filter((m) => m.className.split(" ")[1] === "user").map((m) => m.children[1].textContent), GuidedDemo.STEPS.map((s) => s.query));
  assert.doesNotMatch(messages.map(text).join(" "), /notSupported|getState|setSelection|express_wash|wax_seal/);
  assert.equal(chat.getAttribute("aria-live"), "polite");
  demo.reset();
  assert.deepEqual(chat.children, [real]);
  chat.replaceChildren();
});

function chatPlainText() {
  const walk = (node) => {
    if (!node) return "";
    if (typeof node === "string") return node;
    const own = node.textContent && (!node.children || node.children.length === 0) ? node.textContent : "";
    return own + (node.children || []).map(walk).join("");
  };
  return doc.getElementById("ns-msgs").children.map(walk).join("\n");
}

function findConsentCard() {
  return doc.getElementById("ns-msgs").children.find((line) => String(line.className || "").includes("ns-consent"));
}

test("step 5 asks about Prairie glass or ceramic prices, shows a scripted consent card, then declines with no partner fetch", async () => {
  freshPage();
  const fetches = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    fetches.push(String(input));
    throw new Error("network disabled in guided demo test");
  };
  try {
    const demo = new GuidedDemo(doc, { delay: 40, review: async () => false });
    await demo.next(); await demo.next(); await demo.next(); await demo.next();
    const pending = demo.next();
    await new Promise((r) => setTimeout(r, 0));
    const card = findConsentCard();
    assert.ok(card, "scripted consent card is in the chat");
    assert.equal(card.getAttribute("data-guided-demo"), "true");
    assert.match(card.className, /ns-consent/);
    const promptText = chatPlainText();
    assert.match(promptText, /Prairie Glass & Ceramic/);
    assert.match(promptText, /glass or ceramic/i);
    assert.match(promptText, /Scripted demo/);
    assert.match(promptText, /Contact Prairie Glass & Ceramic/);
    const buttons = card.querySelectorAll("button").map((b) => b.textContent);
    assert.deepEqual(buttons, ["Allow", "Always allow", "Decline"]);
    for (const button of card.querySelectorAll("button")) button.dispatch("click");
    assert.equal(fetches.length, 0, "consent buttons must not fetch the partner");
    await pending;
    const text = chatPlainText();
    assert.match(text, /Step 5 of 5/);
    assert.match(text, /declin/i);
    assert.match(text, /nothing was sent/i);
    assert.match(text, /no partner prices were fetched/i);
    assert.doesNotMatch(text, /\$65|\$75|\$85|\$95|\$160|\$180|\$200|\$290|\$340|\$410/);
    assert.equal(fetches.length, 0);
    assert.equal(demo.step, 5);
    const src = await read("guided-demo.js");
    assert.doesNotMatch(src, /onConsent|fetch\(|prairie_glass/);
    assert.doesNotMatch(src, /\u2014/);
    demo.reset();
    assert.equal(findConsentCard(), undefined);
    assert.equal(chatPlainText(), "");
  } finally {
    globalThis.fetch = previousFetch;
  }
});
