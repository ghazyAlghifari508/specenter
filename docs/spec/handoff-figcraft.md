# Specenter — Figcraft Build Specification

Source of truth for rebuilding the Specenter UI in Figcraft.
All values below were read from the exported React files in `docs/design/source/`.

---

## 1. Scope

Nine static artboards: four Landing, five Pricing, at three viewport widths each plus two reference sheets.

Build order and priority are in §6. Phase 0 (tokens and components) precedes Phase 1 (screens).

For Figcraft's own layout semantics — auto-layout, sizing, batching — use Figcraft's documentation. This document specifies the design, not the tool.

---

## 2. Source files

| Artboard | File | Size |
|---|---|---|
| Landing Desktop | `source/landing/Specenter Landing Desktop.tsx` | 222 KB |
| Landing Tablet | `source/landing/Specenter Landing Tablet.tsx` | 130 KB |
| Landing Mobile | `source/landing/Specenter Landing Mobile.tsx` | 119 KB |
| Motion Annotations | `source/landing/Motion Annotations.tsx` | 17 KB |
| Pricing Desktop | `source/pricing/Specenter Pricing Desktop.tsx` | 136 KB |
| Pricing Tablet | `source/pricing/Specenter Pricing Tablet.tsx` | 114 KB |
| Pricing Mobile | `source/pricing/Specenter Pricing Mobile.tsx` | 99 KB |
| Pricing Yearly State | `source/pricing/Pricing Yearly State.tsx` | 19 KB |
| Pricing Placeholder Notes | `source/pricing/Pricing Placeholder Notes.tsx` | 20 KB |

Each file contains a `:root` block with every token as a CSS custom property, a Tailwind class tree with exact nesting, and the Google Fonts links actually used.

Read one section at a time. The files are 99–222 KB; loading a whole file at once wastes context.

### Visual reference

No PNG export exists. To obtain one, render the TSX in a scratch Vite or Next page and screenshot it. The exports are standard React components.

If a visual reference cannot be produced, verify structurally instead: column tracks, padding values, wrap behaviour, colour pairings. Do not report visual verification that did not happen.

---

## 3. Colour tokens

Verified against the `:root` block in the exports.

### Primitives

| Token | Value |
|---|---|
| `neutral-1000` | `#161616` |
| `neutral-900` | `#1D1D1D` |
| `neutral-800` | `#292929` |
| `neutral-700` | `#343434` |
| `neutral-600` | `#5C5C5C` |
| `neutral-500` | `#8A8A8A` |
| `neutral-400` | `#B9B9B9` |
| `neutral-300` | `#D8D6D3` |
| `neutral-200` | `#E4E2DF` |
| `neutral-150` | `#ECEBE9` |
| `neutral-100` | `#F1F0EE` |
| `neutral-050` | `#F7F6F5` |
| `neutral-000` | `#FFFFFF` |
| `ink` | `#101010` |
| `blue-500` | `#00B8ED` |
| `blue-600` | `#00A3D3` |
| `blue-100` | `#DFF5FD` |
| `blue-800` | `#0A6B88` |
| `blue-900` | `#062B36` |
| `green-500` | `#16B364` |
| `green-100` | `#D0F0E0` |
| `yellow-500` | `#EAAA08` |
| `yellow-100` | `#FBEECE` |
| `red-500` | `#FF4848` |
| `red-100` | `#FFDADA` |
| `diff-add` | `#DDF5E7` |
| `diff-remove` | `#FBE3E3` |

### Semantic roles

| Token | Value | Applied to |
|---|---|---|
| `bg` | `#F1F0EE` | Page ground |
| `surface` | `#FFFFFF` | Cards, panels, inputs |
| `surface-inset` | `#F7F6F5` | Recessed rows, headers |
| `surface-secondary` | `#E4E2DF` | Plan headers, neutral chips |
| `surface-canvas` | `#ECEBE9` | Canvas ground |
| `surface-hover` | `#16161614` | Active nav item |
| `text` | `#161616` | Headings, body, dark sections |
| `text-secondary` | `#5C5C5C` | Body copy, captions, links |
| `text-muted` | `#8A8A8A` | Decoration only |
| `text-inverse` | `#FFFFFF` | On dark ground |
| `text-inverse-secondary` | `#B9B9B9` | On dark ground, secondary |
| `border` | `#1616161A` | All hairline rules |
| `border-strong` | `#D8D6D3` | Secondary button outline |
| `border-inverse` | `#FFFFFF33` | Rules on dark ground |
| `accent` | `#00B8ED` | Primary action, active state |
| `accent-hover` | `#00A3D3` | Hover |
| `accent-subtle` | `#DFF5FD` | Pro plan header, CTA banner |
| `accent-text` | `#0A6B88` | Accent used as text on light |
| `accent-ink` | `#062B36` | All text on `accent` fills |
| `dark-surface` | `#1D1D1D` | Video stage |
| `dark-surface-2` | `#292929` | Workflow stage cards |
| `dark-surface-3` | `#343434` | Nested dark surfaces |

### Contrast pairs

These pairings are fixed. Do not substitute.

- Text on `accent` → `accent-ink` `#062B36`.
- Accent text on light ground → `accent-text` `#0A6B88`.
- Body copy → `text-secondary` or darker. `text-muted` is not for reading.
- Dark sections: `text` as fill, `text-inverse` for headings, `text-inverse-secondary` for body.

---

## 4. Typography

Families: `Geist` (all UI), `Geist Mono` (filenames, IDs, timecodes, task prompts). Both load from Google Fonts.

| Role | Size | Line height | Tracking | Weight |
|---|---|---|---|---|
| Display | 56 | 67.2 | −1.68 | 400 |
| Heading 1 | 44 | 52.8 | −0.88 | 400 |
| Heading 2 | 32 | 41.6 | −0.64 | 400 |
| Heading 3 | 28 | 39.2 | −0.56 | 400 |
| Subheading | 20 | 28 | −0.2 | 400 |
| Body large | 18 | 27 | normal | 400 |
| Body | 16 | 24 | normal | 400 |
| UI | 14 | 21 | normal | 400 |
| Caption | 12 | 18 | normal | 400 |
| Mono | 14 | 20 | −0.28 | 500 |

**All headings are weight 400.** No heading anywhere in either page uses a heavier weight.

Uppercase labels (eyebrows, category headers) use `0.08em`–`0.14em` tracking at weight 400–500.

---

## 5. Layout constants

| | Desktop | Tablet | Mobile |
|---|---|---|---|
| Artboard width | 1440 | 768 | 390 |
| Page margin | 64 | 40 | 20 |
| Content width | 1216 | 688 | 350 |
| Section padding (vertical) | 128 | 88 | 64 |
| Navbar height | 72 | 68 | 64 |

### Spacing scale

`8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 128`

Values used outside that scale, all intentional: `2, 3, 4, 6, 10, 14, 26, 36, 56, 104, 132`.

### Radius

| Value | Applied to |
|---|---|
| `4` | Badges, small chips, native inputs |
| `6` | Buttons, nav pills, inputs, credit panels |
| `8` | Segmented controls |
| `12` | Cards, panels, images |
| `16` | Composer, large containers |
| `999` | Pills, circular buttons |

### Elevation

The design uses borders and surface colour, not shadows. Two exceptions:

| Element | Shadow |
|---|---|
| Hero composer, closing composer | `0 2px 4px rgba(16,16,16,0.04), 0 12px 32px rgba(16,16,16,0.06)` |
| Product video stage | `0 24px 64px rgba(16,16,16,0.18)` |

No other shadows exist.

---

## 6. Artboards and build order

| Order | Artboard | Size | Elements |
|---|---|---|---|
| 1 | Pricing Desktop | 1440 × 4463 | 441 |
| 2 | Pricing Yearly State | 1440 × 738 | 55 |
| 3 | Pricing Tablet | 768 × 3999 | 367 |
| 4 | Pricing Mobile | 390 × 5591 | 325 |
| 5 | Landing Desktop | 1440 × 10075 | 686 |
| 6 | Landing Tablet | 768 × 8873 | 429 |
| 7 | Landing Mobile | 390 × 9068 | 391 |
| 8 | Motion Annotations | 520 × 1034 | 53 |
| 9 | Pricing Placeholder Notes | 560 × 890 | 72 |

Total 2819 elements.

Pricing Desktop first: it contains every hard case (three-column connected grid, percentage-track table, split information panel, dark footer) at the smallest element count among the full screens.

Artboards 8 and 9 are reference sheets, not UI.

---

## 7. Components

Build these before any screen. This is the set the design uses.

### Atoms

| Component | Variants | Specification |
|---|---|---|
| Button / Primary | default | `accent` fill, `accent-ink` label, radius 6, padding 9×16, 14/500 |
| Button / Secondary | default | `surface` fill, `border-strong` 1px, `text` label, radius 6, padding 9×16, 14/500 |
| Button / Ghost | default | no fill, `text-secondary` label, 14/400 |
| Button / Icon | 36, 34, 26, 24 | Fixed square, radius 6 or 999, centred icon |
| Badge | accent, neutral, success, danger, outlined | 12/500, radius 4, padding 2×8 |
| Divider | horizontal, vertical | `border` 1px |
| Icon | 12–40 | Fixed square wrapper, centred |

### Molecules

| Component | Specification |
|---|---|
| Nav item | 14/400, padding 12×8, radius 6. Active: `surface-hover` fill, weight 500 |
| Segmented control | Track `surface` + `border`, padding 3, radius 8. Active segment `text` fill, `text-inverse` label, 13/500 |
| Suggestion chip | `surface` + `border`, radius 6, padding 9×14, 14/400, leading 14px icon |
| Check row | 14px icon + label, gap 8, 14/400, line height 1.5 |
| Credit row | Icon wrap 26px + title 15/500 + description 13/400 + trailing mono tag |
| Accordion row | Question 16/500, icon 18px, padding 20 vertical, bottom border 1px |
| Comparison row | 4 columns 34/22/22/22, padding 12 vertical, label 14 left, cells centred |
| Comparison category | Full-width, `surface-inset` fill, 13/500 uppercase, tracking 0.08em |
| Plan credit panel | Radius 6, padding 12, value 15/500 mono, note 12/400 |

### Organisms

| Component | Specification |
|---|---|
| Navbar | Brand + links + actions. Three width variants |
| Composer | `surface` + `border`, radius 16, padding 8. Input area 16×16. Footer: hint left, 36px submit right |
| Footer | `text` ground, five columns, bottom row with copyright + social + locale. Three width variants |
| Plan column | Header (name + description) + body (price, CTA, credit panel, benefit list) |
| Credit pack card | Name + amount + price + CTA |
| Showcase panel | Eyebrow + title + visual area. Four variants, each with different internal content |

---

## 8. Constructs that need a decision

These are places where the source markup will not translate directly. Each needs a decision before build, not an improvised workaround.

| # | Source construct | Problem | Suggested approach |
|---|---|---|---|
| 1 | `absolute left-[44%]` playhead, three chapter markers, four overlay grid backgrounds (Product Video) | Position inside a frame comes from layout, not coordinates | Rebuild as a horizontal track: progress as a flex child, markers as siblings with `spaceBetween`. Drop the overlay grid or supply it as an image. |
| 2 | `max-w-[620px]` on ~40 paragraphs | Text fills its parent; no max-width | Wrap each long paragraph in a fixed-width frame (620px), or constrain by parent padding. Element count will rise. |
| 3 | `-mt-[var(--space-3)]` (yearly billing note) | Negative margin unsupported | Remove the offset; let the parent gap provide spacing. |
| 4 | `tracking-[-1.68px]` and similar | Letter-spacing units may differ | Enter exact px. If only em is accepted, convert from px using the size. Verify against source. |
| 5 | `grid-cols-[34%_22%_22%_22%]` (comparison table) | Percentage tracks unverified | Try grid with those tracks. If unsupported, use a fixed-width 34% label column plus a three-equal-column group. |
| 6 | `bg-[linear-gradient(...)]` 28–32px grid backgrounds | Only solid fills documented | Use a solid `surface-inset` fill, or omit. The texture is a canvas hint, not content. |
| 7 | Backdrop blur over hero | Blur support unverified | Use solid `surface`. Nothing busy sits behind it, so the blur is not visible. |
| 8 | ~150 lucide icons | Icons need vector paths | Import each as an SVG path inside a fixed square frame. Do not draw icons from primitives. |

Resolve these by reproducing the intent — a comparable visual grouping — not by changing the layout.

---

## 9. Fixed copy

Copy is a deliverable, not filler. It was written against a brief with explicit prohibitions.

Do not rewrite, shorten, or paraphrase any headline.

Headlines, verbatim:

- Plan your app before you write a line of code.
- Four planning artifacts, generated from one idea
- How a project gets planned
- Edit the plan, not just the prompt
- Hand the plan to the agent you already use
- Plan with the stack you actually ship
- The rest of the workspace
- Plans & pricing
- Start with the idea you already have

Prohibited additions:

- Marketing adjectives: supercharge, seamless, unlock, effortless, transform, revolutionise
- The "Do X. Not Y." construction
- User counts, testimonials, ratings, customer logos, savings percentages, urgency
- "Most popular" or any popularity claim
- Discount badges, countdowns, credit-rollover claims, "unlimited" claims
- Team collaboration, hosting, deployment, or code-generation benefits
- Native-integration or partnership claims with coding tools

Product limitations are deliberate and stay: greenfield planning only, no existing-codebase analysis, no code generation, no deployment.

---

## 10. Placeholders

Every price, credit count, and limit is provisional. Preserve the placeholder form so replacement is a text edit.

| ID | Value | Location |
|---|---|---|
| PR-01 | Pro price `$— / month` | Pricing card, comparison header |
| PR-02 | Max price `$— / month` | Pricing card, comparison header |
| PR-03–05 | Credit allowances `— AI credits` | Three credit panels, comparison rows |
| PR-06 | Billing interval and currency | Monthly/yearly; USD is a visual placeholder only |
| PR-07 | Plan entitlement split | Free / Pro-adds / Max-adds lists are a proposal |
| PR-08 | Credit consumption rates | Panel states "uses credits" with no number |
| PR-09 | Project and usage limits | Free = 1; Pro and Max = `—` |
| PR-10–11 | Credit pack quantities and prices | All three packs `— credits` / `$—` |
| PR-12 | Billing and credit policies | FAQ answers intentionally absent |

Also provisional: the Specenter brand mark (square glyph) and all coding-tool and technology logos (letter marks, not official assets).

---

## 11. Verification

Per artboard before it counts as done:

- No element overlaps another
- No clipped text, including descenders and long labels
- Every multi-line paragraph wraps to its container width
- No zero-height or zero-width frames
- Padding consistent down the screen
- All headings at weight 400
- Text on accent fill is `#062B36`
- Comparison columns at 34/22/22/22
- Footer columns aligned, bottom row separated by a divider
- Copy unchanged
- Checked against the TSX source for that artboard

Never begin artboard *n+1* while artboard *n* still has a visible defect. Drift compounds.

---

## 12. Open questions

1. **Fidelity**: keep the exact values in this document, or snap spacing to a stricter grid? Snapping changes card padding, section rhythm, and heading spacing.
2. **Scope**: Pricing Desktop as a pilot, or all nine?
3. **Geist availability** in Figcraft: the exports confirm the design specifies `"Geist"` and `"Geist Mono"`. Whether they can be loaded must be checked, not assumed. If unavailable, report it rather than substituting silently.
4. **Icons**: import individually as SVG paths, or replace with a native icon set? Replacing changes the visual language.
5. **Visual reference**: render the TSX for screenshots, or verify structurally only?