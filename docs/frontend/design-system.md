# Specenter Design System Reference

## 1. Source-of-Truth Hierarchy

1. **Latest owner-approved FigCraft artboards** (`design/figcraft/public.figcraft`, `user.figcraft`, `admin.figcraft`)
2. **FigCraft design system definitions** (`00 · Design System` pages, 106 variables, 52 styles)
3. **Explicit Specenter product decisions** (greenfield-only planning, Free/Pro/Max plans, monthly usage + optional one-time extra usage, no invented commercial policies)
4. **Supporting historical docs & TSX exports** (`docs/spec/DESIGN.md` Dark Mode refinement rules, `docs/spec/handoff-figcraft.md`, `docs/spec/source/`) — Relume capture measurements/pink `#ff00f4` in `DESIGN.md` are explicitly excluded.

Full frame-by-frame inventory: [`figcraft-manifest.json`](./figcraft-manifest.json) (31 pages, 694 top-level frames).

---

## 2. Runtime Token System

Single runtime source of truth: [`src/styles/tokens.css`](../../src/styles/tokens.css) mapped into Tailwind CSS v4 via `@theme inline` and `@custom-variant dark (&:where(.dark, .dark *));` in [`src/styles/app.css`](../../src/styles/app.css).

### Semantic Colors

| CSS Variable             | Tailwind Token                |       Light |      Dark | Role                              |
| ------------------------ | ----------------------------- | ----------: | --------: | --------------------------------- |
| `--background`           | `bg-background`               |   `#F1F0EE` | `#141414` | Page ground                       |
| `--sidebar-background`   | `bg-sidebar`                  |   `#F8F7F6` | `#191919` | User/admin sidebar ground         |
| `--surface`              | `bg-surface`                  |   `#FFFFFF` | `#1C1C1C` | Default cards, panels, controls   |
| `--surface-elevated`     | `bg-surface-elevated`         |   `#FFFFFF` | `#242424` | Popovers, menus, dialogs          |
| `--surface-subtle`       | `bg-surface-subtle`           |   `#F7F6F5` | `#202020` | Inset headers, subtle rows        |
| `--surface-secondary`    | `bg-surface-secondary`        |   `#E4E2DF` | `#262626` | Neutral badges, secondary tracks  |
| `--surface-hover`        | `bg-surface-hover`            | `#16161614` | `#262626` | Interactive hover/active item     |
| `--surface-selected`     | `bg-surface-selected`         |   `#E6E4E1` | `#292929` | Selected state surface            |
| `--input-background`     | `bg-input-bg`                 |   `#FFFFFF` | `#1C1C1C` | Input, textarea, select trigger   |
| `--foreground`           | `text-foreground`             |   `#161616` | `#F0F0ED` | Primary headings & copy           |
| `--foreground-secondary` | `text-foreground-secondary`   |   `#5C5C5C` | `#AAAAA6` | Supporting copy, labels, links    |
| `--foreground-muted`     | `text-foreground-muted`       |   `#8A8A8A` | `#8E8E8A` | Placeholders, secondary metadata  |
| `--foreground-inverse`   | `text-foreground-inverse`     |   `#FFFFFF` | `#141414` | Inverse controls / tooltips       |
| `--border`               | `border-border`               | `#1616161F` | `#333333` | Default hairline dividers & cards |
| `--border-subtle`        | `border-border-subtle`        | `#16161614` | `#2B2B2B` | Subtle internal rules             |
| `--border-strong`        | `border-border-strong`        |   `#D8D6D3` | `#484848` | Secondary button outlines         |
| `--border-input`         | `border-border-input`         | `#16161633` | `#333333` | Form input/select borders         |
| `--accent`               | `bg-accent`                   |   `#00B8ED` | `#00B8ED` | Primary action fill               |
| `--accent-hover`         | `bg-accent-hover`             |   `#00A3D3` | `#00A3D3` | Primary action hover              |
| `--accent-subtle`        | `bg-accent-subtle`            |   `#DFF5FD` | `#0D2C36` | Highlighted row / subtle accent   |
| `--accent-text`          | `text-accent-text`            |   `#0A6B88` | `#67D8F7` | Accent text on light/dark         |
| `--accent-foreground`    | `text-accent-foreground`      |   `#062B36` | `#141414` | Text/icons on `--accent` fill     |
| `--danger`               | `bg-danger` / `border-danger` |   `#D92D20` | `#D92D20` | Destructive CTA & invalid border  |
| `--danger-text`          | `text-danger-text`            |   `#C62828` | `#E18B83` | Validation & destructive labels   |

Additional scoped tokens in `tokens.css`: `--canvas-background`, `--canvas-grid`, `--canvas-node-background`, `--canvas-node-border`, `--canvas-edge`, `--dark-surface` (`#1D1D1D`..`#343434`), `--diff-add-*`, `--diff-remove-*`, `--radius-xs` (`4px`) through `--radius-pill` (`999px`), `--shadow-composer`, and `--shadow-video-stage`.

---

## 3. Appearance & Persistence (`src/lib/theme/`)

- **Types:** `ThemePreference = 'light' | 'dark' | 'system'`, `ResolvedTheme = 'light' | 'dark'`.
- **Storage key:** `localStorage` key `'specenter.theme'` (fallback to `'system'` if missing, invalid, or restricted). Selecting `'system'` never overwrites `'system'` with the resolved OS value.
- **Pre-hydration flash prevention:** `getPreHydrationThemeScript()` runs in `<head>` via `__root.tsx` before first paint, toggling `.dark` and setting `document.documentElement.style.colorScheme`.
- **Runtime subscription:** `ThemeProvider` uses `useSyncExternalStore` for both stored preference and `window.matchMedia('(prefers-color-scheme: dark)')`, reacting immediately to OS theme changes while `'system'` is active and cleaning up listeners on unmount.
- **Placement:** `ThemeIconToggle` (for F03 public navbar) and `ThemeOptionList` (for F10/F21 account dropdowns) live in [`src/components/shared/theme-toggle.tsx`](../../src/components/shared/theme-toggle.tsx).

---

## 4. Typography & Responsive Constants

- **Self-hosted fonts:** `@fontsource-variable/geist` and `@fontsource-variable/geist-mono` mapped to `--font-sans` (`'Geist Variable', 'Geist', ...`) and `--font-mono` (`'Geist Mono Variable', 'Geist Mono', ...`) with zero external font CDNs.
- **Public type styles (from FigCraft `styles` `S:2`, `S:35`–`S:51`):**
  - Display `56/67.2`, `-1.68px`, weight `400`
  - Heading 1 `44/52.8`, `-0.88px`, weight `400`
  - Heading 2 `32/41.6`, `-0.64px`, weight `400`
  - Heading 3 `28/39.2`, `-0.56px`, weight `400`
  - Subheading `20/28`, `-0.2px`, weight `400`
  - Body large `18/27`, Body `16/24`, UI `14/21` (Regular/Medium), Caption `12/18`, Mono `14/20` (`-0.28px`, `500`)
  - Note: User (`F10`–`F20`) and Admin (`F21`–`F24`) screens use denser UI typography (`12px`–`16px`) rather than public marketing display sizes.
- **Viewport endpoints (FigCraft `Viewport` collection):**
  - Desktop `1440px` (`margin 64px`, `content 1216px`, `section-y 128px`, `navbar 72px`)
  - Tablet `768px` (`margin 40px`, `content 688px`, `section-y 88px`, `navbar 68px`)
  - Mobile `390px` (`margin 20px`, `content 350px`, `section-y 64px`, `navbar 64px`)
  - Workspace & admin shells use full-bleed fluid layouts (`1440x900` reference) rather than marketing section padding.

---

## 5. Shared Component Inventory (`src/components/`)

Import components directly by module path (no heavy barrel export):

- `src/components/ui/button.tsx`: `Button` (`primary`, `secondary`, `ghost`, `destructive`, `loading` lock), `IconButton` (`36`, `34`, `26`, `24` with required `label`), `getButtonClassName`
- `src/components/ui/field.tsx`, `input.tsx`, `textarea.tsx`: `Field`, `Input`, `Textarea` (programmatic `htmlFor`, `aria-invalid`, `aria-describedby`)
- `src/components/ui/checkbox.tsx`, `radio.tsx`, `switch.tsx`, `select.tsx`: Base UI `Checkbox`, `RadioGroup` + `RadioItem`, `Switch`, `Select`
- `src/components/ui/segmented-control.tsx`, `tabs.tsx`: `SegmentedControl`, Base UI `Tabs` (`TabsList`, `TabsTrigger`, `TabsContent`)
- `src/components/ui/badge.tsx`, `separator.tsx`, `surface.tsx`: `Badge` (`accent`, `neutral`, `success`, `danger`, `outlined`), Base UI `Separator`, `Surface`
- `src/components/ui/dropdown-menu.tsx`, `popover.tsx`, `tooltip.tsx`: Base UI `DropdownMenu`, `Popover`, `Tooltip` (portaled with collision positioning)
- `src/components/ui/dialog.tsx`, `alert-dialog.tsx`, `accordion.tsx`: Base UI `Dialog`, `AlertDialog`, `Accordion`
- `src/components/ui/alert.tsx`, `toast.tsx`, `loading.tsx`, `pagination.tsx`, `empty-state.tsx`: Neutral `Alert`, Base UI `ToastProvider` + `useToast`, `Spinner` + `Skeleton`, `NumberedPagination` + `CursorPagination`, `EmptyState`
- `src/components/shared/brand-mark.tsx`, `theme-toggle.tsx`: `BrandMark` (`size`: `28 | 26 | 24 | 22`, `tone`: `'default' | 'inverse'`), `ThemeIconToggle`, `ThemeOptionList`
- `src/components/layout/public/`: `PublicLayout`, `PublicContainer`, `PublicNavbar`, `MobileNavigation`, `PublicFooter`

### Usage Example

```tsx
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

export function ExampleRenameFields() {
  return (
    <Field label="Project name" description="Visible in your workspace.">
      <Input placeholder="Specenter" />
    </Field>
  )
}
```

---

## 6. Extracted Assets (`src/assets/`)

- `src/assets/brand/`: `specenter-mark-light.svg`, `specenter-mark-dark.svg`
- `src/assets/logos/`:
  - OAuth providers: `google.svg` (4-color preserved), `github.svg` (`currentColor`)
  - Coding agents: `claude-code.svg`, `codex.svg`, `cursor.svg`, `google-antigravity.svg`, `opencode.svg`, `github-copilot.svg`
  - Tech stack (19 logos from `user:30695`–`30744`): `tech-react.svg`, `tech-nextjs.svg`, `tech-nodejs.svg`, `tech-postgresql.svg`, `tech-drizzle.svg`, `tech-tailwindcss.svg`, `tech-vuejs.svg`, `tech-nuxt.svg`, `tech-tanstack.svg`, `tech-mysql.svg`, `tech-sqlite.svg`, `tech-mongodb.svg`, `tech-prisma.svg`, `tech-flutter.svg`, `tech-dart.svg`, `tech-firebase.svg`, `tech-python.svg`, `tech-fastapi.svg`, `tech-docker.svg`
- `src/assets/illustrations/`: `empty-projects.svg` (`user:26652`)

---

## 7. Material Source Conflicts & Resolutions

1. **Dark Mode Variables Unpopulated in FigCraft `Semantic` Collection:** All 32 `Semantic` variables in the archives carry Light-mode values only (`VariableCollectionId:2/mode1`), while Dark artboards apply explicit hex fills/strokes. **Resolution:** Extracted actual Dark fills/strokes/text directly from Dark artboards across all 3 archives and cross-checked with `docs/spec/DESIGN.md` (`#141414`, `#1C1C1C`, `#242424`, `#F0F0ED`, `#AAAAA6`, `#8E8E8A`).
2. **Accent Foreground Contrast (`#FFFFFF` vs `#062B36` / `#141414` on `#00B8ED`):** `user` Light (221 instances) and `admin` Light (24 instances) render `#FFFFFF` text on `#00B8ED` buttons (`2.31:1` contrast, failing WCAG AA), whereas `public` `01 · Atoms` (`public:17`, `VariableID:94`) uses `#062B36` (`6.39:1`) and Dark artboards across all 3 files (`public`, `user`, `admin`) use `#141414` (`7.96:1`). **Resolution:** `--accent-foreground` uses `#062B36` in Light and `#141414` in Dark.
3. **Pricing Extra Usage Refinement (`public:7778` / `31381`):** Visible text nodes `41979` / `42010` read `"More usage. Same plan."` while nearby layer names retain legacy credit-pack names. Recorded for `F05` (`figcraft-manifest.json`); historical 3-pack TSX/docs must not override the updated artboards.
4. **Relume Capture Measurements (`docs/spec/DESIGN.md` §§1–6):** Relume `#ff00f4` accent, fonts, and sections are excluded.

---

## 8. Feature Ownership & Anti-Slop Rules

- **Feature-owned (deferred to F03–F24):** Navbar, Footer, Landing composer/video stage, Pricing columns/comparison table, Auth/Onboarding shells, Dashboard project cards, Discovery/Stack cards, Feature/Task Canvases, PRD editor, Acceptance Criteria rows, Billing usage charts, Admin tables/metric groups.
- **Neutral-First Feedback:** Alerts, badges, and validation callouts use neutral `--surface` / `--surface-subtle` backgrounds and `--border` hairlines; semantic color is reserved for inline errors, destructive actions, diffs, and functional indicators.
- **Zero-Dots Rule:** No status dots, decorative bullet dots, `...`/`⋮` ellipsis menu triggers, three-dot loaders, or dot pagination. Use explicit labels, `—`, `Spinner`/`Skeleton`, and `NumberedPagination`/`CursorPagination`.
