PreviewCode

Copy for AI

12

4

129

## Customize

ResetOpen in BG Studio

Colors

DemoButtons

PresetClassic

ShapeLine

EasingEase Out

LayerBehind

Count

8

Size

14px

Width

2px

Distance

30px

Duration

500ms

Randomness

0.2

Gravity

0

Spread

360°

Direction

0°

Glow

0

Ring

## More cursor effects in Pro

Cursor trails and pointer effects that give a site its own feel.

[View all 19](https://pro.reactbits.dev/docs/components?category=Cursors&utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro)

[![](https://reactbits.dev/rbp/components/pigment-trail-dark.webp)Pigment Trail](https://pro.reactbits.dev/docs/components/pigment-trail?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/chroma-halo-dark.webp)Chroma Halo](https://pro.reactbits.dev/docs/components/chroma-halo?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/glyph-stream-dark.webp)Glyph Stream](https://pro.reactbits.dev/docs/components/glyph-stream?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/celebration-cursor-dark.webp)Celebration Cursor](https://pro.reactbits.dev/docs/components/celebration-cursor?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro)

## Props

21 properties

| Property      | Type                                                             | Default      | Description                                                                                           |
| ------------- | ---------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------- |
| `sparkColor`  | string \| string\[\]                                             | `'#fff'`     | Color of the sparks. Pass a list to mix colors through each burst.                                    |
| `shape`       | 'line' \| 'streak' \| 'dot' \| 'star'                            | `'line'`     | Look of each spark: a short dash, a comet with a fading tail, a round dot, or a twinkling star.       |
| `sparkCount`  | number                                                           | `8`          | Number of sparks in each burst.                                                                       |
| `sparkSize`   | number                                                           | `14`         | Length of each spark, in px.                                                                          |
| `sparkWidth`  | number                                                           | `2`          | Thickness of each spark, in px.                                                                       |
| `sparkRadius` | number                                                           | `30`         | How far the sparks travel from the click, in px.                                                      |
| `duration`    | number                                                           | `500`        | Length of a burst, in ms.                                                                             |
| `easing`      | 'ease-out' \| 'ease-in-out' \| 'ease-in' \| 'linear' \| 'spring' | `'ease-out'` | How the sparks slow down as they fly out. Spring overshoots a little and settles back.                |
| `randomness`  | number                                                           | `0.2`        | Varies the angle, length and speed of each spark, from 0 to 1. 0 gives a perfect star.                |
| `gravity`     | number                                                           | `0`          | Pulls the sparks down as they fly, from 0 to 2.                                                       |
| `spread`      | number                                                           | `360`        | Angle the sparks fan across, in degrees. 360 is a full circle.                                        |
| `direction`   | number                                                           | `0`          | Where a partial spread points, in degrees. 0 is up and 90 is right.                                   |
| `glow`        | number                                                           | `0`          | Soft light around each spark, from 0 to 1.                                                            |
| `ring`        | boolean                                                          | `false`      | Adds a thin ring that expands from the click.                                                         |
| `layer`       | 'front' \| 'back'                                                | `'front'`    | Draws the sparks over your content, or behind it so they burst out around buttons and cards.          |
| `extraScale`  | number                                                           | `1`          | Multiplies how far the sparks travel.                                                                 |
| `disabled`    | boolean                                                          | `false`      | Stops new bursts.                                                                                     |
| `ref`         | { spark: (x?: number, y?: number) => void }                      | `-`          | Call spark() to fire a burst from code. x and y are in px from the top left; it centers without them. |
| `className`   | string                                                           | `''`         | Extra class names for the wrapper.                                                                    |
| `style`       | CSSProperties                                                    | `-`          | Inline styles for the wrapper.                                                                        |
| `children`    | ReactNode                                                        | `-`          | Content to wrap. Clicks anywhere inside it send sparks, which can spill past its edges.               |

Component properties

`sparkColor`string \| string\[\]

Color of the sparks. Pass a list to mix colors through each burst.

Default`'#fff'`

`shape`'line' \| 'streak' \| 'dot' \| 'star'

Look of each spark: a short dash, a comet with a fading tail, a round dot, or a twinkling star.

Default`'line'`

`sparkCount`number

Number of sparks in each burst.

Default`8`

`sparkSize`number

Length of each spark, in px.

Default`14`

`sparkWidth`number

Thickness of each spark, in px.

Default`2`

`sparkRadius`number

How far the sparks travel from the click, in px.

Default`30`

`duration`number

Length of a burst, in ms.

Default`500`

`easing`'ease-out' \| 'ease-in-out' \| 'ease-in' \| 'linear' \| 'spring'

How the sparks slow down as they fly out. Spring overshoots a little and settles back.

Default`'ease-out'`

`randomness`number

Varies the angle, length and speed of each spark, from 0 to 1. 0 gives a perfect star.

Default`0.2`

`gravity`number

Pulls the sparks down as they fly, from 0 to 2.

Default`0`

`spread`number

Angle the sparks fan across, in degrees. 360 is a full circle.

Default`360`

`direction`number

Where a partial spread points, in degrees. 0 is up and 90 is right.

Default`0`

`glow`number

Soft light around each spark, from 0 to 1.

Default`0`

`ring`boolean

Adds a thin ring that expands from the click.

Default`false`

`layer`'front' \| 'back'

Draws the sparks over your content, or behind it so they burst out around buttons and cards.

Default`'front'`

`extraScale`number

Multiplies how far the sparks travel.

Default`1`

`disabled`boolean

Stops new bursts.

Default`false`

`ref`{ spark: (x?: number, y?: number) => void }

Call spark() to fire a burst from code. x and y are in px from the top left; it centers without them.

Default`-`

`className`string

Extra class names for the wrapper.

Default`''`

`style`CSSProperties

Inline styles for the wrapper.

Default`-`

`children`ReactNode

Content to wrap. Clicks anywhere inside it send sparks, which can spill past its edges.

Default`-`

1080px

## Related components

[View all](https://reactbits.dev/c/animations)

[Splash Cursor](https://reactbits.dev/animations/splash-cursor 'Splash Cursor') [Swarm Cursor](https://reactbits.dev/animations/swarm-cursor 'Swarm Cursor') [Blob Cursor](https://reactbits.dev/animations/blob-cursor 'Blob Cursor')

Created withby [David Haz](https://x.com/davidhaz)

Advent Calendar 2026
