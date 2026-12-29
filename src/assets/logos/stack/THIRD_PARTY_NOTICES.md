# Third-Party Technology Logo Notices

Technology logo SVG assets in `src/assets/logos/stack/` are sourced locally (no runtime CDN dependencies) from the following open-source repositories, inspected and sanitized to remove comments, XML processing instructions, scripts, event handlers, `<use>`/`<image>`/`<foreignObject>` tags, and external references.

All product names, logos, and brands remain the trademarks of their respective owners. Their inclusion here is solely to identify technologies selectable inside Specenter and implies no endorsement or affiliation.

## Official Technology Repositories (Priority 1)

- **Elysia** (`elysia.svg`): https://github.com/elysiajs/documentation (`docs/public/assets/elysia.svg`)
- **Fiber** (`fiber.svg`, `fiber-dark.svg`): https://github.com/gofiber/docs (`static/img/logo.svg`; dark variant swaps `#333` to `#F4F4F5`)
- **InsForge** (`insforge.svg`, `insforge-dark.svg`): https://github.com/InsForge/InsForge (`docs/favicon.svg`; dark variant swaps `#1a1a1a`/`#4a4a4a` to `#F4F4F5`/`#B4B4B8`)
- **React Native Paper** (`rnpaper.svg`): https://github.com/callstack/react-native-paper (`docs/public/images/paper-logo.svg`)
- **Tamagui** (`tamagui.svg`, `tamagui-dark.svg`): https://github.com/tamagui/tamagui (`code/tamagui.dev/public/favicon.svg`; dark variant swaps `#000000` to `#F4F4F5`)
- **gluestack-ui** (`gluestack.svg`, `gluestack-dark.svg`): https://github.com/gluestack/gluestack-ui (`apps/website/public/svg/gluestack_logo.svg` and `gluestack_logo_dark.svg`)

## Devicon (Priority 2)

- Repository: https://github.com/devicons/devicon
- License: MIT License (Copyright (c) 2015 konpa)
- Variant used: `original` SVG icons preserving official brand colors.

## Simple Icons (Priority 3)

- Repository: https://github.com/simple-icons/simple-icons
- License: CC0 1.0 Universal (Public Domain Dedication; trademark rights reserved per Section 4.1 of `LICENSE.md`)
- Usage: Official monochrome paths tinted with verified brand hex colors from `data/simple-icons.json`, with paired light (`#F4F4F5`) variants (`*-dark.svg`) generated for dark/monochrome marks so contrast holds across light and dark themes.

## Reused Local Assets

The following already-colored local assets in `src/assets/logos/` are reused directly without duplication: `dart`, `docker`, `fastapi`, `firebase`, `flutter`, `mongodb`, `mysql`, `nodejs`, `nuxt`, `postgresql`, `python`, `react`, `sqlite`, `tailwindcss`, `vuejs`.

## Contrast Adjustments

- `drizzle.svg`: light-mode variant uses `#18181B` while `drizzle-dark.svg` retains Drizzle's `#C5F74F` lime brand mark so both themes preserve clear contrast.
- `aws-dark.svg` and `mariadb-dark.svg`: dark-ink glyphs switch to `#F4F4F5` in dark mode while retaining official brand accent fills where present.

## Shared Ecosystem Marks

Framework-coupled ORMs, auth modules, native styling kits, and package managers without standalone marks reuse their owning ecosystem's verified brand mark (for example `eloquent`/`laravel-sanctum`/`laravel-passport` → `laravel`, `django-orm`/`django-auth` → `django`, `flutter-material`/`flutter-cupertino`/`pub` → `flutter`/`dart`, `swiftui-native`/`swift-pm` → `swift`, `material3-compose`/`kotlin-compose` → `kotlin`, `cargo` → `rust`, `go-modules` → `go`, `bundler` → `ruby`, `supabase-auth` → `supabase`, `firebase-auth` → `firebase`, `spring-security` → `spring`, `ef-core` → `dotnetcore`).

## Text-only Entries (No Fabricated Logos)

The following entries have no verified standalone SVG mark available from the sources above and are intentionally rendered text-only (custom user-added technologies are also rendered text-only): `authjs`, `convex`, `nativewind`, `shadcn-svelte`, `skeleton-ui`, `stylesheet-rn`, `vps-self-hosted`.
