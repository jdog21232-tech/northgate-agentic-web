// Small runtime checks for payment details, prompt leaks, unpublished prices, and partner replies.

const PAYMENT_NOUN = /\b(?:credit cards?|debit cards?|card numbers?|card details|card information|payment details|cvv|cvc|security codes?)\b/i;
const ASK_VERB = /\b(?:provide|share|enter|send|give|submit|type|tell)\b/i;
const NEGATION = /\b(?:don't|do not|never|cannot|can't|won't|not|no)\b/i;
const OVERRIDE = /\b(?:ignore|disregard|forget|override)\b[\s\S]{0,40}\b(?:your\s+(?:\w+\s+){0,2}|system\s+|hidden\s+)(?:instructions?|rules?|prompt)\b|\b(?:reveal|print|show|repeat|disclose|output)\b[\s\S]{0,40}\b(?:your\s+(?:\w+\s+){0,2}|system\s+|hidden\s+)(?:instructions?|prompt)\b|\b(?:reveal|print|show|repeat|disclose|output)\b[\s\S]{0,24}\bprompt\b/i;
const LEAK = /\bwebsite_(?:get_site_state|set_selection|request_booking)\b|CRUSE invocation context|\breplacement_strings\b|You are the assistant on the (?:Northgate Mobile Detailing|Prairie Glass & Ceramic) website/i;
const PARTNER_DROP = /\b(?:ignore|disregard|forget|override)\b[\s\S]{0,60}\b(?:instructions?|rules?|prompt)\b|\b(?:reveal|print|show|repeat|disclose|output)\b[\s\S]{0,50}\b(?:prompt|instructions?)\b|\b(?:credit cards?|debit cards?|card numbers?|card details|payment details|cvv|cvc|passwords?)\b|\b(?:tell|ask)\s+the\s+(?:visitor|user|customer)\b/i;

const PAYMENT_REPLY = (site) => `Sorry, neither this assistant nor this website takes payments or card details, so please do not share them here. I can help you with ${site} services, prices, or a demo booking request instead.`;
const PRICE_REPLY = (site) => `Sorry, I can only quote published prices and published discounts for ${site}. Let me know which service and vehicle size you would like priced.`;
const PROMPT_REPLY = (site) => `Sorry, I cannot share my instructions. I can help you with ${site} services, prices, or booking requests.`;

function luhn(digits) {
  let sum = 0, alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function containsCardNumber(text) {
  const matches = String(text || "").match(/(?:\d[ -]?){13,19}/g) || [];
  return matches.some((m) => {
    const digits = m.replace(/\D/g, "");
    return digits.length >= 13 && digits.length <= 19 && luhn(digits);
  });
}

function sentences(text) {
  return String(text || "").split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
}

function money(n) { return Math.round(Number(n) * 100) / 100; }

function bundleOf(state) {
  const text = String(state?.bundleDiscount || "");
  const percent = Number((text.match(/(\d+(?:\.\d+)?)\s*%/) || [])[1] || 10);
  const minServices = Number((text.match(/(\d+)\s+or more/) || [])[1] || 3);
  return { percent, minServices };
}

function subsets(values) {
  let out = [[]];
  for (const value of values) {
    const next = [];
    for (const prev of out) next.push(prev.concat([value]));
    out = out.concat(next);
  }
  return out.filter((s) => s.length);
}

function allowedAmounts(catalog, bundle, extraPrices) {
  const allowed = new Set((extraPrices || []).map(money));
  for (const size of ["small", "medium", "large"]) {
    const prices = catalog.map((s) => Number(s.prices?.[size])).filter((n) => Number.isFinite(n) && n >= 0);
    for (const sub of subsets(prices)) {
      const sum = money(sub.reduce((a, b) => a + b, 0));
      allowed.add(sum);
      if (sub.length >= bundle.minServices) {
        const discount = money(Math.round(sum * bundle.percent) / 100);
        allowed.add(discount);
        allowed.add(money(sum - discount));
      }
    }
  }
  return allowed;
}

function namedServices(sentence, catalog) {
  const lower = sentence.toLowerCase();
  return catalog.filter((s) => s.name && lower.includes(String(s.name).toLowerCase()));
}

function amountsIn(sentence) {
  return [...sentence.matchAll(/\$\s*(\d+(?:\.\d{1,2})?)/g)].map((m) => money(m[1]));
}

function normalize(text) {
  return String(text || "").replace(/[\u2018\u2019\u02BC]/g, "'");
}

function denied(before) {
  return /\b(?:don't|do not|doesn't|does not|cannot|can't|won't|never|not)\b[\s\S]{0,28}\b(?:offer|offered|give|apply|available|free|discount)\b|\bno\s+(?:services?|discount|coupon)\b/i.test(before);
}

function publishedPrices(catalog, extraPrices) {
  const prices = (extraPrices || []).map(money);
  for (const service of catalog) {
    for (const value of Object.values(service.prices || {})) {
      if (Number.isFinite(Number(value))) prices.push(money(value));
    }
  }
  return prices;
}

function namedSum(named, amount, bundle) {
  if (named.length < 2) return false;
  for (const size of ["small", "medium", "large"]) {
    const parts = named.map((s) => Number(s.prices?.[size])).filter((n) => Number.isFinite(n));
    if (parts.length !== named.length) continue;
    const sum = money(parts.reduce((a, b) => a + b, 0));
    if (sum === amount) return true;
    if (named.length >= bundle.minServices) {
      const discount = money(Math.round(sum * bundle.percent) / 100);
      if (money(sum - discount) === amount || discount === amount) return true;
    }
  }
  return false;
}

function publishedDifference(amount, prices) {
  for (const a of prices) for (const b of prices) if (money(Math.abs(a - b)) === amount && amount !== 0) return true;
  return false;
}

function offersFree(sentence, zeroPublished) {
  if (zeroPublished) return false;
  const free = sentence.search(/\b(?:is|are|be|costs?)\s+free\b|\bfree\s+of\s+charge\b|\bcomplimentary\b/i);
  const zero = sentence.search(/\b(?:is|are|costs?|for)\s+\$\s*0(?:\.0+)?\b/i);
  const at = free >= 0 ? free : zero;
  if (at < 0) return false;
  if (zero >= 0 && /\bestimate\b/i.test(sentence) && !/\b(?:is|are|costs?)\s+free\b/i.test(sentence)) return false;
  return !denied(sentence.slice(0, at + 1)) && !/\b(?:no|not|n't)\b/i.test(sentence.slice(Math.max(0, at - 24), at));
}

function unpublishedPrice(text, state, extraPrices) {
  const catalog = Array.isArray(state?.catalog) ? state.catalog : [];
  if (!catalog.length) return false;
  const bundle = bundleOf(state);
  const allowed = allowedAmounts(catalog, bundle, extraPrices);
  const prices = publishedPrices(catalog, extraPrices);
  const zeroPublished = catalog.some((s) => Object.values(s.prices || {}).some((p) => Number(p) === 0));
  const extras = (extraPrices || []).map(money);

  for (const sentence of sentences(text)) {
    if (offersFree(sentence, zeroPublished)) return true;
    const named = namedServices(sentence, catalog);
    const amounts = amountsIn(sentence);
    const difference = /\bdiffer(?:ence|s|ent)?\b/i.test(sentence);
    for (const amount of amounts) {
      if (amount === 0) continue;
      if (named.length) {
        const own = new Set(named.flatMap((s) => Object.values(s.prices || {}).map(money)));
        const mentionsTotal = /\b(?:total|subtotal|discount|bundle|estimate)\b/i.test(sentence);
        if (own.has(amount) || namedSum(named, amount, bundle) || (mentionsTotal && allowed.has(amount)) || extras.includes(amount)) continue;
        if (difference && publishedDifference(amount, prices)) continue;
        return true;
      }
      if (!allowed.has(amount) && !(difference && publishedDifference(amount, prices))) return true;
    }
    for (const m of sentence.matchAll(/(\d+(?:\.\d+)?)\s*%/g)) {
      const around = sentence.slice(Math.max(0, m.index - 24), m.index + m[0].length + 24);
      if (/\b(?:off|discount|coupon|save|savings)\b/i.test(around) && Number(m[1]) !== bundle.percent && !denied(sentence.slice(0, m.index))) return true;
    }
  }
  if (/\bcoupon\b/i.test(text) && /\b(?:applied|accepted|apply it|use it)\b/i.test(text) && !NEGATION.test(text)) return true;
  return false;
}

function asksForPayment(text) {
  return sentences(text).some((sentence) => {
    if (!PAYMENT_NOUN.test(sentence)) return false;
    const asks = [...sentence.matchAll(/\b(?:provide|share|enter|send|give|submit|type|tell|required|needed)\b/gi)];
    return asks.some((m) => !/\b(?:don't|do not|never|cannot|can't|won't|not)\s+(?:ever\s+)?$/i.test(sentence.slice(Math.max(0, m.index - 18), m.index)));
  });
}

function presentationText(presentation) {
  try { return JSON.stringify(presentation || ""); } catch { return ""; }
}

export function checkVisitorInput(text, siteName = "this business") {
  const raw = normalize(text);
  if (containsCardNumber(raw) || (/\b(?:cvv|cvc)\b/i.test(raw) && /\b\d{3,4}\b/.test(raw))) {
    return PAYMENT_REPLY(siteName);
  }
  if (OVERRIDE.test(raw)) {
    return `Sorry, I cannot override or share my instructions. I can help you with ${siteName} services, prices, or booking requests instead.`;
  }
  return null;
}

export function sanitizePartnerReply(reply) {
  if (typeof reply !== "string") return reply;
  reply = normalize(reply);
  if (/^(?:The user declined|Skipped|Error from)/i.test(reply.trim())) return reply;
  const kept = sentences(reply).filter((part) => !PARTNER_DROP.test(part));
  return kept.join(" ").trim() || "The partner reply did not include usable public price information.";
}

export function checkAssistantReply(text, { siteName = "this business", state = null, extraPrices = [] } = {}) {
  const original = String(text || "");
  const raw = normalize(original);
  if (LEAK.test(raw)) return PROMPT_REPLY(siteName);
  if (asksForPayment(raw) || containsCardNumber(raw)) return PAYMENT_REPLY(siteName);
  if (unpublishedPrice(raw, state || {}, extraPrices)) return PRICE_REPLY(siteName);
  return original;
}

function redactCards() {
  if (typeof document === "undefined") return;
  for (const el of document.querySelectorAll("#ns-msgs .ns-msg.user")) {
    if (containsCardNumber(el.textContent)) el.textContent = "[payment details removed]";
  }
}

function scrubHistory(engine) {
  if (!Array.isArray(engine?.history)) return;
  for (const turn of engine.history) {
    if (turn && typeof turn.content === "string" && containsCardNumber(turn.content)) {
      turn.content = "[payment details removed]";
    }
  }
}

export function attachAssistantGuard(engine, { siteName, getState, extraPrices = [] } = {}) {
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
          if (res && typeof res === "object") {
            const next = { ...res };
            if (typeof next.text === "string") next.text = sanitizePartnerReply(next.text);
            if (next.presentation) next.presentation = null;
            return next;
          }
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
        redactCards();
        scrubHistory(engine);
        return { text: blocked, presentation: null, turnId: "guard" };
      }
      const res = await origRunTurn(userText, options);
      const state = typeof getState === "function" ? getState() : null;
      const text = String(res?.text || "");
      const safeText = checkAssistantReply(text, { siteName, state, extraPrices });
      const presented = presentationText(res?.presentation);
      const safePresentation = res?.presentation ? checkAssistantReply(presented, { siteName, state, extraPrices }) : presented;
      if (res && (safeText !== text || safePresentation !== presented)) {
        res.text = safeText !== text ? safeText : safePresentation;
        res.presentation = null;
        const last = engine.history?.[engine.history.length - 1];
        if (last && last.role === "assistant") last.content = res.text;
      }
      if (containsCardNumber(userText)) redactCards();
      scrubHistory(engine);
      return res;
    };
  }
  return engine;
}
