import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const require = createRequire(join(root, 'package.json'))

function resolveEsbuild() {
  for (const candidate of [process.env.ESBUILD_PATH, 'esbuild'].filter(Boolean)) {
    try { return require.resolve(candidate) } catch {}
  }
  throw new Error('esbuild is not installed. Run `npm install` first.')
}

async function bundle(entry, outfile, { format = 'cjs', minify = true, external = [] } = {}) {
  const { build } = await import(pathToFileURL(resolveEsbuild()).href)
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format,
    platform: 'browser',
    target: 'es2022',
    minify,
    charset: 'utf8',
    jsxFactory: 'React.createElement',
    jsxFragment: 'React.Fragment',
    external,
    loader: { '.css': 'text', '.svg': 'dataurl' },
    legalComments: 'none',
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'warning',
    absWorkingDir: root,
  })
  const text = result.outputFiles[0].text
  await mkdir(dirname(outfile), { recursive: true })
  await writeFile(outfile, text)
  return { text, bytes: Buffer.byteLength(text) }
}

const body = await bundle(join(root, 'src/client.jsx'), join(root, '.build/client.body.js'), {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
})
const client = [
  "window.__ModuleLoader__.load({id:'dsh-chem-viz',factory(require){",
  'const module={exports:{}};let exports=module.exports;',
  body.text,
  'return module.exports;}});',
].join('\n')
await mkdir(join(root, 'dist'), { recursive: true })
await writeFile(join(root, 'dist/client.js'), client)
console.log(`built dist/client.js (${Buffer.byteLength(client)} bytes)`)
