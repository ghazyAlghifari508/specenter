PreviewCode

Copy for AI

H

e

l

l

o

,

y

o

u

!

## Customize

Reset

PresetRise

Color

Accent

EffectRise

Split TypeChars

TriggerIn view

Hover EffectLift

EaseAuto

Stagger FromStart

Stagger Delay

50ms

Duration

1.25s

Loop Delay

1.5s

Loop

Mask

Show Completion Toast

## More text animations in Pro

Scroll reveals, 3D type and glitch effects for headlines that need to land.

[View all 32](https://pro.reactbits.dev/docs/components?category=Text&utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro)

[![](https://reactbits.dev/rbp/components/orbital-type-dark.webp)Orbital Type](https://pro.reactbits.dev/docs/components/orbital-type?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/shatter-type-dark.webp)Shatter Type](https://pro.reactbits.dev/docs/components/shatter-type?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/ribbon-type-dark.webp)Ribbon Type](https://pro.reactbits.dev/docs/components/ribbon-type?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/elastic-lettering-dark.webp)Elastic Lettering](https://pro.reactbits.dev/docs/components/elastic-lettering?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro)

## Props

22 properties

| Property                    | Type                                                              | Default     | Description                                                                                                                                                                                                                                                    |
| --------------------------- | ----------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tag`                       | string                                                            | `"p"`       | HTML tag to render: "h1", "h2", "h3", "h4", "h5", "h6", "p" or "span".                                                                                                                                                                                         |
| `text`                      | string                                                            | `""`        | The text content to animate.                                                                                                                                                                                                                                   |
| `className`                 | string                                                            | `""`        | Additional class names to style the component.                                                                                                                                                                                                                 |
| `effect`                    | "rise" \| "fade" \| "blur" \| "flip" \| "pop" \| "skew" \| "wave" | `"rise"`    | Reveal style. Rise slides pieces up, fade dissolves them in, blur pulls them into focus, flip swings them up in 3D, pop scales them in with a soft overshoot, skew slides them in leaning and wave lets a crest travel across. Ignored when from or to is set. |
| `trigger`                   | "view" \| "load" \| "hover" \| "click"                            | `"view"`    | When the reveal plays. View waits until the text scrolls into view, load plays right away, hover and click play it in view and replay it on every hover or click.                                                                                              |
| `loop`                      | boolean                                                           | `false`     | Animates the pieces out and back in again, over and over.                                                                                                                                                                                                      |
| `loopDelay`                 | number                                                            | `1.5`       | Pause in seconds between the end of a reveal and the next loop.                                                                                                                                                                                                |
| `hoverEffect`               | "none" \| "lift" \| "wave"                                        | `"none"`    | Interaction after the reveal. Lift raises the pieces near the cursor with a soft falloff, wave sends a ripple through the text from where the cursor enters.                                                                                                   |
| `color`                     | string                                                            | `undefined` | Text color. Follows the surrounding text color when not set.                                                                                                                                                                                                   |
| `accentColor`               | string                                                            | `undefined` | Color each piece passes through while it reveals before settling on the text color.                                                                                                                                                                            |
| `delay`                     | number                                                            | `50`        | Delay between animations for each letter (in ms).                                                                                                                                                                                                              |
| `duration`                  | number                                                            | `1.25`      | Duration of each letter animation (in seconds).                                                                                                                                                                                                                |
| `ease`                      | string \| function                                                | `undefined` | GSAP easing for the reveal. Each effect brings its own ease when not set.                                                                                                                                                                                      |
| `splitType`                 | string                                                            | `"chars"`   | Split type: "chars", "words", "lines", or "words, chars".                                                                                                                                                                                                      |
| `staggerFrom`               | "start" \| "center" \| "end" \| "edges" \| "random"               | `"start"`   | Where the stagger starts, so pieces can ripple out from the middle, the ends or in random order.                                                                                                                                                               |
| `mask`                      | boolean                                                           | `false`     | Clips each piece to its own box so it slides out from behind an edge instead of floating in.                                                                                                                                                                   |
| `from`                      | object                                                            | `undefined` | Custom starting GSAP properties for each piece, replacing the effect. Defaults to { opacity: 0, y: 40 }.                                                                                                                                                       |
| `to`                        | object                                                            | `undefined` | Custom target GSAP properties for each piece, replacing the effect. Defaults to { opacity: 1, y: 0 }.                                                                                                                                                          |
| `threshold`                 | number                                                            | `0.1`       | Intersection threshold to trigger the animation (0-1).                                                                                                                                                                                                         |
| `rootMargin`                | string                                                            | `"-100px"`  | Root margin for the ScrollTrigger.                                                                                                                                                                                                                             |
| `textAlign`                 | string                                                            | `"center"`  | Text alignment: 'left', 'center', 'right', etc.                                                                                                                                                                                                                |
| `onLetterAnimationComplete` | function                                                          | `undefined` | Callback function when the first reveal completes.                                                                                                                                                                                                             |

Component properties

`tag`string

HTML tag to render: "h1", "h2", "h3", "h4", "h5", "h6", "p" or "span".

Default`"p"`

`text`string

The text content to animate.

Default`""`

`className`string

Additional class names to style the component.

Default`""`

`effect`"rise" \| "fade" \| "blur" \| "flip" \| "pop" \| "skew" \| "wave"

Reveal style. Rise slides pieces up, fade dissolves them in, blur pulls them into focus, flip swings them up in 3D, pop scales them in with a soft overshoot, skew slides them in leaning and wave lets a crest travel across. Ignored when from or to is set.

Default`"rise"`

`trigger`"view" \| "load" \| "hover" \| "click"

When the reveal plays. View waits until the text scrolls into view, load plays right away, hover and click play it in view and replay it on every hover or click.

Default`"view"`

`loop`boolean

Animates the pieces out and back in again, over and over.

Default`false`

`loopDelay`number

Pause in seconds between the end of a reveal and the next loop.

Default`1.5`

`hoverEffect`"none" \| "lift" \| "wave"

Interaction after the reveal. Lift raises the pieces near the cursor with a soft falloff, wave sends a ripple through the text from where the cursor enters.

Default`"none"`

`color`string

Text color. Follows the surrounding text color when not set.

Default`undefined`

`accentColor`string

Color each piece passes through while it reveals before settling on the text color.

Default`undefined`

`delay`number

Delay between animations for each letter (in ms).

Default`50`

`duration`number

Duration of each letter animation (in seconds).

Default`1.25`

`ease`string \| function

GSAP easing for the reveal. Each effect brings its own ease when not set.

Default`undefined`

`splitType`string

Split type: "chars", "words", "lines", or "words, chars".

Default`"chars"`

`staggerFrom`"start" \| "center" \| "end" \| "edges" \| "random"

Where the stagger starts, so pieces can ripple out from the middle, the ends or in random order.

Default`"start"`

`mask`boolean

Clips each piece to its own box so it slides out from behind an edge instead of floating in.

Default`false`

`from`object

Custom starting GSAP properties for each piece, replacing the effect. Defaults to { opacity: 0, y: 40 }.

Default`undefined`

`to`object

Custom target GSAP properties for each piece, replacing the effect. Defaults to { opacity: 1, y: 0 }.

Default`undefined`

`threshold`number

Intersection threshold to trigger the animation (0-1).

Default`0.1`

`rootMargin`string

Root margin for the ScrollTrigger.

Default`"-100px"`

`textAlign`string

Text alignment: 'left', 'center', 'right', etc.

Default`"center"`

`onLetterAnimationComplete`function

Callback function when the first reveal completes.

Default`undefined`

## Dependencies

2 required packages

`npm install gsap @gsap/react`Copy

1080px

## Related components

[View all](https://reactbits.dev/c/text-animations)

[Circular Text](https://reactbits.dev/text-animations/circular-text 'Circular Text') [Glitch Text](https://reactbits.dev/text-animations/glitch-text 'Glitch Text') [Shuffle](https://reactbits.dev/text-animations/shuffle 'Shuffle')

Created withby [David Haz](https://x.com/davidhaz)

1. ✅ Animation Finished!

Advent Calendar 2026
