# DESIGN.md (JustGreen Technology, plain HTML stack)
System fonts only, no third-party UI or raster images, so nothing extra to license or load.
Dual themes (Light default + Dark mode via `data-theme="dark"`, persisted in `localStorage` under `jg-theme` with `prefers-color-scheme` fallback and anti-FOUC head script):
- Light tokens: --green #1f6b4a (white text 6.44:1), --green-btn #f2c14e with --on-primary #0a0f0c (11.52:1), --ink #0a0f0c, --ink-muted #46594f, --paper #f4f8f5, --card #ffffff, --line #c4d7cc, --amber #8a4f00 (6.1:1 on paper), --focus #1f6b4a.
- Dark tokens: --green #8cc2a6 (9.56:1 on #0a0f0c), --green-btn #f2c14e with --on-primary #0a0f0c (11.52:1), --ink #f3f8f5 (18.0:1), --ink-muted #b6ccc0 (11.4:1), --paper #0a0f0c (intentionally uses --jg-bg #0a0f0c rather than older shell #16201C so #11261c cards remain distinct), --card #11261c, --surface-2 #163223, --line #274435, --amber #f2c14e (11.52:1), --focus #f2c14e.
- Runtime `#agent-app` tokens (`--ns-*`) and `agent-manifest.json` `theme.primary` stay green (`#1f6b4a` Light, `#1e5840` Dark) because runtime buttons draw white text (6.44:1 and 8.32:1).
- Mobile-first responsive layout (verified for 390x844 phone viewport): radius 10px, gutters 16px (12px on narrow phones), all interactive tap targets >= 44px (48px primary, including nav links, footer links, runtime settings buttons/links, and summary rows), zero horizontal overflow.
Signature element: the water-drop mark plus a "gloss" sweep across the hero heading (CSS only, off under prefers-reduced-motion).
Anti-slop: left-aligned hero, no three-icon-card row, list rows are toggle buttons with live price by size.
