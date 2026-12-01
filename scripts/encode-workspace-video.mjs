#!/usr/bin/env node
/**
 * Encodes the recorded workspace scenes into the landing hero walkthrough.
 *
 * Scene windows come from `recording/scenes/timings.json`, which
 * `scripts/record-workspace.mjs` writes from the moment the recorded UI is
 * actually on screen — so navigation and hydration frames are never published.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SCENES = path.join(ROOT, 'recording/scenes')
const OUT = path.join(ROOT, 'public/videos')
const ORDER = [
  '01-idea',
  '02-prd',
  '03-tech-stack',
  '04-features',
  '05-revision',
  '06-ac',
  '07-tasks',
  '08-export',
]
const ZOOM = new Set(['04-features', '07-tasks'])
const FPS = 30
const FADE = 0.32
const MIN_SECONDS = 3.6
const MAX_SECONDS = 6.2

fs.mkdirSync(OUT, { recursive: true })

const timings = JSON.parse(fs.readFileSync(path.join(SCENES, 'timings.json'), 'utf8'))

const args = []
const filters = []
let offset = 0
const durations = []

for (const [index, name] of ORDER.entries()) {
  const timing = timings[name]
  if (!timing) throw new Error(`missing timing for ${name}`)
  const source = path.join(SCENES, `${name}.webm`)
  if (!fs.existsSync(source)) throw new Error(`missing scene ${source}`)

  let start = timing.start
  let end = timing.end
  if (end - start < MIN_SECONDS) start = Math.max(0, end - MIN_SECONDS)
  if (end - start > MAX_SECONDS) end = start + MAX_SECONDS
  const duration = end - start
  durations.push(duration)

  args.push('-ss', start.toFixed(3), '-t', duration.toFixed(3), '-i', source)

  const base = `[${index}:v]setpts=PTS-STARTPTS,fps=${FPS},scale=1440:900,setsar=1`
  if (ZOOM.has(name)) {
    const zoom = `zoompan=z='min(1+0.0011*on,1.05)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1440x900:fps=${FPS}`
    filters.push(`${base},${zoom}[v${index}]`)
  } else {
    filters.push(`${base}[v${index}]`)
  }
}

let chain = '[v0]'
for (let index = 1; index < ORDER.length; index += 1) {
  offset += durations[index - 1] - FADE
  const out = index === ORDER.length - 1 ? '[out]' : `[x${index}]`
  filters.push(
    `${chain}[v${index}]xfade=transition=fade:duration=${FADE}:offset=${offset.toFixed(3)}${out}`,
  )
  chain = `[x${index}]`
}

const filterGraph = filters.join(';')
const mp4 = path.join(OUT, 'workspace-walkthrough.mp4')

execFileSync(
  'ffmpeg',
  [
    '-v',
    'error',
    '-y',
    ...args,
    '-filter_complex',
    filterGraph,
    '-map',
    '[out]',
    '-an',
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '24',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    mp4,
  ],
  { stdio: 'inherit' },
)

execFileSync(
  'ffmpeg',
  [
    '-v',
    'error',
    '-y',
    '-i',
    mp4,
    '-an',
    '-c:v',
    'libvpx-vp9',
    '-b:v',
    '0',
    '-crf',
    '36',
    '-row-mt',
    '1',
    '-pix_fmt',
    'yuv420p',
    path.join(OUT, 'workspace-walkthrough.webm'),
  ],
  { stdio: 'inherit' },
)

execFileSync(
  'ffmpeg',
  [
    '-v',
    'error',
    '-y',
    '-ss',
    '13.5',
    '-i',
    mp4,
    '-frames:v',
    '1',
    '-q:v',
    '4',
    path.join(OUT, 'workspace-walkthrough-poster.jpg'),
  ],
  { stdio: 'inherit' },
)

const total = durations.reduce((sum, value) => sum + value, 0) - FADE * (ORDER.length - 1)
console.log(`walkthrough: ${total.toFixed(1)}s, ${ORDER.length} scenes`)
