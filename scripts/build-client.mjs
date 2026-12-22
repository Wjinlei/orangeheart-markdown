#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import esbuild from 'esbuild'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n')

let source = read('src/client/main.js')
const replacements = {
  __THEME_CSS__: read('assets/orangeheart.css'),
  __PREVIEW_CSS__: read('assets/orangeheart.preview.css'),
  __PRINT_CSS__: read('assets/orangeheart.print.css'),
  __TOOLBAR_CSS__: read('assets/orangeheart.toolbar.css'),
}
for (const [token, css] of Object.entries(replacements)) {
  if (!source.includes(token)) throw new Error(`缺少占位符 ${token}`)
  source = source.replaceAll(token, JSON.stringify(css))
}
if (/__[A-Z_]+_CSS__/.test(source)) throw new Error('存在未替换的 CSS 占位符')
const result = await esbuild.build({
  stdin: {
    contents: source,
    resolveDir: path.join(root, 'src/client'),
    loader: 'js',
  },
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  external: ['react'],
  write: false,
  logLevel: 'silent',
})
const output = result.outputFiles[0].text
if (!/require\d*\("react"\)/.test(output)) throw new Error('client bundle lost its React factory require')
fs.writeFileSync(path.join(root, 'client.js'), output.endsWith('\n') ? output : output + '\n')
console.log(`构建 client.js：${Buffer.byteLength(output)} 字节`)
