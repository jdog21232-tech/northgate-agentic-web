// Tests for scripts/set-partner-url.mjs. Every swap runs on a throwaway copy of the repo in
// the system temp folder, so the working tree is never touched.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { GENERATED, LOCAL_URL, TARGETS, normalizePartnerUrl } from "../set-partner-url.mjs";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const LIVE_URL = "https://prairie-glass-ceramic.onrender.com";
const LOCAL_HOST = "127.0.0.1:8092";
// Only what the build and the test suites read; never internal/ or anything git ignores.
const COPIED = ["package.json", "README.md", "CREDITS.md", "DESIGN.md", "site", "partner", "kit", "tools", "templates", "scripts"];
let copy;

// A nested "node --test" must not report to this run's test context.
const env = { ...process.env };
delete env.NODE_TEST_CONTEXT;

function walk(dir, out = []) {
  for (const entry of readdirSync(join(copy, dir), { withFileTypes: true })) {
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk(rel, out); else out.push(rel);
  }
  return out;
}
/** Hash of every file in the copy: equal snapshots mean a byte-for-byte clean diff. */
function snapshot() {
  return Object.fromEntries(walk("").sort().map((rel) => [rel, createHash("sha256").update(readFileSync(join(copy, rel))).digest("hex")]));
}
function mentions(needle) {
  return [...walk("site"), ...walk("partner")].filter((rel) => readFileSync(join(copy, rel), "utf8").includes(needle));
}
function cli(...args) {
  const done = spawnSync(process.execPath, [join(copy, "scripts/set-partner-url.mjs"), ...args], { cwd: copy, encoding: "utf8", env });
  return { code: done.status, out: `${done.stdout}${done.stderr}` };
}
const readJson = (rel) => JSON.parse(readFileSync(join(copy, rel), "utf8"));
const currentOrigin = () => readJson("site/agent-manifest.json").allowed_peers[0];

before(() => {
  copy = mkdtempSync(join(tmpdir(), "set-partner-url-"));
  for (const name of COPIED) if (existsSync(join(REPO, name))) cpSync(join(REPO, name), join(copy, name), { recursive: true });
});
after(() => { rmSync(copy, { recursive: true, force: true }); });

test("normalizePartnerUrl returns a bare origin and derives it from what was typed", () => {
  assert.equal(normalizePartnerUrl("https://prairie-glass-ceramic.onrender.com"), LIVE_URL);
  assert.equal(normalizePartnerUrl("  https://Prairie-Glass-Ceramic.onrender.com/// "), LIVE_URL, "trailing slashes, spaces and capitals are removed");
  assert.equal(normalizePartnerUrl("https://partner.example:443/"), "https://partner.example", "the default port is dropped");
  assert.equal(normalizePartnerUrl("http://127.0.0.1:8092/"), LOCAL_URL);
  assert.equal(normalizePartnerUrl("http://localhost:8092"), "http://localhost:8092");
  for (const origin of [LIVE_URL, LOCAL_URL]) assert.equal(new URL(normalizePartnerUrl(origin)).origin, origin, "result is an exact origin for allowed_peers");
});

test("normalizePartnerUrl refuses anything that is not a safe http(s) origin", () => {
  const bad = [undefined, "", "not a url", "prairie-glass-ceramic.onrender.com", "ftp://partner.example", "http://partner.example",
    "https://partner.example/prairie_glass", "https://partner.example/?a=1", "https://partner.example/#x", "https://user:pw@partner.example"];
  for (const input of bad) assert.throws(() => normalizePartnerUrl(input), Error, `rejects ${input}`);
});

test("--dry-run lists all 7 references in 6 files and writes nothing", () => {
  const start = snapshot();
  const target = currentOrigin() === LIVE_URL ? "https://dry-run.example" : LIVE_URL;
  const { code, out } = cli("--url", target, "--dry-run");
  assert.equal(code, 0, out);
  assert.match(out, /DRY RUN, nothing is written/);
  assert.match(out, /Summary: 7 of 7 references in 6 files would change/);
  for (const [file, what] of TARGETS) assert.ok(out.includes(`${file}:`) && out.includes(what), `output names ${file} (${what})`);
  assert.ok(out.includes(GENERATED), "output names the generated file");
  assert.equal(out.split(target).length - 1, 8, "the new address is shown once per reference, plus the heading");
  assert.deepEqual(snapshot(), start, "no file changed");
});

test("a bad --url, a missing --url and an unknown flag exit 2 and write nothing", () => {
  const start = snapshot();
  for (const args of [["--url", "http://partner.example"], ["--url", "https://partner.example/some/path"], [], ["--url", LIVE_URL, "--force"]]) {
    const { code, out } = cli(...args);
    assert.equal(code, 2, out);
    assert.match(out, /^ERROR: /m);
  }
  assert.deepEqual(snapshot(), start, "no file changed");
});

test("round trip from the address the repo ships with leaves a byte-for-byte clean tree", () => {
  const start = snapshot();
  const shipped = currentOrigin();
  const away = cli("--url", "https://round-trip.example");
  assert.equal(away.code, 0, away.out);
  assert.notDeepEqual(snapshot(), start, "the swap changed files");
  const back = cli("--url", shipped);
  assert.equal(back.code, 0, back.out);
  assert.deepEqual(snapshot(), start, "tree is identical after swapping back");
});

test("forward swap to the Render address leaves 0 local references, and the suites still pass; swapping back is clean", () => {
  const toLocal = cli("--url", LOCAL_URL);
  assert.equal(toLocal.code, 0, toLocal.out);
  const local = snapshot();
  assert.ok(mentions(LOCAL_HOST).length >= 7, "local default is in place before the swap");

  const forward = cli("--url", `${LIVE_URL}/`);
  assert.equal(forward.code, 0, forward.out);
  assert.match(forward.out, /Summary: 7 of 7 references updated in 6 of 6 files; .*rebuilt; build passed\./);
  assert.deepEqual(mentions(LOCAL_HOST), [], `0 leftover ${LOCAL_HOST} references in site/ and partner/`);
  assert.deepEqual(readJson("site/agent-manifest.json").allowed_peers, [LIVE_URL], "allowed_peers holds the origin only");
  const net = readJson(GENERATED);
  assert.deepEqual(Object.keys(net.link_labels), [`${LIVE_URL}/prairie_glass`]);
  assert.ok(JSON.stringify(net).includes(`"tools":["${LIVE_URL}/prairie_glass"]`), "generated network calls the live partner");
  assert.ok(readFileSync(join(copy, "site/index.html"), "utf8").includes(`<a href="${LIVE_URL}/">Prairie Glass &amp; Ceramic</a>`));
  assert.ok(readFileSync(join(copy, "site/js/site-data.js"), "utf8").includes(`url: "${LIVE_URL}/"`));

  // The deploy step: with the live address in place, the build is current and the site and partner suites pass.
  const check = spawnSync("npm", ["run", "check"], { cwd: copy, encoding: "utf8", env, shell: process.platform === "win32" });
  assert.equal(check.status, 0, `npm run check after the swap:\n${check.stdout}${check.stderr}`);
  assert.ok(!check.stdout.includes("works only on this machine"), "the build no longer reports a local-only partner");
  const suites = spawnSync(process.execPath, ["--test", "site/tests/*.test.mjs", "partner/prairie-glass-ceramic/tests/*.test.mjs"], { cwd: copy, encoding: "utf8", env });
  assert.equal(suites.status, 0, `site and partner tests after the swap:\n${suites.stdout}${suites.stderr}`);

  const again = cli("--url", LIVE_URL);
  assert.equal(again.code, 0, again.out);
  assert.match(again.out, /Summary: 0 of 7 references updated in 0 of 6 files; .*unchanged; build passed\./, "running it twice changes nothing");

  const back = cli("--url", LOCAL_URL);
  assert.equal(back.code, 0, back.out);
  assert.deepEqual(snapshot(), local, "tree is identical to the local default after swapping back");
});

test("a missing or repeated reference stops the run before anything is written", () => {
  const file = join(copy, "site/js/site-data.js");
  const original = readFileSync(file, "utf8");
  const origin = currentOrigin();
  try {
    writeFileSync(file, original.replace(`url: "${origin}/"`, `link: "elsewhere"`));
    const start = snapshot();
    const missing = cli("--url", "https://missing.example");
    assert.equal(missing.code, 1, missing.out);
    assert.match(missing.out, /Nothing was changed/);
    assert.match(missing.out, /site\/js\/site-data\.js: expected exactly 1 PARTNER\.url, found 0/);
    assert.deepEqual(snapshot(), start, "no other file was changed");
    const dry = cli("--url", "https://missing.example", "--dry-run");
    assert.equal(dry.code, 1, "a dry run reports the same problem");
  } finally { writeFileSync(file, original); }

  const html = join(copy, "site/index.html");
  const page = readFileSync(html, "utf8");
  try {
    const link = `<a href="${origin}/">Prairie Glass &amp; Ceramic</a>`;
    writeFileSync(html, page.replace(link, `${link} ${link}`));
    const start = snapshot();
    const repeated = cli("--url", "https://repeated.example");
    assert.equal(repeated.code, 1, repeated.out);
    assert.match(repeated.out, /site\/index\.html: expected exactly 1 visible partner link, found 2/);
    assert.deepEqual(snapshot(), start, "no other file was changed");
  } finally { writeFileSync(html, page); }
});

test("an extra mention of the old address that the script does not list stops the run", () => {
  const file = join(copy, "site/script.js");
  const original = readFileSync(file, "utf8");
  try {
    writeFileSync(file, `${original}\n// see ${currentOrigin()}/prices\n`);
    const start = snapshot();
    const { code, out } = cli("--url", "https://stray.example");
    assert.equal(code, 1, out);
    assert.match(out, /Nothing was changed/);
    assert.match(out, /site\/script\.js: 1 more mention/);
    assert.deepEqual(snapshot(), start, "no file was changed");
  } finally { writeFileSync(file, original); }
});

test("a failed build puts every file back and exits 1", () => {
  const file = join(copy, "package.json");
  const original = readFileSync(file, "utf8");
  try {
    const pkg = JSON.parse(original);
    pkg.scripts.build = "node -e \"process.exit(3)\"";
    writeFileSync(file, JSON.stringify(pkg, null, 2));
    const start = snapshot();
    const { code, out } = cli("--url", "https://build-fails.example");
    assert.equal(code, 1, out);
    assert.match(out, /"npm run build" failed \(exit 3\)/);
    assert.match(out, /The files were put back as they were\./);
    assert.deepEqual(snapshot(), start, "no file was left changed");
  } finally { writeFileSync(file, original); }
});
