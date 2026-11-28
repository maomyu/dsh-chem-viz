import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'docs/shots')
const bin = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const base = process.env.BASE || 'http://127.0.0.1:4173/'
const flags = [
  '--no-sandbox', '--disable-setuid-sandbox', '--headless=new', '--hide-scrollbars',
  '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
  '--force-prefers-reduced-motion', '--force-device-scale-factor=1',
]
const shots = [
  { name: 'overview', query: '?stage=0', size: [1920, 1440] },
  { name: 'storage', query: '?stage=1', size: [1920, 1440] },
  { name: 'oxidation', query: '?stage=2&cutaway=1', size: [1920, 1440] },
  { name: 'leaching', query: '?stage=3&cutaway=1', size: [1920, 1440] },
  { name: 'reduction', query: '?stage=5&cutaway=1', size: [1920, 1440] },
  { name: 'drawer', query: '?stage=0&drawer=1', size: [1920, 1440] },
  { name: 'laptop', query: '?stage=0', size: [1440, 900] },
]
await mkdir(out, { recursive: true })

function run(shot) {
  return new Promise(resolve => {
    const target = join(out, `${shot.name}.png`)
    const args = [
      ...flags,
      `--window-size=${shot.size[0]},${shot.size[1]}`,
      '--virtual-time-budget=9000',
      `--screenshot=${target}`,
      base + shot.query,
    ]
    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let stderr = ''
    child.stderr.on('data', chunk => { stderr += chunk.toString() })
    child.on('close', code => {
      const problems = stderr.split('\n').filter(line => /Uncaught|TypeError|ReferenceError|CONSOLE.*error|WebGL/i.test(line) && !/DevTools/i.test(line))
      resolve({ name: shot.name, code, problems, target })
    })
  })
}

let failed = false
for (const shot of shots) {
  const result = await run(shot)
  if (result.code !== 0 || result.problems.length) {
    failed = true
    console.error(`${result.name}: exit ${result.code} ${result.problems.slice(0, 3).join(' | ')}`)
  } else {
    console.log(`${result.name} ok -> ${result.target}`)
  }
}
if (failed) process.exitCode = 1
