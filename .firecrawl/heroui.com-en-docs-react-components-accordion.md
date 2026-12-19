[31.3k](https://github.com/heroui-inc/heroui) EN

![](https://heroui.com/docs-static/_next/image?url=%2Fdocs-static%2F_next%2Fstatic%2Fimmutable%2Fmedia%2Fdefault.14ev5ry6z29af.png&w=32&q=75)

# Accordion

Copy prompt

[Previous Page: Date and Time: TimeField](https://heroui.com/en/docs/react/components/time-field)

[Next Page: Breadcrumbs](https://heroui.com/en/docs/react/components/breadcrumbs)

A collapsible content panel for organizing information in a compact space

[Figma](https://www.figma.com/community/file/1546526812159103429) [Storybook](https://storybook-v3.heroui.com/?path=/docs/components-navigation-accordion--docs) [React Aria](https://react-aria.adobe.com/Disclosure) [Source](https://github.com/heroui-inc/heroui/tree/v3/packages/react/src/components/accordion/accordion.tsx) [Styles source](https://github.com/heroui-inc/heroui/tree/v3/packages/styles/components/accordion.css)

## [Usage](https://heroui.com/en/docs/react/components/accordion#usage) Copy Anchor Link

### How do I place an order?

Browse our products, add items to your cart, and proceed to checkout. You'll need to provide shipping and payment information to complete your purchase.

### Can I modify or cancel my order?

Yes, you can modify or cancel your order before it's shipped. Once your order is processed, you can't make changes.

### What payment methods do you accept?

We accept all major credit cards, including Visa, Mastercard, and American Express.

### How much does shipping cost?

Shipping costs vary based on your location and the size of your order. We offer free shipping for orders over $50.

### Do you ship internationally?

Yes, we ship to most countries. Please check our shipping rates and policies for more information.

### How do I request a refund?

If you're not satisfied with your purchase, you can request a refund within 30 days of purchase. Please contact our customer support team for assistance.

```
import {
  ArrowsRotateLeft,
  Box,
  ChevronDown,
  CreditCard,
```

View code

## [Anatomy](https://heroui.com/en/docs/react/components/accordion#anatomy) Copy Anchor Link

```
import { Accordion } from '@heroui/react';

export default () => (
  <Accordion>
    <Accordion.Item>
      <Accordion.Heading>
        <Accordion.Trigger>
          <Accordion.Indicator />
        </Accordion.Trigger>
      </Accordion.Heading>
      <Accordion.Panel>
        <Accordion.Body/>
      </Accordion.Panel>
    </Accordion.Item>
  </Accordion>
)
```

## [Examples](https://heroui.com/en/docs/react/components/accordion#examples) Copy Anchor Link

### [Surface](https://heroui.com/en/docs/react/components/accordion#surface) Copy Anchor Link

### How do I place an order?

Browse our products, add items to your cart, and proceed to checkout. You'll need to provide shipping and payment information to complete your purchase.

### Can I modify or cancel my order?

Yes, you can modify or cancel your order before it's shipped. Once your order is processed, you can't make changes.

### What payment methods do you accept?

We accept all major credit cards, including Visa, Mastercard, and American Express.

### How much does shipping cost?

Shipping costs vary based on your location and the size of your order. We offer free shipping for orders over $50.

### Do you ship internationally?

Yes, we ship to most countries. Please check our shipping rates and policies for more information.

### How do I request a refund?

If you're not satisfied with your purchase, you can request a refund within 30 days of purchase. Please contact our customer support team for assistance.

```
import {
  ArrowsRotateLeft,
  Box,
  ChevronDown,
  CreditCard,
```

View code

### [Without Separator](https://heroui.com/en/docs/react/components/accordion#without-separator) Copy Anchor Link

### How do I place an order?

Browse our products, add items to your cart, and proceed to checkout. You'll need to provide shipping and payment information to complete your purchase.

### Can I modify or cancel my order?

Yes, you can modify or cancel your order before it's shipped. Once your order is processed, you can't make changes.

### What payment methods do you accept?

We accept all major credit cards, including Visa, Mastercard, and American Express.

````
import {ChevronDown, CreditCard, Receipt, ShoppingBag} from "@gravity-ui/icons";
import {Accordion} from "@heroui/react";

const items = [\
  {\
```\
\
View code\
\
### [Multiple Expanded](https://heroui.com/en/docs/react/components/accordion\#multiple-expanded) Copy Anchor Link\
\
### Getting Started\
\
Learn the basics of HeroUI and how to integrate it into your React project. This section covers installation, setup, and your first component.\
\
### Core Concepts\
\
Understand the fundamental concepts behind HeroUI, including the compound component pattern, styling with Tailwind CSS, and accessibility features.\
\
### Advanced Usage\
\
Explore advanced features like custom variants, theme customization, and integration with other libraries in your React ecosystem.\
\
### Best Practices\
\
Follow our recommended best practices for building performant, accessible, and maintainable applications with HeroUI components.\
\
```\
import {Accordion} from "@heroui/react";\
\
export function Multiple() {\
  return (\
    <Accordion allowsMultipleExpanded className="w-full max-w-md">\
```\
\
View code\
\
### [Disabled State](https://heroui.com/en/docs/react/components/accordion\#disabled-state) Copy Anchor Link\
\
### Entire accordion disabled\
\
### Disabled Item 1\
\
This content cannot be accessed when the accordion is disabled.\
\
### Disabled Item 2\
\
This content cannot be accessed when the accordion is disabled.\
\
### Individual items disabled\
\
### Active Item\
\
This item is active and can be toggled normally.\
\
### Disabled Item\
\
This content cannot be accessed when the item is disabled.\
\
### Another Active Item\
\
This item is also active and can be toggled.\
\
```\
import {Accordion} from "@heroui/react";\
\
export function Disabled() {\
  return (\
    <div className="flex w-full flex-col items-center gap-8">\
```\
\
View code\
\
### [Controlled](https://heroui.com/en/docs/react/components/accordion\#controlled) Copy Anchor Link\
\
Expanded: **getting-started**\
\
### Getting Started\
\
Learn the basics of HeroUI and how to integrate it into your React project. This section covers installation, setup, and your first component.\
\
### Core Concepts\
\
Understand the fundamental concepts behind HeroUI, including the compound component pattern, styling with Tailwind CSS, and accessibility features.\
\
### Advanced Usage\
\
Explore advanced features like custom variants, theme customization, and integration with other libraries in your React ecosystem.\
\
```\
"use client";\
\
import {ChevronDown, ChevronUp} from "@gravity-ui/icons";\
import {Accordion, Button, useDisclosureGroupNavigation} from "@heroui/react";\
import React from "react";\
```\
\
View code\
\
### [Custom Indicator](https://heroui.com/en/docs/react/components/accordion\#custom-indicator) Copy Anchor Link\
\
### Using Plus/Minus Icon\
\
This accordion uses a plus icon that transforms when expanded. The icon automatically rotates 45 degrees to form an X.\
\
### Using Caret Icon\
\
This item uses a caret icon for the indicator. The rotation animation is applied automatically.\
\
### Using Arrow Icon\
\
This item uses an arrow icon. Any icon you pass will receive the rotation animation when the item expands.\
\
```\
"use client";\
\
import type {Key} from "@heroui/react";\
\
import {ChevronsDown, CircleChevronDown, Minus, Plus} from "@gravity-ui/icons";\
```\
\
View code\
\
### [Render Function](https://heroui.com/en/docs/react/components/accordion\#render-function) Copy Anchor Link\
\
How do I place an order?\
\
Browse our products, add items to your cart, and proceed to checkout. You'll need to provide shipping and payment information to complete your purchase.\
\
Can I modify or cancel my order?\
\
Yes, you can modify or cancel your order before it's shipped. Once your order is processed, you can't make changes.\
\
What payment methods do you accept?\
\
We accept all major credit cards, including Visa, Mastercard, and American Express.\
\
How much does shipping cost?\
\
Shipping costs vary based on your location and the size of your order. We offer free shipping for orders over $50.\
\
Do you ship internationally?\
\
Yes, we ship to most countries. Please check our shipping rates and policies for more information.\
\
How do I request a refund?\
\
If you're not satisfied with your purchase, you can request a refund within 30 days of purchase. Please contact our customer support team for assistance.\
\
```\
"use client";\
\
import {\
  ArrowsRotateLeft,\
  Box,\
```\
\
View code\
\
### [FAQ Layout](https://heroui.com/en/docs/react/components/accordion\#faq-layout) Copy Anchor Link\
\
## Frequently Asked Questions\
\
Everything you need to know about licensing and usage.\
\
General\
\
### How do I place an order?\
\
Browse our products, add items to your cart, and proceed to checkout. You'll need to provide shipping and payment information to complete your purchase.\
\
### Can I modify or cancel my order?\
\
Yes, you can modify or cancel your order before it's shipped. Once your order is processed, you can't make changes.\
\
Licensing\
\
### How do I purchase a license?\
\
You can purchase a license directly from our website. Select the license type that fits your needs and proceed to checkout.\
\
### What is the difference between a standard and a pro license?\
\
A standard license is for personal use or small projects, while a pro license includes commercial use rights and priority support.\
\
Support\
\
### How do I get support?\
\
You can reach our support team through the contact form on our website, or email us directly at support@example.com.\
\
```\
import {ChevronDown} from "@gravity-ui/icons";\
import {Accordion} from "@heroui/react";\
\
export function FAQ() {\
  const categories = [\
```\
\
View code\
\
## [Customization](https://heroui.com/en/docs/react/components/accordion\#customization) Copy Anchor Link\
\
### [Tailwind CSS](https://heroui.com/en/docs/react/components/accordion\#tailwind-css) Copy Anchor Link\
\
### ![Set Up Notifications](https://heroui-assets.nyc3.cdn.digitaloceanspaces.com/docs/3dicons/bell-small.png) Set Up NotificationsReceive account activity updates\
\
Stay informed about your account activity with real-time notifications.\
\
### ![Set up Browser Extension](https://heroui-assets.nyc3.cdn.digitaloceanspaces.com/docs/3dicons/compass-small.png) Set up Browser ExtensionConnect your browser to your account\
\
Enhance your browsing experience by installing our official browser extension\
\
### ![Mint Collectible](https://heroui-assets.nyc3.cdn.digitaloceanspaces.com/docs/3dicons/mint-collective-small.png) Mint CollectibleCreate your first collectible\
\
Begin your journey into the world of digital collectibles by creating your first NFT.\
\
```\
import {ChevronDown} from "@gravity-ui/icons";\
import {Accordion} from "@heroui/react";\
\
const items = [\
  {\
```\
\
View code\
\
### [Global CSS](https://heroui.com/en/docs/react/components/accordion\#global-css) Copy Anchor Link\
\
To customize the Accordion component classes, you can use the `@layer components` directive.\
[Learn more](https://tailwindcss.com/docs/adding-custom-styles#adding-component-classes).\
\
```\
@layer components {\
  .accordion {\
    @apply rounded-xl bg-gray-50;\
  }\
\
  .accordion__trigger {\
    @apply font-semibold text-lg;\
  }\
\
  .accordion--outline {\
    @apply shadow-lg border-2;\
  }\
}\
```\
\
## [Styling Reference](https://heroui.com/en/docs/react/components/accordion\#styling-reference) Copy Anchor Link\
\
HeroUI follows the [BEM](https://bem.info/en/methodology/) methodology to ensure component variants and states are reusable and easy to customize.\
\
### [CSS Classes](https://heroui.com/en/docs/react/components/accordion\#css-classes) Copy Anchor Link\
\
The Accordion component uses these CSS classes ( [View source styles](https://github.com/heroui-inc/heroui/blob/v3/packages/styles/components/accordion.css)):\
\
#### [Base Classes](https://heroui.com/en/docs/react/components/accordion\#base-classes-toc) Copy Anchor Link\
\
- `.accordion` \- Base accordion container\
- `.accordion__body` \- Content body container\
- `.accordion__heading` \- Heading wrapper\
- `.accordion__indicator` \- Expand/collapse indicator icon\
- `.accordion__item` \- Individual accordion item\
- `.accordion__panel` \- Collapsible panel container\
- `.accordion__trigger` \- Clickable trigger button\
\
#### [Variant Classes](https://heroui.com/en/docs/react/components/accordion\#variant-classes-toc) Copy Anchor Link\
\
- `.accordion--outline` \- Outline variant with border and background\
\
#### [State Classes](https://heroui.com/en/docs/react/components/accordion\#state-classes-toc) Copy Anchor Link\
\
- `.accordion__trigger[aria-expanded="true"]` \- Expanded state\
- `.accordion__panel[aria-hidden="false"]` \- Panel visible state\
\
### [Interactive States](https://heroui.com/en/docs/react/components/accordion\#interactive-states) Copy Anchor Link\
\
The component supports both CSS pseudo-classes and data attributes for flexibility:\
\
- **Hover**: `:hover` or `[data-hovered="true"]` on trigger\
- **Focus**: `:focus-visible` or `[data-focus-visible="true"]` on trigger\
- **Disabled**: `:disabled` or `[aria-disabled="true"]` on trigger\
- **Expanded**: `[aria-expanded="true"]` on trigger\
\
## [API Reference](https://heroui.com/en/docs/react/components/accordion\#api-reference) Copy Anchor Link\
\
### [Accordion](https://heroui.com/en/docs/react/components/accordion\#accordion) Copy Anchor Link\
\
| Prop | Type | Default | Description |\
| --- | --- | --- | --- |\
| `allowsMultipleExpanded` | `boolean` | `false` | Whether multiple items can be expanded at once |\
| `defaultExpandedKeys` | `Iterable<Key>` | - | The initial expanded keys |\
| `expandedKeys` | `Iterable<Key>` | - | The controlled expanded keys |\
| `onExpandedChange` | `(keys: Set<Key>) => void` | - | Handler called when expanded keys change |\
| `isDisabled` | `boolean` | `false` | Whether the entire accordion is disabled |\
| `variant` | `"default" | "surface"` | `"default"` | The visual variant of the accordion |\
| `hideSeparator` | `boolean` | `false` | Hide separator lines between accordion items |\
| `className` | `string` | - | Additional CSS classes |\
| `children` | `ReactNode` | - | The accordion items |\
| `render` | `DOMRenderFunction<keyof React.JSX.IntrinsicElements, AccordionRenderProps>` | - | Overrides the default DOM element with a custom render function. |\
\
### [Accordion.Item](https://heroui.com/en/docs/react/components/accordion\#accordionitem) Copy Anchor Link\
\
| Prop | Type | Default | Description |\
| --- | --- | --- | --- |\
| `id` | `Key` | - | Unique identifier for the item |\
| `isDisabled` | `boolean` | `false` | Whether this item is disabled |\
| `defaultExpanded` | `boolean` | `false` | Whether item is initially expanded |\
| `isExpanded` | `boolean` | - | Controlled expanded state |\
| `onExpandedChange` | `(isExpanded: boolean) => void` | - | Handler for expanded state changes |\
| `className` | `string` | - | Additional CSS classes |\
| `children` | `ReactNode` | - | The item content |\
| `render` | `DOMRenderFunction<keyof React.JSX.IntrinsicElements, AccordionItemRenderProps>` | - | Overrides the default DOM element with a custom render function. |\
\
### [Accordion.Trigger](https://heroui.com/en/docs/react/components/accordion\#accordiontrigger) Copy Anchor Link\
\
| Prop | Type | Default | Description |\
| --- | --- | --- | --- |\
| `className` | `string` | - | Additional CSS classes |\
| `children` | `ReactNode | RenderFunction` | - | Trigger content or render function |\
| `onPress` | `() => void` | - | Additional press handler |\
| `isDisabled` | `boolean` | - | Whether trigger is disabled |\
| `render` | `DOMRenderFunction<keyof React.JSX.IntrinsicElements, TriggerRenderProps>` | - | Overrides the default DOM element with a custom render function. |\
\
### [Accordion.Panel](https://heroui.com/en/docs/react/components/accordion\#accordionpanel) Copy Anchor Link\
\
| Prop | Type | Default | Description |\
| --- | --- | --- | --- |\
| `className` | `string` | - | Additional CSS classes |\
| `children` | `ReactNode` | - | Panel content |\
| `render` | `DOMRenderFunction<keyof React.JSX.IntrinsicElements, AccordionPanelRenderProps>` | - | Overrides the default DOM element with a custom render function. |\
\
### [Accordion.Indicator](https://heroui.com/en/docs/react/components/accordion\#accordionindicator) Copy Anchor Link\
\
| Prop | Type | Default | Description |\
| --- | --- | --- | --- |\
| `className` | `string` | - | Additional CSS classes |\
| `children` | `ReactNode` | - | Custom indicator icon |\
\
### [Accordion.Body](https://heroui.com/en/docs/react/components/accordion\#accordionbody) Copy Anchor Link\
\
| Prop | Type | Default | Description |\
| --- | --- | --- | --- |\
| `className` | `string` | - | Additional CSS classes |\
| `children` | `ReactNode` | - | Body content |\
\
## [Related Components](https://heroui.com/en/docs/react/components/accordion\#related-components) Copy Anchor Link\
\
[DisclosureGroup\\
\\
![](https://heroui.com/docs-static/_next/image?url=https%3A%2F%2Fheroui-assets.nyc3.cdn.digitaloceanspaces.com%2Fdocs%2Frelated-components%2Flight-disclosuregroup.png&w=1920&q=75)![](https://heroui.com/docs-static/_next/image?url=https%3A%2F%2Fheroui-assets.nyc3.cdn.digitaloceanspaces.com%2Fdocs%2Frelated-components%2Fdark-disclosuregroup.png&w=1920&q=75)](https://heroui.com/en/docs/components/disclosure-group) [Disclosure\\
\\
![](https://heroui.com/docs-static/_next/image?url=https%3A%2F%2Fheroui-assets.nyc3.cdn.digitaloceanspaces.com%2Fdocs%2Frelated-components%2Flight-disclosure.png&w=1920&q=75)![](https://heroui.com/docs-static/_next/image?url=https%3A%2F%2Fheroui-assets.nyc3.cdn.digitaloceanspaces.com%2Fdocs%2Frelated-components%2Fdark-disclosure.png&w=1920&q=75)](https://heroui.com/en/docs/components/disclosure) [FileTreePRO\\
\\
![](https://heroui.com/docs-static/_next/image?url=https%3A%2F%2Fheroui-assets.nyc3.cdn.digitaloceanspaces.com%2Fdocs%2Fpro-related-components%2Flight-fileTree.png&w=1920&q=75)![](https://heroui.com/docs-static/_next/image?url=https%3A%2F%2Fheroui-assets.nyc3.cdn.digitaloceanspaces.com%2Fdocs%2Fpro-related-components%2Fdark-fileTree.png&w=1920&q=75)](https://heroui.pro/docs/react/components/file-tree?utm_source=heroui_docs&utm_medium=related_components&utm_campaign=pro_components) [FloatingTOCPRO\\
\\
![](https://heroui.com/docs-static/_next/image?url=https%3A%2F%2Fheroui-assets.nyc3.cdn.digitaloceanspaces.com%2Fdocs%2Fpro-related-components%2Flight-floatingToc.png&w=1920&q=75)![](https://heroui.com/docs-static/_next/image?url=https%3A%2F%2Fheroui-assets.nyc3.cdn.digitaloceanspaces.com%2Fdocs%2Fpro-related-components%2Fdark-floatingToc.png&w=1920&q=75)](https://heroui.pro/docs/react/components/floating-toc?utm_source=heroui_docs&utm_medium=related_components&utm_campaign=pro_components)\
\
[Date and Time:TimeField](https://heroui.com/en/docs/react/components/time-field) [Breadcrumbs](https://heroui.com/en/docs/react/components/breadcrumbs)\
\
### On this page\
\
[Usage](https://heroui.com/en/docs/react/components/accordion#usage) [Anatomy](https://heroui.com/en/docs/react/components/accordion#anatomy) [Examples](https://heroui.com/en/docs/react/components/accordion#examples) [Surface](https://heroui.com/en/docs/react/components/accordion#surface) [Without Separator](https://heroui.com/en/docs/react/components/accordion#without-separator) [Multiple Expanded](https://heroui.com/en/docs/react/components/accordion#multiple-expanded) [Disabled State](https://heroui.com/en/docs/react/components/accordion#disabled-state) [Controlled](https://heroui.com/en/docs/react/components/accordion#controlled) [Custom Indicator](https://heroui.com/en/docs/react/components/accordion#custom-indicator) [Render Function](https://heroui.com/en/docs/react/components/accordion#render-function) [FAQ Layout](https://heroui.com/en/docs/react/components/accordion#faq-layout) [Customization](https://heroui.com/en/docs/react/components/accordion#customization) [Tailwind CSS](https://heroui.com/en/docs/react/components/accordion#tailwind-css) [Global CSS](https://heroui.com/en/docs/react/components/accordion#global-css) [Styling Reference](https://heroui.com/en/docs/react/components/accordion#styling-reference) [CSS Classes](https://heroui.com/en/docs/react/components/accordion#css-classes) [Interactive States](https://heroui.com/en/docs/react/components/accordion#interactive-states) [API Reference](https://heroui.com/en/docs/react/components/accordion#api-reference) [Accordion](https://heroui.com/en/docs/react/components/accordion#accordion) [Accordion.Item](https://heroui.com/en/docs/react/components/accordion#accordionitem) [Accordion.Trigger](https://heroui.com/en/docs/react/components/accordion#accordiontrigger) [Accordion.Panel](https://heroui.com/en/docs/react/components/accordion#accordionpanel) [Accordion.Indicator](https://heroui.com/en/docs/react/components/accordion#accordionindicator) [Accordion.Body](https://heroui.com/en/docs/react/components/accordion#accordionbody) [Related Components](https://heroui.com/en/docs/react/components/accordion#related-components)\
\
Resources\
\
- [Figma](https://www.figma.com/community/file/1546526812159103429)\
- [Storybook](https://storybook-v3.heroui.com/?path=/docs/components-navigation-accordion--docs)\
- [React Aria](https://react-aria.adobe.com/Disclosure)\
- [Source](https://github.com/heroui-inc/heroui/tree/v3/packages/react/src/components/accordion/accordion.tsx)\
- [Styles source](https://github.com/heroui-inc/heroui/tree/v3/packages/styles/components/accordion.css)\
\
[Build faster with HeroUI ProComponents, templates & AI toolingExplore Pro](https://heroui.pro/?utm_source=heroui.com&utm_medium=docs_toc&utm_campaign=pro_default)\
\
HeroUI Agent\
\
Black Friday week\
\
40% off\
\
Ends in06d13h58m265s\
\
### Build faster with HeroUI Pro\
\
Components, templates, and AI tooling for React and React Native. Use the code at checkout.\
\
CodeBLACKFRIDAY40Copy\
\
Close [Get the deal](https://heroui.pro/pricing?utm_source=heroui.com&utm_medium=pro_banner&utm_campaign=black_friday_week)
````
