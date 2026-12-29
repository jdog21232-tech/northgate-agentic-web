# Front desk kit: give a small-business site an AI front desk in 3 files

A small, reusable pattern for turning a plain small-business website (built from a flyer, menu or price list)
into an Open Agentic Web site, where the visitor's browser runs the assistant on the visitor's own model.
It is the pattern behind the Northgate Mobile Detailing demo in this repository, pulled out so any shop can reuse it.

**What you get**
- `business-data.js`: your business as data (services, prices by size, hours, area, bundle rule, what the site can't do), plus the price and slot rules.
- `page-core.js`: one `FrontDesk` object that the buttons, the booking form and the assistant all call, so a rule lives in one place.
- `site-actions.js`: exactly three assistant tools, one per effect level: read, reversible write, irreversible request.
- `tests/core.test.mjs`: 8 offline tests (no model, no key, no network).

**The three rules that keep the assistant honest**
1. **Real data only.** The read tool returns the page's own data, including a `notSupported` list, so the assistant says "the site can't take deposits" instead of inventing one.
2. **Versioned state.** Every change bumps `version`. The irreversible tool needs the latest version, so the assistant can't book something the visitor has since changed on the page.
3. **Irreversible means confirm.** `request_booking` is marked `effect: "irreversible"`; an Open Agentic Web runtime shows the visitor a confirmation dialog before it runs, and the site's own checks (hours, notice, version) run again.

## Use it
1. Copy this folder into your site. Edit `business-data.js` with your flyer's numbers (keep the field names).
2. In your page script: `const desk = new FrontDesk({ onChange: redraw, receiptPrefix: "AB" });` and wire your buttons and form to `desk.setSelection(...)` and `desk.requestBooking(...)`.
3. Register the tools with your agent runtime: `for (const a of frontDeskActions(desk)) actions.register(a);`
4. Describe your agent network (instructions, the three tools) with the upstream `agentify-website` tooling, and publish the files with your site.
5. Run the checks: `node --test "tests/*.test.mjs"`.

`requestBooking` only records a request in the page. To actually receive requests, send the receipt to your own inbox or form service at the marked line.

## Credits and licence
Apache-2.0, like the repository. The agent runtime, network format and site tooling this kit plugs into are
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) (Apache-2.0); this kit does not include them.
Written by JustGreen Technology with help from Claude Code.
