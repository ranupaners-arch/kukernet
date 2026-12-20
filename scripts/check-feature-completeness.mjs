import { existsSync, readFileSync } from 'node:fs'

const doc = readFileSync(new URL('../docs/uji-kelengkapan-fitur-alur.md', import.meta.url), 'utf8')
const requiredFiles = [
  'apps/kukernet/src/routes/dashboard/kukerkey.tsx',
  'apps/kukernet/src/routes/dashboard/kukerhub.tsx',
  'apps/kukernet/server/api/routers/kukerkey.ts',
  'apps/kukernet/server/api/routers/kukerhub.ts',
  'docs/kukerkey-kukerhub-ui.md',
]
const missingFiles = requiredFiles.filter(file => !existsSync(new URL(`../${file}`, import.meta.url)))
const rows = doc.split('\n').filter(line => line.startsWith('| ') && !line.includes('---'))
const statuses = ['Lokal terbukti', 'Pondasi', 'Belum', 'Keputusan', 'Jangan bangun ulang']
const counts = Object.fromEntries(statuses.map(status => [status, rows.filter(row => row.includes(status)).length]))
const flows = (doc.match(/^### .*$/gm) || []).length
console.log(JSON.stringify({ feature_rows: rows.length, flows, counts, missing_files: missingFiles }, null, 2))
if (missingFiles.length || rows.length < 120 || flows < 20) process.exit(1)
