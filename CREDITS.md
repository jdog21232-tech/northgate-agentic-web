# Credits
- site/runtime/ and tools/ and templates/: cognizant-ai-labs/agentic-web, skills/agentify-website, Apache-2.0, copied unchanged (commit in docs/UPSTREAM.md). Runtime derives from nsdeploy.
- partner/prairie-glass-ceramic/runtime/: the same upstream runtime, an identical copy of site/runtime/. The partner page, data, actions, network and tests are our own work.
- Tests harness stubs (site/tests/stub_*.mjs, scripted_model.mjs): same upstream, unchanged. agentified.test.mjs: upstream template filled in for this site.
- Our own work: the business site (index.html, styles.css, script.js, js/site-data.js), actions (site-actions.js), bridge reads (bridge/bridge-actions.js), the network (northgate_detailing.hocon), site.js dialog words, tests for this site's rules.
- Design: design-master routing, custom tokens (DESIGN.md). System fonts and no third-party UI code. Vehicle size cards use three hosted photos, credited below.
- Northgate Mobile Detailing is a fictional business made for this demo; prices and hours are invented.

## Vehicle photos

Hosted in `site/img/` and `partner/prairie-glass-ceramic/img/`. Cropped to a 16:9 frame, converted to WebP, and stripped of metadata. CC0 1.0 does not require attribution; credits are provided for reference.

- `vehicle-small.webp`: orange hatchback, front three-quarter view. "18 Chevrolet Sonic Hatchback LT" by HJUdall. Source: https://commons.wikimedia.org/wiki/File:18_Chevrolet_Sonic_Hatchback_LT.jpg . License: CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/ .
- `vehicle-medium.webp`: gray compact SUV, front three-quarter view. "20 Chevrolet Equinox LT" by HJUdall. Source: https://commons.wikimedia.org/wiki/File:20_Chevrolet_Equinox_LT.jpg . License: CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/ .
- `vehicle-large.webp`: silver full-size SUV, front three-quarter view. "23 Chevrolet Suburban LT" by HJUdall. Source: https://commons.wikimedia.org/wiki/File:23_Chevrolet_Suburban_LT.jpg . License: CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/ .
