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

const THEMES = [
  { file: 'strawberry-mocha', id: 'strawberry-mocha', name: '草莓猛男粉' },
  { file: 'Cyber-Titanium-native', id: 'cyber-titanium', name: '钛影' },
  { file: 'High-Vis-Clarity-native', id: 'high-visibility', name: '高清晰' },
  { file: 'Pine-Smoke-Ink-native', id: 'pine-smoke-ink', name: '松烟墨黛' },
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

const themes = THEMES.map(({ file, id, name }) => {
  const raw = readFileSync(join(root, 'themes', file + '.css'), 'utf8')
  const css = collapse(transform(stripComments(raw)))
  if (css.includes('[class*="_markdown_"]')) {
    throw new Error(`unscoped chat-area selector left in theme ${file}`)
  }
  return { id, name, css }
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
