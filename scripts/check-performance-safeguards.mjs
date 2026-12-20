import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const checks = [
  ['focus refetch enabled', read('apps/kukernet/src/router.tsx').includes('refetchOnWindowFocus: true')],
  ['skeleton has no minimum hold', read('apps/kukernet/src/router.tsx').includes('defaultPendingMinMs: 0')],
  ['sidebar permission cache max 60s', !read('apps/kukernet/src/components/layouts/side.tsx').includes('staleTime: 5 * 60_000')],
  ['home uses summary endpoint', read('apps/kukernet/src/components/dashboard/home/show-home.tsx').includes('deployment.homeSummary')],
  ['home does not fetch 200 deployments', !read('apps/kukernet/src/components/dashboard/home/show-home.tsx').includes('limit: 200')],
  ['summary limits recent to 10', read('packages/server/src/services/deployment.ts').includes('limit: 10')],
  ['summary counts in database', read('packages/server/src/services/deployment.ts').includes('count(*)::int')],
]
for (const [name, ok] of checks) console.log(`${ok ? 'ok' : 'FAIL'} ${name}`)
if (checks.some(([, ok]) => !ok)) process.exit(1)
