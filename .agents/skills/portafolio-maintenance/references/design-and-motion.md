# Design Tokens & Motion Reference

Reference for keeping future visual and animation updates consistent with the portfolio's editorial emerald-and-paper aesthetic.

## Color & Motion Tokens (`css/styles.css`)

| Token | Light | Dark (`[data-theme="dark"]` / `prefers-color-scheme: dark`) | Purpose |
| :--- | :--- | :--- | :--- |
| `--bg` | `#f8f7f3` | `#121d19` | Page canvas |
| `--bg-glass` | `rgba(248, 247, 243, 0.84)` | `rgba(18, 29, 25, 0.84)` | Sticky frosted header & mobile drawer |
| `--surface` | `#fffefa` | `#192821` | Cards, buttons, panels, inputs |
| `--ink` / `--muted` | `#17221e` / `#4d5c55` | `#eef6ef` / `#bccdc3` | Primary and secondary typography |
| `--line` | `#d8ded6` | `#384c42` | Hairline borders & dividers |
| `--accent` | `#21684e` | `#a5e0c0` | Highlights, underlines, active indicators |
| `--accent-soft` | `rgba(33, 104, 78, 0.11)` | `rgba(165, 224, 192, 0.13)` | Hover pill fills & focus rings |
| `--accent-glow` | `rgba(33, 104, 78, 0.28)` | `rgba(165, 224, 192, 0.32)` | Colored drop shadows on hover |
| `--button` / `--button-hover` | `#215b45` / `#164633` | `#b7edcf` / `#d3f7e3` | Primary CTA & theme thumb fill |
| `--panel` | `#152b24` | `#213a30` | Technologies dark contrast section |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | — | Entrances, fades, color/shadow transitions |
| `--ease-spring` | `cubic-bezier(0.34, 1.48, 0.64, 1)` | — | Tactile lifts, switch thumb, icon nudges |

## Theme Switch Contract

- Markup: `<button class="theme-toggle" type="button" role="switch" aria-checked="false" ...>` containing `.theme-track` (`grid-template-columns: 1fr 1fr`), `.theme-icon-sun`, `.theme-icon-moon`, and `.theme-thumb` (`width: 50%; height: 100%`).
- State:
  - Light (`aria-checked="false"`): `.theme-thumb` at `translateX(0)`, sun active (`--on-button`).
  - Dark (`aria-checked="true"`): `.theme-thumb` at `translateX(100%)`, moon active (`--on-button`).
- Initialization: Add `.is-initializing` before revealing the button and remove it two animation frames later so the thumb never animates on first load.
- Page transition:
  - Preferred: `document.startViewTransition(() => applyTheme(nextTheme))` animating `::view-transition-new(root)` with `clipPath: circle(0px at x y) -> circle(endRadius at x y)` over `540ms`.
  - Fallback: Temporarily apply `.theme-transitioning` to `<html>` for `500ms`.

## Hover Interaction Patterns

Keep every new interactive element consistent with these tactile cues:

- **Header brand (`.brand` / `.monogram`)**: Tilt + scale (`rotate(-6deg) scale(1.08)`), accent glow shadow, diagonal shine sweep (`::after`).
- **Nav links (`.primary-nav a`)**: Soft pill fill (`--accent-soft`), slight lift (`-2px`), center-expanding bottom underline (`::after`), synced with `.is-active` scrollspy.
- **Buttons (`.button.primary`, `.button.secondary`)**: Diagonal light shimmer (`::before`), `-3px` lift, glow shadow, press compression (`scale(0.97)`), directional arrow motion (`↓` down, `↘` down-right).
- **Hero portrait (`.portrait`)**: `-5px` lift, accent border, subtle ring expansion/rotation (`::before`), gentle image zoom.
- **Profile stats (`.profile > div`)**: Soft background tint, left-to-right bottom accent bar (`::after`), stat number color pop + `-2px` lift.
- **Experience items (`.job`)**: Surface card highlight, vertical left accent bar (`::before`, `scaleY`), company name shift (`translateX(4px)`).
- **Tech cards (`.tech-grid article`)**: `-6px` lift, bright mint border, top accent bar (`::after`), and live pointer-tracking radial spotlight (`--mx`, `--my` set via `pointermove` in `js/main.js`).
- **Contact links (`.contact-links a`)**: Pill chips inverting to `--button` / `--on-button` on hover with diagonal `↗` motion (`translate(3px, -3px)`).
- **Footer back-to-top (`.text-link`)**: Soft pill hover, expanding underline, upward floating `↑` arrow.

## Smooth Scroll & Reveal Lifecycle

- **Smooth scroll**: `smoothScrollTo()` uses `easeInOutCubic` with distance-scaled duration (`460ms–880ms`), header offset (`siteHeader.offsetHeight + 16`, or `0` for `#home`), and cancels on `wheel`, `touchstart`, or navigation keys.
- **Scroll UI**: `requestAnimationFrame`-throttled scroll listener updates `.scroll-progress` (`scaleX`), `.site-header.is-scrolled`, and `.is-active` + `aria-current="location"` scrollspy.
- **Scroll reveals**: `setupRevealAnimations()` sets `js-animate` on `<html>`, tags targets with `data-reveal` + staggered `--reveal-delay`, adds `.is-revealing` and `.is-visible` when intersecting, and removes both plus `data-reveal` after `delay + 820ms` so element-native hover transitions remain unobstructed.
