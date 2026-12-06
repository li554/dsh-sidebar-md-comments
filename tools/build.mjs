// Build client.js from src/client.src.js + themes/*.css
//
// The theme CSS in themes/ is a verbatim copy of dsh-markdown-xyy (MIT, see
// themes/PROVENANCE.md). The only change this script makes is selector scoping:
// xyy targets the chat area through [class*="_markdown_"] and body-level tokens.
// Here the same aesthetics must apply to the sidebar preview containers, so every
// selector is rewritten to hit one of:
//
//   .mdc-doc                    this plugin's own Markdown container
//   body [class*="_editorMd"]   better-sidebar's built-in Markdown container
//
// Nothing else changes: colours, sizes, spacing and !important stay untouched.

import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const SCOPE = ':is(.mdc-doc, body [class*="_editorMd"])'
const DARK = 'body[data-ds-dark-theme]'

// Two families of themes:
//
//   group: 'typo'     hand-written, complete typography (fonts, widths, table
//                     and code shapes). Selectors are already scoped to
//                     .mdc-doc[data-mdc-theme="…"], so transform is skipped.
//   group: 'palette'  verbatim dsh-markdown-xyy CSS (MIT); only selector
//                     scoping is rewritten, colours and sizes stay untouched.
const THEMES = [
  {
    file: 'typo-github',
    id: 'typo-github',
    name: 'GitHub',
    group: 'typo',
    desc: '无衬线文档风 · 细线表格 · 浅色代码块',
    swatch: ['#1f2328', '#f6f8fa', '#0969da'],
    transform: false,
  },
  {
    file: 'typo-vue',
    id: 'typo-vue',
    name: 'Vue 文档',
    group: 'typo',
    desc: '绿色强调 · 宽松行距 · 深色代码块',
    swatch: ['#42b983', '#2c3e50', '#282c34'],
    transform: false,
  },
  {
    file: 'typo-newsprint',
    id: 'typo-newsprint',
    name: '报纸',
    group: 'typo',
    desc: '衬线正文 · 居中标题 · 三线表',
    swatch: ['#1c1a17', '#fbf8f1', '#8a3b1f'],
    transform: false,
  },
  {
    file: 'typo-night',
    id: 'typo-night',
    name: '夜间',
    group: 'typo',
    desc: '深色画布 · 薄荷标题 · 等宽正文',
    swatch: ['#0d1117', '#7ee787', '#58a6ff'],
    transform: false,
  },
  {
    file: 'strawberry-mocha',
    id: 'strawberry-mocha',
    name: '草莓猛男粉',
    group: 'palette',
    desc: '只换配色',
    swatch: ['#BE185D', '#F4E8EE', '#E11D48'],
  },
  {
    file: 'Cyber-Titanium-native',
    id: 'cyber-titanium',
    name: '钛影',
    group: 'palette',
    desc: '只换配色',
    swatch: ['#635BFF', '#12141F', '#8B5CF6'],
  },
  {
    file: 'High-Vis-Clarity-native',
    id: 'high-visibility',
    name: '高清晰',
    group: 'palette',
    desc: '只换配色',
    swatch: ['#007AD9', '#F2F7FC', '#0F172A'],
  },
  {
    file: 'Pine-Smoke-Ink-native',
    id: 'pine-smoke-ink',
    name: '松烟墨黛',
    group: 'palette',
    desc: '只换配色',
    swatch: ['#B23D35', '#F6F1E7', '#3F4A5C'],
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

function transform(css) {
  let out = css

  // Dark tokens must be rewritten before the plain `body {` rule: both start at
  // column 0 and the plain rule would otherwise leave the attribute selector
  // untouched but be rewritten in the wrong order for readability.
  out = out.replace(/^body\[data-ds-dark-theme\]\s*\{/gm, `${DARK} ${SCOPE} {`)

  // :root carries the L2/L3 typography constants, `body` carries light tokens.
  // Both become container-scoped, so the theme never leaks into the whole app.
  out = out.replace(/^:root\s*\{/gm, `${SCOPE} {`)
  out = out.replace(/^body\s*\{/gm, `${SCOPE} {`)

  // Element rules: swap the chat-area hook for our two preview containers.
  out = out.replace(/\[class\*="_markdown_"\]\s*/g, `${SCOPE} `)

  // Theme signature layer: selection / scrollbar / focus ring. Keep them, but
  // only inside the preview containers.
  out = out.replace(/^::selection\s*\{/gm, `${SCOPE} ::selection {`)
  out = out.replace(/^::-webkit-scrollbar\s*\{/gm, `${SCOPE} ::-webkit-scrollbar {`)
  out = out.replace(/^::-webkit-scrollbar-thumb\s*\{/gm, `${SCOPE} ::-webkit-scrollbar-thumb {`)
  out = out.replace(/^::-webkit-scrollbar-thumb:hover\s*\{/gm, `${SCOPE} ::-webkit-scrollbar-thumb:hover {`)
  out = out.replace(/^::-webkit-scrollbar-track\s*\{/gm, `${SCOPE} ::-webkit-scrollbar-track {`)
  out = out.replace(/^:where\(a:focus-visible, input:focus-visible\)\s*\{/gm, `${SCOPE} :where(a:focus-visible, input:focus-visible) {`)

  return out
}

const themes = THEMES.map(({ file, id, name, group, desc, swatch, transform: needsTransform }) => {
  const raw = readFileSync(join(root, 'themes', file + '.css'), 'utf8')
  const stripped = stripComments(raw)
  const css = collapse(needsTransform === false ? stripped : transform(stripped))
  // Hand-written themes intentionally reference [class*="_markdown_"], so only
  // the transformed palette themes are checked for leftover chat-area hooks.
  if (needsTransform !== false && css.includes('[class*="_markdown_"]')) {
    throw new Error(`unscoped chat-area selector left in theme ${file}`)
  }
  if (needsTransform === false && /(^|\n):root\s*\{/.test(css)) {
    throw new Error(`hand-written theme ${file} leaks :root variables into the whole app`)
  }
  return { id, name, group: group || 'palette', desc: desc || '', swatch: swatch || [], css }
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
for (const group of ['typo', 'palette']) {
  const list = themes.filter((theme) => theme.group === group)
  if (!list.length) continue
  console.log('  ' + group + ':')
  for (const theme of list) console.log('    ' + theme.id.padEnd(18) + kb(Buffer.byteLength(theme.css)))
}
