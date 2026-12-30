import { mergeConfig } from 'vite'
import baseConfig from '../../../vite.config'
import { E2E_OUTPUT_DIR } from './environment'

/**
 * The production build with the E2E address in it. It has its own directories,
 * so a run neither replaces `.output` nor disturbs a running `pnpm dev`.
 */
export default mergeConfig(baseConfig, {
  nitro: {
    output: { dir: E2E_OUTPUT_DIR },
    buildDir: `${E2E_OUTPUT_DIR}-build`,
  },
})
