#!/usr/bin/env node
// Point the Northgate site at its Prairie Glass & Ceramic partner: one command changes every
// place the partner address is written, then rebuilds the generated network file.
//
//   node scripts/set-partner-url.mjs --url https://<partner host>      (hosted partner)
//   node scripts/set-partner-url.mjs --url http://127.0.0.1:8092       (local default)
//   add --dry-run to print the changes without writing anything
//
// No dependencies. Nothing is written unless every expected reference is found exactly once.
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

export const LOCAL_URL = "http://127.0.0.1:8092";
export const GENERATED = "site/northgate_detailing.network.json";
const NETWORK = "prairie_glass";
const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"]; // same list as tools/build_network.mjs
const ORIGIN = String.raw`https?://[^"'\s/]+`;

// Every hand-written partner reference: [file, what it is, regex source before the origin, after it].
export const TARGETS = [
  ["site/northgate_detailing.hocon", "link_labels key", String.raw`"`, String.raw`/${NETWORK}": "Prairie Glass & Ceramic"`],
  ["site/northgate_detailing.hocon", "tools entry", String.raw`"tools": \["`, String.raw`/${NETWORK}"\]`],
  ["site/agent-manifest.json", "allowed_peers origin", String.raw`"allowed_peers": \[\s*"`, String.raw`"\s*\]`],
  ["site/js/site-data.js", "PARTNER.url", String.raw`static PARTNER = \{[^}\n]*\burl: "`, String.raw`/"`],
  ["site/index.html", "visible partner link", String.raw`<a href="`, String.raw`/">Prairie Glass &amp; Ceramic</a>`],
  ["site/tests/page.test.mjs", "expected link_labels key", String.raw`net\.link_labels\["`, String.raw`/${NETWORK}"\]`],
  ["partner/prairie-glass-ceramic/tests/partner.test.mjs", "expected partner origin", String.raw`const partnerOrigin = "`, String.raw`";`],
];

/**
 * Turn what the user typed into the partner origin, or throw with a plain reason.
 * The partner network lives at <origin>/prairie_glass, so only an origin is accepted.
 */
export function normalizePartnerUrl(input) {
  const raw = String(input ?? "").trim();
  if (!raw) throw new Error("--url is required, such as --url https://partner.example or --url " + LOCAL_URL);
  let url;
  try { url = new URL(raw); } catch { throw new Error(`"${raw}" is not a valid URL.`); }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`"${raw}" must start with https:// (or http:// for a local address).`);
  if (url.username || url.password) throw new Error("The URL must not contain a user name or password.");
  if (raw.includes("?") || raw.includes("#")) throw new Error("The URL must not contain a query or a #.");
  if (url.pathname.replace(/\/+$/, "") !== "") throw new Error(`Give only the site address, without a path: ${url.origin}`);
  if (url.protocol === "http:" && !LOOPBACK_HOSTS.includes(url.hostname)) throw new Error(`Use https for ${url.hostname}. Plain http is only allowed for ${LOOPBACK_HOSTS.join(", ")}.`);
  return url.origin; // lower-case scheme and host, default port dropped, no trailing slash
}

const lineOf = (text, index) => text.slice(0, index).split("\n").length;
const lineAt = (text, n) => text.split("\n")[n - 1].trim();
const countOf = (text, needle) => text.split(needle).length - 1;

function textFiles(root, dir, out = []) {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) { if (entry.name !== "runtime" && entry.name !== "node_modules") textFiles(root, rel, out); }
    else if (/\.(hocon|json|js|mjs|html|css|md|yaml|yml|txt)$/.test(entry.name)) out.push(rel);
  }
  return out;
}

/**
 * Work out every edit without writing. Throws when a reference is missing, repeated, or when
 * the old address also appears somewhere this script does not know about.
 * :return: { origin, previous, edits: [{file, what, line, from, before, after}], files: Map(file -> {old, next}) }
 */
export function planEdits(root, origin) {
  const files = new Map();
  const edits = [];
  const problems = [];
  for (const [file, what, before, after] of TARGETS) {
    if (!files.has(file)) {
      if (!existsSync(join(root, file))) { problems.push(`${file}: file not found (${what}).`); continue; }
      const old = readFileSync(join(root, file), "utf8");
      files.set(file, { old, next: old });
    }
    const entry = files.get(file);
    const re = new RegExp(`(${before})(${ORIGIN})(${after})`, "g");
    const found = [...entry.old.matchAll(re)];
    if (found.length !== 1) { problems.push(`${file}: expected exactly 1 ${what}, found ${found.length}.`); continue; }
    const [, , from] = found[0];
    const line = lineOf(entry.old, found[0].index + found[0][1].length);
    entry.next = entry.next.replace(new RegExp(`(${before})(${ORIGIN})(${after})`, "g"), (m, b, o, a) => b + origin + a);
    edits.push({ file, what, line, from });
  }
  if (problems.length) throw new Error("Nothing was changed. The expected partner references were not all found:\n  " + problems.join("\n  "));
  for (const edit of edits) {
    edit.before = lineAt(files.get(edit.file).old, edit.line);
    edit.after = lineAt(files.get(edit.file).next, edit.line);
  }
  // A reference this script does not list would be left behind; stop before writing.
  const previous = [...new Set(edits.map((e) => e.from))];
  const strays = [];
  for (const old of previous.filter((p) => p !== origin)) {
    for (const file of [...textFiles(root, "site"), ...textFiles(root, "partner")]) {
      if (file === GENERATED) continue;
      const text = files.has(file) ? files.get(file).next : readFileSync(join(root, file), "utf8");
      const left = countOf(text, old);
      if (left > 0) strays.push(`${file}: ${left} more mention(s) of ${old} that this script does not know how to change.`);
    }
  }
  if (strays.length) throw new Error("Nothing was changed. Add these to TARGETS in scripts/set-partner-url.mjs first:\n  " + strays.join("\n  "));
  return { origin, previous, edits, files };
}

function changedLines(oldText, newText) {
  const a = oldText.split("\n");
  const b = newText.split("\n");
  if (a.length !== b.length) return [`  (rebuilt: ${a.length} lines -> ${b.length} lines)`];
  const out = [];
  a.forEach((line, i) => { if (line !== b[i]) out.push(`  line ${i + 1}`, `    - ${line.trim()}`, `    + ${b[i].trim()}`); });
  return out;
}

/** Run the swap in `root`. Returns the process exit code; prints through `log`. */
export function run(argv, { root, log = console.log } = {}) {
  let values;
  try {
    ({ values } = parseArgs({ args: argv, options: { url: { type: "string" }, "dry-run": { type: "boolean", default: false }, help: { type: "boolean", short: "h", default: false } } }));
  } catch (error) {
    log(`ERROR: ${error.message}`);
    return 2;
  }
  if (values.help) {
    log("Usage: node scripts/set-partner-url.mjs --url <https://partner-host | " + LOCAL_URL + "> [--dry-run]");
    return 0;
  }
  let plan;
  try {
    plan = planEdits(root, normalizePartnerUrl(values.url));
  } catch (error) {
    log(`ERROR: ${error.message}`);
    return error.message.startsWith("Nothing was changed") ? 1 : 2;
  }
  const { origin, previous, edits, files } = plan;
  const dryRun = values["dry-run"];
  const changed = edits.filter((e) => e.from !== origin);
  log(`${dryRun ? "DRY RUN, nothing is written. " : ""}Partner address: ${previous.join(", ")} -> ${origin}`);
  for (const edit of edits) {
    log(`${edit.file}:${edit.line}  ${edit.what}`);
    if (edit.from === origin) log("    (already set)");
    else { log(`    - ${edit.before}`); log(`    + ${edit.after}`); }
  }
  if (dryRun) {
    log(`${GENERATED}  generated file, "npm run build" would rewrite it`);
    log(`Summary: ${changed.length} of ${edits.length} references in ${files.size} files would change. No file was written and no build was run.`);
    return 0;
  }

  const generatedPath = join(root, GENERATED);
  const generatedBefore = existsSync(generatedPath) ? readFileSync(generatedPath, "utf8") : "";
  const write = (pick) => { for (const [file, entry] of files) if (entry.old !== entry.next) writeFileSync(join(root, file), entry[pick]); };
  const build = () => spawnSync("npm", ["run", "build"], { cwd: root, encoding: "utf8", shell: process.platform === "win32" });
  write("next");
  const built = build();
  const generatedAfter = built.status === 0 && existsSync(generatedPath) ? readFileSync(generatedPath, "utf8") : "";
  const ref = `${origin}/${NETWORK}`;
  let failure = null;
  if (built.status !== 0) failure = `"npm run build" failed (exit ${built.status}):\n${built.stdout || ""}${built.stderr || built.error?.message || ""}`;
  else if (!generatedAfter.includes(`"${ref}": "Prairie Glass & Ceramic"`) || countOf(generatedAfter, `"${ref}"`) !== 2) failure = `${GENERATED} does not point at ${ref} after the build.`;
  else if (previous.some((old) => old !== origin && generatedAfter.includes(old))) failure = `${GENERATED} still mentions the old address after the build.`;
  if (failure) {
    // Put the hand-written files back so the tree is never left half changed.
    write("old");
    build();
    log(`ERROR: ${failure}`);
    log("The files were put back as they were.");
    return 1;
  }
  log(`${GENERATED}  generated by "npm run build"`);
  const generatedDiff = changedLines(generatedBefore, generatedAfter);
  for (const line of generatedDiff.length ? generatedDiff : ["    (unchanged)"]) log(line);
  const touched = [...files].filter(([, entry]) => entry.old !== entry.next).length;
  log(`Summary: ${changed.length} of ${edits.length} references updated in ${touched} of ${files.size} files; ${GENERATED} ${generatedBefore === generatedAfter ? "unchanged" : "rebuilt"}; build passed.`);
  log("Next: npm test && npm run check");
  return 0;
}

const invoked = process.argv[1] && existsSync(process.argv[1]) && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url;
if (invoked) {
  process.exitCode = run(process.argv.slice(2), { root: fileURLToPath(new URL("..", import.meta.url)) });
}
