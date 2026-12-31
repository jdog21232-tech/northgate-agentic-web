// Modified from the cognizant-ai-labs/agentic-web agentify-website template (Apache-2.0).
// Mounts the Prairie Glass & Ceramic browser runtime. The runtime loads site-actions.js
// itself, because agent-manifest.json names it as the actions module.
import { attachChatPersistence } from "./chat-log.js";
import { attachAssistantGuard } from "./assistant-guard.js";
import { PartnerApp } from "./script.js";

// Northgate Mobile Detailing published catalog prices, so a partner reply can quote them.
const NORTHGATE_PRICES = [40, 45, 50, 55, 60, 65, 70, 85, 95, 110, 115, 145];

let defaultConsent = null;

/**
 * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
 * Focus the card while it waits, then put focus back in the chat.
 *
 * :param info: What the card shows, such as the partner's label and host and the request.
 * :return: The card's answer, unchanged: "allow", "always" or "decline".
 */
export async function consent(info) {
  const answer = defaultConsent(info);
  focusConsentCard();
  const decision = await answer;
  keepFocusInChat();
  return decision;
}

function focusConsentCard() {
  const cards = document.querySelectorAll("#ns-msgs .ns-consent");
  const card = cards[cards.length - 1];
  const title = card ? card.querySelector(".ns-consent-title") : null;
  if (!title) {
    return;
  }
  card.setAttribute("role", "group");
  card.setAttribute("aria-label", title.textContent);
  const active = document.activeElement;
  if (active && active !== document.body && !active.closest("#agent-app")) {
    return;
  }
  title.tabIndex = -1;
  title.focus();
}

function keepFocusInChat() {
  if (document.activeElement === document.body || document.activeElement === null) {
    document.querySelector("#ns-input")?.focus();
  }
}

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
    defaultConsent = booted.engine.onConsent;
    booted.engine.onConsent = consent;
    const needsKey = !booted.engine.mockLLM && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
    // The chat and its badge already explain when an API key is missing.
    status.textContent = "";
    attachAssistantGuard(booted.engine, { siteName: "Prairie Glass & Ceramic", getState: () => PartnerApp.desk?.getState?.(), extraPrices: NORTHGATE_PRICES });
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
