// Boots the real Prairie Glass & Ceramic entry script, partner/prairie-glass-ceramic/site.js,
// the way a browser does, so a broken import or a broken action registration fails npm test.
//
// site.js points the runtime at its own module URL (import.meta.url). From disk that URL is
// file:, which the runtime refuses for action modules, so this test loads site.js and every
// module it imports through http: URLs on the partner's local origin. A small loader hook
// serves those modules from this folder, and fetch reads the same files from disk.
// The page itself is a small HTML document (mini_dom.mjs). No network is used.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { MiniDocument } from "./mini_dom.mjs";

const PARTNER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Built in parts so scripts/set-partner-url.mjs does not count this test origin as a
// partner reference it must rewrite. The test serves files from disk, so any origin works.
const ORIGIN = ["http:/" + "/127.0.0.1", "8092"].join(":");

function fileFor(url) {
  const file = path.join(PARTNER_DIR, decodeURIComponent(new URL(url).pathname));
  if (!file.startsWith(PARTNER_DIR + path.sep)) throw new Error(`Outside the partner folder: ${url}`);
  return file;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(ORIGIN + "/")) return { url: specifier, shortCircuit: true };
    if (context.parentURL?.startsWith(ORIGIN + "/") && specifier.startsWith(".")) {
      return { url: new URL(specifier, context.parentURL).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith(ORIGIN + "/")) {
      // A missing file throws here, so a broken import fails the test loudly.
      return { format: "module", source: readFileSync(fileFor(url)), shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

function memoryStorage() {
  const items = new Map();
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
    clear: () => items.clear(),
  };
}

async function waitFor(check, label, timeoutMs = 10000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for ${label}.`);
}

test("partner site.js loads every import and boots the assistant with its three page actions", async () => {
  const errors = [];
  const realError = console.error;
  console.error = (...args) => { errors.push(args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : String(a))).join(" ")); };
  const fetched = [];
  try {
    globalThis.document = new MiniDocument(await readFile(path.join(PARTNER_DIR, "index.html"), "utf8"), `${ORIGIN}/`);
    globalThis.localStorage = memoryStorage();
    globalThis.sessionStorage = memoryStorage();
    globalThis.location = new URL(`${ORIGIN}/index.html`);
    globalThis.history = { replaceState() {} };
    globalThis.window = globalThis;
    globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
    globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
    globalThis.fetch = async (input) => {
      const url = new URL(typeof input === "string" ? input : input.url ?? String(input));
      fetched.push(url.href);
      if (url.origin !== ORIGIN) throw new Error(`network disabled in test: ${url.href}`);
      try {
        return new Response(await readFile(fileFor(url.href)), { status: 200 });
      } catch {
        return new Response("not found", { status: 404 });
      }
    };

    // Importing site.js also imports script.js, which builds PartnerApp.desk, then site.js
    // starts the runtime on its own, as it does in the browser.
    const site = await import(`${ORIGIN}/site.js`);
    assert.equal(typeof site.start, "function", "site.js exports start");
    const status = document.getElementById("assistant-status");
    await waitFor(() => !status.textContent.startsWith("Connecting the assistant"), "the assistant status to change");

    assert.deepEqual(errors, [], "site.js reported no startup error");
    assert.doesNotMatch(status.textContent, /could not start/i);
    assert.equal(status.textContent, "", "a loaded assistant does not repeat its status above the chat");

    const booted = globalThis.__nsweb;
    assert.ok(booted && booted.engine, "the runtime booted and exposed its engine");
    const engine = booted.engine;
    assert.equal(engine.top.network.name, "prairie_glass");
    assert.deepEqual(engine.actions.discoveryIssues, [], "no action discovery issues");

    const scope = { base: engine.top.base, network: engine.top.network.name };
    const catalog = engine.actions.catalog(scope);
    assert.deepEqual(catalog.map((a) => a.name).sort(), ["get_site_state", "request_booking", "set_selection"]);
    for (const action of catalog) {
      assert.equal(action.availability, "local-only", `${action.name} is registered as local-only`);
    }

    // Run the registered handlers against the page's real desk.
    const entry = (name) => [...engine.actions.entries.values()].find((e) => e.name === name && e.base === scope.base);
    const before = await entry("get_site_state").execute({});
    assert.equal(before.business, "Prairie Glass & Ceramic");
    const ids = before.catalog.map((s) => s.id);
    assert.ok(ids.length >= 2, "the partner catalog lists services");
    const changed = await entry("set_selection").execute({ services: ids.slice(0, 2), size: "medium" });
    assert.equal(changed.ok ?? true, true);
    const after = await entry("get_site_state").execute({});
    assert.deepEqual([...after.selection.services].sort(), ids.slice(0, 2).sort());
    assert.equal(after.selection.size, "medium");
    assert.ok(after.version > before.version, "set_selection bumps the selection version");

    // The runtime shows "3 website actions connected" in the page.
    assert.match(document.body.innerHTML + document.getElementById("agent-app").innerHTML, /3 website actions connected/);
  } finally {
    console.error = realError;
  }
});

test("partner registerActions works when the runtime calls it with no desk", async () => {
  const { registerActions } = await import(`${ORIGIN}/site-actions.js`);
  const registered = [];
  registerActions({ register: (definition) => registered.push(definition) });
  assert.deepEqual(registered.map((a) => a.name), ["get_site_state", "set_selection", "request_booking"]);
  for (const action of registered) {
    assert.ok(action.availability === undefined || ["local-only", "bridge", "top-level"].includes(action.availability),
      `${action.name} uses an availability the runtime accepts`);
  }
});
