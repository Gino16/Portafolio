---
name: portafolio-maintenance
description: >-
  Use this skill when updating, redesigning, adding sections, modifying styles,
  tuning animations/hovers/theme switching, or verifying changes in Gino Ascencio's
  bilingual static portfolio (index.html, en/index.html, css/styles.css, js/main.js).
---

# Portafolio Maintenance & Motion Guide

This portfolio is a zero-build, zero-framework static site (`index.html`, `en/index.html`, `css/styles.css`, `js/main.js`). Keep it fast, accessible, bilingually synchronized, and visually verified in both desktop and mobile viewports after every edit.

## Non-Negotiable Rules

1. **Bilingual Parity (`ES` & `EN`)**
   - Every structural, content, navigation, ARIA, or interactive change in `index.html` **must** be mirrored in `en/index.html` (preserving relative asset paths: `assets/...` in root vs `../assets/...` in `en/`).
   - Keep localized attributes synchronized: `lang`, `aria-label`, `data-label-dark`, `data-label-light`, and `#contact-form` status messages (`data-sending`, `data-sent`, `data-failed`).
   - Preserve `<link rel="alternate" hreflang="...">` and hash syncing in `.language-switch`.

2. **No Build Tools or Heavy Dependencies**
   - Keep vanilla HTML, CSS, and modern ES JavaScript. Do not introduce bundlers or external animation libraries unless explicitly requested.
   - Preserve lazy-loading of EmailJS inside `js/main.js` (`loadEmailClient()`) so initial page load stays lightweight.

3. **Preserve Accessibility & Motion Safety**
   - Every new animation or hover must respect `@media (prefers-reduced-motion: reduce)` and `prefersReducedMotion` in `js/main.js`.
   - Never animate layout-shifting properties (`width`, `height`, `top`, `left`, `margin`); prefer `transform`, `opacity`, `clip-path`, `color`, `background-color`, `border-color`, and `box-shadow`.
   - Maintain keyboard accessibility (`:focus-visible`, `Escape` closing mobile menu, `role="switch"` + `aria-checked` on `.theme-toggle`, `aria-current="location"` on active nav link).

4. **Reveal vs. Hover Isolation**
   - Scroll-triggered reveals use progressive enhancement (`.js-animate` + `[data-reveal]`) with `:where(...)` low-specificity selectors and remove `data-reveal` / `.is-revealing` once finished.
   - Never leave a high-specificity `transform` or long `transition-delay` on revealed elements—it will break or lag `:hover` animations.

5. **Single-Row Mobile Header**
   - At `375px` width (`@media (max-width: 44rem)`), `.brand`, `.menu-toggle`, `.language-switch`, and `.theme-toggle` must stay on a **single row** with zero horizontal overflow (`scrollWidth <= innerWidth`).

## Workflow for Future Changes

1. **Inspect affected files** (`index.html`, `en/index.html`, `css/styles.css`, `js/main.js`).
   - When modifying colors, themes, hovers, or animations, read [design-and-motion.md](./references/design-and-motion.md) first to match the existing palette tokens, easing curves, and interaction patterns.
2. **Apply changes to both languages** if HTML markup, copy, sections, or interactive controls are touched.
   - If adding a new navigable section:
     - Give it a matching `id` in both `index.html` and `en/index.html`.
     - Add its link to `#primary-nav` (scrollspy and smooth scrolling pick it up automatically).
     - Register its elements in `setupRevealAnimations()` in `js/main.js` if they should animate on scroll.
3. **Keep theme switching & smooth scroll intact**:
   - Theme changes must flow through `applyTheme(nextTheme)` (View Transitions API circular reveal from `.theme-toggle` + `.theme-transitioning` fallback + `localStorage` persistence).
   - Internal anchor clicks (`a[href^="#"]`) flow through `smoothScrollTo(target, hash)`, canceling cleanly on manual scroll/touch/key input.
4. **Verify visually and functionally**:
   - Run the verification script:
     ```bash
     node .agents/skills/portafolio-maintenance/scripts/verify_portfolio.mjs
     ```
   - Inspect the generated screenshots in `/tmp/portafolio-verify/` (or pass `--out <dir>`) to confirm desktop light/dark, scrolled sections, and single-row mobile header layout.
   - Confirm exit code `0` and zero unexpected console/runtime errors before finishing.
