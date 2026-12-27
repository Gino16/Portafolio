---
name: portafolio-maintenance
description: >-
  Use this skill when updating, redesigning, adding sections, adding technical case studies,
  modifying styles, tuning animations/hovers/theme switching, or verifying changes in
  Gino Ascencio's bilingual Astro static portfolio (GitHub Pages).
---

# Portafolio Maintenance & Motion Guide

This portfolio is an **Astro v5** static site (SSG) deployed to **GitHub Pages** (`https://gino16.github.io/Portafolio/`). Keep it fast, accessible, bilingually synchronized (`ES`/`EN`), SEO-friendly, and visually verified in both desktop and mobile viewports after every edit.

## Project Structure

- `astro.config.mjs` — `site`, `base: '/Portafolio'`, `@astrojs/sitemap`, Shiki dual-theme highlighting, and `remarkMermaid`.
- `src/config/site.ts` — Centralized author/SEO metadata (switch `SITE_URL` + `BASE_PATH` here and in `astro.config.mjs` when moving to a custom domain).
- `src/content/projects/es/*.md` & `src/content/projects/en/*.md` — Bilingual technical case studies validated by Zod in `src/content.config.ts`.
- `src/data/home.ts` — Bilingual copy for Home (`ES`/`EN`).
- `src/styles/global.css` & `src/styles/case-study.css` — Shared design tokens, light/dark themes, animations, and article styles.
- `public/js/main.js` — Mobile drawer, smooth scrolling, scrollspy, View Transitions theme toggle, reveals, spotlight, lazy EmailJS.
- `public/js/mermaid-init.js` — Dynamic client-side Mermaid renderer synced with light/dark mode (loaded only on case study pages).
- `public/assets/` — Images and CVs.

## Non-Negotiable Rules

1. **Bilingual Parity (`ES` & `EN`)**
   - Every section/copy change in `src/data/home.ts` and every case study in `src/content/projects/es/` must have a matching counterpart in `en/`.
   - Use `withBase(path)` and `absoluteUrl(path, Astro.site)` from `src/utils/paths.ts` for all internal links, assets, `canonical`, and `hreflang`.
2. **Preserve Accessibility & Motion Safety**
   - Respect `@media (prefers-reduced-motion: reduce)` and `prefersReducedMotion` in `public/js/main.js`.
   - Maintain keyboard accessibility (`:focus-visible`, `Escape` closing mobile menu, `role="switch"` + `aria-checked` on `.theme-toggle`).
3. **Reveal vs. Hover Isolation**
   - Scroll reveals use `:where(.js-animate) :where([data-reveal]...)` and remove `data-reveal` / `.is-revealing` once finished so `:hover` transitions stay responsive.
4. **Single-Row Mobile Header**
   - At `375px` width, `.brand`, `.menu-toggle`, `.language-switch`, and `.theme-toggle` must stay on a single row with zero horizontal overflow.

## Verification Workflow

```bash
npm run build
node .agents/skills/portafolio-maintenance/scripts/verify_portfolio.mjs
```

Inspect screenshots in `/tmp/portafolio-verify/` and confirm exit code `0` and zero console/runtime errors.
