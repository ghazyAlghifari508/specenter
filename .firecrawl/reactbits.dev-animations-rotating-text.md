PreviewCode

Copy for AI

Creative thinkingthinking

## Customize

Reset

PresetSlide

Highlight Color

EffectSlide

DirectionUp

Rotation Interval

2000ms

Stagger Duration

0.025s

Stagger FromLast

Split ByCharacters

Blur

0px

Auto

Loop

Pause On Hover

Highlight

## More text animations in Pro

Scroll reveals, 3D type and glitch effects for headlines that need to land.

[View all 32](https://pro.reactbits.dev/docs/components?category=Text&utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro)

[![](https://reactbits.dev/rbp/components/orbital-type-dark.webp)Orbital Type](https://pro.reactbits.dev/docs/components/orbital-type?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/shatter-type-dark.webp)Shatter Type](https://pro.reactbits.dev/docs/components/shatter-type?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/ribbon-type-dark.webp)Ribbon Type](https://pro.reactbits.dev/docs/components/ribbon-type?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/elastic-lettering-dark.webp)Elastic Lettering](https://pro.reactbits.dev/docs/components/elastic-lettering?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro)

## Props

23 properties

| Property                 | Type                                                | Default        | Description                                                                                                                                  |
| ------------------------ | --------------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `texts`                  | string\[\]                                          | `[]`           | The texts to rotate through.                                                                                                                 |
| `effect`                 | 'slide' \| 'flip' \| 'blur' \| 'scale' \| 'drop'    | `"slide"`      | How letters swap. Flip rolls them over like a drum, blur dissolves them, scale zooms through and drop lets them fall in with a small bounce. |
| `direction`              | 'up' \| 'down'                                      | `"up"`         | Which way letters travel. Drop always falls from above.                                                                                      |
| `highlight`              | boolean                                             | `false`        | Puts the rotating text on a colored block that smoothly resizes to fit each new text, with a text color picked for contrast.                 |
| `highlightColor`         | string                                              | `"#a855f7"`    | Color of the highlight block. Hex or rgb colors also set a readable text color automatically.                                                |
| `rotationInterval`       | number                                              | `2000`         | Time each text stays on screen, in milliseconds.                                                                                             |
| `blur`                   | number                                              | `0`            | Blurs letters as they come and go, in px. The blur effect uses 10 when this is 0.                                                            |
| `staggerDuration`        | number                                              | `0`            | Delay between letters, in seconds.                                                                                                           |
| `staggerFrom`            | 'first' \| 'last' \| 'center' \| 'random' \| number | `"first"`      | Which letter moves first. A number starts from that letter, random shuffles the order.                                                       |
| `splitBy`                | 'characters' \| 'words' \| 'lines' \| string        | `"characters"` | How each text is split into moving pieces. Any other string is used as the separator.                                                        |
| `loop`                   | boolean                                             | `true`         | Goes back to the first text after the last one.                                                                                              |
| `auto`                   | boolean                                             | `true`         | Rotates on its own. Turn off to drive it with the ref methods.                                                                               |
| `pauseOnHover`           | boolean                                             | `false`        | Holds the current text while the pointer is over it.                                                                                         |
| `initial`                | object                                              | `-`            | Overrides the state each letter enters from. Leave unset to use the effect.                                                                  |
| `animate`                | object                                              | `-`            | Overrides the state each letter settles into.                                                                                                |
| `exit`                   | object                                              | `-`            | Overrides the state each letter leaves to.                                                                                                   |
| `transition`             | object                                              | `-`            | Overrides the Motion transition used for every letter. Each effect brings its own by default.                                                |
| `animatePresenceMode`    | 'wait' \| 'sync'                                    | `"wait"`       | 'wait' lets the old text leave before the new one enters, 'sync' runs both at once.                                                          |
| `animatePresenceInitial` | boolean                                             | `false`        | Animates the first text in on mount.                                                                                                         |
| `onNext`                 | (index: number) => void                             | `undefined`    | Called with the new index whenever the text changes.                                                                                         |
| `mainClassName`          | string                                              | `''`           | Extra class names for the outer element.                                                                                                     |
| `splitLevelClassName`    | string                                              | `''`           | Extra class names for each group of letters. Add overflow hidden here for a masked slide.                                                    |
| `elementLevelClassName`  | string                                              | `''`           | Extra class names for each moving letter.                                                                                                    |

Component properties

`texts`string\[\]

The texts to rotate through.

Default`[]`

`effect`'slide' \| 'flip' \| 'blur' \| 'scale' \| 'drop'

How letters swap. Flip rolls them over like a drum, blur dissolves them, scale zooms through and drop lets them fall in with a small bounce.

Default`"slide"`

`direction`'up' \| 'down'

Which way letters travel. Drop always falls from above.

Default`"up"`

`highlight`boolean

Puts the rotating text on a colored block that smoothly resizes to fit each new text, with a text color picked for contrast.

Default`false`

`highlightColor`string

Color of the highlight block. Hex or rgb colors also set a readable text color automatically.

Default`"#a855f7"`

`rotationInterval`number

Time each text stays on screen, in milliseconds.

Default`2000`

`blur`number

Blurs letters as they come and go, in px. The blur effect uses 10 when this is 0.

Default`0`

`staggerDuration`number

Delay between letters, in seconds.

Default`0`

`staggerFrom`'first' \| 'last' \| 'center' \| 'random' \| number

Which letter moves first. A number starts from that letter, random shuffles the order.

Default`"first"`

`splitBy`'characters' \| 'words' \| 'lines' \| string

How each text is split into moving pieces. Any other string is used as the separator.

Default`"characters"`

`loop`boolean

Goes back to the first text after the last one.

Default`true`

`auto`boolean

Rotates on its own. Turn off to drive it with the ref methods.

Default`true`

`pauseOnHover`boolean

Holds the current text while the pointer is over it.

Default`false`

`initial`object

Overrides the state each letter enters from. Leave unset to use the effect.

Default`-`

`animate`object

Overrides the state each letter settles into.

Default`-`

`exit`object

Overrides the state each letter leaves to.

Default`-`

`transition`object

Overrides the Motion transition used for every letter. Each effect brings its own by default.

Default`-`

`animatePresenceMode`'wait' \| 'sync'

'wait' lets the old text leave before the new one enters, 'sync' runs both at once.

Default`"wait"`

`animatePresenceInitial`boolean

Animates the first text in on mount.

Default`false`

`onNext`(index: number) => void

Called with the new index whenever the text changes.

Default`undefined`

`mainClassName`string

Extra class names for the outer element.

Default`''`

`splitLevelClassName`string

Extra class names for each group of letters. Add overflow hidden here for a masked slide.

Default`''`

`elementLevelClassName`string

Extra class names for each moving letter.

Default`''`

## Dependencies

1 required package

`npm install motion`Copy

1080px

## Related components

[View all](https://reactbits.dev/c/text-animations)

[Split Flap Text](https://reactbits.dev/text-animations/split-flap-text 'Split Flap Text') [ASCII Text](https://reactbits.dev/text-animations/ascii-text 'ASCII Text') [Blur Text](https://reactbits.dev/text-animations/blur-text 'Blur Text')

Created withby [David Haz](https://x.com/davidhaz)

Advent Calendar 2026
