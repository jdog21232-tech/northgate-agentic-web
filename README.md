# Northgate Mobile Detailing: an open agentic website

Entry for the **Open Agentic Web Challenge** (Cognizant AI Lab, MIT NANDA, Mozilla, AWS). A fictional small-business site whose assistant is a **data-only agent network** (`site/northgate_detailing.network.json`) run by the **browser runtime** (`site/runtime/`) on the **visitor's own LLM key**. The owner pays for no model calls. Apache-2.0.

What it does: answers from the page's real data (services, prices by vehicle size, hours), fills the visitor's estimate on the page, and sends a booking request after a confirmation dialog the visitor must accept. Other agent sites can load the network and read the public service list through `bridge/`. A second fictional site, Prairie Glass & Ceramic (`partner/prairie-glass-ceramic/`), runs on its own origin; each assistant can read the other site's public prices after the visitor agrees. The page also has a scripted guided demo that needs no key. The assistant chat log stays in this tab's sessionStorage across reloads, and New chat clears it. API keys are not written into that log.

## Layout
```
site/index.html styles.css script.js js/site-data.js   the business site (works without the assistant)
site/site-actions.js                                    page actions agents call: get_site_state, set_selection, request_booking
site/site.js                                            mounts the assistant, confirmation dialog text
site/northgate_detailing.hocon -> .network.json         agent network (source and built, data only)
site/agent-manifest.json links.json .well-known/        publication metadata (built files must not be hand-edited)
site/bridge/                                            what other agent sites may call (public read only)
site/runtime/                                           upstream browser runtime, unchanged
site/guided-demo.js                                     scripted guided demo of the five sample questions (no model, no key)
site/tests/                                             44 offline tests, scripted model, no keys
partner/prairie-glass-ceramic/                          companion site on a second origin: own network, bridge, runtime copy, scripted demo, render.yaml (22 tests)
tools/ templates/                                       upstream build and serve scripts (check_partner imports point at site/runtime); serve_two_sites.mjs is ours
kit/front-desk-kit/                                     our reusable 3-file pattern for any small-business site (8 tests)
scripts/set-partner-url.mjs                             one command to point Northgate at the partner's address (9 tests)
```
## Run (no keys needed to look around)
Needs Node 22 or newer. There are no dependencies, so there is nothing to install.
```bash
npm run build && npm run check   # rebuild and verify the published files of both sites
npm test                          # 105 offline tests: 44 site, 8 kit, 22 partner, 11 script
npm run serve                     # Northgate only: http://127.0.0.1:8091
npm run serve:both                # Northgate on :8091 and the partner on :8092 (two origins)
```
To chat, open **AI model settings** on the page and use your own key (Otari, OpenRouter, or any CORS-enabled OpenAI-compatible endpoint, or a local Ollama). Use a low-limit key. There is no server and nothing is stored on our side. The runtime saves your key in this browser only (localStorage on this site's origin) until you press Delete setup. Do not host other sites on the same origin that you do not fully control.

## Deploy (static, free)
Both demo sites deploy from this branch as free Render static sites. In Render, set Blueprint Path to demo/render.yaml. Northgate is published at https://northgate-detailing-demo.onrender.com/ and Prairie at https://prairie-glass-demo.onrender.com/. Each build publishes only the site contents, without tests or render.yaml. Both send permissive CORS, which other sites need. No environment variables are needed.
After deploy run node tools/check_partner.mjs https://northgate-detailing-demo.onrender.com/northgate_detailing (no --origin). The Northgate network calls only the partner origin listed in allowed_peers in site/agent-manifest.json.

The repo ships with the partner at its local address, `http://127.0.0.1:8092`. Once the partner is hosted, point Northgate at it with one command, which changes every reference, rebuilds, and prints each line it touched (add `--dry-run` to preview):
```bash
npm run set-partner-url -- --url https://<partner-host>
npm test && npm run check
```

## Known limits (from upstream)
Static hosting only; the network JSON is public; `write` actions run without a dialog (ours only change the visible selection); the LLM provider must allow browser CORS. Live LLM behaviour is not covered by the offline tests.

## Authorship and review

JustGreen Technology wrote this project with help from Claude Code. The browser runtime under `site/runtime/` and `partner/prairie-glass-ceramic/runtime/` is upstream code from cognizant-ai-labs/agentic-web, copied as credited in CREDITS.md.

Reviewed by Grok, December 28, 2026.
