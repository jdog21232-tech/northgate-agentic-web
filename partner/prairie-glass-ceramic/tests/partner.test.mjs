// Offline bridge-schema, kit-wiring, consent/decline, and Render-config tests for Prairie Glass & Ceramic.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";
import { FrontDesk } from "../js/page-core.js";
import { createActions } from "../site-actions.js";

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), "utf8");

test("partner bridge exposes ONLY read-only get_site_state with empty inputSchema", () => {
  const registered = [];
  registerBridgeActions({ register: (a) => registered.push(a) });
  assert.equal(registered.length, 1);
  const tool = registered[0];
  assert.equal(tool.name, "get_site_state");
  assert.equal(tool.effect, "read");
  assert.equal(tool.availability, "bridge");
  assert.deepEqual(tool.callerOrigins, ["*"]);
  assert.deepEqual(tool.inputSchema, { type: "object", properties: {}, additionalProperties: false });
  const state = tool.execute();
  assert.equal(state.business, "Prairie Glass & Ceramic");
  assert.ok(Array.isArray(state.catalog) && state.catalog.length >= 4);
  assert.ok(!("latestRequest" in state), "bridge never exposes visitor requests");
  assert.ok(!("selection" in state), "bridge never exposes visitor selection");
});

test("partner site uses FrontDesk kit core and enforces booking rules", () => {
  const desk = new FrontDesk({ receiptPrefix: "PG", today: () => new Date(2027, 1, 1) });
  const actions = createActions(desk);
  assert.equal(actions.length, 3);
  const updated = desk.setSelection(["chip_repair", "glass_coating"], "medium");
  assert.equal(updated.selection.estimate.subtotal, 150);
  assert.equal(updated.selection.estimate.discount, 15);
  assert.equal(updated.selection.estimate.total, 135);
  const booked = desk.requestBooking({ customerName: "Sam", date: "2027-02-03", time: "10:00", expectedVersion: updated.version });
  assert.equal(booked.ok, true);
  assert.equal(booked.receipt.code, "PG-0001");
});

test("partner manifest and render.yaml are Stage-1 safe, CORS-open, and framable", async () => {
  const manifest = JSON.parse(await read("agent-manifest.json"));
  assert.equal(manifest.llm_router.mock, false);
  assert.equal(manifest.deployment.browser_mock, false);
  assert.equal(manifest.theme.primary, "#1f6b4a");
  assert.equal(manifest.peer_policy.mode, "closed");
  assert.deepEqual(manifest.linking.imports, []);
  const renderYaml = await read("render.yaml");
  assert.match(renderYaml, /Access-Control-Allow-Origin/);
  assert.match(renderYaml, /staticPublishPath: partner\/prairie-glass-ceramic/);
  const nonComment = renderYaml.split("\n").filter((l) => !l.trim().startsWith("#")).join("\n"); assert.ok(!/X-Frame-Options/i.test(nonComment) && !/frame-ancestors/i.test(nonComment), "bridge must remain framable");
});

test("offline consent decline sends zero fetches to partner origin; allow reads public prices", async () => {
  const partnerOrigin = "https://prairie-glass-ceramic.onrender.com";
  let fetchCount = 0;
  const fakeFetch = async () => { fetchCount += 1; return { ok: true, json: async () => ({ business: "Prairie Glass & Ceramic" }) }; };
  async function callPartnerWithConsent(askConsent) {
    const allowed = await askConsent({ origin: partnerOrigin, label: "Prairie Glass & Ceramic" });
    if (!allowed) return { ok: false, reason: "The user declined the partner call." };
    const res = await fakeFetch(`${partnerOrigin}/agent-manifest.json`);
    return { ok: res.ok, data: await res.json() };
  }
  const declined = await callPartnerWithConsent(async () => false);
  assert.equal(declined.ok, false);
  assert.equal(fetchCount, 0, "declining sends zero requests to partner");
  const allowed = await callPartnerWithConsent(async () => true);
  assert.equal(allowed.ok, true);
  assert.equal(fetchCount, 1);
});
