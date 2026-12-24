const fs = require('node:fs')
const path = require('node:path')

const root = path.join(process.cwd(), 'src', 'features', 'admin')
let updated = 0
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walk(full)
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      let source = fs.readFileSync(full, 'utf8')
      if (!source.includes('mockAdminService')) continue
      source = source
        .replaceAll(
          "import { mockAdminService } from '@/services/mock/admin'",
          "import { adminService } from '@/services/admin-client'",
        )
        .replace(/= mockAdminService/g, '= adminService')
      fs.writeFileSync(full, source, 'utf8')
      updated += 1
    }
  }
}
walk(root)
console.log(`updated ${updated} files`)
