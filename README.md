# Northgate Mobile Detailing: an open agentic website

Entry for the **Open Agentic Web Challenge** (Cognizant AI Lab, MIT NANDA, Mozilla, AWS). A fictional small-business site whose assistant is a **data-only agent network** (`site/northgate_detailing.network.json`) run by the **browser runtime** (`site/runtime/`) on the **visitor's own LLM key**. The owner pays for no model calls. Apache-2.0.

What it does: answers from the page's real data (services, prices by vehicle size, hours), fills the visitor's estimate on the page, and sends a booking request after a confirmation dialog the visitor must accept. Other agent sites can load the network and read the public service list through `bridge/`.

## Layout
```
site/index.html styles.css script.js js/site-data.js   the business site (works without the assistant)
site/site-actions.js                                    page actions agents call: get_site_state, set_selection, request_booking
site/site.js                                            mounts the assistant, confirmation dialog text
site/northgate_detailing.hocon -> .network.json         agent network (source and built, data only)
site/agent-manifest.json links.json .well-known/        publication metadata (built files must not be hand-edited)
site/bridge/                                            what other agent sites may call (public read only)
site/runtime/                                           upstream browser runtime, unchanged
site/tests/                                             27 offline tests, scripted model, no keys
tools/ templates/                                       upstream build and serve scripts (check_partner imports point at site/runtime)
kit/front-desk-kit/                                     our reusable 3-file pattern for any small-business site (8 tests)
```
## Run (no keys needed to look around)
```bash
npm run build && npm run check   # rebuild and verify the published files
npm test                          # 27 offline tests
npm run serve                     # http://127.0.0.1:8091
```
To chat, open **AI model settings** on the page and use your own key (Otari, OpenRouter, or any CORS-enabled OpenAI-compatible endpoint, or a local Ollama). Use a low-limit key. There is no server and nothing is stored on our side. The runtime saves your key in this browser only (localStorage on this site's origin) until you press Delete setup. Do not host other sites on the same origin that you do not fully control.

## Deploy (static, free)
GitHub Pages serves `site/` (deployed by the workflow in `.github/workflows/pages.yml`). Pages sends permissive CORS, which other sites need. After deploy run `node tools/check_partner.mjs https://jdog21232-tech.github.io/northgate-agentic-web/northgate_detailing` (no `--origin`).

## Known limits (from upstream)
Static hosting only; the network JSON is public; `write` actions run without a dialog (ours only change the visible selection); the LLM provider must allow browser CORS. Live LLM behaviour is not covered by the offline tests.
