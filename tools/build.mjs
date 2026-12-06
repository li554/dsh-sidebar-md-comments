// Build client.js from src/client.src.js + themes/*.css
//
// Every theme in themes/ is hand-written for this plugin: complete typography
// (fonts, widths, table and code shapes) scoped to `.mdc-doc[data-mdc-theme="…"]`,
// plus a `body[data-ds-dark-theme]` variant that the host's own appearance
// switch turns on. The build only strips comments, collapses whitespace and
// inlines the CSS — selectors are used as-is.

import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const THEMES = [
  {
    file: 'typo-github',
    id: 'typo-github',
    name: 'GitHub',
    desc: '无衬线文档风 · 细线表格 · 浅色/深色自动',
    swatch: ['#f6f8fa', '#0d1117', '#0969da'],
  },
  {
    file: 'typo-vue',
    id: 'typo-vue',
    name: 'Vue 文档',
    desc: '绿色强调 · 宽松行距 · 浅色/深色自动',
    swatch: ['#f6fbf8', '#1b1f24', '#42b983'],
  },
  {
    file: 'typo-newsprint',
    id: 'typo-newsprint',
    name: '报纸',
    desc: '衬线正文 · 三线表 · 夜版自动',
    swatch: ['#fbf8f1', '#14110c', '#8a3b1f'],
  },
]

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

function collapse(css) {
  return css
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

const themes = THEMES.map(({ file, id, name, desc, swatch }) => {
  const raw = readFileSync(join(root, 'themes', file + '.css'), 'utf8')
  const css = collapse(stripComments(raw))
  if (/(^|\n):root\s*\{/.test(css)) {
    throw new Error(`theme ${file} leaks :root variables into the whole app`)
  }
  if (!css.includes(`.mdc-doc[data-mdc-theme="${id}"]`)) {
    throw new Error(`theme ${file} is not scoped to .mdc-doc[data-mdc-theme="${id}"]`)
  }
  if (!css.includes('body[data-ds-dark-theme]')) {
    throw new Error(`theme ${file} is missing its dark variant`)
  }
  return { id, name, desc, swatch, css }
})

const data = 'const THEMES = ' + JSON.stringify(themes) + '\n'

const sourcePath = join(root, 'src', 'client.src.js')
const source = readFileSync(sourcePath, 'utf8')
if (!source.includes('/*@THEMES@*/')) {
  throw new Error('src/client.src.js is missing the /*@THEMES@*/ placeholder')
}

const output = source.replace('/*@THEMES@*/', data.trim())
writeFileSync(join(root, 'client.js'), output, 'utf8')

const kb = (n) => Math.round(n / 1024) + ' KB'
console.log('built client.js ' + kb(Buffer.byteLength(output)) + ' from ' + themes.length + ' themes')
for (const theme of themes) console.log('  ' + theme.id.padEnd(18) + kb(Buffer.byteLength(theme.css)))
