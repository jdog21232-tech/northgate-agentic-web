// Keeps the assistant chat log for the life of this tab, including reloads.
// Uses sessionStorage only. Never stores API keys. Restores text with textContent.

const STORE_KEY = "jg-assistant-chat-v1";
const MAX_MESSAGES = 80;

const KEY_PATTERNS = [
  /\bsk-ant-[A-Za-z0-9_-]{8,}/g,
  /\bsk-[A-Za-z0-9_-]{8,}/g,
  /\bAIza[0-9A-Za-z_-]{10,}/g,
  /\bgsk_[A-Za-z0-9]{8,}/g,
  /\bxai-[A-Za-z0-9]{8,}/g,
  /\bsk-or-v1-[A-Za-z0-9]{8,}/g,
];

export function scrubSecrets(text, configuredKey) {
  let out = String(text ?? "");
  const key = typeof configuredKey === "string" ? configuredKey.trim() : "";
  if (key && key !== "demo" && key.length >= 6) out = out.split(key).join("[key removed]");
  for (const re of KEY_PATTERNS) out = out.replace(re, "[key removed]");
  return out;
}

function storage() {
  try { return window.sessionStorage; } catch { return null; }
}

function configuredKey(engine) {
  const fromEngine = engine && typeof engine.byokKey === "string" ? engine.byokKey : "";
  let typed = "";
  try { typed = document.getElementById("ns-key")?.value || ""; } catch { typed = ""; }
  return [fromEngine, typed].filter((k) => k && k !== "demo").sort((a, b) => b.length - a.length)[0] || "";
}

function readStore() {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(STORE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.messages)) return null;
    return data;
  } catch { return null; }
}

function writeStore(data) {
  const store = storage();
  if (!store) return;
  try { store.setItem(STORE_KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ }
}

function clearStore() {
  const store = storage();
  if (!store) return;
  try { store.removeItem(STORE_KEY); } catch { /* ignore */ }
}

function snapshot(msgs, engine) {
  const key = configuredKey(engine);
  const messages = [];
  for (const el of msgs.children) {
    if (el.classList?.contains("ns-turn-status")) continue;
    if (el.getAttribute?.("data-guided-demo") === "true") continue;
    const cls = el.classList?.contains("user") ? "user" : "bot";
    const text = scrubSecrets(el.textContent || "", key).trim();
    if (!text) continue;
    messages.push({ cls, text });
    if (messages.length >= MAX_MESSAGES) break;
  }
  const history = Array.isArray(engine?.history)
    ? engine.history
      .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string")
      .slice(-24)
      .map((t) => ({ role: t.role, content: scrubSecrets(t.content, key) }))
    : [];
  return { messages, history };
}

function restoreMessages(msgs, saved) {
  const demo = [...msgs.children].filter((el) => el.getAttribute?.("data-guided-demo") === "true");
  msgs.replaceChildren();
  for (const item of saved.messages) {
    const el = document.createElement("div");
    el.className = "ns-msg " + (item.cls === "user" ? "user" : "bot");
    el.textContent = String(item.text ?? "");
    msgs.appendChild(el);
  }
  for (const el of demo) msgs.appendChild(el);
  msgs.scrollTop = msgs.scrollHeight;
}

function shortenSetupWarnings() {
  const msgs = document.getElementById("ns-msgs");
  if (!msgs) return;
  for (const el of msgs.children) {
    if (el.children.length) continue;
    const text = el.textContent || "";
    if (text.includes("To start,") && text.trim().startsWith("⚠")) {
      el.textContent = "⚠ Add your AI provider key in AI model settings.";
    }
  }
}

function shortenSetupGreeting() {
  const first = document.querySelector("#ns-msgs .ns-msg.bot");
  if (!first || first.children.length) return;
  const text = first.textContent || "";
  const marker = "To start,";
  const at = text.indexOf(marker);
  if (at < 0) return;
  const intro = text.slice(0, at).trim();
  first.textContent = (intro ? intro + "\n" : "") + "Add your AI provider key in AI model settings.";
}

function collapseSettingsForCompactView() {
  const panel = document.querySelector("#agent-app details.assistant-settings");
  if (panel) panel.open = false;
}

function hideRepeatedSetupHint() {
  const hint = document.getElementById("ns-profile-hint");
  if (!hint) return;
  const sync = () => {
    const text = (hint.textContent || "").trim();
    hint.hidden = text.startsWith("To start,");
  };
  sync();
  if (typeof MutationObserver === "function") {
    new MutationObserver(sync).observe(hint, { childList: true, characterData: true, subtree: true });
  }
}

function simplifyAssistantPanel() {
  const root = document.getElementById("agent-app");
  if (!root) return;
  const footer = root.querySelector(".assistant-footer");
  const panel = root.querySelector("details.assistant-settings");
  if (footer && panel && !footer.querySelector(".assistant-utilities")) {
    const utilities = document.createElement("div");
    utilities.className = "assistant-utilities";
    const actions = root.querySelector(".ns-action-status");
    const developer = root.querySelector("#ns-devtoggle");
    // Keep the toolbar compact on desktop; developer controls remain one click away.
    if (actions) utilities.appendChild(actions);
    if (developer) utilities.appendChild(developer);
    footer.appendChild(utilities);
  }

  const body = panel?.querySelector(".ns-settings-body");
  if (!body || body.querySelector(".settings-layout")) return;
  const layout = document.createElement("div");
  layout.className = "settings-layout";
  const connect = document.createElement("div");
  connect.className = "settings-connect";
  const help = body.querySelector(".ns-key-help");
  const advanced = body.querySelector(".ns-settings-advanced");
  const profileHint = body.querySelector("#ns-profile-hint");

  body.prepend(layout);
  layout.appendChild(connect);
  for (const child of [...body.children]) {
    if (child === layout || child === help || child === advanced || child === profileHint) continue;
    connect.appendChild(child);
  }
  if (help) {
    layout.appendChild(help);
    const paragraphs = [...help.children].filter((el) => el.tagName === "P");
    if (paragraphs[0]) paragraphs[0].textContent = "An API key is a private code from an AI provider. It is not your password.";
    if (paragraphs[1]) paragraphs[1].textContent = "Choose a provider to create a key and fill in its recommended settings.";
  }

  // Put the key and its main action together, ahead of the connection alternatives.
  const keyLabel = body.querySelector("#ns-key")?.closest("label");
  const start = body.querySelector(".ns-start-actions");
  const saved = body.querySelector("#ns-profile")?.closest("label");
  const inUse = body.querySelector("#ns-in-use");
  const ordered = [inUse, keyLabel, saved, start].filter(Boolean);
  for (const el of ordered.reverse()) connect.prepend(el);

  for (const hint of [...connect.children].filter((el) => el.classList.contains("ns-hint"))) {
    const text = hint.textContent.trim();
    if (text.startsWith("Connect with Otari:")) {
      hint.textContent = "Otari: sign in to approve a key and set its spending limit and expiry.";
    } else if (text.startsWith("Connect with OpenRouter:")) {
      hint.textContent = "OpenRouter: sign in to approve a key for a free model with a daily limit.";
    }
  }

  const agentsTitle = root.querySelector(".ns-agents > h3");
  if (agentsTitle) agentsTitle.textContent = "Agents";
}

export function attachChatPersistence(engine) {
  if (typeof document === "undefined") return;
  const msgs = document.getElementById("ns-msgs");
  if (!msgs) return;
  hideRepeatedSetupHint();
  shortenSetupWarnings();
  collapseSettingsForCompactView();
  simplifyAssistantPanel();

  const saved = readStore();
  if (saved && saved.messages.length) {
    restoreMessages(msgs, saved);
    if (engine && Array.isArray(saved.history) && saved.history.length && Array.isArray(engine.history) && engine.history.length === 0) {
      const key = configuredKey(engine);
      engine.history = saved.history
        .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string")
        .map((t) => ({ role: t.role, content: scrubSecrets(t.content, key) }));
    }
  } else {
    shortenSetupGreeting();
    writeStore(snapshot(msgs, engine));
  }

  let timer = 0;
  const save = () => {
    timer = 0;
    writeStore(snapshot(msgs, engine));
  };
  const schedule = () => {
    if (timer) return;
    timer = window.setTimeout(save, 50);
  };
  if (typeof MutationObserver === "function") {
    new MutationObserver(() => { shortenSetupWarnings(); schedule(); }).observe(msgs, { childList: true, characterData: true, subtree: true });
  }

  document.getElementById("ns-newchat")?.addEventListener("click", () => {
    clearStore();
    window.setTimeout(() => writeStore(snapshot(msgs, engine)), 0);
  });
}
