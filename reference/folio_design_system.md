---
name: "Folio — Literary Studio"
description: "A calm, paper-and-ink design system purpose-built for drafting, annotating, and reading a single full-length book."
---

## Overview

Folio is a quiet, distraction-free studio crafted for a single author writing one book from first spark to final word. It pairs the tactile warmth of archival paper with crisp editorial typography, separating the writer's working margins (chapter notes, image slots, and daily pace) from an unencumbered, book-like reading experience.

The visual language draws on **Editorial Minimalism** and **Tactile Print**: generous whitespace, warm off-white paper surfaces, subtle hairline rules instead of heavy shadows, and a clear distinction between literary prose (serif) and studio controls (humanist sans and monospace figures).

## Colors

The palette anchors on **Deep Pine Ink** (`#16332D`) for primary actions and active navigation, set against **Archival Paper** (`#FAF9F7`) and **Crisp Sheet** (`#FFFFFF`) surfaces. **Warm Terracotta** (`#442620`) marks editorial highlights, margin notes, and milestone accents.

- **Primary:** Deep Pine Ink for primary CTAs, active chapter indicators, and goal completion.
- **Surfaces:** Warm neutral paper tiers (`surface` → `surface-container-low` → `surface-container`) separate the canvas, sidebar, and active manuscript sheet without heavy borders.
- **Semantic Status:** `success` and `warning` are reserved strictly for daily word-count pace and chapter completion states.

```yaml
colors:
  success: "#2D6A4F"
  warning: "#B45309"
  light:
    primary: "#16332D"
    on-primary: "#FFFFFF"
    primary-container: "#2D4A43"
    on-primary-container: "#99B9B0"
    secondary: "#55615D"
    on-secondary: "#FFFFFF"
    secondary-container: "#D6E2DD"
    on-secondary-container: "#596561"
    tertiary: "#442620"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#5D3C35"
    on-tertiary-container: "#D5A79E"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FAF9F7"
    on-background: "#1A1C1B"
    surface: "#FAF9F7"
    surface-dim: "#DADAD8"
    surface-bright: "#FAF9F7"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F4F3F2"
    surface-container: "#EEEEEC"
    surface-container-high: "#E9E8E6"
    surface-container-highest: "#E3E2E1"
    on-surface: "#1A1C1B"
    surface-variant: "#DDE4E0"
    on-surface-variant: "#414846"
    outline: "#727976"
    outline-variant: "#C1C8C5"
    inverse-surface: "#2F3130"
    inverse-on-surface: "#F1F1EF"
    inverse-primary: "#ADCDC4"
  dark:
    primary: "#ADCDC4"
    on-primary: "#18352F"
    primary-container: "#2D4A43"
    on-primary-container: "#99B9B0"
    secondary: "#BDC9C4"
    on-secondary: "#28332F"
    secondary-container: "#404B48"
    on-secondary-container: "#AFBBB6"
    tertiary: "#EBBCB2"
    on-tertiary: "#462922"
    tertiary-container: "#5D3C35"
    on-tertiary-container: "#D5A79E"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#121413"
    on-background: "#E3E2E1"
    surface: "#121413"
    surface-dim: "#121413"
    surface-bright: "#383939"
    surface-container-lowest: "#0D0F0E"
    surface-container-low: "#1A1C1B"
    surface-container: "#1E201F"
    surface-container-high: "#292A29"
    surface-container-highest: "#343534"
    on-surface: "#E3E2E1"
    surface-variant: "#414846"
    on-surface-variant: "#C1C8C5"
    outline: "#8B928F"
    outline-variant: "#414846"
    inverse-surface: "#E3E2E1"
    inverse-on-surface: "#2F3130"
    inverse-primary: "#47645D"
```

## Typography

**Crimson Pro** carries all literary hierarchy—book titles, chapter headings, and long-form manuscript prose—giving every page the cadence of a typeset volume. **Lato** handles studio navigation, margin notes, and form controls with clean legibility. **Source Code Pro** renders word counts, daily targets, and chapter indices in tabular figures.

```yaml
typography:
  display-lg:
    fontFamily: "Crimson Pro"
    fontSize: 44px
    fontWeight: 600
    lineHeight: 50px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Crimson Pro"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 38px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Crimson Pro"
    fontSize: 34px
    fontWeight: 600
    lineHeight: 42px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Crimson Pro"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Crimson Pro"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: 0px
  headline-sm:
    fontFamily: "Crimson Pro"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  prose-lg:
    fontFamily: "Crimson Pro"
    fontSize: 19px
    fontWeight: 400
    lineHeight: 32px
    letterSpacing: 0px
  title-md:
    fontFamily: "Lato"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Lato"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Lato"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Lato"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Lato"
    fontSize: 14px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Lato"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Lato"
    fontSize: 11px
    fontWeight: 700
    lineHeight: 14px
    letterSpacing: 0.4px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop layouts (`1280px`+) use a persistent **240px left studio rail** (`surface-container-low`) paired with a **fluid manuscript workspace** (`surface`). Writing and reading columns are bounded to `max-w-prose` (`65ch`–`72ch`) so lines never exceed comfortable reading length, while editor margin notes sit in a dedicated `320px` right-hand column.

A strict `4px`/`8px` spacing scale governs all internal padding and grid gutters.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 32px
```

## Elevation & Depth

Hierarchy relies on **tonal paper layering** and **1px hairline borders** (`outline-variant`) rather than drop shadows. The manuscript sheet (`surface-container-lowest`) sits cleanly atop the warm workspace (`surface`), while sidebars and note cards step down to `surface-container-low`. No glassmorphism or backdrop-blur is used.

## Shapes

Corners are crisp and bookish: subtle `4px` radii on inline badges and buttons, `8px` on cards and note blocks, and `12px` on manuscript sheets and illustrations.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are quiet and immediate—modeled after turning a page or clicking a fountain pen cap. Hover and focus transitions resolve in `120ms`, while drawer or view switches settle in `220ms` with no decorative looping animations.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Encouraging, calm, and matter-of-fact. Never hyperbolic or gamified—no confetti, no exclamation-heavy cheers, and no explicit mention of external writing challenges.
- **Capitalisation:** Sentence case for all buttons, navigation items, and section headers; title case only for the book title and chapter titles.
- **Terminology:** Use *Manuscript*, *Chapter*, *Margin note*, *Illustration*, *Daily target*, and *Word count*.
- **Numbers & dates:** All word counts and percentages use `tabular-nums` (`1,667 words`, `34,820 / 50,000`). Dates use `Nov 18` or `Day 18 of 30`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
