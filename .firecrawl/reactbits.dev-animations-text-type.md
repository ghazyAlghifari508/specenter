PreviewCode

Copy for AI

Welcome to React Bits! Good to see you! Build some amazing experiences!Welcomet​

## Customize

Reset

PresetClassic

Cursor Color

Prefix Color

Typing Speed

75ms

Deleting Speed

50ms

Pause Duration

1500ms

Mistakes

0

Type EffectNone

Cursor Blink

0.5s

Variable Speed

Variable Speed Min

60ms

Variable Speed Max

120ms

Cursor Glide

Cursor StyleUnderscore

Cursor CharacterUnderscore (\_)

Delete ModeBackspace

Show Cursor

Prefix

## More text animations in Pro

Scroll reveals, 3D type and glitch effects for headlines that need to land.

[View all 32](https://pro.reactbits.dev/docs/components?category=Text&utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro)

[![](https://reactbits.dev/rbp/components/orbital-type-dark.webp)Orbital Type](https://pro.reactbits.dev/docs/components/orbital-type?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/shatter-type-dark.webp)Shatter Type](https://pro.reactbits.dev/docs/components/shatter-type?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/ribbon-type-dark.webp)Ribbon Type](https://pro.reactbits.dev/docs/components/ribbon-type?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro) [![](https://reactbits.dev/rbp/components/elastic-lettering-dark.webp)Elastic Lettering](https://pro.reactbits.dev/docs/components/elastic-lettering?utm_source=reactbits.dev&utm_medium=docs-related-pro&utm_campaign=free-to-pro&utm_content=docs-related-pro)

## Props

26 properties

| Property                | Type                                            | Default          | Description                                                                                                               |
| ----------------------- | ----------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `text`                  | string \| string\[\]                            | `-`              | A sentence, or a list of sentences typed one after another.                                                               |
| `as`                    | ElementType                                     | `div`            | The element to render, such as h1 or span.                                                                                |
| `prefix`                | string                                          | `''`             | Static text shown before the typed part, such as "We build " in front of rotating words.                                  |
| `prefixColor`           | string                                          | `'currentColor'` | Color of the prefix. Follows the surrounding text color by default.                                                       |
| `typingSpeed`           | number                                          | `50`             | Delay between typed characters, in ms.                                                                                    |
| `initialDelay`          | number                                          | `0`              | Wait before a sentence starts typing, in ms.                                                                              |
| `pauseDuration`         | number                                          | `2000`           | How long a finished sentence stays before it is cleared, in ms.                                                           |
| `deletingSpeed`         | number                                          | `30`             | Delay between deleted characters, in ms. In select mode, how fast the highlight grows.                                    |
| `deleteMode`            | 'backspace' \| 'select'                         | `'backspace'`    | How a sentence is cleared: erased one character at a time, or highlighted like selected text and then removed at once.    |
| `typeEffect`            | 'none' \| 'fade' \| 'blur' \| 'rise'            | `'none'`         | How each character appears as it is typed: instantly, fading in, sharpening from a blur, or rising into place.            |
| `mistakes`              | number                                          | `0`              | From 0 to 1. How often a wrong key is hit. The typo is noticed after a beat, erased, and corrected, like a person typing. |
| `variableSpeed`         | {min: number, max: number}                      | `undefined`      | Types each character after a random delay between min and max ms, for a human feel.                                       |
| `loop`                  | boolean                                         | `true`           | Starts over after the last sentence. When off, the last sentence stays.                                                   |
| `showCursor`            | boolean                                         | `true`           | Shows a blinking cursor at the typing position.                                                                           |
| `cursorStyle`           | 'character' \| 'bar' \| 'block' \| 'underscore' | `'character'`    | Shape of the cursor. Bar, block and underscore are drawn to fit the font. Character uses cursorCharacter.                 |
| `cursorCharacter`       | string \| React.ReactNode                       | `                | `                                                                                                                         | Character or React node used as the cursor when cursorStyle is character. |
| `cursorColor`           | string                                          | `'currentColor'` | Color of the cursor. Follows the surrounding text color by default.                                                       |
| `cursorBlinkDuration`   | number                                          | `0.5`            | Half the length of one blink, in seconds. The cursor fades softly and stays solid while typing.                           |
| `cursorGlide`           | boolean                                         | `true`           | Glides the cursor smoothly to each new position instead of jumping.                                                       |
| `hideCursorWhileTyping` | boolean                                         | `false`          | Fades the cursor out while characters are being typed or cleared.                                                         |
| `cursorClassName`       | string                                          | `''`             | Extra class names for the cursor.                                                                                         |
| `className`             | string                                          | `''`             | Extra class names for the root element.                                                                                   |
| `textColors`            | string\[\]                                      | `[]`             | Colors for the sentences, used in turn.                                                                                   |
| `onSentenceComplete`    | (sentence: string, index: number) => void       | `undefined`      | Called with the sentence and its index each time a sentence is cleared.                                                   |
| `startOnVisible`        | boolean                                         | `false`          | Waits until the text scrolls into view before typing.                                                                     |
| `reverseMode`           | boolean                                         | `false`          | Reveals each sentence from its last character back to its first.                                                          |

Component properties

`text`string \| string\[\]

A sentence, or a list of sentences typed one after another.

Default`-`

`as`ElementType

The element to render, such as h1 or span.

Default`div`

`prefix`string

Static text shown before the typed part, such as "We build " in front of rotating words.

Default`''`

`prefixColor`string

Color of the prefix. Follows the surrounding text color by default.

Default`'currentColor'`

`typingSpeed`number

Delay between typed characters, in ms.

Default`50`

`initialDelay`number

Wait before a sentence starts typing, in ms.

Default`0`

`pauseDuration`number

How long a finished sentence stays before it is cleared, in ms.

Default`2000`

`deletingSpeed`number

Delay between deleted characters, in ms. In select mode, how fast the highlight grows.

Default`30`

`deleteMode`'backspace' \| 'select'

How a sentence is cleared: erased one character at a time, or highlighted like selected text and then removed at once.

Default`'backspace'`

`typeEffect`'none' \| 'fade' \| 'blur' \| 'rise'

How each character appears as it is typed: instantly, fading in, sharpening from a blur, or rising into place.

Default`'none'`

`mistakes`number

From 0 to 1. How often a wrong key is hit. The typo is noticed after a beat, erased, and corrected, like a person typing.

Default`0`

`variableSpeed`{min: number, max: number}

Types each character after a random delay between min and max ms, for a human feel.

Default`undefined`

`loop`boolean

Starts over after the last sentence. When off, the last sentence stays.

Default`true`

`showCursor`boolean

Shows a blinking cursor at the typing position.

Default`true`

`cursorStyle`'character' \| 'bar' \| 'block' \| 'underscore'

Shape of the cursor. Bar, block and underscore are drawn to fit the font. Character uses cursorCharacter.

Default`'character'`

`cursorCharacter`string \| React.ReactNode

Character or React node used as the cursor when cursorStyle is character.

Default`|`

`cursorColor`string

Color of the cursor. Follows the surrounding text color by default.

Default`'currentColor'`

`cursorBlinkDuration`number

Half the length of one blink, in seconds. The cursor fades softly and stays solid while typing.

Default`0.5`

`cursorGlide`boolean

Glides the cursor smoothly to each new position instead of jumping.

Default`true`

`hideCursorWhileTyping`boolean

Fades the cursor out while characters are being typed or cleared.

Default`false`

`cursorClassName`string

Extra class names for the cursor.

Default`''`

`className`string

Extra class names for the root element.

Default`''`

`textColors`string\[\]

Colors for the sentences, used in turn.

Default`[]`

`onSentenceComplete`(sentence: string, index: number) => void

Called with the sentence and its index each time a sentence is cleared.

Default`undefined`

`startOnVisible`boolean

Waits until the text scrolls into view before typing.

Default`false`

`reverseMode`boolean

Reveals each sentence from its last character back to its first.

Default`false`

## Dependencies

1 required package

`npm install gsap`Copy

1080px

## Related components

[View all](https://reactbits.dev/c/text-animations)

[Depth Text](https://reactbits.dev/text-animations/depth-text 'Depth Text') [Scrambled Text](https://reactbits.dev/text-animations/scrambled-text 'Scrambled Text') [Tech Text](https://reactbits.dev/text-animations/tech-text 'Tech Text')

Created withby [David Haz](https://x.com/davidhaz)

Advent Calendar 2026
