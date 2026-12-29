// Vehicle cards, combined estimate section, header Book button, and chat log persistence.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { scrubSecrets } from "../chat-log.js";

const read = (p) => readFile(new URL(p, import.meta.url), "utf8");

for (const [label, htmlPath, cssPath] of [
  ["Northgate", "../index.html", "../styles.css"],
  ["Prairie", "../../partner/prairie-glass-ceramic/index.html", "../../partner/prairie-glass-ceramic/styles.css"],
]) {
  test(label + " uses three vehicle size cards instead of a dropdown", async () => {
    const html = await read(htmlPath);
    assert.ok(!/<select id="size"/.test(html), "size dropdown is gone");
    assert.match(html, /id="size"/);
    for (const size of ["small", "medium", "large"]) {
      assert.match(html, new RegExp('id="size-' + size + '"[^>]*type="radio"|type="radio"[^>]*id="size-' + size + '"'));
      assert.match(html, new RegExp(label === "Prairie" ? 'img/glass-' + size + '-1\\.webp' : 'img/vehicle-' + size + '\\.webp'));
    }
    assert.match(html, /<fieldset class="size-cards">/);
  });

  test(label + " combines services and the estimate, and styles Book as the yellow button", async () => {
    const html = await read(htmlPath);
    const css = await read(cssPath);
    const services = html.indexOf('id="services"');
    const book = html.indexOf('id="book"');
    const assistant = html.indexOf('id="assistant"');
    assert.ok(services < book && book < assistant, "estimate stays inside the services section");
    assert.match(html, /Services, prices and your estimate/);
    assert.match(html, /class="nav-book" href="#book">Book</);
    assert.match(css, /nav a\.nav-book\{[^}]*background:var\(--green-btn\)/);
    assert.match(css, /nav a\.nav-book\{[^}]*color:var\(--on-primary\)/);
    assert.ok(!html.includes("\u2014"), "no em dash in page copy");
  });
}

test("Northgate partner callout sits in the hero and keeps the partner link", async () => {
  const html = await read("../index.html");
  const heroEnd = html.indexOf("</section>");
  const callout = html.indexOf('id="partner-disclosure"');
  assert.ok(callout > 0 && callout < heroEnd, "partner callout is in the hero");
  assert.match(html, /<a href="https:\/\/prairie-glass-ceramic\.onrender\.com\/">Prairie Glass &amp; Ceramic<\/a>/);
  assert.equal(html.split('id="partner-disclosure"').length - 1, 1);
});

test("scrubSecrets removes key-like strings and the configured key", () => {
  const configured = "configured-secret-value-123";
  const fakeSk = ["sk", "abcdefghijklmnopqrstuvwxyz"].join("-");
  const fakeGoogle = ["AIza", "SyAabcdefghijklmnopqrstuv"].join("");
  const text = "hello " + fakeSk + " and " + configured + " and " + fakeGoogle;
  const out = scrubSecrets(text, configured);
  assert.ok(!out.includes(fakeSk));
  assert.ok(!out.includes(configured));
  assert.ok(!out.includes(fakeGoogle));
  assert.match(out, /\[key removed\]/);
  assert.equal(scrubSecrets("plain message", "demo"), "plain message");
});

test("chat log source uses sessionStorage, textContent, and clears on New chat", async () => {
  for (const p of ["../chat-log.js", "../../partner/prairie-glass-ceramic/chat-log.js"]) {
    const src = await read(p);
    assert.match(src, /sessionStorage/);
    assert.match(src, /textContent/);
    assert.ok(!/innerHTML/.test(src), "restored messages are not injected as HTML");
    assert.match(src, /ns-newchat/);
    assert.match(src, /removeItem/);
  }
});

for (const [label, path] of [["Northgate", "../index.html"], ["Prairie", "../../partner/prairie-glass-ceramic/index.html"]]) {
  test(label + " includes photo credits in the footer and keeps settings in the assistant panel", async () => {
    const html = await read(path);
    const footer = html.slice(html.indexOf("<footer>"), html.indexOf("</footer>"));
    assert.match(footer, /<details class="photo-credits">\s*<summary>Photo credits<\/summary>/);
    if (label === "Prairie") {
      assert.equal((footer.slice(footer.indexOf('<details class="photo-credits">')).match(/<li>/g) || []).length, 9);
    } else {
      assert.equal((footer.match(/https:\/\/commons\.wikimedia\.org\/wiki\/File:/g) || []).length, 3);
      assert.equal((footer.match(/https:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0\//g) || []).length, 3);
    }
    assert.ok(!html.includes("CREDITS.md"));
    const assistant = html.slice(html.indexOf('id="agent-app"'), html.indexOf("</main>"));
    assert.match(assistant, /<details class="assistant-settings">/);
  });
}
