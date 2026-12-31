// Scripted Prairie assistant demo: own prices, then a declined partner-price prompt. Offline.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { MiniDocument } from "./mini_dom.mjs";
import { attachChatPersistence } from "../chat-log.js";

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), "utf8");

function memoryStorage() {
  const items = new Map();
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  };
}

async function setup() {
  const html = await read("index.html");
  const doc = new MiniDocument(html, "http://localhost:8092/");
  globalThis.document = doc;
  globalThis.window = globalThis;
  globalThis.localStorage = memoryStorage();
  globalThis.sessionStorage = memoryStorage();
  const { PartnerApp } = await import("../script.js");
  if (!PartnerApp.desk) PartnerApp.boot(doc);
  const { GuidedDemo } = await import("../guided-demo.js");
  return { html, doc, GuidedDemo, PartnerApp };
}

function chatText(doc) {
  return doc.getElementById("ns-msgs")?.textContent || "";
}

test("Prairie page has a scripted demo with start and reset controls above the assistant chat", async () => {
  const html = await read("index.html");
  assert.match(html, /Guided demo \(scripted, no key needed\)/);
  assert.match(html, /class="replay-pill">Scripted replay</);
  assert.match(html, /id="guided-watch"/);
  assert.match(html, /id="guided-reset"[^>]*>Reset</);
  assert.match(html, /id="guided-progress"/);
  assert.match(html, /<script type="module" src="guided-demo.js"><\/script>/);
  assert.ok(html.indexOf('id="guided-demo"') < html.indexOf('id="agent-app"'), "guided demo sits above #agent-app");
  assert.match(html, /id="guided-step-1"/);
  assert.match(html, /id="guided-step-2"/);
  assert.ok(!html.includes("\u2014"), "no em dash in page copy");
});

test("Prairie demo step 1 reads this site's published chip-repair price", async () => {
  const { doc, GuidedDemo } = await setup();
  const chat = doc.getElementById("ns-msgs") || (() => {
    const el = doc.createElement("div");
    el.setAttribute("id", "ns-msgs");
    doc.body.appendChild(el);
    return el;
  })();
  chat.replaceChildren();
  const demo = new GuidedDemo(doc, { delay: 0 });
  await demo.next();
  const text = chatText(doc);
  assert.match(text, /Scripted demo/);
  assert.match(text, /windshield rock-chip repair/i);
  assert.match(text, /\$65/);
  assert.equal(demo.step, 1);
});

test("Prairie demo step 2 asks about Northgate detailing prices, shows a scripted consent card, then declines with no partner fetch", async () => {
  const { doc, GuidedDemo } = await setup();
  let chat = doc.getElementById("ns-msgs");
  if (!chat) {
    chat = doc.createElement("div");
    chat.setAttribute("id", "ns-msgs");
    doc.body.appendChild(chat);
  }
  chat.replaceChildren();
  const fetches = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    fetches.push(String(input));
    throw new Error("network disabled in guided demo test");
  };
  try {
    const demo = new GuidedDemo(doc, { delay: 40 });
    await demo.next();
    const pending = demo.next();
    await new Promise((r) => setTimeout(r, 0));
    const card = chat.querySelector(".ns-consent");
    assert.ok(card, "scripted consent card is in the chat");
    assert.equal(card.getAttribute("data-guided-demo"), "true");
    const promptText = chatText(doc);
    assert.match(promptText, /Northgate Mobile Detailing/);
    assert.match(promptText, /detailing prices/i);
    assert.match(promptText, /Scripted demo/);
    assert.match(promptText, /Contact Northgate Mobile Detailing/);
    const buttons = card.querySelectorAll("button").map((b) => b.textContent);
    assert.deepEqual(buttons, ["Allow", "Always allow", "Decline"]);
    for (const button of card.querySelectorAll("button")) button.dispatchEvent({ type: "click", preventDefault() {} });
    assert.equal(fetches.length, 0, "consent buttons must not fetch the partner");
    await pending;
    const text = chatText(doc);
    assert.match(text, /declin/i);
    assert.match(text, /nothing was sent/i);
    assert.match(text, /no partner prices were fetched/i);
    assert.doesNotMatch(text, /\$45|\$55|\$70|\$95|\$115|\$145|\$50|\$60|\$110/);
    assert.equal(fetches.length, 0);
    assert.equal(demo.step, 2);
    const src = await read("guided-demo.js");
    assert.doesNotMatch(src, /onConsent|fetch\(|northgate_detailing/);
    assert.doesNotMatch(src, /\u2014/);
    demo.reset();
    assert.equal(chat.querySelector(".ns-consent"), null);
    assert.equal(chatText(doc), "");
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("Prairie demo styles keep 44px targets and the partner manifest stays closed", async () => {
  const css = await read("styles.css");
  assert.match(css, /\.guided-controls \.btn\{min-height:44px\}/);
  assert.match(css, /\.guided-chat-controls \.btn\{min-height:44px/);
  const manifest = JSON.parse(await read("agent-manifest.json"));
  assert.deepEqual(manifest.allowed_peers, ["https://northgate-detailing-demo.onrender.com"]);
  assert.equal(manifest.peer_policy.mode, "closed");
  const hocon = await read("prairie_glass.hocon");
  assert.match(hocon, /Only answer questions about Prairie Glass & Ceramic/);
  assert.match(hocon, /Northgate Mobile Detailing's detailing services through the approved partner connection/);
});

test("Prairie demo messages are excluded from the saved chat log", async () => {
  const previous = { document: globalThis.document, window: globalThis.window, MutationObserver: globalThis.MutationObserver };
  const store = new Map();
  try {
    const doc = new MiniDocument('<html><body><div id="ns-msgs"><div class="ns-msg bot">Hello</div><div class="ns-msg user">My real question</div><div class="ns-msg user guided-chat" data-guided-demo="true">Scripted demo question</div></div></body></html>', "http://localhost/");
    globalThis.document = doc;
    globalThis.window = {
      sessionStorage: {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => store.set(k, v),
        removeItem: (k) => store.delete(k),
      },
      setTimeout: (fn) => setTimeout(fn, 0),
    };
    attachChatPersistence({ history: [] });
    const saved = [...store.values()].join("");
    assert.match(saved, /My real question/);
    assert.doesNotMatch(saved, /Scripted demo question/);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});
