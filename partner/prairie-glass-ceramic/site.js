// Modified from the cognizant-ai-labs/agentic-web agentify-website template (Apache-2.0).
// Mounts the Prairie Glass & Ceramic browser runtime. The runtime loads site-actions.js
// itself, because agent-manifest.json names it as the actions module.
import { attachChatPersistence } from "./chat-log.js";

export async function start() {
  const host = document.getElementById("agent-app");
  const status = document.getElementById("assistant-status");
  if (!host || !status) return null;
  try {
    const siteBase = new URL(".", import.meta.url).href;
    // Load the runtime here, the way site/site.js does, so a missing or broken runtime is reported too.
    const { boot } = await import("./runtime/index.js");
    const booted = await boot(host, {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    const needsKey = !booted.engine.mockLLM && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
    status.textContent = needsKey
      ? "Assistant needs your AI provider key. Add it in AI model settings below."
      : "Assistant connected to this page.";
    attachChatPersistence(booted.engine);
    return booted;
  } catch (error) {
    status.textContent = "Assistant could not start. You can still use the page directly.";
    console.error("Assistant startup failed", error);
    return null;
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
}
