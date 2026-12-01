# Komponen UI Siap Pakai

Contoh berikut dikumpulkan dengan membuka dokumentasi/situs resmi yang diminta. Tiap blok kode adalah contoh komponen atau pemakaian komponen yang ditampilkan sumber, bukan implementasi buatan dari nol. Tautan sumber dicantumkan per komponen. Sebagian situs menampilkan contoh penggunaan, bukan seluruh source internal komponen; jenis cuplikan itu ditandai. Cuplikan CUI adalah C99 native, bukan komponen React.

> Sebelum menyalin ke produk, cek lisensi dan dependensi pada sumber terbaru. Potongan ini untuk referensi; belum diintegrasikan atau dijalankan di proyek.

## 1. Magic UI

Sumber: [Marquee](https://magicui.design/docs/components/marquee), [Shimmer Button](https://magicui.design/docs/components/shimmer-button). Keduanya punya perintah instal gratis lewat registry shadcn.

### Marquee — contoh penggunaan dari docs

```tsx
import { Marquee } from "@/components/ui/marquee"

export function MarqueeDemo() {
  return (
    <Marquee>
      <span>Next.js</span>
      <span>React</span>
      <span>TypeScript</span>
      <span>Tailwind CSS</span>
    </Marquee>
  )
}
```

### ShimmerButton — contoh penggunaan dari docs

```tsx
import { ShimmerButton } from "@/components/ui/shimmer-button"

export function ShimmerButtonDemo() {
  return <ShimmerButton>Shimmer Button</ShimmerButton>
}
```

## 2. HeroUI

Sumber: [Button docs](https://heroui.com/en/docs/react/components/button). Contoh ini dari bagian Usage dan Variants.

### Button dasar

```tsx
"use client";
import {Button} from "@heroui/react";

export function Basic() {
  return (
    <Button onPress={() => console.log("Button pressed")}>
      Click me
    </Button>
  );
}
```

### Variasi Button

```tsx
import {Button} from "@heroui/react";

export function Variants() {
  return (
    <div className="flex flex-wrap gap-3">
      <Button>Primary</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="tertiary">Tertiary</Button>
      <Button variant="outline">Outline</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="danger">Danger</Button>
      <Button variant="danger-soft">Danger Soft</Button>
    </div>
  );
}
```

## 3. shadcn/ui

Sumber: [Button](https://ui.shadcn.com/docs/components/base/button), [Card](https://ui.shadcn.com/docs/components/base/card). Ini pola penggunaan komponen registry shadcn.

### Button

```tsx
import { Button } from "@/components/ui/button"

export function ButtonExample() {
  return <Button variant="outline">Button</Button>
}
```

### Card

```tsx
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export function CardExample() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Card Title</CardTitle>
        <CardDescription>Card Description</CardDescription>
        <CardAction>Card Action</CardAction>
      </CardHeader>
      <CardContent>
        <p>Card Content</p>
      </CardContent>
      <CardFooter>
        <p>Card Footer</p>
      </CardFooter>
    </Card>
  )
}
```

## 4. React Bits

Sumber: [Split Text](https://reactbits.dev/text-animations/split-text). Ini contoh penggunaan resmi; komponen mempunyai implementasi GSAP terpisah di panel Code.

### SplitText

```tsx
import SplitText from "./SplitText"

<SplitText
  text="Hello, you!"
  className="text-2xl font-semibold text-center"
  effect="rise"
  splitType="chars"
  delay={50}
  duration={1.25}
  staggerFrom="start"
  trigger="view"
  hoverEffect="lift"
  loop={false}
  loopDelay={1.5}
  mask={false}
  threshold={0.1}
  rootMargin="-100px"
  textAlign="center"
  onLetterAnimationComplete={() => console.log("All letters have animated!")}
/>
```

Dokumentasi mencantumkan instalasi `npm install gsap @gsap/react`; source komponen juga mengimpor plugin `ScrollTrigger` dan `SplitText` dari GSAP.

## 5. Thinking Orbs

Sumber: [Thinking Orbs](https://www.thinkingorbs.com/#orbs). Situs menyatakan paket MIT dan contoh React ini tidak memakai dependency selain React.

### Orb status reasoning

```tsx
import { Orb } from "@yogesharc/thinking-orbs"

export function Thinking() {
  return (
    <span className="flex items-center gap-2 text-sm">
      <Orb state="reasoning" />
      Thinking
    </span>
  )
}
```

### Orb dengan shape dan renderer opsional

```tsx
import { Orb } from "@yogesharc/thinking-orbs"
import { cube } from "@yogesharc/thinking-orbs/shapes"
import { halftone } from "@yogesharc/thinking-orbs/renders"

export function WorkingOrb() {
  return <Orb state="working" shape={cube} render={halftone} />
}
```

## 6. affectUI

Sumber: [Card](https://www.affectui.com/components/card), [Button](https://www.affectui.com/components/button). Kode komponen tersedia sebagai registry; contoh berikut adalah penggunaan dari halaman komponen.

### Agent Card

```tsx
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card-clean"

export function AgentCard() {
  return (
    <Card>
      <CardHeader
        title="Support triage"
        description="Sorts new tickets and drafts the first reply"
        action={<button aria-label="More">⋯</button>}
      />
      <CardContent>142 tickets this week · 96% resolved</CardContent>
      <CardFooter>
        Running · started 2 min ago
        <button style={{ marginInlineStart: "auto" }}>Open</button>
      </CardFooter>
    </Card>
  )
}
```

### Button actions

```tsx
import { Button } from "@/components/ui/button-clean"

export function Actions() {
  return (
    <>
      <Button variant="ghost">Cancel</Button>
      <Button>Save changes</Button>
    </>
  )
}
```

## 7. TUFFUI

Sumber: [Action Button](https://tuffui.com/components/action-button), [Toast Stack](https://tuffui.com/components/toast-stack). Komponen tersedia melalui registry.

### Action Button dan IconButton

```tsx
import { Check, Trash } from "@phosphor-icons/react"
import { Button, IconButton } from "@/components/ui/action-button"

<Button variant="primary" icon={Check} iconWeight="bold" onClick={approve}>
  Approve
</Button>
<Button variant="secondary" loading={saving}>Save</Button>
<IconButton icon={Trash} label="Delete" variant="danger" onClick={remove} />
```

### Toast Stack

```tsx
import { Toaster, toast } from "@/components/ui/toast-stack"

// Pasang sekali dekat root aplikasi:
<Toaster />

// Panggil dari komponen lain:
toast.success("Link copied")
toast.error("Couldn't send", { description: "Check your connection." })
toast("Chat archived", { action: { label: "Undo", onClick: restore } })
toast.promise(exportChat(), {
  loading: "Exporting…",
  success: "Exported to Markdown",
  error: "Export failed",
})
```

## 8. CUI

Sumber: [CUI Components](https://yappologistic.github.io/CUI/#/components), [Button](https://yappologistic.github.io/CUI/#/c/button), [Toast](https://yappologistic.github.io/CUI/#/c/toast). CUI adalah library **native C99**, bukan library React; cuplikan ini tidak dapat langsung dipasang ke halaman TanStack Start.

### Button

```c
if (cui_button(ui, "Save", .variant = CUI_BUTTON_PRIMARY, .icon = CUI_ICON_CHECK)) save();
cui_button(ui, "Cancel");
cui_button(ui, "Saving", .variant = CUI_BUTTON_PRIMARY, .loading = true);
```

### Toast dengan Undo

```c
cui_toast(ui, "Changes saved", .tone = CUI_TONE_SUCCESS);
cui_toast(ui, "Upload failed", .description = "The file is larger than 25 MB.", .tone = CUI_TONE_DANGER);
int t = cui_toast(ui, "Message archived", .action = "Undo");
if (cui_toast_action_clicked(ui, t)) undo();
```

## 9. SakaniUI

Sumber: [Button](https://www.sakaniui.com/docs/components/button), [Toast](https://www.sakaniui.com/docs/components/toast). Cuplikan berikut adalah contoh dari panel Code di docs.

### Button

```tsx
import { Button } from '@sakaniui/react';

<Button variant="primary">Get started</Button>
```

### Toast

```tsx
<Toast status="success" title="Changes saved" />
```

Docs menampilkan pemakaian Toast di panel Code tanpa konteks import atau provider; karena itu tidak saya tambahkan sendiri di contoh ini.
