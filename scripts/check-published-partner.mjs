// Checks the Northgate files that GitHub Pages publishes (site/, without site/tests) for the
// partner's local address, http://127.0.0.1:8092, or any other loopback partner address.
//
// Default: print a loud warning and exit 0. The Dec 30-31 deploy publishes Pages before
// Render assigns the partner URL, so that first deploy still points at the local address.
// Strict: node scripts/check-published-partner.mjs --strict (or REQUIRE_PUBLIC_PARTNER=1)
// exits 1 when a loopback partner address is still published. Use it after
// npm run set-partner-url, before sharing the site.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = path.join(REPO, "site");
const SKIP = new Set([path.join(SITE, "tests"), path.join(SITE, "runtime")]);
const TEXT = /\.(html|js|mjs|json|hocon|txt|css|webmanifest)$/i;
// Only the partner's local address (port 8092). Other loopback text in the runtime, such as
// provider defaults like http://localhost:11434, is not a partner link.
const LOOPBACK = /https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):8092(?!\d)/gi;

async function walk(dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (SKIP.has(full)) continue;
    if (entry.isDirectory()) await walk(full, out);
    else if (TEXT.test(entry.name)) out.push(full);
  }
  return out;
}

const hits = [];
for (const file of await walk(SITE)) {
  const lines = (await readFile(file, "utf8")).split("\n");
  lines.forEach((line, i) => {
    for (const match of line.matchAll(LOOPBACK)) {
      hits.push(`${path.relative(REPO, file)}:${i + 1}: ${match[0]}`);
    }
  });
}

const strict = process.argv.includes("--strict") || process.env.REQUIRE_PUBLIC_PARTNER === "1";
if (!hits.length) {
  console.log("OK: the published Northgate files name no loopback partner address.");
} else {
  const headline = `The published Northgate files still point at a local partner address (${hits.length} place${hits.length === 1 ? "" : "s"}). Judges cannot reach it.`;
  for (const hit of hits) console.log(`  ${hit}`);
  if (strict) {
    console.error(`ERROR: ${headline} Run npm run set-partner-url with the partner's https URL.`);
    process.exitCode = 1;
  } else {
    console.log(`::warning title=Local partner address::${headline}`);
    console.log(`WARNING: ${headline}`);
    console.log("WARNING: After Render assigns the partner URL, run npm run set-partner-url, then run this check with --strict.");
  }
}
