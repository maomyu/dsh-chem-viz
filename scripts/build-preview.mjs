import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(root, 'package.json'))
let esbuildPath
for (const candidate of [process.env.ESBUILD_PATH, 'esbuild'].filter(Boolean)) {
  try { esbuildPath = require.resolve(candidate); break } catch {}
}
if (!esbuildPath) throw new Error('esbuild is not installed. Run `npm install` first.')
const { build } = await import(pathToFileURL(esbuildPath).href)
const result = await build({
  entryPoints: [join(root, 'preview/entry.jsx')],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  jsxFactory: 'React.createElement',
  jsxFragment: 'React.Fragment',
  loader: { '.css': 'text', '.svg': 'dataurl', '.json': 'json' },
  define: { 'process.env.NODE_ENV': '"production"' },
  minify: false,
  charset: 'utf8',
  logLevel: 'warning',
  absWorkingDir: root,
})
await mkdir(join(root, 'preview'), { recursive: true })
await writeFile(join(root, 'preview/bundle.js'), result.outputFiles[0].text)
await writeFile(join(root, 'preview/index.html'), `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>化学可视化 · 预览</title>
</head>
<body>
<div id="root"></div>
<script src="./bundle.js"></script>
</body>
</html>
`)
console.log(`built preview/bundle.js (${Buffer.byteLength(result.outputFiles[0].text)} bytes)`)
