import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { attachChatPersistence } from "../chat-log.js";
import { MiniDocument } from "../../partner/prairie-glass-ceramic/tests/mini_dom.mjs";

const read = (p) => readFile(new URL("../../" + p, import.meta.url), "utf8");

test("Northgate and Prairie link to each other as partners", async () => {
  const north = await read("site/index.html");
  const prairie = await read("partner/prairie-glass-ceramic/index.html");
  const hero = (html) => html.slice(html.indexOf('<section class="hero">'), html.indexOf("</section>", html.indexOf('<section class="hero">')));
  const n = hero(north);
  assert.match(n, /id="partner-disclosure" class="hero-partner"/);
  assert.match(n, /<p class="partner-link"><a href="[^"]+">Prairie Glass &amp; Ceramic<\/a><\/p>/);
  assert.match(n, /with your permission/i);
  assert.match(n, /Declining sends nothing/);
  assert.match(n, /Your name, booking and key are never sent to the partner/);

  const link = new MiniDocument(prairie, "http://localhost/").getElementById("detailing-partner").querySelector("a");
  assert.equal(link.getAttribute("href"), "https://jdog21232-tech.github.io/northgate-agentic-web/");
  assert.match(hero(prairie), /our detailing partner/i);

  for (const p of ["site/styles.css", "partner/prairie-glass-ceramic/styles.css"]) {
    const css = await read(p);
    const latest = css.slice(css.lastIndexOf("/* Featured partner panel"));
    assert.match(latest, /\.hero:has\(\.hero-partner\)\{display:block\}/);
    assert.match(latest, /\.hero \.hero-partner a\{[^}]*min-height:44px/);
    assert.doesNotMatch(latest, /border-left/);
  }
});

test("demo messages are excluded from saved chat and do not remove saved real messages", async () => {
  const previous = { document: globalThis.document, window: globalThis.window, MutationObserver: globalThis.MutationObserver };
  const store = new Map();
  let observer;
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
    globalThis.MutationObserver = class {
      constructor(fn) { observer = fn; }
      observe() {}
    };
    const realFind = doc.getElementById.bind(doc);
    doc.getElementById = (id) => realFind(id);
    // The partner test document parses the same markup; provide the optional controls.
    attachChatPersistence({ history: [] });
    let saved = [...store.values()].join("");
    assert.match(saved, /My real question/);
    assert.doesNotMatch(saved, /Scripted demo question/);

    const chat = doc.getElementById("ns-msgs");
    const later = doc.createElement("div");
    later.setAttribute("class", "ns-msg bot guided-chat");
    later.setAttribute("data-guided-demo", "true");
    later.textContent = "Another scripted demo reply";
    chat.appendChild(later);
    observer();
    await new Promise((r) => setTimeout(r, 10));
    saved = [...store.values()].join("");
    assert.match(saved, /My real question/);
    assert.doesNotMatch(saved, /Scripted demo|scripted demo/);

    attachChatPersistence({ history: [] });
    assert.match(chat.textContent, /My real question/);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});

test("Prairie medium and large galleries no longer show the severe windshield cracks", async () => {
  const html = await read("partner/prairie-glass-ceramic/index.html");
  const credits = await read("CREDITS.md");
  for (const source of [html, credits]) {
    assert.ok(!source.includes("A_cracked_windshield"));
    assert.ok(!source.includes("FEMA_-_44376"));
  }
  const doc = new MiniDocument(html, "http://localhost/");
  const imgs = doc.querySelectorAll("#gallery-medium img, #gallery-large img");
  assert.equal(imgs.length, 6);
  for (const img of imgs) assert.doesNotMatch(img.getAttribute("alt"), /crack|damaged/i);
  assert.match(imgs[1].getAttribute("alt"), /compact SUV.*tinted/);
  assert.match(imgs[4].getAttribute("alt"), /raindrops/i);
});
