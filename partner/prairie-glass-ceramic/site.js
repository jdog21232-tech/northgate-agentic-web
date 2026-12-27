// Modified from the cognizant-ai-labs/agentic-web agentify-website template (Apache-2.0).
// Mounts the Prairie Glass & Ceramic browser runtime and registers kit page actions.
import { mountAgent } from "./runtime/embed.js";
import { registerActions } from "./site-actions.js";
import { PartnerApp } from "./script.js";

async function start() {
  const host = document.getElementById("agent-app");
  const status = document.getElementById("assistant-status");
  if (!host || !status) return;
  try {
    const siteBase = new URL(".", import.meta.url).href;
    const booted = await mountAgent(host, {
      manifestUrl: new URL("agent-manifest.json", siteBase).href,
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    if (PartnerApp.desk) registerActions(booted.actions, PartnerApp.desk);
    const needsKey = !booted.engine.mockLLM && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
    status.textContent = needsKey
      ? "Assistant needs your AI provider key. Add it in AI model settings below."
      : "Assistant connected to this page.";
  } catch {
    status.textContent = "Assistant could not start. You can still use the page directly.";
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
}
