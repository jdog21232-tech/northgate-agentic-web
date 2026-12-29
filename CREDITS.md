# Credits
- site/runtime/ and tools/ and templates/: cognizant-ai-labs/agentic-web, skills/agentify-website, Apache-2.0, copied unchanged (commit in docs/UPSTREAM.md). Runtime derives from nsdeploy.
- partner/prairie-glass-ceramic/runtime/: the same upstream runtime, an identical copy of site/runtime/. The partner page, data, actions, network and tests are our own work.
- Tests harness stubs (site/tests/stub_*.mjs, scripted_model.mjs): same upstream, unchanged. agentified.test.mjs: upstream template filled in for this site.
- Our own work: the business site (index.html, styles.css, script.js, js/site-data.js), actions (site-actions.js), bridge reads (bridge/bridge-actions.js), the network (northgate_detailing.hocon), site.js dialog words, tests for this site's rules.
- Design: design-master routing, custom tokens (DESIGN.md). System fonts and no third-party UI code. Vehicle size cards use three hosted photos, credited below.
- Northgate Mobile Detailing is a fictional business made for this demo; prices and hours are invented.

## Vehicle photos

Hosted in `site/img/` and `partner/prairie-glass-ceramic/img/`. Cropped to a 2:1 frame, converted to WebP, and stripped of metadata. No plates are readable.

- `vehicle-small.webp`: silver hatchback, side view. "Ford Focus Side View" by William Warby (wwarby). Source: https://www.flickr.com/photos/26782864@N00/2520077051 . License: CC BY 2.0, https://creativecommons.org/licenses/by/2.0/ .
- `vehicle-medium.webp`: light gray sedan, side view. "ALFA-Romeo Giulia sedan, starboard profile." by Bill Abbott (wbaiv). Source: https://www.flickr.com/photos/9998127@N06/13045310133 . License: CC BY-SA 2.0, https://creativecommons.org/licenses/by-sa/2.0/ . The cropped WebP is shared under CC BY-SA 2.0.
- `vehicle-large.webp`: blue pickup truck with a camper shell, side view. "Ford F150 pickup truck" by dave_7. Source: https://www.flickr.com/photos/21612624@N00/15588642156 . License: CC BY 2.0, https://creativecommons.org/licenses/by/2.0/ .
