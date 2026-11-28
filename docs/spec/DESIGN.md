# AI Website Builder for Small Business | Relume - Style Reference

## Overview & Capture Confidence

**Source:** https://www.relume.ai/ · captured 2026-11-26T23:38:38.166Z
**Requested scope:** viewport desktop; theme auto; focus complete; depth standard; code reference both.
**Analysis status:** 250 visible elements measured across 1 capture; AI synthesis unavailable, so this is a measurement-only document.

The AI synthesis step did not produce a narrative for this capture. AI synthesis is unavailable or did not run. Available measurements remain usable within the capture scope, not a complete website specification.

**Verified contexts:** Desktop 1440x900 (light).
**Not verified:** a second viewport — only 1440x900 was measured, so no responsive rule is established; interaction states (hover, focus, disabled) and content outside the sampled elements.

## AI Agent Implementation Guide

**Quick reference**
- text: `#101010`
- surface: `#ff00f4`
- action fill: `#161616`
- primary action: `#ff00f4`
- base spacing unit: not measured

**Design brief**

### Visual direction

- light appearance; surfaces around `#ff00f4`; text in `#101010`; actions in `#161616`; type set in Geist Variable.

### Typography hierarchy

- Families: Geist Variable, Helvetica Now Display, Kaftan Serif, inter, Geist Mono Variable.
- Measured steps (largest first): Display 56px/67.2px · 400 · tracking -1.68px; Large heading 32px/41.6px · 400 · tracking -0.64px; Body large 32px/32px · 400 · tracking -0.32px; Heading 28px/39.2px · 440 · tracking -0.56px; Subheading 18px/25.2px · 400 · tracking -0.36px.
- Keep this size order; do not flatten display and body into a single step.

### Color roles

- Primary / brand: `#161616` (Action accent; inferred); `#ff00f4` (Primary action; inferred); `#ffffff` (Brand accent; inferred); `#f1f0ee` (Brand accent; inferred).
- Text: `#101010` (Base text; role unproven); `#fff5cb` (Text; inferred); `#5c5c5c` (Text; inferred); `#8a8a8a` (Text; role unproven); `#333333` (Text; role unproven).
- Surface: `#343434` (Text and surface; inferred); `rgba(241, 240, 238, 0.9)` (Surface; role unproven); `rgba(255, 255, 255, 0.8)` (Surface; inferred); `rgba(22, 22, 22, 0.06)` (Surface; role unproven).
- Border: `rgba(27, 25, 25, 0.1)` (Border; role unproven); `rgba(255, 255, 255, 0.2)` (Border; role unproven).
- Browser default or unclassifiable, so evidence only: `#000000` (Default text; role unproven).
- Assign colour by role; a measured value whose role the capture did not prove is not a palette decision.

### Surfaces & elevation

- Surfaces: `#ff00f4` (cta, nav); `#f1f0ee` (canvas).
- No shadow was measured: separate planes with surface colour or a border instead of an invented elevation.

### Spacing & shapes

- Measured spacing: `4px 0px` (Measured spacing); `4px 8px` (Navigation spacing); `6px` (Navigation spacing); `normal 4px` (Navigation spacing); `6px 12px` (Navigation spacing).
- Radius by component: buttons `0px`; buttons `6px`; inputs `0px`; element `4px`; element `16px`; element `6px`; navigation `0px`; navigation `6px`.
- Measured once, so scoped evidence rather than a shared rule: buttons `8px`.
- Keep each component's measured radius; no single radius was measured across those classes.

### Responsive behaviour

- Only one viewport (1440px) was measured, so no responsive behaviour is prescribed.

**Operational Guidelines**
1. **Understand the product first:** decide what the application must do before styling it.
2. **Treat this document as a style reference:** it describes visual language, not features or content.
3. **Map styles to existing components:** reuse the application's own component classes instead of inventing equivalents.
4. **Preserve hierarchy and semantic roles:** keep the measured role of each colour and type step; never promote an inferred role to a measurement.
5. **Apply only proven responsive differences:** use the values recorded for desktop and mobile, and treat the endpoint widths as observations, not breakpoints.
6. **Invent no unseen variants:** hover, focus, disabled and intermediate breakpoints were not captured unless stated.
7. **Copy no proprietary assets:** do not reuse the source site's text, logos, images or brand assets as product content.
8. **Build the product, not a design showcase:** no palette galleries, token inspectors or design-documentation pages unless the user asks for them.
9. **Report what this document cannot establish:** treat an uncovered requirement as a new product decision and say it is unknown.

## Foundations / Shared Tokens

**Theme:** light

### Colors & Semantic Roles

| Semantic Role | Value | Confidence |
| --- | --- | --- |
| Base text | #101010 | unknown |
| Action accent | #161616 | inferred |
| Text | #fff5cb | inferred |
| Text and surface | #343434 | inferred |
| Text | #5c5c5c | inferred |
| Text | #8a8a8a | unknown |
| Primary action | #ff00f4 | inferred |
| Brand accent | #ffffff | inferred |
| Border | rgba(27, 25, 25, 0.1) | unknown |
| Text | #333333 | unknown |
| Brand accent | #f1f0ee | inferred |
| Surface | rgba(241, 240, 238, 0.9) | unknown |
| Surface | rgba(255, 255, 255, 0.8) | inferred |
| Default text | #000000 | unknown |
| Surface | rgba(22, 22, 22, 0.06) | unknown |
| Border | rgba(255, 255, 255, 0.2) | unknown |

### Typography Scale

| Role | Family | Size | Weight | Line height | Letter spacing |
| --- | --- | --- | --- | --- | --- |
| Display | Geist Variable | 56px | 400 | 67.2px | -1.68px |
| Large heading | Geist Variable | 32px | 400 | 41.6px | -0.64px |
| Heading | Geist Variable | 28px | 440 | 39.2px | -0.56px |
| Subheading | Geist Variable | 18px | 400 | 25.2px | -0.36px |
| Body large | Helvetica Now Display | 32px | 400 | 32px | -0.32px |
| Body | Geist Variable | 18px | 400 | 27px | normal |
| Body small | Geist Variable | 14px | 400 | 17.5px | normal |
| Caption | Geist Variable | 12px | 400 | 18px | normal |
| Monospace | Geist Mono Variable | 14px | 500 | 20px | -0.28px |

### Fonts & Type Faces

**Geist Variable**
- Roles: Display, Large heading, Heading, Subheading, Body, Body small, Caption
- Weights: 400, 440, 500
- Sizes: 56px, 44px, 40px, 32px, 28px, 20px, 18px, 16px, 14px, 12px
- Line heights: 20px, 67.2px, 27px, 48px, 41.6px, 24px, 20.02px, 18px, 28px, 39.2px, 52.8px, 25.2px, 17.5px, 21px, 14px
- Letter spacing: normal, -1.68px, -0.8px, -0.64px, -0.2px, -0.56px, -0.28px, -0.88px, -0.36px
- CSS stack: `"Geist Variable", Arial, sans-serif`
- Font loading evidence: 100 900 loaded

**Helvetica Now Display**
- Roles: Body large, Body, Caption
- Weights: 400, 500
- Sizes: 32px, 18px, 16px, 5.33px
- Line heights: 23.4px, 25.2px, 32px, 22.4px, 7.995px
- Letter spacing: normal, 0.18px, -0.32px, 0.16px
- CSS stack: `"Helvetica Now Display", "Helvetica Neue", helvetica, arial, sans-serif`
- Uncertainty: No declared font resource for this family reported a loaded state, so the glyph font is not confirmed.

**Kaftan Serif**
- Roles: Display
- Weights: 400
- Sizes: 86px, 56px
- Line heights: 86px, 56px
- Letter spacing: -2.58px, -1.68px
- CSS stack: `"Kaftan Serif", georgia, "Times New Roman", serif`
- Uncertainty: No declared font resource for this family reported a loaded state, so the glyph font is not confirmed.

**inter**
- Roles: Caption
- Weights: 400, 600
- Sizes: 11.675px, 9.73px
- Line heights: 17.5125px, 14.595px
- Letter spacing: normal
- CSS stack: `inter, -apple-system, "Segoe UI", sans-serif`
- Uncertainty: No declared font resource for this family reported a loaded state, so the glyph font is not confirmed.

**Geist Mono Variable**
- Roles: Monospace
- Weights: 500
- Sizes: 14px
- Line heights: 20px
- Letter spacing: -0.28px
- CSS stack: `"Geist Mono Variable", sans-serif`
- Font loading evidence: 100 900 loaded

### Spacing & Shapes

| Purpose | Property | Value | Measured on | On scale |
| --- | --- | --- | --- | --- |
| Measured spacing | padding | `4px 0px` | 36 | no |
| Container max-width | max-width | `100%` | 24 | no |
| Navigation spacing | padding | `4px 8px` | 6 | no |
| Navigation spacing | gap | `6px` | 6 | no |
| Navigation spacing | gap | `normal 4px` | 6 | no |
| Navigation spacing | padding | `6px 12px` | 5 | no |
| Container max-width | max-width | `1280px` | 4 | no |
| Measured spacing | margin | `0px 8px` | 4 | no |
| Element gap | gap | `normal 6px` | 4 | no |
| Measured spacing | padding | `0px 72px` | 3 | no |
| Measured spacing | padding | `20px` | 2 | no |
| Navigation spacing | padding | `9.2px` | 2 | no |
| Navigation spacing | gap | `8px` | 2 | no |
| Measured spacing | padding | `4px 6px 4px 4px` | 2 | no |
| Navigation spacing | gap | `4px` | 2 | no |
| Navigation spacing | margin | `0px 410.578px` | 1 | no |
| Navigation spacing | margin | `0px 0px 0px 32px` | 1 | no |
| Action padding | padding | `8px 16px` | 1 | no |
| Navigation spacing | gap | `12px` | 1 | no |
| Measured spacing | gap | `7.6px` | 1 | no |
| Navigation spacing | padding | `0px 0px 4px` | 1 | no |

| Context | Value | Captured in | Measured on |
| --- | --- | --- | --- |
| Buttons | `0px` | single capture | 10 |
| Buttons | `6px` | single capture | 8 |
| Buttons | `8px` | single capture | 1 |
| Inputs | `0px` | single capture | 2 |
| Measured radius | `4px` | single capture | 4 |
| Measured radius | `16px` | single capture | 2 |
| Measured radius | `6px` | single capture | 2 |
| Navigation | `0px` | single capture | 8 |
| Navigation | `6px` | single capture | 7 |

### Surfaces

| Value | Roles | Measured on |
| --- | --- | --- |
| `#ff00f4` | cta, nav | 4 |
| `#f1f0ee` | canvas | 2 |

### Elevation

No box-shadow was measured on visible elements, so elevation is not defined by shadows in this capture.

## Component Specifications

Unseen variants, interaction states, and intermediate breakpoints are not established by this capture.

**Applies to every measured component:**
- Apply these measured values only to components that match this class and capture scope.
- Do not copy the reference site's text, links, images, or brand assets as product content.

### Body copy

**Purpose:** Body copy.

**Base style**
- Corner radius: 0px
- Padding: 0px
- Gap: normal
- Margin: 0px

**Variant 1** (14 measured samples):
- Typography: Geist Variable · 18px · normal
- Line height: 27px
- Text color: rgb(16, 16, 16)

**Variant 2** (6 measured samples):
- Typography: Geist Variable · 14px · normal
- Line height: 20px
- Text color: rgb(138, 138, 138)

**Variant 3** (6 measured samples):
- Typography: Geist Variable · 14px · medium
- Line height: 20.02px
- Text color: rgb(22, 22, 22)

**Variant 4** (5 measured samples):
- Typography: Helvetica Now Display · 18px · medium
- Line height: 23.4px
- Text color: rgb(255, 245, 203)

**Variant 5** (3 measured samples):
- Typography: Helvetica Now Display · 32px · normal
- Line height: 32px
- Tracking: -0.32px
- Text color: rgb(255, 245, 203)

**Variant 6** (3 measured samples):
- Typography: Helvetica Now Display · 16px · normal
- Line height: 22.4px
- Tracking: 0.16px
- Text color: rgb(255, 245, 203)

**Evidence:** Measured on 57 body elements; 19 distinct measured treatments. Role inferred from DOM.

### Subheading

**Purpose:** Subheading within a section.

**Base style**
- Text color: rgb(16, 16, 16)
- Corner radius: 0px
- Padding: 0px
- Gap: normal
- Margin: 0px

**Variant 1** (9 measured samples):
- Typography: Geist Variable · 18px · normal
- Line height: 25.2px
- Tracking: -0.36px

**Variant 2** (6 measured samples):
- Typography: Geist Variable · 16px · normal
- Line height: 24px

**Variant 3** (3 measured samples):
- Typography: Geist Variable · 14px · normal
- Line height: 20px
- Tracking: -0.28px

**Variant 4** (2 measured samples):
- Typography: Geist Variable · 20px · normal
- Line height: 28px
- Tracking: -0.2px

**Variant 5** (1 measured sample):
- Typography: Geist Variable · 28px · 440
- Line height: 39.2px
- Tracking: -0.56px

**Evidence:** Measured on 21 h3 elements; 5 distinct measured treatments. Role inferred from DOM.

### Buttons and CTAs

**Purpose:** Action controls, such as buttons and calls to action.

**Base style**
- Margin: 0px

**Variant 1** (9 measured samples):
- Typography: Geist Variable · 14px · medium
- Line height: 14px
- Layout: flex
- Text color: rgb(22, 22, 22)
- Corner radius: 0px
- Padding: 0px
- Gap: normal
- Maximum content width: 100%

**Variant 2** (3 measured samples):
- Typography: Geist Variable · 14px · normal
- Line height: 21px
- Text color: rgb(22, 22, 22)
- Corner radius: 6px
- Padding: 0px
- Gap: normal

**Variant 3** (2 measured samples):
- Typography: Geist Variable · 14px · normal
- Line height: 20px
- Layout: flex
- Background: rgb(255, 0, 244)
- Text color: rgb(255, 255, 255)
- Corner radius: 6px
- Padding: 6px 12px
- Gap: 6px

**Variant 4** (1 measured sample):
- Typography: Geist Variable · 14px · medium
- Line height: 20px
- Layout: flex
- Text color: rgb(16, 16, 16)
- Border: 1px solid rgba(27, 25, 25, 0.1)
- Corner radius: 6px
- Padding: 4px 8px
- Gap: 7.6px
- Maximum content width: 100%

**Variant 5** (1 measured sample):
- Typography: Geist Variable · 14px · medium
- Line height: 21px
- Text color: rgb(22, 22, 22)
- Corner radius: 0px
- Padding: 0px
- Gap: normal

**Variant 6** (1 measured sample):
- Typography: Geist Variable · 14px · medium
- Line height: 14px
- Layout: flex
- Background: rgb(22, 22, 22)
- Text color: rgb(255, 255, 255)
- Border: 2px solid rgb(22, 22, 22)
- Corner radius: 8px
- Padding: 8px 16px
- Gap: normal

**Evidence:** Measured on 19 cta elements; 8 distinct measured treatments. Role inferred from DOM.

### Navigation

**Purpose:** Primary site navigation.

**Base style**
- Typography: Geist Variable · 14px · normal
- Text color: rgb(16, 16, 16)

**Variant 1** (4 measured samples):
- Line height: 20px
- Layout: flex
- Corner radius: 6px
- Padding: 4px 8px
- Gap: normal 4px
- Margin: 0px

**Variant 2** (1 measured sample):
- Line height: 21px
- Layout: flex
- Corner radius: 0px
- Padding: 0px
- Gap: normal
- Margin: 0px 0px 0px 32px

**Variant 3** (1 measured sample):
- Line height: 21px
- Layout: flex
- Corner radius: 0px
- Padding: 0px
- Gap: 4px
- Margin: 0px 410.578px

**Variant 4** (1 measured sample):
- Line height: 21px
- Corner radius: 0px
- Padding: 0px 0px 4px
- Gap: normal
- Margin: 0px 0px -4px

**Variant 5** (1 measured sample):
- Line height: 20px
- Corner radius: 0px
- Padding: 0px
- Gap: normal
- Margin: 0px

**Variant 6** (1 measured sample):
- Line height: 20px
- Layout: flex
- Corner radius: 0px
- Padding: 0px
- Gap: normal
- Margin: 0px

**Evidence:** Measured on 15 nav elements; 12 distinct measured treatments. Role inferred from DOM.

### Section heading

**Purpose:** Section heading.

**Base style**
- Text color: rgb(16, 16, 16)
- Corner radius: 0px
- Padding: 0px
- Gap: normal
- Margin: 0px

**Variant 1** (3 measured samples):
- Typography: Geist Variable · 40px · normal
- Line height: 48px
- Tracking: -0.8px

**Variant 2** (2 measured samples):
- Typography: Geist Variable · 32px · normal
- Line height: 41.6px
- Tracking: -0.64px

**Variant 3** (1 measured sample):
- Typography: Geist Variable · 56px · normal
- Line height: 67.2px
- Tracking: -1.68px

**Variant 4** (1 measured sample):
- Typography: Geist Variable · 44px · normal
- Line height: 52.8px
- Tracking: -0.88px

**Evidence:** Measured on 7 h2 elements; 4 distinct measured treatments. Role inferred from DOM.

### Page sections

**Purpose:** Page section container.

**Base style**
- Typography: Geist Variable · 14px · normal
- Line height: 21px
- Text color: rgb(16, 16, 16)
- Corner radius: 0px
- Padding: 0px
- Gap: normal
- Margin: 0px

**Evidence:** Measured on 5 section elements; 1 distinct measured treatment. Role inferred from DOM.

### Header

**Purpose:** Page header.

**Base style**
- Typography: Geist Variable · 14px · normal
- Line height: 21px
- Text color: rgb(16, 16, 16)
- Corner radius: 0px
- Padding: 0px
- Gap: normal
- Margin: 0px

**Evidence:** Measured on 2 header elements; 1 distinct measured treatment. Role inferred from DOM.

### Hero heading

**Purpose:** Lead hero heading.

**Base style**
- Typography: Geist Variable · 56px · normal
- Line height: 67.2px
- Tracking: -1.68px
- Text color: rgb(16, 16, 16)
- Corner radius: 0px
- Padding: 0px
- Gap: normal
- Margin: 0px

**Evidence:** Measured on 2 h1 elements; 1 distinct measured treatment. Role inferred from DOM.


## Do's & Don'ts

### DO
- Keep the measured type contrast: Display at 56px against Body small at 14px. _(evidence: Both sizes were measured on rendered text (3 and 34 elements of the same family); the hierarchy comes from measured size, not from colour or decoration.)_

### DON'T
- Do not collapse a component class to one radius: Navigation 0px / 6px were measured on different treatments. _(evidence: Different measured treatments of the same component class used different radii; no single value applies to all of them.)_
- Do not introduce a font family outside the measured set (Geist Variable, Helvetica Now Display, Kaftan Serif, inter, Geist Mono Variable). _(evidence: 5 families were measured on rendered text.)_
- Do not present #000000 as a brand colour. _(evidence: Matches the user-agent text colour and carries no custom-property evidence, so it is not treated as a brand decision.)_

## CSS / Tailwind Reference

### CSS Custom Properties

Generated from validated measurements. These are implementation aliases derived from the capture, not declarations copied from the website's own stylesheet. A role name comes from a usage the capture proved; a `measured` name marks a value whose role the capture could not establish, and browser-default colours are listed as evidence only.

```css
:root {

  /* Colors */
  --color-measured-101010: #101010;
  --color-action-accent: #161616;
  --color-text-fff5cb: #fff5cb;
  --color-text-and-surface: #343434;
  --color-text-5c5c5c: #5c5c5c;
  --color-measured-8a8a8a: #8a8a8a;
  --color-primary-action: #ff00f4;
  --color-brand-accent-ffffff: #ffffff;
  --color-measured-rgba-27-25-25-0-1: rgba(27, 25, 25, 0.1);
  --color-measured-333333: #333333;
  --color-brand-accent-f1f0ee: #f1f0ee;
  --color-measured-rgba-241-240-238-0-9: rgba(241, 240, 238, 0.9);
  --color-surface: rgba(255, 255, 255, 0.8);
  --color-measured-rgba-22-22-22-0-06: rgba(22, 22, 22, 0.06);
  --color-measured-rgba-255-255-255-0-2: rgba(255, 255, 255, 0.2);

  /* Font families */
  --font-geist-variable: "Geist Variable", Arial, sans-serif;
  --font-helvetica-now-display: "Helvetica Now Display", "Helvetica Neue", helvetica, arial, sans-serif;
  --font-kaftan-serif: "Kaftan Serif", georgia, "Times New Roman", serif;
  --font-inter: inter, -apple-system, "Segoe UI", sans-serif;
  --font-geist-mono-variable: "Geist Mono Variable", sans-serif;

  /* Type scale */
  --text-display: 56px;
  --leading-display: 67.2px;
  --tracking-display: -1.68px;
  --text-large-heading: 32px;
  --leading-large-heading: 41.6px;
  --tracking-large-heading: -0.64px;
  --text-heading: 28px;
  --leading-heading: 39.2px;
  --tracking-heading: -0.56px;
  --text-subheading: 18px;
  --leading-subheading: 25.2px;
  --tracking-subheading: -0.36px;
  --text-body-large: 32px;
  --leading-body-large: 32px;
  --tracking-body-large: -0.32px;
  --text-body: 18px;
  --leading-body: 27px;
  --text-body-small: 14px;
  --leading-body-small: 17.5px;
  --text-caption: 12px;
  --leading-caption: 18px;
  --text-monospace: 14px;
  --leading-monospace: 20px;
  --tracking-monospace: -0.28px;

  /* Spacing */
  --spacing-navigation: 6px;
  --spacing-measured: 20px;
  --spacing-navigation-2: 9.2px;
  --spacing-navigation-3: 8px;
  --spacing-navigation-4: 4px;
  --spacing-navigation-5: 12px;
  --spacing-measured-2: 7.6px;

  /* Container */
  --container-max-width: 100%;
  --container-max-width-2: 1280px;

  /* Radius */
  --radius-buttons: 0px;
  --radius-buttons-2: 6px;
  --radius-inputs: 0px;
  --radius-element: 4px;
  --radius-element-2: 16px;
  --radius-element-3: 6px;
  --radius-navigation: 0px;
  --radius-navigation-2: 6px;
}
```

### Tailwind v4

```css
@theme {

  /* Colors */
  --color-measured-101010: #101010;
  --color-action-accent: #161616;
  --color-text-fff5cb: #fff5cb;
  --color-text-and-surface: #343434;
  --color-text-5c5c5c: #5c5c5c;
  --color-measured-8a8a8a: #8a8a8a;
  --color-primary-action: #ff00f4;
  --color-brand-accent-ffffff: #ffffff;
  --color-measured-rgba-27-25-25-0-1: rgba(27, 25, 25, 0.1);
  --color-measured-333333: #333333;
  --color-brand-accent-f1f0ee: #f1f0ee;
  --color-measured-rgba-241-240-238-0-9: rgba(241, 240, 238, 0.9);
  --color-surface: rgba(255, 255, 255, 0.8);
  --color-measured-rgba-22-22-22-0-06: rgba(22, 22, 22, 0.06);
  --color-measured-rgba-255-255-255-0-2: rgba(255, 255, 255, 0.2);

  /* Font families */
  --font-geist-variable: "Geist Variable", Arial, sans-serif;
  --font-helvetica-now-display: "Helvetica Now Display", "Helvetica Neue", helvetica, arial, sans-serif;
  --font-kaftan-serif: "Kaftan Serif", georgia, "Times New Roman", serif;
  --font-inter: inter, -apple-system, "Segoe UI", sans-serif;
  --font-geist-mono-variable: "Geist Mono Variable", sans-serif;

  /* Type scale */
  --text-display: 56px;
  --leading-display: 67.2px;
  --tracking-display: -1.68px;
  --text-large-heading: 32px;
  --leading-large-heading: 41.6px;
  --tracking-large-heading: -0.64px;
  --text-heading: 28px;
  --leading-heading: 39.2px;
  --tracking-heading: -0.56px;
  --text-subheading: 18px;
  --leading-subheading: 25.2px;
  --tracking-subheading: -0.36px;
  --text-body-large: 32px;
  --leading-body-large: 32px;
  --tracking-body-large: -0.32px;
  --text-body: 18px;
  --leading-body: 27px;
  --text-body-small: 14px;
  --leading-body-small: 17.5px;
  --text-caption: 12px;
  --leading-caption: 18px;
  --text-monospace: 14px;
  --leading-monospace: 20px;
  --tracking-monospace: -0.28px;

  /* Spacing */
  --spacing-navigation: 6px;
  --spacing-measured: 20px;
  --spacing-navigation-2: 9.2px;
  --spacing-navigation-3: 8px;
  --spacing-navigation-4: 4px;
  --spacing-navigation-5: 12px;
  --spacing-measured-2: 7.6px;

  /* Container */
  --container-max-width: 100%;
  --container-max-width-2: 1280px;

  /* Radius */
  --radius-buttons: 0px;
  --radius-buttons-2: 6px;
  --radius-inputs: 0px;
  --radius-element: 4px;
  --radius-element-2: 16px;
  --radius-element-3: 6px;
  --radius-navigation: 0px;
  --radius-navigation-2: 6px;
}
```

## Coverage & Important Limitations

Measurements are observed; semantic classifications are inferred from measured usage. Missing evidence is reported as unknown rather than estimated.
- Only selected viewport sizes are measured; intermediate widths and interaction states are not verified.
- Computed font-family is a stack; selected glyph font is not verified.
- Pseudo-elements, third-party overlays and glyph-level font selection are not verified.
- Only the sampled portion of the DOM was measured; content beyond the sampling limit may contain styles this document does not describe.
- Theme capture sets only the browser prefers-color-scheme preference. Site theme controls, cookies and stored preferences are not changed; a requested scheme does not prove site support.
- Conflicting CTA radius measurements: capture 1: 1440x900, auto: 0px, 6px, 8px. No shared button radius rule is established for this capture.
- Load status of 12 declared font resources was not verified, so the font actually used for glyphs is not confirmed.
- 3 observed component classes measured more distinct treatments than the document lists, so the remaining treatments are omitted rather than summarised.

**Coverage:** 250 visible elements sampled from 271 colour observations (16 distinct values), 9 type styles, 114 spacing and 44 radius observations, 0 shadow observations.

Document model version 2. Captured 2026-11-26T23:38:38.166Z.


---

## Global Refinement Rules — Neutral-First Semantic System & Anti-Slop

1. **Neutral-First Feedback**:
   - Feedback containers (success, error, warning, info, permission) use neutral `#FFFFFF` surfaces and neutral `#1616161F` borders with `#161616` headings and `#5C5C5C` supporting text.
   - Avoid full-surface emerald, red, amber, or blue-tinted alert cards as default feedback patterns.
   - Use contextual, specific copy (e.g., `"Account access restored"`, `"Couldn't update subscription"`, `"4 of 5 accounts updated"`) instead of generic headings (`"Action Completed"`, `"Success!"`).
2. **Contextual Use of Cards & Removing Unnecessary Containers**:
   - Do not wrap simple supporting text or single metadata lines in extra bordered cards. Use plain supporting text, inline feedback, compact toasts, or thin horizontal dividers.
3. **Semantic Color Restrictions & Functional Exceptions**:
   - Reserve semantic foreground/border colors strictly for functional signals: inline validation text & affected input borders, destructive action buttons/labels, diff additions/deletions, progress/usage bars, and meaningful chart series.
4. **Status Treatment**:
   - Normal states (`Active`, `Paid`, `Published`, `Completed`, `Success`, `Operational`) use neutral plain text (`#161616` / `#5C5C5C`).
   - Exceptional states (`Failed`, `Banned`, `Unavailable`, `Suspended`, `Degraded`, `Pending`) may use restrained semantic text without saturated pill backgrounds.
5. **Bulk Selection Styling**:
   - Integrate bulk selection into the table toolbar using neutral `#FFFFFF` surface, `#1616161F` border, explicit selection count + scope, `Actions ▾`, and clear action (`Clear` / `×`).
6. **ZERO DOTS Requirement**:
   - No status dots (`● Active`), decorative bullet separators (`•`), three-dot menus (`...`, `⋮`), three-dot loading animations, or dot pagination indicators. Use explicit text labels, `—` separators, and numbered/cursor pagination.

---

## Global Dark Mode Design System

### 1. Theme Architecture
- **Single-source-of-truth files:** Light and Dark designs live side-by-side inside the same feature pages across `public.figcraft`, `user.figcraft`, and `admin.figcraft` (`... / Light` and `... / Dark` artboards).
- **Shared Semantic Collection:** All 3 FigCraft files define the `Semantic` variable collection (`VariableCollectionId:2`) with two modes (`Light` and `Dark`) and 25 color tokens, bound to component/artboard layers with explicit `Light`/`Dark` mode assignments on each artboard root.
- **Typography & Accent:** `Geist Variable` (with `Geist Mono Variable` for technical/code blocks) and primary accent `#00B8ED` are preserved identically across both themes.

### 2. Light & Dark Theme Tokens (Finalized Values)
| Semantic Token | Light | Dark |
| :--- | :--- | :--- |
| `Background / Page` | `#F1F0EE` | `#141414` |
| `Background / Sidebar` | `#F8F7F6` | `#191919` |
| `Surface / Default` | `#FFFFFF` | `#1C1C1C` |
| `Surface / Elevated` | `#FFFFFF` | `#242424` |
| `Surface / Subtle` | `#F7F6F5` | `#202020` |
| `Surface / Hover` | `#ECEAE7` | `#262626` |
| `Surface / Selected` | `#E6E4E1` | `#292929` |
| `Surface / Canvas` | `#F8F7F6` | `#151515` |
| `Surface / Canvas Node` | `#FFFFFF` | `#202020` |
| `Input / Background` | `#FFFFFF` | `#1C1C1C` |
| `Border / Default` | `#1616161F` | `#333333` |
| `Border / Subtle` | `#16161614` | `#2B2B2B` |
| `Border / Strong` | `#16161638` | `#484848` |
| `Border / Canvas Node` | `#1616161F` | `#393939` |
| `Text / Primary` | `#161616` | `#F0F0ED` |
| `Text / Secondary` | `#5C5C5C` | `#AAAAA6` |
| `Text / Muted` | `#8A8A8A` | `#8E8E8A` |
| `Accent / Primary` | `#00B8ED` | `#00B8ED` |
| `Accent / On Primary` | `#FFFFFF` | `#141414` |
| `Accent / Subtle` | `#DFF5FD` | `#0D2C36` |
| `Canvas / Grid` | `#E6E4E1` | `#292929` |
| `Canvas / Edge` | `#8A8A8A` | `#626262` |

### 3. Semantic Color Usage & Neutral-First Feedback
- **Restrained Dark Semantic Foregrounds:** Success `#87B69A`, Warning `#D6B17A`, Error `#E18B83`, Destructive `#E18B83` / `#D92D20` (buttons).
- **Neutral-First Feedback:** Toasts, alerts, and callouts use `#1C1C1C` / `#242424` neutral surfaces with `#333333` borders and `#F0F0ED` headings (no emerald/red/amber/blue card fills).
- **ZERO DOTS:** Preserved across all Dark Mode artboards and menus (explicit status labels, checkmarks for active theme/selections, `—` separators).

### 4. Surface Hierarchy, Typography Contrast & Accessibility
- **Luminance Hierarchy:** Page `#141414` → Sidebar `#191919` → Content `#1C1C1C` → Elevated overlays/dialogs/dropdowns `#242424`.
- **WCAG AA Contrast:**
  - `#F0F0ED` on `#141414` / `#1C1C1C` exceeds `15:1`.
  - `#AAAAA6` on `#1C1C1C` exceeds `6.5:1`.
  - `Text / Muted` adjusted from `#858581` to `#8E8E8A` so muted metadata passes `>= 4.5:1` even on `#242424` elevated surfaces.
  - Primary `#00B8ED` buttons in Dark Mode use `#141414` foreground (`~8.15:1`) instead of white.

### 5. Component State Mapping
- **Default / Hover / Selected / Disabled:** `#1C1C1C` → `#262626` → `#292929`; disabled states preserve readable text contrast (`#8E8E8A` on `#202020`).
- **Inputs & Focus:** `#1C1C1C` input background with `#333333` border; focus ring `#00B8ED`; validation error border `#E18B83` on affected input only.

### 6. Canvas Dark Treatment (Feature Canvas & Task Canvas)
- Canvas background `#151515`, functional grid `#292929`, unselected nodes `#202020` with `#393939` borders, selected node border `#00B8ED` (no neon glow), default edge lines `#626262`.

### 7. Brand Assets, Printable Documents, Charts & Diff Colors
- **Brand Assets:** Google official 4-color logo (`#4285F4`, `#34A853`, `#FBBC05`, `#EA4335`) preserved untouched; GitHub & dark-only marks use `#F0F0ED` on dark surfaces; Specenter mark keeps `#00B8ED`.
- **Printable Invoices:** `Invoice Document` (`user.figcraft` Billing History) retains its printable `#FFFFFF` background with `#161616` text inside the `#141414` dark application chrome.
- **Charts:** Clean neutral gridlines (`#2B2B2B`), readable `#AAAAA6` axis labels, `#00B8ED` primary series without neon glow or decorative dots.
- **Diff Highlighting:** Added text `#87B69A` on `#1A2E22` localized highlight (`+`); removed text `#E18B83` on `#331D1C` localized highlight (`−`).

### 8. Theme Switching Behavior
- **Public Website:** Compact Sun/Moon icon switcher in public navbar without adding a new navbar row.
- **User & Admin Applications:** `Appearance` item (`Light` / `Dark` / `System` with checkmark) inside the existing Account Dropdown — no separate Appearance Settings page.
- **State Preservation & Intended Persistence:** Theme switching is presentation-only (preserves current project, document, canvas viewport, selection, filters, and unsaved edits); intended production persistence restores user/OS preference prior to initial render to prevent theme flash.
