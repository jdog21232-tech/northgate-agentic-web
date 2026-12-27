# DESIGN.md (JustGreen Technology, plain HTML stack)
System fonts only, no third-party UI or images, so nothing extra to license or load.
Dual themes (Light default + Dark mode via `data-theme="dark"`, persisted in `localStorage` under `jg-theme` with `prefers-color-scheme` fallback and anti-FOUC head script):
- Light tokens: --green #0b6b4f (white text 6.5:1), --ink #12211b, --ink-muted #425950, --paper #f5f7f5, --card #ffffff, --line #cfdcd5, --amber #8a4f00 (6.1:1 on paper).
- Dark tokens: --green #2ec48a (8.3:1 on dark paper), --green-btn #0f7a53 (white text 5.3:1), --ink #e8f1ec, --ink-muted #9eb5aa, --paper #0b1411, --card #111f1a, --line #274036, --amber #f0b429 (10.0:1 on dark paper).
- Runtime `#agent-app` tokens (`--ns-*`) and dark-mode panel/settings/consent/dialog overrides match the active theme with strictly JustGreen Technology palette tokens.
- Mobile-first responsive layout (verified for 390x844 phone viewport): radius 10px, gutters 16px (12px on narrow phones), tap targets >= 44px (48px primary), zero horizontal overflow.
Signature element: the water-drop mark plus a "gloss" sweep across the hero heading (CSS only, off under prefers-reduced-motion).
Anti-slop: left-aligned hero, no three-icon-card row, list rows are toggle buttons with live price by size.
