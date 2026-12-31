import { z } from 'zod'

// The page's Content Security Policy forbids `eval`. Zod probes for it as soon
// as an object schema is declared, so this module has to be imported before any
// module that declares one. The server keeps the compiled parsers.
if (typeof document !== 'undefined') {
  z.config({ jitless: true })
}
