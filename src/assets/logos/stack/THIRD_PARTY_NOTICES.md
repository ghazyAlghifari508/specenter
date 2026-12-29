# Third-Party Technology Logo Notices

Technology logo SVG assets in `src/assets/logos/stack/` are sourced locally (no runtime CDN dependencies) from the following open-source repositories, inspected and sanitized to remove comments, XML processing instructions, scripts, event handlers, `<use>`/`<image>`/`<foreignObject>` tags, and external references.

All product names, logos, and brands remain the trademarks of their respective owners. Their inclusion here is solely to identify technologies selectable inside Specenter and implies no endorsement or affiliation.

## Devicon

- Repository: https://github.com/devicons/devicon
- License: MIT License (Copyright (c) 2015 konpa)
- Variant used: `original` SVG icons preserving official brand colors.

## Simple Icons

- Repository: https://github.com/simple-icons/simple-icons
- License: CC0 1.0 Universal (Public Domain Dedication; trademark rights reserved per Section 4.1 of `LICENSE.md`)
- Usage: Official monochrome paths tinted with verified brand hex colors from `data/simple-icons.json`, with paired light (`#F4F4F5`) variants (`*-dark.svg`) generated for dark/monochrome marks so contrast holds across light and dark themes.

## Reused Local Assets

The following already-colored local assets in `src/assets/logos/` are reused directly without duplication: `dart`, `docker`, `fastapi`, `firebase`, `flutter`, `mongodb`, `mysql`, `nodejs`, `nuxt`, `postgresql`, `python`, `react`, `sqlite`, `tailwindcss`, `vuejs`.

## Contrast Adjustments

- `drizzle.svg`: light-mode variant uses `#18181B` while `drizzle-dark.svg` retains Drizzle's `#C5F74F` lime brand mark so both themes preserve clear contrast.
- `aws-dark.svg` and `mariadb-dark.svg`: dark-ink glyphs switch to `#F4F4F5` in dark mode while retaining official brand accent fills where present.

## Text-only Entries (No Fabricated Logos)

The following catalog entries have no verified asset in Devicon or Simple Icons and are intentionally rendered text-only (custom user-added technologies are also rendered text-only): `authjs`, `convex`, `elysia`, `fiber`, `gluestack-ui`, `insforge`, `nativewind`, `react-native-paper`, `shadcn-svelte`, `skeleton-ui`, `stylesheet-rn`, `tamagui`, `vps-self-hosted`.
