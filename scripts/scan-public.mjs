#!/usr/bin/env node
// Scan tracked files for content that should not be public.
// Prints file, line and category only. Never prints the matched text.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const CHAT_ROLES = new Set(["user", "assistant", "system", "human", "tool"]);

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);

const binary = /\.(png|jpe?g|gif|webp|pdf|zip|ico|mp4|woff2?|ttf)$/i;
const vendored = /(^|\/)runtime\//;

function isInternalHostname(line, file) {
  const host = String.raw`[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9-]+)*`;
  const end = String.raw`(?![A-Za-z0-9_-]|\.[A-Za-z0-9_-])`;
  const local = host + String.raw`\.local` + end;
  const privateNetwork = host + String.raw`\.ts\.net` + end;
  if (new RegExp(String.raw`\b` + privateNetwork, "i").test(line)) return true;

  // URLs, quoted strings and email domains identify hosts even in source code.
  const delimited = new RegExp(String.raw`(?:@|//|["'\x60])` + local, "i");
  if (delimited.test(line)) return true;

  // In prose, unquoted .local names are hostnames. In code, .local is often a property.
  if (!/\.(?:[cm]?js|ts|tsx|jsx|css|html)$/i.test(file)) {
    return new RegExp(String.raw`\b` + local, "i").test(line);
  }
  return false;
}

const rules = [
  { name: "local-home-path", re: /\/Users\/[A-Za-z0-9._-]+|\/home\/[A-Za-z0-9._-]+|[A-Z]:\\Users\\[A-Za-z0-9._-]+/i },
  { name: "mounted-volume-path", re: /\/Volumes\/[A-Za-z0-9._-]/ },
  { name: "chat-or-transcript-file", file: /(^|\/)([^/]*chat|[^/]*transcript)[^/]*\.(json|jsonl|txt|md|html|csv|log)$|(^|\/)room(-\d+)?\.json$|(^|\/)conversations?\.jsonl?$/i },
  { name: "internal-folder", file: /^internal\// },
  { name: "internal-hostname", custom: isInternalHostname },
  { name: "private-ip", re: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})\b/ },
  { name: "secret-shape", re: /ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "personal-gmail", re: /[A-Za-z0-9._%+-]+@gmail\.com/i, skipVendored: true },
];

function isChatMessage(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const text = value.content ?? value.messages;
  const hasContent = typeof text === "string" || Array.isArray(text);
  if (!hasContent) return false;
  if (typeof value.role === "string" && CHAT_ROLES.has(value.role.toLowerCase())) return true;
  return typeof value.senderType === "string" && (typeof value.senderId === "string" || typeof value.senderName === "string");
}

function containsChat(value) {
  const stack = [value];
  while (stack.length) {
    const current = stack.pop();
    if (!current || typeof current !== "object") continue;
    if (isChatMessage(current)) return true;
    for (const child of Object.values(current)) {
      if (child && typeof child === "object") stack.push(child);
    }
  }
  return false;
}

function hasChatJson(text) {
  const patterns = [
    // Role followed by content in the same object.
    /\\?"role\\?"\s*:\s*\\?"(?:user|assistant|system|human|tool)\\?"\s*,\s*\\?"content\\?"\s*:\s*[\\]*["\[]/i,
    // Content followed by role in the same object.
    /\\?"content\\?"\s*:\s*(?:"(?:[^"\\]|\\.)*"|\[(?:[^\[\]]|\[[^\[\]]*\])*\])\s*,\s*\\?"role\\?"\s*:\s*\\?"(?:user|assistant|system|human|tool)\\?"/is,
  ];
  if (patterns.some((pattern) => pattern.test(text))) return true;

  const trimmed = text.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return false;
  try {
    return containsChat(JSON.parse(trimmed));
  } catch {
    return trimmed.split(/\r?\n/).some((line) => {
      const candidate = line.trim();
      if (!candidate.startsWith("{") && !candidate.startsWith("[")) return false;
      try { return containsChat(JSON.parse(candidate)); } catch { return false; }
    });
  }
}

let findings = 0;
function report(name, file, line) {
  console.log(name + "\t" + file + (line ? ":" + line : ""));
  findings++;
}

for (const file of files) {
  for (const rule of rules) {
    if (rule.file && rule.file.test(file)) report(rule.name, file);
  }
  if (binary.test(file)) continue;
  let text;
  try { text = readFileSync(file, "utf8"); } catch { continue; }
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    for (const rule of rules) {
      if (rule.custom) {
        if (rule.custom(lines[i], file)) report(rule.name, file, i + 1);
        continue;
      }
      if (!rule.re) continue;
      if (rule.skipVendored && vendored.test(file)) continue;
      if (rule.re.test(lines[i])) report(rule.name, file, i + 1);
    }
  }
  if (hasChatJson(text)) report("chat-json", file);
}

if (findings) {
  console.error("scan-public: " + findings + " finding(s). Matched text is not printed.");
  process.exit(1);
}
console.log("scan-public: clean (" + files.length + " tracked files)");
