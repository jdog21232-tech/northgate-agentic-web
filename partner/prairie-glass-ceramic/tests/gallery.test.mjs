import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { MiniDocument } from "./mini_dom.mjs";
import { initGalleries } from "../gallery.js";

const base = new URL("../", import.meta.url);
const read = (p) => readFile(new URL(p, base), "utf8");

async function setup() {
  const html = await read("index.html");
  const doc = new MiniDocument(html, "http://localhost/");
  initGalleries(doc);
  const cards = doc.querySelectorAll(".size-card");
  const selected = () => doc.querySelectorAll('input[name="vehicle-size"]').filter((r) => r.checked).map((r) => r.value);
  return { html, doc, cards, selected };
}

function fire(el, type, props = {}) {
  const event = { type, bubbles: true, defaultPrevented: false, ...props };
  event.preventDefault = () => { event.defaultPrevented = true; };
  el.dispatchEvent(event);
  return event;
}

function active(card) {
  return card.querySelectorAll(".gallery-slide").map((img, i) => ({ img, i })).filter(({ img }) => img.getAttribute("aria-hidden") === "false").map(({ i }) => i);
}

test("Prairie gallery arrows cycle through photos independently without changing the vehicle", async () => {
  const { cards, selected } = await setup();
  assert.equal(cards.length, 3);
  for (const [index, card] of cards.entries()) {
    const size = ["small", "medium", "large"][index];
    const prev = card.querySelector(".gallery-prev");
    const next = card.querySelector(".gallery-next");
    const count = card.querySelector(".gallery-count");
    assert.equal(prev.type, "button");
    assert.equal(next.type, "button");
    assert.match(prev.getAttribute("aria-label"), new RegExp("Previous photo for " + size));
    assert.match(next.getAttribute("aria-label"), new RegExp("Next photo for " + size));
    assert.equal(count.getAttribute("aria-live"), "polite");
    assert.equal(count.textContent, "1 of 3");
    assert.deepEqual(active(card), [0]);

    next.click();
    assert.equal(count.textContent, "2 of 3");
    assert.deepEqual(active(card), [1]);
    assert.ok(card.querySelectorAll(".gallery-slide")[1].classList.contains("is-active"));
    next.click();
    assert.equal(count.textContent, "3 of 3");
    next.click();
    assert.equal(count.textContent, "1 of 3");
    prev.click();
    assert.equal(count.textContent, "3 of 3");
    next.click();
    assert.equal(count.textContent, "1 of 3");
    assert.deepEqual(selected(), ["medium"]);
  }
  cards[0].querySelector(".gallery-next").click();
  assert.deepEqual(cards.map((c) => c.querySelector(".gallery-count").textContent), ["2 of 3", "1 of 3", "1 of 3"]);
  assert.deepEqual(selected(), ["medium"]);
});

test("Prairie galleries support horizontal swipes and ignore vertical or cancelled touches", async () => {
  const { cards, doc, selected } = await setup();
  const card = cards[2];
  const stage = card.querySelector(".gallery-stage");
  const image = stage.querySelector("img");
  const count = card.querySelector(".gallery-count");
  const radio = doc.getElementById("size-large");
  let radioClicks = 0;
  radio.click = () => { radioClicks++; };

  const gesture = (dx, dy = 0, end = "pointerup") => {
    fire(image, "pointerdown", { pointerType: "touch", pointerId: 1, isPrimary: true, clientX: 200, clientY: 100 });
    fire(image, end, { pointerType: "touch", pointerId: 1, isPrimary: true, clientX: 200 + dx, clientY: 100 + dy });
  };

  gesture(-100);
  assert.equal(count.textContent, "2 of 3");
  assert.equal(fire(image, "click").defaultPrevented, true);
  gesture(100);
  assert.equal(count.textContent, "1 of 3");
  fire(image, "click");
  gesture(-10, 90);
  gesture(-100, 0, "pointercancel");
  gesture(-15, 0);
  assert.equal(count.textContent, "1 of 3");
  fire(image, "click");
  assert.equal(radioClicks, 0);
  assert.deepEqual(selected(), ["medium"]);

  gesture(0, 0);
  fire(image, "click");
  assert.equal(radioClicks, 1, "tapping the photo selects its vehicle");
});

test("Prairie gallery photos are consistent, locally hosted, and credited", async () => {
  const { html, cards } = await setup();
  const credits = await readFile(new URL("../../../CREDITS.md", import.meta.url), "utf8");
  const footer = html.slice(html.indexOf("<footer>"), html.indexOf("</footer>"));
  const prairieCredits = credits.slice(credits.indexOf("## Prairie Glass & Ceramic windshield photos"));
  const images = cards.flatMap((card) => [...card.querySelectorAll("img")]);
  assert.equal(images.length, 9);
  for (const card of cards) assert.equal(card.querySelectorAll(".gallery-slide").length, 3);
  for (const img of images) {
    const src = img.getAttribute("src");
    assert.match(src, /^img\/glass-(small|medium|large)-[123]\.webp$/);
    assert.ok((img.getAttribute("alt") || "").length > 15);
    assert.equal(img.getAttribute("width"), "800");
    assert.equal(img.getAttribute("height"), "450");
    const file = await readFile(new URL(src, base));
    assert.equal(file.toString("ascii", 0, 4), "RIFF");
    assert.equal(file.toString("ascii", 8, 12), "WEBP");
    assert.equal(file.includes(Buffer.from("EXIF")), false);
    const name = src.slice(4);
    const line = prairieCredits.split("\n").find((l) => l.startsWith("- " + "\u0060" + name));
    assert.ok(line, "credit exists for " + name);
    const source = line.match(/Source: (\S+)/)[1];
    assert.ok(footer.includes(source), "footer credits " + name);
  }
  assert.equal((footer.match(/<li>/g) || []).length, images.length);
  assert.ok(!footer.includes("Sonic"), "unused Chevrolet Sonic credit is removed from Prairie");
});
