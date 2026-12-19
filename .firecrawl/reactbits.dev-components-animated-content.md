PreviewCode

Copy for AI

Ship it before lunch

Every push becomes a live preview, every merge a release, with nothing to configure.

Instant deploys

Push to main and it is live in seconds.

Preview builds

Every branch gets its own shareable URL.

Built-in safety

Roll back any release with one click.

![](https://reactbits.dev/assets/demo/night-landscape.webp)

99.99%

Uptime

42ms

Median latency

180+

Edge regions

Start shipping today

Free for personal projects.

Get started

## Customize

Reset

DemoScroll

PresetRise

DirectionVertical

EasePower

WipeNone

Stagger FromStart

Distance

100px

Duration

0.8s

Delay

0s

Stagger

0.08s

Blur

0px

Initial Scale

1

Rotate

0°

Tilt

0°

Initial Opacity

0

Threshold

0.1

Disappear After

0s

Disappear Duration

0.5s

Disappear EasePower

Reverse

Animate Opacity

Smooth Scroll

Once

Scrub

## More cursor effects in Pro

Cursor trails and pointer effects that give a site its own feel.

[View all 19](https://pro.reactbits.dev/docs/components?category=Cursors&utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro)

[![](https://reactbits.dev/rbp/components/pigment-trail-dark.webp)Pigment Trail](https://pro.reactbits.dev/docs/components/pigment-trail?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/chroma-halo-dark.webp)Chroma Halo](https://pro.reactbits.dev/docs/components/chroma-halo?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/glyph-stream-dark.webp)Glyph Stream](https://pro.reactbits.dev/docs/components/glyph-stream?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/celebration-cursor-dark.webp)Celebration Cursor](https://pro.reactbits.dev/docs/components/celebration-cursor?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro)

## Props

29 properties

| Property                  | Type                                                      | Default        | Description                                                                                             |
| ------------------------- | --------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------- |
| `children`                | ReactNode                                                 | `-`            | The content to animate.                                                                                 |
| `container`               | string \| HTMLElement                                     | `window`       | Scroll container that drives the animation, as a selector or an element. Defaults to the page.          |
| `distance`                | number                                                    | `100`          | How far the content travels into place, in px.                                                          |
| `direction`               | 'vertical' \| 'horizontal'                                | `'vertical'`   | Axis the content travels along.                                                                         |
| `reverse`                 | boolean                                                   | `false`        | Comes in from the opposite side: from above, or from the left.                                          |
| `duration`                | number                                                    | `0.8`          | Length of the animation, in seconds.                                                                    |
| `ease`                    | string                                                    | `'power3.out'` | Any GSAP ease, such as 'expo.out', 'back.out(1.6)' or 'elastic.out(1, 0.5)'.                            |
| `initialOpacity`          | number                                                    | `0`            | Opacity the content starts from.                                                                        |
| `animateOpacity`          | boolean                                                   | `true`         | Fades the content in. Turn off to keep it fully opaque while it moves.                                  |
| `scale`                   | number                                                    | `1`            | Scale the content starts from.                                                                          |
| `blur`                    | number                                                    | `0`            | Blur the content starts from, in px. It comes into focus as it lands.                                   |
| `rotate`                  | number                                                    | `0`            | Rotation the content starts from, in degrees.                                                           |
| `tilt`                    | number                                                    | `0`            | Tips the content back in 3D, in degrees, so it flips up into place.                                     |
| `wipe`                    | 'none' \| 'up' \| 'down' \| 'left' \| 'right' \| 'center' | `'none'`       | Reveals the content behind a soft moving edge instead of all at once.                                   |
| `threshold`               | number                                                    | `0.1`          | How far into the viewport the top of the content must be before it animates, from 0 to 1.               |
| `delay`                   | number                                                    | `0`            | Wait before the animation starts, in seconds.                                                           |
| `stagger`                 | number                                                    | `0`            | Animates each direct child in turn, this many seconds apart. Great for lists and grids.                 |
| `staggerFrom`             | 'start' \| 'end' \| 'center' \| 'edges' \| 'random'       | `'start'`      | Which child goes first when staggering.                                                                 |
| `trigger`                 | 'scroll' \| 'mount'                                       | `'scroll'`     | Animate when the content scrolls into view, or right away.                                              |
| `once`                    | boolean                                                   | `true`         | Plays once. Turn off to replay every time the content scrolls in, and reverse when it scrolls back out. |
| `scrub`                   | boolean \| number                                         | `false`        | Ties the animation to the scroll position. A number smooths it, in seconds.                             |
| `disappearAfter`          | number                                                    | `0`            | Hides the content again this many seconds after it appears. 0 keeps it shown.                           |
| `disappearDuration`       | number                                                    | `0.5`          | Length of the hide animation, in seconds.                                                               |
| `disappearEase`           | string                                                    | `'power3.in'`  | GSAP ease of the hide animation.                                                                        |
| `onStart`                 | () =\> void                                               | `-`            | Called when the animation starts.                                                                       |
| `onComplete`              | () =\> void                                               | `-`            | Called when the animation finishes.                                                                     |
| `onDisappearanceComplete` | () =\> void                                               | `-`            | Called when the hide animation finishes.                                                                |
| `className`               | string                                                    | `''`           | Extra class names for the wrapper.                                                                      |
| `style`                   | CSSProperties                                             | `-`            | Inline styles for the wrapper.                                                                          |

Component properties

`children`ReactNode

The content to animate.

Default`-`

`container`string \| HTMLElement

Scroll container that drives the animation, as a selector or an element. Defaults to the page.

Default`window`

`distance`number

How far the content travels into place, in px.

Default`100`

`direction`'vertical' \| 'horizontal'

Axis the content travels along.

Default`'vertical'`

`reverse`boolean

Comes in from the opposite side: from above, or from the left.

Default`false`

`duration`number

Length of the animation, in seconds.

Default`0.8`

`ease`string

Any GSAP ease, such as 'expo.out', 'back.out(1.6)' or 'elastic.out(1, 0.5)'.

Default`'power3.out'`

`initialOpacity`number

Opacity the content starts from.

Default`0`

`animateOpacity`boolean

Fades the content in. Turn off to keep it fully opaque while it moves.

Default`true`

`scale`number

Scale the content starts from.

Default`1`

`blur`number

Blur the content starts from, in px. It comes into focus as it lands.

Default`0`

`rotate`number

Rotation the content starts from, in degrees.

Default`0`

`tilt`number

Tips the content back in 3D, in degrees, so it flips up into place.

Default`0`

`wipe`'none' \| 'up' \| 'down' \| 'left' \| 'right' \| 'center'

Reveals the content behind a soft moving edge instead of all at once.

Default`'none'`

`threshold`number

How far into the viewport the top of the content must be before it animates, from 0 to 1.

Default`0.1`

`delay`number

Wait before the animation starts, in seconds.

Default`0`

`stagger`number

Animates each direct child in turn, this many seconds apart. Great for lists and grids.

Default`0`

`staggerFrom`'start' \| 'end' \| 'center' \| 'edges' \| 'random'

Which child goes first when staggering.

Default`'start'`

`trigger`'scroll' \| 'mount'

Animate when the content scrolls into view, or right away.

Default`'scroll'`

`once`boolean

Plays once. Turn off to replay every time the content scrolls in, and reverse when it scrolls back out.

Default`true`

`scrub`boolean \| number

Ties the animation to the scroll position. A number smooths it, in seconds.

Default`false`

`disappearAfter`number

Hides the content again this many seconds after it appears. 0 keeps it shown.

Default`0`

`disappearDuration`number

Length of the hide animation, in seconds.

Default`0.5`

`disappearEase`string

GSAP ease of the hide animation.

Default`'power3.in'`

`onStart`() =\> void

Called when the animation starts.

Default`-`

`onComplete`() =\> void

Called when the animation finishes.

Default`-`

`onDisappearanceComplete`() =\> void

Called when the hide animation finishes.

Default`-`

`className`string

Extra class names for the wrapper.

Default`''`

`style`CSSProperties

Inline styles for the wrapper.

Default`-`

## Dependencies

1 required package

`npm install gsap`Copy

1080px

## Related components

[View all](https://reactbits.dev/c/animations)

[Fade Content](https://reactbits.dev/animations/fade-content 'Fade Content') [Gradual Blur](https://reactbits.dev/animations/gradual-blur 'Gradual Blur') [Laser Flow](https://reactbits.dev/animations/laser-flow 'Laser Flow')

Created withby [David Haz](https://x.com/davidhaz)

Advent Calendar 2026
