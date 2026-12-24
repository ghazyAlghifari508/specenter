const fs = require('node:fs')
const path = require('node:path')

const root = path.join(process.cwd(), '.output', 'public')
const needles = [
  'MIDTRANS_SERVER_KEY',
  'requireAdminActor',
  'account_restrictions',
  'admin_audit_events',
  'worker_health',
]
const counts = Object.fromEntries(needles.map((needle) => [needle, 0]))
let files = 0

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walk(full)
    } else if (/\.(js|mjs|css|html)$/.test(entry.name)) {
      files += 1
      const source = fs.readFileSync(full, 'utf8')
      for (const needle of needles) {
        if (source.includes(needle)) counts[needle] += 1
      }
    }
  }
}

walk(root)
console.log(JSON.stringify({ files, counts }))
