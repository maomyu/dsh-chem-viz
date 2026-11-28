import { readFile, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const file = join(root, 'dist/client.js')
const info = await stat(file).catch(() => null)
if (!info) {
  console.error('dist/client.js missing. Run `npm run build` first.')
  process.exit(1)
}
const text = await readFile(file, 'utf8')
const problems = []
if (info.size < 200_000) problems.push(`bundle is suspiciously small (${info.size} bytes)`)
if (!text.includes("id:'dsh-chem-viz'")) problems.push('bundle is not wrapped for __ModuleLoader__')
if (!text.includes('chemical') && !text.includes('化学可视化')) problems.push('bundle does not contain the workbench')
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`dist/client.js ok (${info.size} bytes)`)
