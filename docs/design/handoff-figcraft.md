# Handoff — Port Specenter Design from Wonder to Figcraft

**Prepared:** 2026-11-28
**Status:** Ready to execute. Code exports are in the repo; no PNG reference exists (see §2.2).
**Goal:** Rebuild the existing Specenter design (9 artboards) inside Figcraft, starting from a proper design system rather than screen-by-screen.

---

## 1. What this task actually is

This is a **static design port**, not a prototype build.

The speculative word "prototype" was used earlier and is wrong. What exists in Wonder is nine **static artboards**. No interactive flows were ever built — that work was explicitly cancelled.

**Figcraft has no prototyping capability.** Its documented toolset is: `create_node`, `set_properties`, `batch`, `inspect_document`, `get_node`, `screenshot`, `save_file`, `open_file`, `run_command`. There is no hotspot, frame-linking or interaction-state feature.

What this means in practice:

- "States" become **separate artboards**. The Yearly billing state is its own frame. Collapsed vs expanded comparison categories are separate frames. FAQ open/closed are separate frames.
- Do not search for a way to connect frames. There isn't one.
- If interactive prototypes are needed later, that is a different tool, not this one.

---

## 2. Source material — what you have

The receiving agent **cannot see the Wonder canvas**. Source has been exported to the repo instead.

### 2.1 Code exports — present and authoritative

All nine artboards are in `docs/design/source/`:

```
docs/design/source/
├── landing/
│   ├── Specenter Landing Desktop.tsx      222 KB
│   ├── Specenter Landing Tablet.tsx       130 KB
│   ├── Specenter Landing Mobile.tsx       119 KB
│   └── Motion Annotations.tsx              17 KB
└── pricing/
    ├── Specenter Pricing Desktop.tsx      136 KB
    ├── Specenter Pricing Tablet.tsx       114 KB
    ├── Specenter Pricing Mobile.tsx        99 KB
    ├── Pricing Yearly State.tsx            19 KB
    └── Pricing Placeholder Notes.tsx       20 KB
```

Each file is a self-contained React component with three useful parts:

1. **A `:root` block** with every design token as a CSS custom property. This is the authoritative token source — §5 below was verified against it value by value.
2. **A Tailwind class tree** showing exact nesting, spacing, colours, and text.
3. **Inline `<style>` for fonts**, confirming the Geist and Geist Mono Google Fonts URLs actually used.

### 2.2 Screenshots — not available

PNG capture is not available from this setup. **Plan around it rather than blocking on it.**

Two workarounds, in order of preference:

- **Render the TSX.** The exports are standard React. Stand one up in a scratch Vite/Next page, screenshot it in a browser, and use that as the visual reference. This is the most faithful option and costs about ten minutes of setup.
- **Read the code as the reference.** For QA you then check specific things rather than comparing pictures: column tracks, padding values, wrap behaviour, colour pairings. Slower and easier to miss drift, but workable.

If a visual reference cannot be produced at all, say so when reporting — do not claim visual verification that did not happen.

### 2.3 How to read the source

Do not paste the TSX into Figcraft, and do not paraphrase it from memory. Read the section you are about to build, then translate that section only. The files are large (99–222 KB) and reading a whole one at once wastes context; target the section's opening tag and follow it.

The `className` strings map closely onto Figcraft props — this is the useful shortcut:

| Tailwind | Figcraft |
|---|---|
| `flex flex-row` / `flex flex-col` | `layout: "horizontal"` / `"vertical"` |
| `grid grid-cols-N` | `layout: "grid"` |
| `gap-[24px]` | `gap: 24` |
| `p-[24px]`, `px-` / `py-` | `padding: [t, r, b, l]` |
| `items-center` | `crossAlign: "center"` (vertical) / `mainAlign` (horizontal) |
| `justify-between` | `mainAlign: "spaceBetween"` |
| `items-start` | `crossAlign: "min"` |
| `justify-center` | `mainAlign: "center"` |
| `w-full` / `flex-1` | `sizingH: "fill"` |
| `w-fit` | `sizingH: "hug"` |
| `w-[1216px]` | `sizingH: "fixed"`, `width: 1216` |
| `bg-[var(--color-x)]` | `fill:` the hex from §5.1 |
| `border border-[...]` | `stroke` + `strokeWeight: 1` + `strokeAlign: "inside"` |
| `rounded-[var(--radius-sm)]` | `cornerRadius: 6` |

Anything in that table that does not map cleanly is listed as a conflict in §8.

---

## 3. Mandatory Figcraft rules

These were previously documented in Figcraft skill files that have since been deleted from this machine. They are load-bearing — violating them produces broken output, not merely imperfect output. They are reproduced here so this document stands alone.

### 3.1 No manual coordinates inside frames

Every position inside a frame comes from auto-layout:

```json
{ "layout": "vertical" | "horizontal" | "grid", "gap": 16, "padding": [24, 32, 24, 32],
  "mainAlign": "min|center|max|spaceBetween", "crossAlign": "min|center|max|stretch" }
```

`x` / `y` are **only** valid on root frames sitting directly on the page canvas, used to stop screens from stacking at (0,0).

### 3.2 Every child needs explicit sizing

`sizingH` and `sizingV` must be set on every auto-layout child:

- `"fill"` — expands into available space. Use for full-width sections, dividers, body text, flexible columns.
- `"hug"` — shrinks to content. Use for buttons, badges, labels, auto-height cards.
- `"fixed"` — rigid pixels. Only for icons (16/20/24), avatars, fixed sidebars, and root screen wrappers.

### 3.3 The sizing traps

- `"fill"` on an unparented node or a root frame **fails or collapses to zero size**. Root frames take a fixed width.
- A parent set to `"hug"` **cannot** support `"fill"` children; they collapse to minimum. If children fill, the parent must be `"fixed"` or itself `"fill"` inside a fixed container.

### 3.4 Text wrapping

Text hugs by default, which means **long paragraphs run off the canvas** unless you set:

```json
{ "sizingH": "fill", "sizingV": "hug", "textAutoResize": "HEIGHT" }
```

Every multi-line paragraph in this design needs that trio. This is the single most common failure mode in this port.

### 3.5 Batch, never sequence

One `node.create` per layer, sent sequentially, takes forever and leaves a half-built document when call #n fails. Use `batch` with named steps and `"onError": "abort"` so a failure rolls back cleanly:

```json
{ "label": "Pricing card column", "onError": "abort",
  "commands": [
    { "command": "node.create", "as": "col", "params": { … } },
    { "command": "node.create", "params": { "parent": { "$ref": "col" }, … } }
  ]
}
```

### 3.6 Colours

Hex strings, not Figma float objects: `"fill": "#00B8ED"`. Alpha as 8-digit hex (`"#1616161A"`) or a separate `"opacity"` (0–1).

### 3.7 Verification is mandatory

Before declaring any screen done:

1. `inspect_document` — check nesting, child count, sizing.
2. `screenshot` — check overlap, clipped text, padding, contrast.
3. Compare against the Wonder PNG for that artboard.

---

## 4. Fidelity decision — read before starting

This design **deliberately violates Figcraft's defaults**. The conflict is not cosmetic; it is structural. Someone must choose one of two paths before Phase 1 begins.

**Path A — Faithful port (recommended).** Keep Specenter tokens exactly. Accept that spacing includes 10 / 14 / 20 / 26 / 36 px, radius includes 6 px, and tracking uses exact px values. Cost: several values fall outside Figcraft's encouraged 8 pt rhythm. Benefit: the port looks like the design that was approved.

**Path B — Snap to the 8 pt grid.** Round spacing and radius to 4/8/12/16/24/32/48/64. Cost: visible drift in card padding, section rhythm and heading spacing — the design will read as a slightly different, more generic product. Benefit: fits Figcraft conventions.

**Recommendation: Path A.** The value of this port is fidelity to the approved design. If a snapped variant is also wanted, build it afterwards as a separate exploration, not as the primary port.

Write the chosen path at the top of the Figcraft file, e.g. `Fidelity: Path A (faithful)`, so later contributors do not "fix" deliberate values.

---

## 5. Design system — Phase 0

Build this before any screen. All values are the real Specenter tokens, taken from the Wonder file where all 62 were defined.

### 5.1 Colour tokens

Two tiers: primitives, then semantic aliases pointing at them.

**Primitives**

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

**Semantic aliases**

| Token | Maps to | Hex |
|---|---|---|
| `bg` | neutral-100 | `#F1F0EE` |
| `surface` | neutral-000 | `#FFFFFF` |
| `surface-inset` | neutral-050 | `#F7F6F5` |
| `surface-secondary` | neutral-200 | `#E4E2DF` |
| `surface-canvas` | neutral-150 | `#ECEBE9` |
| `text` | neutral-1000 | `#161616` |
| `text-secondary` | neutral-600 | `#5C5C5C` |
| `text-muted` | neutral-500 | `#8A8A8A` |
| `text-inverse` | neutral-000 | `#FFFFFF` |
| `text-inverse-secondary` | neutral-400 | `#B9B9B9` |
| `border` | — | `#1616161A` (10% black) |
| `border-strong` | neutral-300 | `#D8D6D3` |
| `border-inverse` | — | `#FFFFFF33` (20% white) |
| `accent` | blue-500 | `#00B8ED` |
| `accent-hover` | blue-600 | `#00A3D3` |
| `accent-subtle` | blue-100 | `#DFF5FD` |
| `accent-text` | blue-800 | `#0A6B88` |
| `accent-ink` | blue-900 | `#062B36` |
| `dark-surface` | neutral-900 | `#1D1D1D` |
| `dark-surface-2` | neutral-800 | `#292929` |
| `dark-surface-3` | neutral-700 | `#343434` |
| `surface-hover` | — | `#16161614` |

**Contrast rules already encoded in the design** — preserve them:

- Text on `accent` fill is always `accent-ink` `#062B36`, never white. `#00B8ED` against white is 2.0:1 and fails.
- `accent` used as text on light ground becomes `accent-text` `#0A6B88`.
- `text-muted` `#8A8A8A` is only for non-essential decoration; body copy uses `text-secondary` or darker.

### 5.2 Typography

Families: **Geist** (all UI and body), **Geist Mono** (filenames, IDs, timecodes, task prompts).

**Verify Geist is available in Figcraft before Phase 1.** If it is not, stop and report — do not silently fall back to a system font. Typography carries this design's character, and a silent substitution would be worse than a delay.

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

**Headings are weight 400, never bold.** This is the single most important typographic rule; the design's restraint comes from it. Bold headings would make the whole port read as a generic template.

### 5.3 Spacing

Base scale: `2=8, 3=12, 4=16, 5=20, 6=24, 8=32, 10=40, 12=48, 16=64, 20=80, section=128`.

Note the values that break an 8 pt grid, and keep them under Path A: `10`, `14`, `20`, `26`, `36`, `104`, `132`.

### 5.4 Radius

| Token | Value | Used on |
|---|---|---|
| `xs` | 4 | Badges, small chips, native inputs |
| `sm` | 6 | Buttons, nav pills, inputs |
| `md` | 8 | Segmented controls |
| `lg` | 12 | Cards, panels, images |
| `xl` | 16 | Large containers, composer |

Do not flatten these to one radius. The design intentionally keeps per-component values.

### 5.5 Containers and rythm

| | Desktop | Tablet | Mobile |
|---|---|---|---|
| Artboard width | 1440 | 768 | 390 |
| Page margin | 64 | 40 | 20 |
| Content width | 1216 | 688 | 350 |
| Section padding | 128 | 88 | 64 |
| Navbar height | 72 | 68 | 64 |

### 5.6 Elevation

The reference design measures **no shadows**. Planes separate by border and surface colour, not elevation.

Exactly two shadows exist, both on lifted objects:

- Hero / closing composer: `0 2px 4px rgba(16,16,16,0.04), 0 12px 32px rgba(16,16,16,0.06)`
- Product video stage: `0 24px 64px rgba(16,16,16,0.18)`

Do not add shadows elsewhere. "Make cards pop" is not a valid change.

---

## 6. Component inventory — Phase 0

Build these as master components before screens. This list is what the design actually uses, not an exhaustive UI kit.

**Atoms**

| Component | Variants | Notes |
|---|---|---|
| Button / Primary | default | `accent` fill, `accent-ink` label, radius 6, padding `9×16`, 14/500 |
| Button / Secondary | default | `surface` fill, `border-strong` 1px, `text` label |
| Button / Ghost | default | no fill, `text-secondary` label |
| Button / Icon | 36, 34, 26, 24 | Fixed square, centered icon |
| Badge / Tag | accent, neutral, success, danger, outlined | 12/500, radius 4, padding `2×8` |
| Divider | horizontal, vertical | `border` 1px |
| Icon | 12–40 range | Fixed square wrapper, centered |

**Molecules**

| Component | Notes |
|---|---|
| Nav item | 14/400, `px 12 py 8`, radius 6; active variant uses `surface-hover` + weight 500 |
| Segmented control | Track: `surface` + `border`, padding 3, radius 8. Active segment: `text` fill, `text-inverse` label |
| Suggestion chip | `surface` + `border`, radius 6, padding `9×14`, 14/400, leading 14 px icon |
| Check row | 14 px icon + label, gap 8, 14/400, label line-height 1.5 |
| Credit panel row | Icon wrap 26 px + title 15/500 + description 13 + trailing mono tag |
| Accordion row | 16/500 question + 18 px icon, `py 20`, bottom border 1px |
| Comparison row | 4 columns `34% / 22% / 22% / 22%`, `py 12`, label 14, cells centred |
| Comparison category header | Full-width row, `surface-inset` fill, 13/500 uppercase tracking 0.08em |

**Organisms**

| Component | Notes |
|---|---|
| Navbar | Brand + links + actions. 3 width variants |
| Composer | Outer `surface` + `border` + radius 16 + padding 8; inner input area padding `16×16`; footer row with hint + 36 px submit |
| Footer | Dark `text` ground, 5 columns, bottom row with copyright + social + locale. 3 width variants |
| Pricing card column | Header (name + description) + body (price, CTA, credit panel, benefit list) |
| Credit pack card | Name + amount + price + CTA |
| Product panel (showcase) | Eyebrow + title + visual area. Each of the four has different internal content |

---

## 7. Artboard inventory and build order

Port in this order. Each screenshot must be compared with its Wonder PNG before moving on.

| # | Artboard | Size | Elements | Priority |
|---|---|---|---|---|
| 1 | Pricing Desktop | 1440 × 4463 | 441 | **Pilot — do this first** |
| 2 | Pricing Yearly State | 1440 × 738 | 55 | Small, validates variant approach |
| 3 | Pricing Tablet | 768 × 3999 | 367 | |
| 4 | Pricing Mobile | 390 × 5591 | 325 | |
| 5 | Landing Desktop | 1440 × 10075 | 686 | Largest; only after 1–4 pass |
| 6 | Landing Tablet | 768 × 8873 | 429 | |
| 7 | Landing Mobile | 390 × 9068 | 391 | |
| 8 | Landing Motion Annotations | 520 × 1034 | 53 | Reference notes, not UI |
| 9 | Pricing Placeholder Notes | 560 × 890 | 72 | Reference notes, not UI |

**Total: 2,819 elements.** In Figcraft this means roughly 2,819 `node.create` steps. There is no shortcut in the data model — one node is one step. Budget accordingly and work artboard by artboard.

**Why Pricing Desktop is the pilot:** it contains every hard case — a 3-column connected grid, a comparison table with percentage tracks, a split information panel, dark footer — at 441 elements rather than 686. Failures surface cheaply there.

---

## 8. Known conflicts and decisions

These are the places where a direct translation will break. Each needs a decision, not a workaround invented ad hoc.

| # | Wonder construct | Figcraft reality | Decision |
|---|---|---|---|
| 1 | `absolute left-[44%]` playhead, 3 chapter markers, 4 canvas grid overlays (Product Video section) | Position inside frames comes from auto-layout only | Rebuild as a horizontal flex track: progress bar as a flex child, markers as siblings with `spaceBetween`. Drop the overlay grid, or make it a single image asset. **Do not** approximate with fake x/y. |
| 2 | `max-w-[620px]` on paragraphs (roughly 40 occurrences) | No max-width; text fills its parent | Wrap each long paragraph in a fixed-width frame (620 px) or constrain by parent padding. Adds wrapper frames — expect the element count to rise. |
| 3 | `-mt-[var(--space-3)]` (negative margin, e.g. yearly billing note) | No negative margin | Remove the offset; let the parent's `gap` provide the spacing. |
| 4 | `tracking-[-1.68px]` etc. | Letter-spacing scale may differ | Enter exact px values. Verify on the screenshot against the Wonder PNG; if Figcraft can only take em, convert from px using the size. |
| 5 | Geist / Geist Mono | Availability unknown | **Check first.** If missing, stop and report — do not silently substitute. |
| 6 | ~150 lucide icons | `type: "vector"` with manual `path` | Import each as an SVG path inside a fixed square frame. Do not draw icons from primitives. |
| 7 | `grid-cols-[34%_22%_22%_22%]` (comparison table) | Grid supported; percentage tracks unverified | Try `grid` layout with those tracks. If percentage tracks fail, fall back to two horizontal groups (34 % label column with fixed width, then a 3-equal-column group). Verify visually. |
| 8 | `bg-[linear-gradient(...)]` 28–32 px grid backgrounds | Only `solid` documented | Replace with a subtle solid `surface-inset` fill, or skip the texture. It is a canvas hint, not content. |
| 9 | Backdrop-blur surface (`rgba` + blur) over hero | Blur support unverified | Use solid `surface`. The hero has no busy background behind it, so the blur is invisible anyway. |

**None of these should be solved by changing the design.** Where a construct cannot be reproduced, reproduce the *intent* (a comparable visual grouping), not a different layout.

---

## 9. Content that must not change

The copy is not placeholder filler. It was written against a 55 KB brief with 30 explicit anti-slop prohibitions, and it is part of the deliverable.

**Do not:**

- Rewrite, "improve" or shorten headlines.
- Add marketing words: *supercharge, seamless, unlock, effortless, revolutionise, transform*.
- Add the "Do X. Not Y." construction.
- Add user counts, testimonials, ratings, customer logos, savings claims, urgency or discounts.
- Add "Most popular" or any popularity claim.

**Headlines to preserve verbatim (excerpt):**

- "Plan your app before you write a line of code."
- "Four planning artifacts, generated from one idea"
- "How a project gets planned"
- "Edit the plan, not just the prompt"
- "Hand the plan to the agent you already use"
- "Plan with the stack you actually ship"
- "The rest of the workspace"
- "Plans & pricing"
- "Start with the idea you already have"

**Deliberate omissions** — these are intentional, not oversights:

- No discount or annual-savings badge.
- No credit rollover claim.
- No "unlimited" claim.
- No team-collaboration or deployment benefit.
- No native-integration claim with coding tools. The relationship is described only through exported Markdown files.

---

## 10. Placeholder values

Every price, credit count and limit is provisional. Keep the placeholder form so replacements are trivial.

| ID | Placeholder | Where |
|---|---|---|
| PR-01 | Pro price `$— / month` | Pricing card, comparison header |
| PR-02 | Max price `$— / month` | Pricing card, comparison header |
| PR-03–05 | Credit allowances `— AI credits` | Three credit panels, comparison rows |
| PR-06 | Billing interval and currency | Monthly/yearly; USD is a visual placeholder only |
| PR-07 | Plan entitlement split | Free / Pro-adds / Max-adds lists are a proposal |
| PR-08 | Credit consumption rates | Not published; panel says "uses credits" with no number |
| PR-09 | Project and usage limits | Free = 1 project; Pro/Max = `—` |
| PR-10–11 | Credit pack quantities and prices | All three packs `— credits` / `$—` |
| PR-12 | Billing and credit policies | FAQ answers intentionally absent |

Also provisional: the Specenter brand mark (a square glyph) and the coding-tool / technology logos (letter marks, not official SVGs).

---

## 11. Execution order

**Phase 0 — Foundations**

1. Create the colour tokens (§5.1), two tiers.
2. Create the type styles (§5.2) — after confirming Geist availability.
3. Create spacing and radius tokens (§5.3, §5.4).
4. Build atoms, then molecules, then organisms (§6).
5. Screenshot the component page. Confirm nothing collapsed (a `hug` parent with `fill` children is the usual culprit).

**Phase 1 — Screens**

6. Read `docs/design/source/pricing/Specenter Pricing Desktop.tsx`, section by section.
7. Build Pricing Desktop, one `batch` per section.
8. Verify structurally against the code (or visually if you rendered it — §2.2). Fix before continuing.
9. Repeat for Pricing Yearly, Tablet, Mobile.
10. Then the four Landing artboards.
11. The two notes artboards last — they are reference material.

**Checkpoint rule:** never start artboard *n+1* while artboard *n* still has a visible defect against its PNG. Drift compounds; a broken button becomes forty broken buttons.

---

## 12. Verification checklist

Per artboard, before declaring done:

- [ ] No element overlaps another
- [ ] No clipped text — check descenders and long labels
- [ ] Every multi-line paragraph wraps (has `textAutoResize: "HEIGHT"` and `sizingH: "fill"`)
- [ ] No zero-height or zero-width frames
- [ ] Padding is consistent down the screen
- [ ] Heading weight is 400 throughout
- [ ] Text on accent fill is `#062B36`, not white
- [ ] Comparison table columns are `34 / 22 / 22 / 22`
- [ ] Footer columns align, bottom row separated by a divider
- [ ] Checked against the TSX source for the same artboard
- [ ] Copy is unchanged

---

## 13. Open questions

Answer these before work starts; they change the output.

1. **Fidelity path** — A (faithful, recommended) or B (snap to 8 pt)?
2. **Scope** — Pricing Desktop as a pilot first, or all nine artboards?
3. **Geist availability** in Figcraft — needs a concrete check, not an assumption. The export confirms the design uses `font-family: "Geist"` and `"Geist Mono"`; whether Figcraft can load them is the open part.
4. **Grid backgrounds** — keep as solid tint, or omit entirely?
5. **Icons** — should they be imported individually as SVG paths, or replaced with a Figcraft-native icon set? (Replacing changes the visual language; prefer importing.)
6. **Visual reference** — will you render the TSX to get a screenshot (§2.2), or verify structurally only?

---

## 14. What was actually built, for context

Two Wonder pages, nine artboards, 62 design tokens, built 2026-11-28.

**Landing** — 13 approved sections: navbar, centred hero with composer, product video, four-panel product showcase, planning workflow, AI-assisted editing, coding ecosystem, tech stack, capabilities grid, pricing, FAQ, closing composer, multi-column footer. Three widths plus a motion-annotation sheet.

**Pricing** — 9 approved sections: navbar, compact hero with billing selector, three connected plan columns, AI credits overview, comparison table with four categories, additional credits, pricing FAQ, closing CTA, shared footer. Three widths, a yearly-state variant, and a placeholder-notes sheet.

**Design lineage:** Relume Light as the foundation, taken from the reference stylesheet's own tokens — a warm neutral ramp with Geist typography and weight-400 headings — with Relume's magenta `#ff00f4` deliberately replaced by Specenter blue `#00B8ED`. The reference's own measurement document and scraped HTML remain in `docs/design/` and are the authority for any token question this document does not answer.