// Offline checks of the kit's rules. No model, no network, no key.  Run: node --test kit/front-desk-kit/tests/
import assert from "node:assert/strict";
import test from "node:test";
import { FrontDesk } from "../page-core.js";
import { frontDeskActions } from "../site-actions.js";

// Friday 15 January 2027, so the date rules pass on any day the tests run.
const today = () => new Date(2027, 0, 15, 9, 0);
const fresh = () => new FrontDesk({ today, receiptPrefix: "NG" });
const ok = (desk, extra = {}) => ({ customerName: "Sam", date: "2027-02-03", time: "10:00", expectedVersion: desk.version, ...extra });

test("exactly three tools, one per effect level", () => {
  const effects = frontDeskActions(fresh()).map((a) => `${a.name}:${a.effect}`);
  assert.deepEqual(effects, ["get_site_state:read", "set_selection:write", "request_booking:irreversible"]);
});

test("selection prices by size and applies the bundle discount at 3 services", () => {
  const desk = fresh();
  const s = desk.setSelection(["express_wash", "wax_seal", "pet_hair"], "large");
  assert.equal(s.selection.estimate.subtotal, 70 + 110 + 65);
  assert.equal(s.selection.estimate.discount, 24.5);
  assert.equal(s.version, 1);
});

test("unknown service or size is refused, state unchanged", () => {
  const desk = fresh();
  assert.equal(desk.setSelection(["free_car"], "small").ok, false);
  assert.equal(desk.setSelection(["express_wash"], "huge").ok, false);
  assert.equal(desk.version, 0);
});

test("a stale version is refused: the assistant must re-read after any change", () => {
  const desk = fresh();
  desk.setSelection(["express_wash"], "small");
  const args = ok(desk);
  desk.setSelection(["express_wash", "wax_seal"], "small");
  assert.match(desk.requestBooking(args).reason, /changed since you last read/);
});

test("closed days, short notice and out-of-hours jobs are refused", () => {
  const desk = fresh();
  desk.setSelection(["interior_clean"], "medium");
  assert.match(desk.requestBooking(ok(desk, { date: "2027-02-07" })).reason, /closed that day/); // a Sunday
  assert.match(desk.requestBooking(ok(desk, { date: "2027-01-15" })).reason, /notice/);
  assert.match(desk.requestBooking(ok(desk, { time: "16:00" })).reason, /start and finish/);
});

test("a valid request returns a receipt and bumps the version", () => {
  const desk = fresh();
  desk.setSelection(["express_wash", "wax_seal"], "small");
  const r = desk.requestBooking(ok(desk));
  assert.equal(r.ok, true);
  assert.equal(r.receipt.code, "NG-0001");
  assert.equal(r.receipt.total, 115);
  assert.equal(desk.version, 2);
});

test("the tools call the same object the page uses", () => {
  const desk = fresh();
  const [read, write, book] = frontDeskActions(desk);
  write.execute({ services: ["express_wash"], size: "small" });
  const v = read.execute().version;
  assert.equal(book.execute({ customerName: "Sam", date: "2027-02-03", time: "10:00", expectedVersion: v }).ok, true);
  assert.equal(desk.getState().latestRequest.code, "NG-0001");
});

test("what the site cannot do is part of the state the assistant reads", () => {
  assert.ok(fresh().getState().notSupported.includes("payment or deposits"));
});
