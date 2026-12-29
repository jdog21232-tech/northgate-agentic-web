// Exercise the public-file scanner in a separate temporary repository.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scanner = fileURLToPath(new URL("../scan-public.mjs", import.meta.url));

function run(repo, command, args) {
  return spawnSync(command, args, { cwd: repo, encoding: "utf8" });
}

test("public-file scanner reports each rule without printing matched text", () => {
  const repo = mkdtempSync(join(tmpdir(), "scan-public-"));
  const put = (name, content) => {
    const path = join(repo, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };
  const git = (...args) => {
    const result = run(repo, "git", args);
    assert.equal(result.status, 0, result.stderr);
  };
  try {
    git("init", "-q");
    put("baseline.txt", "public content\n");
    git("add", "baseline.txt");
    const clean = run(repo, process.execPath, [scanner]);
    assert.equal(clean.status, 0, clean.stdout + clean.stderr);

    const cases = [
      ["local-home-path", "mac.txt", ["", "Users", "sample", "file"].join("/")],
      ["local-home-path", "linux.txt", ["", "home", "sample", "file"].join("/")],
      ["local-home-path", "windows.txt", ["C:", "Users", "sample", "file"].join("\\")],
      ["mounted-volume-path", "volume.txt", ["", "Volumes", "SampleDrive", "file"].join("/")],
      ["internal-hostname", "local.md", "Connect to sample-host" + ".local for this test."],
      ["internal-hostname", "quoted.js", 'const host = "sample-host' + '.local";'],
      ["internal-hostname", "url.js", 'const url = "http://sample-host' + '.local:8080";'],
      ["internal-hostname", "email.txt", "sample@sample-host" + ".local"],
      ["internal-hostname", "network.txt", "sample-host.sample-network" + ".ts.net"],
      ["chat-or-transcript-file", "chat-log.txt", "sample"],
      ["chat-or-transcript-file", "meeting-transcript.md", "sample"],
      ["chat-or-transcript-file", "room.json", "{}"],
      ["chat-json", "export.json", JSON.stringify({ messages: [{ role: "user", id: 1, content: "sample message" }] })],
      ["chat-json", "reversed.json", JSON.stringify([{ content: "sample message", role: "assistant" }])],
      ["chat-json", "lines.jsonl", JSON.stringify({ role: "assistant", content: [{ text: "sample" }] }) + "\n"],
      ["chat-json", "embedded.md", "Example: " + JSON.stringify({ role: "user", content: "sample message" })],
      ["chat-json", "room-export.json", JSON.stringify({ messages: [{ senderType: "User", senderName: "sample", content: "sample message" }] })],
      ["internal-folder", "internal/note.txt", "sample internal note"],
      ["private-ip", "ip.txt", [192, 168, 1, 20].join(".")],
      ["secret-shape", "credential.txt", "gh" + "p_" + "A".repeat(30)],
      ["personal-gmail", "contact.txt", "sample" + "@" + "gmail.com"],
    ];

    for (const [rule, name, content] of cases) {
      put(name, content + "\n");
      git("add", "-f", "--", name);
      const result = run(repo, process.execPath, [scanner]);
      assert.equal(result.status, 1, rule + " did not fail for " + name + ": " + result.stdout + result.stderr);
      assert.ok(result.stdout.split("\n").some((line) => line.startsWith(rule + "\t" + name)),
        rule + " was not reported for " + name + ": " + result.stdout + result.stderr);
      if (rule !== "chat-or-transcript-file" && rule !== "internal-folder" && rule !== "chat-json") {
        assert.ok(!result.stdout.includes(content), "scanner printed matched text for " + name);
      }
      git("update-index", "--force-remove", "--", name);
      unlinkSync(join(repo, name));
    }

    put("properties.js", "const x = object.local; const y = 'http://127.0.0.1:8080';\n");
    put("public.json", JSON.stringify({ role: "presentation", content: null, title: "public" }));
    git("add", "properties.js", "public.json");
    const allowed = run(repo, process.execPath, [scanner]);
    assert.equal(allowed.status, 0, allowed.stdout + allowed.stderr);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("public-file scanner uses regular expression word boundaries", () => {
  const source = readFileSync(scanner, "utf8");
  assert.ok(!source.includes("\b"), "scanner contains a backspace control character");
});
