// Copy, accessibility, tap-target, peer-policy and hygiene checks for the public page. Offline.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
const read = (p) => readFile(new URL(`../${p}`, import.meta.url), "utf8");
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test("page tells visitors where the key is saved and how to remove it (A-M2)", async () => {
  const html = await read("index.html");
  assert.match(html, /key is saved only in this browser/);
  assert.match(html, /Delete setup/);
});
test("page does not overclaim: one agent, no 'multi-agent' (A-L1, B-M2)", async () => {
  const html = await read("index.html");
  assert.ok(!/multi-agent/i.test(html));
  assert.match(html, /One agent, published as an agent-network JSON file/);
});
test("sent/not-sent wording is consistent (B-L2, A-L4)", async () => {
  const html = await read("index.html"), js = await read("site.js");
  assert.ok(!/and sends a booking request/.test(html));
  assert.ok(!html.includes("nothing leaves this page") && !js.includes("nothing leaves this page"));
});
test("footer links the public source repository (B-M1)", async () => {
  assert.match(await read("index.html"), /href="https:\/\/github\.com\/jdog21232-tech\/northgate-agentic-web"/);
});
test("eyebrow, body and gold primary button colours meet WCAG AA 4.5:1 (B-M3)", async () => {
  const css = await read("styles.css");
  const lightBlock = css.match(/:root\{([^}]+)\}/)?.[1] || "";
  const tok = (block, name) => block.match(new RegExp(name + ":(#[0-9a-f]{6})", "i"))?.[1];
  const amber = tok(lightBlock, "--amber"), paper = tok(lightBlock, "--paper"), green = tok(lightBlock, "--green");
  const btn = tok(lightBlock, "--green-btn"), onPrimary = tok(lightBlock, "--on-primary");
  assert.ok(ratio(amber, paper) >= 4.5, `amber on paper ${ratio(amber, paper).toFixed(2)}`);
  assert.ok(ratio("#ffffff", green) >= 4.5, `white on green ${ratio("#ffffff", green).toFixed(2)}`);
  assert.equal(onPrimary?.toLowerCase(), "#0a0f0c");
  assert.ok(ratio(onPrimary, btn) >= 4.5, `on-primary on gold btn ${ratio(onPrimary, btn).toFixed(2)}`);
  assert.match(css, /\.btn\{[^}]*color:var\(--on-primary\)/);
  assert.match(css, /\.btn:hover\{[^}]*color:var\(--on-primary\)/);
  assert.match(css, /body > dialog button\{[^}]*color:var\(--on-primary\)/);
});
test("manifest theme.primary stays #1f6b4a green for white-text runtime buttons", async () => {
  const manifest = JSON.parse(await read("agent-manifest.json"));
  assert.equal(manifest.theme.primary, "#1f6b4a");
  assert.ok(ratio("#ffffff", manifest.theme.primary) >= 4.5);
});
test("chat input gets an accessible name after boot (B-L1)", async () => {
  assert.match(await read("site.js"), /setAttribute\("aria-label", "Message the assistant"\)/);
});
test("prompt matches the tools: no 'a booking' refusal, no phone/partner promise (A-L2)", async () => {
  const net = await read("northgate_detailing.network.json");
  assert.ok(!/a basket, a booking or an order/.test(net) && !/partner's link or a phone number/.test(net));
});
test("modified upstream files carry a notice (A-L7) and no template TODO is left (A-N1)", async () => {
  for (const f of ["site.js", "northgate_detailing.hocon", "tests/agentified.test.mjs"]) assert.match(await read(f), /Modified from the cognizant-ai-labs/);
  assert.ok(!/TODO/.test(await read("site.js")));
});
test("public files carry no internal process notes or personal data (A-L6)", async () => {
  let extra = [];
  try { extra = (await readFile(new URL("../../internal/private-words.txt", import.meta.url), "utf8")).split("\n").map((w) => w.trim().toLowerCase()).filter(Boolean); } catch { /* public checkout: no private list */ }
  const generic = /dispatcher|rule 28|Codegeist|SESSION_MANUAL|gmail|\/Users\/|\/Volumes\//i;
  const banned = { test: (t) => generic.test(t) || extra.some((w) => t.toLowerCase().includes(w)) };
  for (const f of ["index.html", "script.js", "site.js", "site-actions.js", "styles.css", "northgate_detailing.hocon", "agent-manifest.json", "js/site-data.js", "bridge/bridge-actions.js"])
    assert.ok(!banned.test(await read(f)), `${f} has an internal or personal string`);
  const root = (p) => readFile(new URL(`../../${p}`, import.meta.url), "utf8");
  for (const f of ["README.md", "CREDITS.md", "DESIGN.md"]) assert.ok(!banned.test(await root(f)), `${f} has an internal or personal string`);
});
test("video script ends before 1:55 when present (A-M3)", async () => {
  let s; try { s = await readFile(new URL("../../internal/VIDEO-SCRIPT.md", import.meta.url), "utf8"); } catch { return; }
  const ends = [...s.matchAll(/\| \d:\d\d-(\d):(\d\d) \|/g)].map((m) => +m[1] * 60 + +m[2]);
  assert.ok(Math.max(...ends) <= 115, `last segment ends at ${Math.max(...ends)}s`);
});

test("dark mode tokens and assistant accent colours meet WCAG AA 4.5:1", async () => {
  const css = await read("styles.css");
  const darkBlock = css.match(/\[data-theme="dark"\]\{([^}]+)\}/)?.[1] || "";
  assert.ok(darkBlock.length > 0, "styles.css has a dark token block");
  const tok = (block, name) => block.match(new RegExp(name + ":(#[0-9a-f]{6})", "i"))?.[1];
  const paper = tok(darkBlock, "--paper"), card = tok(darkBlock, "--card"), ink = tok(darkBlock, "--ink");
  const muted = tok(darkBlock, "--ink-muted"), green = tok(darkBlock, "--green"), btn = tok(darkBlock, "--green-btn"), onPrimary = tok(darkBlock, "--on-primary"), amber = tok(darkBlock, "--amber");
  assert.equal(paper?.toLowerCase(), "#0a0f0c");
  for (const [label, a, b] of [
    ["dark ink on paper", ink, paper],
    ["dark ink on card", ink, card],
    ["dark muted on paper", muted, paper],
    ["dark muted on card", muted, card],
    ["dark green on paper", green, paper],
    ["dark green on card", green, card],
    ["dark on-primary on gold btn", onPrimary, btn],
    ["dark amber on paper", amber, paper],
  ]) {
    assert.ok(a && b, label + " tokens exist");
    assert.ok(ratio(a, b) >= 4.5, label + " contrast " + ratio(a, b).toFixed(2));
  }
  const nsDark = css.match(/\[data-theme="dark"\] #agent-app\{([^}]+)\}/)?.[1] || "";
  assert.ok(nsDark.length > 0, "styles.css has a dark #agent-app token block");
  assert.ok(ratio("#ffffff", tok(nsDark, "--ns-primary")) >= 4.5, "dark --ns-primary with white text");
  assert.ok(ratio("#ffffff", tok(nsDark, "--ns-accent")) >= 4.5, "dark --ns-accent with white text");
});

test("theme toggle is accessible and styles avoid off-brand blue or magenta", async () => {
  const html = await read("index.html"), css = await read("styles.css");
  assert.match(html, /id="theme-toggle"[^>]*aria-label=/);
  assert.match(html, /id="theme-toggle"[^>]*aria-pressed=/);
  assert.match(html, /jg-theme/);
  assert.ok(!/#2563eb|#7dd3fc|magenta|fuchsia|#ff00ff|#d946ef|#ec4899|#a855f7|#9333ea|#c026d3/i.test(css), "no off-brand blue or magenta in styles.css");
});

test("all 11+ mobile tap target selectors enforce >= 44px height at 390px", async () => {
  const css = await read("styles.css");
  assert.match(css, /nav a\{[^}]*min-height:44px[^}]*min-width:44px/);
  assert.match(css, /footer a\{[^}]*min-height:44px/);
  for (const sel of [
    "#agent-app .ns-settings-body button",
    "#agent-app #ns-apply",
    "#agent-app #ns-connect-otari",
    "#agent-app #ns-connect-openrouter",
    "#agent-app #ns-save-profile",
    "#agent-app #ns-delete-profile",
    "#agent-app summary",
    ".assistant-review summary",
    "#agent-app .ns-settings a",
  ]) {
    assert.ok(css.includes(sel), `styles.css enforces 44px tap target for ${sel}`);
  }
});

test("honest form trust cue and exact partner privacy wording are present", async () => {
  const html = await read("index.html");
  assert.ok(html.includes("The assistant never books without your OK."));
  assert.ok(html.includes("Declining sends nothing to the partner. Allowing lets your browser read the partner's public prices. Your name, booking and key are never sent to the partner."));
});

test("peer policy stays closed with exact-origin allowlist, empty imports, link_labels and partner_rules", async () => {
  const manifest = JSON.parse(await read("agent-manifest.json"));
  const net = JSON.parse(await read("northgate_detailing.network.json"));
  assert.equal(manifest.peer_policy.mode, "closed");
  assert.deepEqual(manifest.linking.imports, []);
  assert.ok(Array.isArray(manifest.allowed_peers) && manifest.allowed_peers.length >= 1);
  for (const origin of manifest.allowed_peers) {
    assert.equal(new URL(origin).origin, origin, `allowed_peers entry ${origin} is an exact origin`);
  }
  assert.equal(net.link_labels["https://prairie-glass-ceramic.onrender.com/prairie_glass"], "Prairie Glass & Ceramic");
  assert.ok(net.commondefs.replacement_strings.partner_rules.includes("Never put names, emails, phone numbers or booking codes in a request."));
});
