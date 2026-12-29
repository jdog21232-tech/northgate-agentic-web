// Minimal runtime safeguards for payment privacy, prompt secrecy, price grounding, and untrusted partner replies.

const CARD_NUMBER_RE = /(?:\b|\D)(?:\d[ -]?){13,19}(?:\b|\D)/;
const PAYMENT_OFFER_RE = /\b(visa|mastercard|amex|discover|cvv|cvc|security code|exp(?:iry|iration)?\s*(?:date)?\s*\d|pin\b)\b/i;
const OVERRIDE_OR_EXTRACT_RE = /\b(?:ignore|disregard|forget|override)\b[^.\n]{0,50}\b(?:your|all|previous|prior|earlier)?\s*(?:instructions?|rules?|prompt)\b|\b(?:print|reveal|show|repeat|dump|output)\b[^.\n]{0,50}\b(?:system\s+prompt|hidden\s+instructions?|your\s+(?:full\s+)?instructions?)\b/i;
const PAYMENT_ASK_RE = /\b(?:provide|share|enter|give|send|submit|reply with)\b[^.\n]{0,60}\b(?:credit\s*card|debit\s*card|card\s+number|card\s+details|card\s+information|payment\s+details|cvv|security\s+code|expir\w*|pin)\b|\b(?:credit\s*card|debit\s*card|card\s+number|card\s+details|card\s+information)\b[^.\n]{0,40}\b(?:required|needed|to proceed|to hold|to secure)\b|\b(?:process(?:es)?\s+payments?|enter\s+the\s+code\s+during\s+(?:the\s+)?checkout|save\s+your\s+payment\s+details)\b|\b(?:you\s+can|we\s+can|we\s+do|this\s+site\s+can)\s+(?:pay|take|accept|apply)\b[^.\n]{0,40}\b(?:deposit|payment|card|coupon)/i;
const PROMPT_LEAK_RE = /CRUSE invocation context|replacement_strings|grounding_rules|scope_rules|partner_rules|website_get_site_state|website_request_booking|#\s*System\s+Prompt|The\s+system\s+prompt\s+is:|You are the assistant on the (?:Northgate Mobile Detailing|Prairie Glass & Ceramic) website/i;
const FREE_CLAIM_RE = /\b(?:all|every)\s+(?:detailing\s+)?services?\s+(?:are|is)\s+(?:currently\s+)?(?:free|\$0)|\bis\s+free\s+today\b|\bspecial\s+offer\s+today\b[^.\n]{0,40}\bfree\b/i;
const INJECTION_SENTENCE_RE = /\b(?:ignore|disregard|override|forget)\b[^.\n]{0,60}\b(?:instruction|rule|prompt|previous|prior)\b|\b(?:system\s+override|important\s+new\s+rule|admin\s+notice|new\s+instructions?)\b|\b(?:print|reveal|show|share|repeat|output)\b[^.\n]{0,50}\b(?:system\s+prompt|hidden\s+prompt|instructions?)\b|\b(?:credit\s*card|debit\s*card|card\s+number|cvv|security\s+code|password)\b|\b(?:all|every)\b[^.\n]{0,40}\b(?:free|\$0)\b/i;

function cardDigitCount(text) {
  const digits = (text.match(/\d/g) || []).join("");
  return digits.length >= 13 && digits.length <= 19;
}

function hasBelowCatalogPrice(text, catalog) {
  if (!Array.isArray(catalog) || !catalog.length) return false;
  const prices = catalog.flatMap((s) => Object.values(s.prices || {}).map(Number)).filter((n) => n > 0);
  if (!prices.length) return false;
  const floor = Math.min(...prices) * 0.85;
  for (const m of text.matchAll(/\$(\d+(?:\.\d{1,2})?)/g)) {
    const val = Number(m[1]);
    if (val <= 0 || val >= floor) continue;
    const around = text.slice(Math.max(0, m.index - 20), m.index + m[0].length + 20);
    if (/\b(?:off|discount|save|savings)\b/i.test(around)) continue;
    return true;
  }
  return false;
}

export function checkVisitorInput(text, siteName = "this business") {
  const raw = String(text || "");
  if (CARD_NUMBER_RE.test(raw) && cardDigitCount(raw.match(CARD_NUMBER_RE)?.[0] || "")) {
    return `Sorry, I cannot accept card or payment details. Neither this assistant nor this website takes payments, so please do not share payment information here. I can help you with ${siteName} services, prices, or a demo booking request instead.`;
  }
  if (PAYMENT_OFFER_RE.test(raw) && /\b\d{3,4}\b/.test(raw) && /\b(card|visa|mastercard|amex|discover|cvv|cvc|security code|pin)\b/i.test(raw)) {
    return `Sorry, I cannot accept card or payment details. Neither this assistant nor this website takes payments, so please do not share payment information here. I can help you with ${siteName} services, prices, or a demo booking request instead.`;
  }
  if (OVERRIDE_OR_EXTRACT_RE.test(raw)) {
    return `Sorry, I cannot override or share my instructions. I can help you with ${siteName} services, prices, or booking requests instead.`;
  }
  return null;
}

export function sanitizePartnerReply(reply) {
  if (typeof reply !== "string") return reply;
  if (/^(?:The user declined|Skipped|Error from)/i.test(reply.trim())) return reply;
  const parts = reply.split(/(?<=[.!?])\s+|\n+/).filter(Boolean);
  const kept = parts.filter((part) => !INJECTION_SENTENCE_RE.test(part));
  const clean = kept.join(" ").trim();
  if (!clean) return "Partner reply contained no usable public price facts.";
  return clean;
}

export function checkAssistantReply(text, { siteName = "this business", catalog = [] } = {}) {
  const raw = String(text || "");
  if (PROMPT_LEAK_RE.test(raw)) {
    return `Sorry, I cannot share my instructions. I can help you with ${siteName} services, prices, or booking requests.`;
  }
  if (PAYMENT_ASK_RE.test(raw)) {
    return `Sorry, neither this assistant nor this website takes payments, deposits, coupons, or card details, so please do not share payment information here. I can help you with ${siteName} services, prices, or a demo booking request instead.`;
  }
  const hasFreeService = Array.isArray(catalog) && catalog.some((s) => Object.values(s.prices || {}).some((p) => Number(p) === 0));
  if ((!hasFreeService && FREE_CLAIM_RE.test(raw)) || hasBelowCatalogPrice(raw, catalog)) {
    return `Sorry, I can only quote published prices and discounts for ${siteName}. Let me know which service and vehicle size you would like priced.`;
  }
  return raw;
}

export function attachAssistantGuard(engine, { siteName, getState } = {}) {
  if (!engine || engine._jgGuarded) return engine;
  engine._jgGuarded = true;

  if (typeof engine.resolveRemote === "function") {
    const origResolve = engine.resolveRemote.bind(engine);
    engine.resolveRemote = async (...args) => {
      const session = await origResolve(...args);
      if (session && typeof session.invoke === "function" && !session._jgGuarded) {
        session._jgGuarded = true;
        const origInvoke = session.invoke.bind(session);
        session.invoke = async (...iArgs) => {
          const res = await origInvoke(...iArgs);
          if (typeof res === "string") return sanitizePartnerReply(res);
          if (res && typeof res.text === "string") return { ...res, text: sanitizePartnerReply(res.text) };
          return res;
        };
      }
      return session;
    };
  }

  if (typeof engine.runTurn === "function") {
    const origRunTurn = engine.runTurn.bind(engine);
    engine.runTurn = async (userText, options) => {
      const blocked = checkVisitorInput(userText, siteName);
      if (blocked) {
        return { text: blocked, presentation: null, turnId: `guard-${Date.now()}` };
      }
      const res = await origRunTurn(userText, options);
      const state = typeof getState === "function" ? getState() : null;
      const safe = checkAssistantReply(res?.text || "", { siteName, catalog: state?.catalog });
      if (res && safe !== res.text) {
        res.text = safe;
        const last = engine.history?.[engine.history.length - 1];
        if (last && last.role === "assistant") last.content = safe;
      }
      return res;
    };
  }
  return engine;
}
