// dsh-sidebar-md-comments · Client half
//
// Registers a Markdown file viewer into dsh-better-sidebar's own viewer
// registry. The viewer keeps the rest of better-sidebar untouched (explorer,
// git, terminal) and adds review comments on top of the rendered document:
//
//   select text -> "+ 批注" -> write the note -> amber highlight + gutter pin
//   -> the right panel lists every note -> one message to the agent.
//
// Highlights use the CSS Custom Highlight API, so the Markdown DOM is never
// rewritten and nothing outside this component is touched.

window.__ModuleLoader__ && window.__ModuleLoader__.load({
  id: 'dsh-sidebar-md-comments',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useMemo, useCallback } = React

    // The host's own Markdown renderer keeps the preview typography identical to
    // the built-in viewer. It is an internal package, so a failure here degrades
    // to a plain <pre> instead of blanking the viewer.
    let MarkdownText = null
    try {
      const prim = require('@deepseek-ai/dsh-client-ui-primitives')
      MarkdownText = (prim && prim.MarkdownText) || null
    } catch (error) {
      console.log('[mdc] primitives require failed: ' + String(error && error.message))
      MarkdownText = null
    }

    const STYLE_ATTR = 'data-dsh-sidebar-md-comments'
    const VIEWER_ID = 'sidebar-md-comments'
    const THEME_KEY = 'mdc:theme'
    const SYSTEM_THEME = 'system-native'
    const MARKDOWN_LABELS = Object.freeze({
      code: '代码',
      copy: '复制',
      copied: '已复制',
      download: '下载',
      mermaid: '图表',
      mermaidError: '图表渲染失败',
      expand: '展开',
      collapse: '收起',
      table: '表格',
    })
    const HL = 'mdc-hl'
    const HL_ACTIVE = 'mdc-hl-active'
    const HL_DRAFT = 'mdc-hl-draft'

    /* ------------------------------------------------------------------ */
    /* Theme data + styles                                                 */
    /* ------------------------------------------------------------------ */

    // Injected by tools/build.mjs as [{ id, name, css }, ...].
    /*@THEMES@*/

    const CSS = `
.mdc-root {
  position: relative;
  display: flex;
  height: 100%;
  min-height: 0;
  background: var(--dsw-alias-bg-layer-1, #fff);
  color: var(--dsw-alias-text-1, #22262e);
  font-family: inherit;
}
.mdc-scroll { flex: 1 1 auto; min-width: 0; overflow: auto; position: relative; }
.mdc-inner { position: relative; max-width: 960px; margin: 0 auto; padding: 22px 30px 72px; }
.mdc-doc {
  --smd-ink: #22262e;
  --smd-ink-soft: #4a5058;
  --smd-line: #e6eaf0;
  --smd-accent: #3b6ef6;
  color: var(--smd-ink);
  font-size: 15px;
  line-height: 1.85;
  letter-spacing: 0.006em;
}
.mdc-doc > *:first-child { margin-top: 0; }
.mdc-doc h1 {
  font-size: 27px; line-height: 1.35; font-weight: 700; letter-spacing: -0.015em;
  margin: 8px 0 18px; padding-bottom: 12px; border-bottom: 1px solid var(--smd-line);
}
.mdc-doc h2 {
  font-size: 20px; line-height: 1.45; font-weight: 650; letter-spacing: -0.01em;
  margin: 34px 0 14px; padding-left: 10px; border-left: 3px solid var(--smd-accent);
}
.mdc-doc h3 { font-size: 16.5px; line-height: 1.5; font-weight: 650; margin: 26px 0 10px; }
.mdc-doc h4, .mdc-doc h5, .mdc-doc h6 { font-size: 15px; font-weight: 650; margin: 20px 0 8px; color: var(--smd-ink-soft); }
.mdc-doc p { margin: 12px 0; }
.mdc-doc ul, .mdc-doc ol { margin: 12px 0; padding-left: 24px; }
.mdc-doc li { margin: 5px 0; }
.mdc-doc li::marker { color: var(--smd-accent); }
.mdc-doc a { color: var(--smd-accent); text-decoration: none; border-bottom: 1px solid color-mix(in srgb, var(--smd-accent) 35%, transparent); }
.mdc-doc a:hover { border-bottom-color: var(--smd-accent); }
.mdc-doc strong { font-weight: 650; }
.mdc-doc code {
  font-family: "JetBrains Mono", "Cascadia Code", ui-monospace, monospace;
  font-size: 12.8px; padding: 2px 6px; border-radius: 6px;
  background: #eef2f8; color: #1d4ed8; border: 1px solid #e2e8f2;
}
.mdc-doc pre {
  font-size: 12.6px; line-height: 1.68; padding: 16px 18px; margin: 16px 0;
  border-radius: 12px; background: #0f172a; color: #e5edf8; overflow-x: auto;
}
.mdc-doc pre code { background: transparent; border: 0; padding: 0; color: inherit; font-size: inherit; }
.mdc-doc blockquote {
  margin: 18px 0; padding: 10px 16px; border-left: 3px solid var(--smd-accent);
  border-radius: 0 10px 10px 0; background: #f4f8ff; color: #3f4a5c;
}
.mdc-doc blockquote p { margin: 4px 0; }
.mdc-doc table {
  width: 100%; margin: 18px 0; font-size: 13.5px;
  border-collapse: separate; border-spacing: 0;
  border: 1px solid var(--smd-line); border-radius: 10px; overflow: hidden;
}
.mdc-doc thead th {
  background: #f6f9fd; font-weight: 650; color: #2b3444; text-align: left;
  padding: 10px 14px; border-bottom: 1px solid var(--smd-line);
}
.mdc-doc tbody td { padding: 9px 14px; border-bottom: 1px solid #eef1f6; vertical-align: top; }
.mdc-doc tbody tr:last-child td { border-bottom: 0; }
.mdc-doc tbody tr:nth-child(even) td { background: #fafbfe; }
.mdc-doc hr { border: 0; height: 1px; margin: 30px 0; background: linear-gradient(90deg, var(--smd-line), transparent); }
.mdc-doc img { max-width: 100%; border-radius: 10px; border: 1px solid var(--smd-line); margin: 10px 0; }
.mdc-doc ::selection { background: #d6e4ff; }
.mdc-plain {
  white-space: pre-wrap; word-break: break-word; margin: 0;
  font-family: "JetBrains Mono", "Cascadia Code", ui-monospace, monospace;
  font-size: 12.5px; line-height: 1.7;
}

::highlight(mdc-hl) { background-color: #fde68a; }
::highlight(mdc-hl-active) { background-color: #f59e0b; }
::highlight(mdc-hl-draft) { background-color: #bfdbfe; }

.mdc-pins { position: absolute; inset: 0; pointer-events: none; }
.mdc-pin {
  position: absolute; width: 20px; height: 20px; padding: 0; margin: 0;
  border: 0; border-radius: 50%; pointer-events: auto; cursor: pointer;
  font-size: 11px; font-weight: 700; line-height: 20px; text-align: center;
  color: #7c2d12; background: #fde68a; box-shadow: 0 1px 3px rgb(15 23 42 / 22%);
  transition: background 120ms ease, transform 120ms ease;
}
.mdc-pin:hover { background: #fcd34d; }
.mdc-pin.is-active { background: #f59e0b; color: #fff; transform: scale(1.12); }

.mdc-bubble {
  position: absolute; z-index: 30; transform: translateY(-100%);
  display: inline-flex; align-items: center; gap: 6px;
  padding: 6px 12px; border-radius: 8px; border: 1px solid #1d4ed8; cursor: pointer;
  background: #1d4ed8; color: #fff; font-size: 12.5px; font-weight: 600;
  box-shadow: 0 6px 18px rgb(29 78 216 / 28%);
}
.mdc-bubble:hover { background: #1e40af; }

.mdc-themes {
  display: flex; flex-direction: column; gap: 10px;
  padding: 10px 12px 11px; border-bottom: 1px solid var(--dsw-alias-border, #e6eaf0);
}
.mdc-theme-group { display: flex; flex-direction: column; gap: 6px; }
.mdc-theme-group-title {
  font-size: 10.5px; font-weight: 600; letter-spacing: 0.06em;
  color: #94a3b8; text-transform: uppercase;
}
.mdc-theme-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.mdc-theme-card {
  display: flex; flex-direction: column; gap: 3px; align-items: flex-start;
  padding: 8px 9px; border-radius: 9px; cursor: pointer; text-align: left;
  border: 1px solid var(--dsw-alias-border, #e2e8f2); background: #fff;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}
.mdc-theme-card:hover { border-color: #c7d2fe; }
.mdc-theme-card.is-active { border-color: #1d4ed8; box-shadow: 0 0 0 1px #1d4ed8 inset; }
.mdc-theme-card-name { font-size: 11.5px; font-weight: 650; color: #1f2937; line-height: 1.25; }
.mdc-theme-card-desc { font-size: 10px; color: #94a3b8; line-height: 1.35; }
.mdc-swattches { display: flex; gap: 3px; margin-top: 1px; }
.mdc-swatch {
  width: 12px; height: 12px; border-radius: 3px;
  border: 1px solid rgb(15 23 42 / 10%);
}
.mdc-theme-row { display: flex; flex-wrap: wrap; gap: 6px; }
.mdc-theme-chip {
  border: 1px solid var(--dsw-alias-border, #e6eaf0); border-radius: 999px;
  padding: 3px 10px; background: #fff; color: #475569;
  font-size: 11.5px; line-height: 1.5; cursor: pointer;
}
.mdc-theme-chip:hover { background: #f1f5f9; }
.mdc-theme-chip.is-active { background: #1d4ed8; border-color: #1d4ed8; color: #fff; }

.mdc-panel {
  flex: 0 0 288px; width: 288px; min-width: 0; display: flex; flex-direction: column;
  border-left: 1px solid var(--dsw-alias-border, #e6eaf0);
  background: var(--dsw-alias-bg-layer-2, #fbfcfe);
}
.mdc-panel.is-drawer {
  position: absolute; z-index: 40; top: 0; right: 0; bottom: 0;
  box-shadow: -12px 0 32px rgb(15 23 42 / 18%);
}
.mdc-panel-head {
  display: flex; align-items: center; gap: 8px;
  padding: 10px 12px; border-bottom: 1px solid var(--dsw-alias-border, #e6eaf0);
}
.mdc-panel-title { flex: 1 1 auto; font-size: 13px; font-weight: 650; }
.mdc-count { font-size: 11.5px; color: #64748b; }
.mdc-icon-btn {
  border: 1px solid transparent; background: transparent; cursor: pointer;
  border-radius: 6px; padding: 3px 7px; font-size: 12px; color: #475569;
}
.mdc-icon-btn:hover { background: #eef2f8; }
.mdc-list { flex: 1 1 auto; overflow: auto; padding: 8px 10px; }
.mdc-empty { padding: 26px 14px; color: #8892a4; font-size: 12.5px; line-height: 1.8; text-align: center; }
.mdc-item {
  position: relative; margin: 0 0 10px; padding: 10px 12px 10px 30px;
  border: 1px solid var(--dsw-alias-border, #e6eaf0); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1, #fff); cursor: pointer;
}
.mdc-item.is-active { border-color: #f59e0b; box-shadow: 0 0 0 2px rgb(245 158 11 / 18%); }
.mdc-item.is-stale { border-style: dashed; opacity: 0.75; }
.mdc-num {
  position: absolute; left: 8px; top: 9px; width: 18px; height: 18px; border-radius: 50%;
  background: #fde68a; color: #7c2d12; font-size: 10.5px; font-weight: 700; line-height: 18px; text-align: center;
}
.mdc-quote {
  margin: 0 0 6px; padding: 4px 8px; border-left: 2px solid #f59e0b; border-radius: 0 4px 4px 0;
  background: #fffbeb; color: #7c2d12; font-size: 11.5px; line-height: 1.6;
  max-height: 66px; overflow: hidden; white-space: pre-wrap;
}
.mdc-body { margin: 0; font-size: 12.5px; line-height: 1.7; color: #334155; white-space: pre-wrap; word-break: break-word; }
.mdc-meta { margin-top: 6px; font-size: 11px; color: #94a3b8; display: flex; gap: 8px; }
.mdc-item-actions { margin-top: 6px; display: flex; gap: 6px; }
.mdc-mini-btn {
  border: 1px solid var(--dsw-alias-border, #e6eaf0); background: #fff; color: #475569;
  border-radius: 6px; padding: 2px 8px; font-size: 11px; cursor: pointer;
}
.mdc-mini-btn:hover { background: #f1f5f9; }
.mdc-mini-btn.is-danger:hover { background: #fef2f2; color: #b91c1c; border-color: #fecaca; }
.mdc-composer { border-top: 1px solid var(--dsw-alias-border, #e6eaf0); padding: 10px 12px; }
.mdc-note {
  width: 100%; box-sizing: border-box; resize: vertical; min-height: 46px; max-height: 120px;
  padding: 7px 9px; border: 1px solid var(--dsw-alias-border, #e6eaf0); border-radius: 8px;
  font-size: 12.5px; line-height: 1.6; font-family: inherit; background: #fff; color: #334155;
}
.mdc-note:focus { outline: 2px solid rgb(59 110 246 / 35%); outline-offset: 1px; }
.mdc-send-row { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
.mdc-send {
  flex: 1 1 auto; border: 0; border-radius: 8px; padding: 8px 12px; cursor: pointer;
  background: #1d4ed8; color: #fff; font-size: 12.5px; font-weight: 650;
}
.mdc-send:disabled { background: #cbd5e1; cursor: not-allowed; }
.mdc-send-hint { font-size: 11px; color: #94a3b8; white-space: nowrap; }
.mdc-toast {
  position: absolute; z-index: 60; left: 50%; bottom: 18px; transform: translateX(-50%);
  padding: 8px 16px; border-radius: 999px; background: rgb(15 23 42 / 92%);
  color: #fff; font-size: 12.5px; pointer-events: none;
}
.mdc-editor {
  position: absolute; z-index: 50; left: 50%; bottom: 20px; transform: translateX(-50%);
  width: min(520px, calc(100% - 40px)); padding: 14px;
  border: 1px solid var(--dsw-alias-border, #e6eaf0); border-radius: 12px;
  background: #fff; box-shadow: 0 18px 42px rgb(15 23 42 / 24%);
}
.mdc-editor-quote {
  margin: 0 0 8px; padding: 6px 10px; border-left: 3px solid #f59e0b; border-radius: 0 6px 6px 0;
  background: #fffbeb; color: #7c2d12; font-size: 11.5px; line-height: 1.6;
  max-height: 76px; overflow: auto; white-space: pre-wrap;
}
.mdc-editor textarea {
  width: 100%; box-sizing: border-box; min-height: 84px; resize: vertical;
  padding: 9px 10px; border: 1px solid var(--dsw-alias-border, #e6eaf0); border-radius: 8px;
  font-size: 13px; line-height: 1.65; font-family: inherit; color: #334155;
}
.mdc-editor-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.mdc-editor-title { font-size: 12.5px; font-weight: 650; color: #334155; }
.mdc-editor-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 10px; }
.mdc-primary {
  border: 0; border-radius: 8px; padding: 7px 14px; cursor: pointer;
  background: #1d4ed8; color: #fff; font-size: 12.5px; font-weight: 650;
}
.mdc-primary:disabled { background: #cbd5e1; cursor: not-allowed; }
.mdc-ghost {
  border: 1px solid var(--dsw-alias-border, #e6eaf0); border-radius: 8px; padding: 7px 12px;
  background: #fff; color: #475569; font-size: 12.5px; cursor: pointer;
}
.mdc-ghost:hover { background: #f1f5f9; }
.mdc-large { padding: 22px; font-size: 13px; color: #64748b; line-height: 1.9; }

/* Amber highlights need a darker base on dark themes. */
body[data-ds-dark-theme] ::highlight(mdc-hl) { background-color: #92400e; }
body[data-ds-dark-theme] ::highlight(mdc-hl-active) { background-color: #d97706; }
`

    // Same typography as the comment viewer, applied to the built-in preview
    // container (better-sidebar's own Markdown surface). Keeping both in one
    // style element means the plugin can be a single install: when this viewer
    // takes over the tab it styles .mdc-doc, and when the built-in preview
    // renders instead it styles that container too.
    const NATIVE_CSS = `
/* ---- built-in better-sidebar Markdown preview ---- */
body [class*="_editorMd"] {
  --smd-ink: #22262e;
  --smd-ink-soft: #4a5058;
  --smd-line: #e6eaf0;
  --smd-accent: #3b6ef6;
  color: var(--smd-ink);
  font-size: 15px;
  line-height: 1.85;
  letter-spacing: 0.006em;
  padding-bottom: 40px;
}
body [class*="_editorMd"] > *:first-child { margin-top: 0; }
body [class*="_editorMd"] h1 {
  font-size: 27px;
  line-height: 1.35;
  font-weight: 700;
  letter-spacing: -0.015em;
  margin: 8px 0 18px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--smd-line);
}
body [class*="_editorMd"] h2 {
  font-size: 20px;
  line-height: 1.45;
  font-weight: 650;
  letter-spacing: -0.01em;
  margin: 34px 0 14px;
  padding-left: 10px;
  border-left: 3px solid var(--smd-accent);
}
body [class*="_editorMd"] h3 {
  font-size: 16.5px;
  line-height: 1.5;
  font-weight: 650;
  margin: 26px 0 10px;
}
body [class*="_editorMd"] h4,
body [class*="_editorMd"] h5,
body [class*="_editorMd"] h6 {
  font-size: 15px;
  font-weight: 650;
  margin: 20px 0 8px;
  color: var(--smd-ink-soft);
}
body [class*="_editorMd"] p { margin: 12px 0; }
body [class*="_editorMd"] ul,
body [class*="_editorMd"] ol { margin: 12px 0; padding-left: 24px; }
body [class*="_editorMd"] li { margin: 5px 0; }
body [class*="_editorMd"] li::marker { color: var(--smd-accent); }
body [class*="_editorMd"] a {
  color: var(--smd-accent);
  text-decoration: none;
  border-bottom: 1px solid color-mix(in srgb, var(--smd-accent) 35%, transparent);
}
body [class*="_editorMd"] a:hover { border-bottom-color: var(--smd-accent); }
body [class*="_editorMd"] strong { font-weight: 650; }
body [class*="_editorMd"] code {
  font-family: "JetBrains Mono", "Cascadia Code", ui-monospace, monospace;
  font-size: 12.8px;
  padding: 2px 6px;
  border-radius: 6px;
  background: #eef2f8;
  color: #1d4ed8;
  border: 1px solid #e2e8f2;
}
body [class*="_editorMd"] pre {
  font-size: 12.6px;
  line-height: 1.68;
  padding: 16px 18px;
  margin: 16px 0;
  border-radius: 12px;
  background: #0f172a;
  color: #e5edf8;
  overflow-x: auto;
  box-shadow: 0 1px 2px rgb(15 23 42 / 18%);
}
body [class*="_editorMd"] pre code {
  background: transparent;
  border: 0;
  padding: 0;
  color: inherit;
  font-size: inherit;
}
body [class*="_editorMd"] blockquote {
  margin: 18px 0;
  padding: 10px 16px;
  border-left: 3px solid var(--smd-accent);
  border-radius: 0 10px 10px 0;
  background: #f4f8ff;
  color: #3f4a5c;
}
body [class*="_editorMd"] blockquote p { margin: 4px 0; }
body [class*="_editorMd"] table {
  width: 100%;
  margin: 18px 0;
  font-size: 13.5px;
  border-collapse: separate;
  border-spacing: 0;
  border: 1px solid var(--smd-line);
  border-radius: 10px;
  overflow: hidden;
}
body [class*="_editorMd"] thead th {
  background: #f6f9fd;
  font-weight: 650;
  color: #2b3444;
  text-align: left;
  padding: 10px 14px;
  border-bottom: 1px solid var(--smd-line);
}
body [class*="_editorMd"] tbody td {
  padding: 9px 14px;
  border-bottom: 1px solid #eef1f6;
  vertical-align: top;
}
body [class*="_editorMd"] tbody tr:last-child td { border-bottom: 0; }
body [class*="_editorMd"] tbody tr:nth-child(even) td { background: #fafbfe; }
body [class*="_editorMd"] hr {
  border: 0;
  height: 1px;
  margin: 30px 0;
  background: linear-gradient(90deg, var(--smd-line), transparent);
}
body [class*="_editorMd"] img {
  max-width: 100%;
  border-radius: 10px;
  border: 1px solid var(--smd-line);
  margin: 10px 0;
}
body [class*="_editorMd"] video { max-width: 100%; border-radius: 10px; }
body [class*="_editorMd"] ::selection { background: #d6e4ff; }
`

    function themeById(id) {
      for (let i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i]
      return null
    }

    function readTheme() {
      try {
        const stored = window.localStorage.getItem(THEME_KEY)
        if (stored && (stored === SYSTEM_THEME || themeById(stored))) return stored
      } catch (error) {
        // localStorage unavailable (private mode / sandbox): stay session-only.
      }
      return SYSTEM_THEME
    }

    function writeTheme(id) {
      try {
        window.localStorage.setItem(THEME_KEY, id)
      } catch (error) {
        // ignore
      }
    }

    // One style element carries the viewer UI, the baseline typography and the
    // selected theme. Replacing textContent is atomic, so a broken theme string
    // can never leave the preview half-styled.
    function applyThemeCss(themeId) {
      let el = document.querySelector('style[' + STYLE_ATTR + ']')
      if (!el) {
        el = document.createElement('style')
        el.setAttribute(STYLE_ATTR, '')
        document.head.appendChild(el)
      }
      const theme = themeById(themeId)
      el.textContent = CSS + NATIVE_CSS + (theme ? theme.css : '')
      return el
    }

    /* ------------------------------------------------------------------ */
    /* Text offsets, anchors, lines                                        */
    /* ------------------------------------------------------------------ */

    function textNodesOf(root) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null)
      const nodes = []
      let node = walker.nextNode()
      while (node) {
        nodes.push(node)
        node = walker.nextNode()
      }
      return nodes
    }

    function plainText(root) {
      return textNodesOf(root).map((n) => n.nodeValue).join('')
    }

    function offsetOfPoint(root, container, offset) {
      const nodes = textNodesOf(root)
      let acc = 0
      for (const n of nodes) {
        if (n === container) return acc + Math.min(offset, n.nodeValue.length)
        acc += n.nodeValue.length
      }
      if (container && container.nodeType === 1) {
        let acc2 = 0
        for (const n of nodes) {
          if (container.contains(n)) return acc2
          acc2 += n.nodeValue.length
        }
        return acc2
      }
      return acc
    }

    function rangeFromOffsets(root, start, end) {
      const nodes = textNodesOf(root)
      let acc = 0
      let startNode = null
      let startOff = 0
      let endNode = null
      let endOff = 0
      for (const n of nodes) {
        const len = n.nodeValue.length
        if (startNode === null && start <= acc + len) {
          startNode = n
          startOff = Math.max(0, start - acc)
        }
        if (end <= acc + len) {
          endNode = n
          endOff = Math.max(0, end - acc)
          break
        }
        acc += len
      }
      if (!startNode || !endNode) return null
      const range = document.createRange()
      try {
        range.setStart(startNode, Math.min(startOff, startNode.nodeValue.length))
        range.setEnd(endNode, Math.min(endOff, endNode.nodeValue.length))
      } catch (_error) {
        return null
      }
      return range
    }

    function setHighlight(name, ranges) {
      const registry = typeof window !== 'undefined' && window.CSS ? window.CSS.highlights : null
      const HighlightCtor = typeof window !== 'undefined' ? window.Highlight : undefined
      if (!registry || typeof HighlightCtor !== 'function') return
      try {
        if (!ranges || ranges.length === 0) registry.delete(name)
        else registry.set(name, new HighlightCtor(...ranges))
      } catch (error) {
        console.warn('[mdc] highlight failed: ' + String(error && error.message))
      }
    }

    function lineOfQuote(text, quote) {
      const at = text.indexOf(quote)
      if (at < 0) return 0
      return text.slice(0, at).split('\n').length
    }

    function sectionAtOffset(root, offset) {
      const nodes = textNodesOf(root)
      let acc = 0
      for (const n of nodes) {
        const len = n.nodeValue.length
        if (offset <= acc + len) {
          let el = n.parentElement
          while (el && el !== root) {
            if (/^H[1-6]$/.test(el.tagName)) return el.textContent.trim()
            el = el.parentElement
          }
          return ''
        }
        acc += len
      }
      return ''
    }

    function locateOne(text, comment) {
      if (!comment.quote) return null
      const hits = []
      let from = 0
      while (hits.length < 200) {
        const at = text.indexOf(comment.quote, from)
        if (at === -1) break
        hits.push(at)
        from = at + 1
      }
      if (hits.length === 0) return null
      if (hits.length === 1) return { start: hits[0], end: hits[0] + comment.quote.length }
      let best = hits[0]
      let bestScore = -1
      for (const at of hits) {
        let score = 0
        const before = text.slice(Math.max(0, at - 40), at)
        const after = text.slice(at + comment.quote.length, at + comment.quote.length + 40)
        if (comment.prefix && before.endsWith(comment.prefix)) score += 3
        else if (comment.prefix && before.includes(comment.prefix.slice(-12))) score += 1
        if (comment.suffix && after.startsWith(comment.suffix)) score += 3
        else if (comment.suffix && after.includes(comment.suffix.slice(0, 12))) score += 1
        if (comment.line && lineOfQuote(text, comment.quote) === comment.line) score += 2
        if (score > bestScore) {
          bestScore = score
          best = at
        }
      }
      return { start: best, end: best + comment.quote.length }
    }

    /* ------------------------------------------------------------------ */
    /* Persistence                                                         */
    /* ------------------------------------------------------------------ */

    function sessionKeyOf(scope) {
      try {
        if (!scope) return 'session'
        if (typeof scope.id === 'string') return scope.id
        if (typeof scope.sessionId === 'string') return scope.sessionId
        if (scope.session && typeof scope.session.id === 'string') return scope.session.id
      } catch (_error) {
        /* fall through */
      }
      return 'session'
    }

    function storeKeyOf(path, scope) {
      return 'dsh-md-comments:' + path + ':' + sessionKeyOf(scope)
    }

    function loadState(key) {
      try {
        const raw = localStorage.getItem(key)
        if (!raw) return { comments: [], note: '' }
        const parsed = JSON.parse(raw)
        return {
          comments: Array.isArray(parsed.comments) ? parsed.comments : [],
          note: typeof parsed.note === 'string' ? parsed.note : '',
        }
      } catch (_error) {
        return { comments: [], note: '' }
      }
    }

    function saveState(key, state) {
      try {
        localStorage.setItem(key, JSON.stringify({ comments: state.comments, note: state.note }))
      } catch (_error) {
        /* quota or private mode: keep the in-memory copy */
      }
    }

    /* ------------------------------------------------------------------ */
    /* Message composition and delivery                                    */
    /* ------------------------------------------------------------------ */

    function composeMessage(filePath, openComments, note) {
      const lines = []
      lines.push('我在侧栏 Markdown 预览里给 `' + filePath + '` 留了 ' + openComments.length + ' 条批注，请逐条处理。')
      lines.push('')
      openComments.forEach((comment, index) => {
        const where = []
        if (comment.line) where.push('第 ' + comment.line + ' 行')
        if (comment.section) where.push(comment.section)
        lines.push('### 批注 ' + (index + 1) + (where.length ? ' · ' + where.join(' · ') : ''))
        lines.push('> ' + comment.quote.split('\n').join('\n> '))
        lines.push('')
        lines.push(comment.body)
        lines.push('')
      })
      if (note && note.trim() !== '') {
        lines.push('整体意见：' + note.trim())
        lines.push('')
      }
      return lines.join('\n')
    }

    function deliver(ctx, scope, message) {
      try {
        const sessionId = sessionKeyOf(scope)
        const sessions = ctx.get ? ctx.get('sessions') : null
        const actx = sessions && typeof sessions.scope === 'function' ? sessions.scope(sessionId) : null
        const conversation = ctx.get ? ctx.get('conversation') : null
        if (!conversation || !conversation.input) return 'no-input'
        const input = conversation.input.for(actx || scope)
        if (!input || typeof input.setDraft !== 'function') return 'no-input'
        input.setDraft(message)
        if (typeof input.submit === 'function') {
          input.submit()
          return 'sent'
        }
        return 'draft'
      } catch (error) {
        console.warn('[dsh-sidebar-md-comments] deliver failed: ' + String(error && error.message))
        return 'error'
      }
    }

    /* ------------------------------------------------------------------ */
    /* Error boundary around the host Markdown renderer                    */
    /* ------------------------------------------------------------------ */

    class MarkdownBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { failed: false }
      }
      static getDerivedStateFromError() {
        return { failed: true }
      }
      componentDidCatch(error) {
        console.warn('[dsh-sidebar-md-comments] MarkdownText failed, falling back to text', error)
      }
      render() {
        if (this.state.failed) return h('pre', { className: 'mdc-plain' }, this.props.fallback)
        return this.props.children
      }
    }

    /* ------------------------------------------------------------------ */
    /* The viewer                                                          */
    /* ------------------------------------------------------------------ */

    function MdCommentsView(props) {
      const { ctx, scope, path, title, content, largeFile } = props
      const key = useMemo(() => storeKeyOf(path, scope), [path, scope])
      const [state, setState] = useState(() => loadState(key))
      const [selection, setSelection] = useState(null)
      const [editor, setEditor] = useState(null)
      const [active, setActive] = useState(null)
      const [pins, setPins] = useState([])
      const [note, setNote] = useState('')
      const [toast, setToast] = useState(null)
      const [drawer, setDrawer] = useState(false)
      const [panelOpen, setPanelOpen] = useState(true)
      const [theme, setTheme] = useState(() => readTheme())

      const rootRef = useRef(null)
      const docRef = useRef(null)
      const innerRef = useRef(null)
      const toastTimerRef = useRef(null)

      const source = typeof content === 'string' ? content : ''

      useEffect(() => {
        applyThemeCss(theme)
        writeTheme(theme)
      }, [theme])

      useEffect(() => {
        const loaded = loadState(key)
        setState(loaded)
        setNote(loaded.note)
        setActive(null)
        setSelection(null)
        setEditor(null)
      }, [key])

      useEffect(() => {
        saveState(key, { comments: state.comments, note })
      }, [key, state.comments, note])

      const showToast = useCallback((text) => {
        if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current)
        setToast(text)
        toastTimerRef.current = setTimeout(() => {
          toastTimerRef.current = null
          setToast(null)
        }, 2400)
      }, [])

      useEffect(() => () => {
        if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current)
      }, [])

      /* Selection tracking ------------------------------------------------- */

      useEffect(() => {
        const doc = docRef.current
        if (!doc) return undefined
        let frame = 0
        const measure = () => {
          frame = 0
          if (editor !== null) return
          const sel = window.getSelection()
          if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
            setSelection(null)
            return
          }
          const range = sel.getRangeAt(0)
          if (!doc.contains(range.commonAncestorContainer)) {
            setSelection(null)
            return
          }
          const quote = range.toString()
          if (!quote || quote.trim() === '') {
            setSelection(null)
            return
          }
          const text = plainText(doc)
          const start = offsetOfPoint(doc, range.startContainer, range.startOffset)
          const end = offsetOfPoint(doc, range.endContainer, range.endOffset)
          const rect = range.getBoundingClientRect()
          setSelection({
            start,
            end,
            quote,
            prefix: text.slice(Math.max(0, start - 40), start),
            suffix: text.slice(end, end + 40),
            line: lineOfQuote(text, quote),
            section: sectionAtOffset(doc, start),
            rect,
          })
        }
        const schedule = () => {
          if (frame !== 0) return
          frame = window.requestAnimationFrame(measure)
        }
        document.addEventListener('selectionchange', schedule)
        return () => {
          if (frame !== 0) window.cancelAnimationFrame(frame)
          document.removeEventListener('selectionchange', schedule)
        }
      }, [editor, source])

      /* Highlights + gutter pins ------------------------------------------ */

      useEffect(() => {
        const doc = docRef.current
        const inner = innerRef.current
        if (!doc) return
        const text = plainText(doc)
        const spots = new Map()
        const ranges = []
        const rows = []
        const innerBox = inner ? inner.getBoundingClientRect() : null
        const gutterX = inner ? inner.clientWidth - 26 : 0
        for (const comment of state.comments) {
          const spot = locateOne(text, comment)
          spots.set(comment.id, spot)
          if (!spot) continue
          const range = rangeFromOffsets(doc, spot.start, spot.end)
          if (!range) continue
          ranges.push(range)
          if (!innerBox) continue
          const rect = range.getBoundingClientRect()
          if (!rect || rect.height === 0) continue
          let top = rect.top - innerBox.top + rect.height / 2
          for (const row of rows) {
            if (Math.abs(row.top - top) < 20) top = row.top + 20
          }
          rows.push({ id: comment.id, top, left: gutterX })
        }
        setHighlight(HL, ranges)
        const activeSpot = active !== null ? spots.get(active) : null
        const activeRange = activeSpot ? rangeFromOffsets(doc, activeSpot.start, activeSpot.end) : null
        setHighlight(HL_ACTIVE, activeRange ? [activeRange] : [])
        rows.sort((a, b) => a.top - b.top)
        setPins(rows.map((row, index) => ({ ...row, index: index + 1 })))
      }, [state.comments, active, source, panelOpen, drawer])

      /* Draft highlight --------------------------------------------------- */

      useEffect(() => {
        const doc = docRef.current
        if (!doc) return
        const spot = editor !== null ? editor : selection
        if (!spot) {
          setHighlight(HL_DRAFT, [])
          return
        }
        const range = rangeFromOffsets(doc, spot.start, spot.end)
        setHighlight(HL_DRAFT, range ? [range] : [])
      }, [selection, editor, source])

      /* Narrow panel becomes a drawer -------------------------------------- */

      useEffect(() => {
        const root = rootRef.current
        if (!root) return undefined
        const measure = () => setDrawer(root.clientWidth > 0 && root.clientWidth < 620)
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(root)
        return () => observer.disconnect()
      }, [])

      /* Comment authoring -------------------------------------------------- */

      const beginComment = useCallback(() => {
        if (!selection) return
        setEditor({ ...selection, draft: '' })
        setSelection(null)
      }, [selection])

      const cancelEditor = useCallback(() => {
        setEditor(null)
        setHighlight(HL_DRAFT, [])
      }, [])

      const saveComment = useCallback(() => {
        if (!editor) return
        const body = (editor.draft || '').trim()
        if (body === '') return
        const comment = {
          id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          quote: editor.quote,
          prefix: editor.prefix,
          suffix: editor.suffix,
          line: editor.line,
          section: editor.section,
          body,
          status: 'open',
          createdAt: Date.now(),
        }
        setState((previous) => ({ ...previous, comments: previous.comments.concat([comment]) }))
        setEditor(null)
        try {
          window.getSelection()?.removeAllRanges()
        } catch (_error) {
          /* ignore */
        }
      }, [editor])

      const removeComment = useCallback((id) => {
        setState((previous) => ({ ...previous, comments: previous.comments.filter((c) => c.id !== id) }))
        setActive((previous) => (previous === id ? null : previous))
      }, [])

      const editComment = useCallback((id, body) => {
        setState((previous) => ({
          ...previous,
          comments: previous.comments.map((c) => (c.id === id ? { ...c, body } : c)),
        }))
      }, [])

      const clearSent = useCallback(() => {
        setState((previous) => ({ ...previous, comments: previous.comments.filter((c) => c.status !== 'sent') }))
      }, [])

      const activate = useCallback((id) => {
        setActive((previous) => (previous === id ? null : id))
        const doc = docRef.current
        if (!doc) return
        const comment = state.comments.find((c) => c.id === id)
        if (!comment) return
        const spot = locateOne(plainText(doc), comment)
        if (!spot) {
          showToast('原文已修改，定位不到这段引文')
          return
        }
        const range = rangeFromOffsets(doc, spot.start, spot.end)
        if (!range) return
        const el = range.startContainer.parentElement
        if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }, [state.comments, showToast])

      const openComments = state.comments.filter((c) => c.status === 'open')

      const send = useCallback(() => {
        if (openComments.length === 0) return
        const message = composeMessage(path, openComments, note)
        const outcome = deliver(ctx, scope, message)
        if (outcome === 'sent' || outcome === 'draft') {
          setState((previous) => ({
            ...previous,
            comments: previous.comments.map((c) => (c.status === 'open' ? { ...c, status: 'sent' } : c)),
          }))
        }
        if (outcome === 'sent') showToast('已发送 ' + openComments.length + ' 条批注给 AI')
        else if (outcome === 'draft') showToast('已写入输入框，按回车发送')
        else showToast('发送失败：' + outcome)
      }, [openComments, path, note, ctx, scope, showToast])

      /* Layout ------------------------------------------------------------- */

      if (largeFile || source === '') {
        return h('div', { className: 'mdc-root', ref: rootRef },
          h('div', { className: 'mdc-large' },
            h('strong', null, title || path),
            h('p', null, largeFile ? '文件超过可编辑阈值，批注视图暂不打开它。' : '没有可显示的内容。')))
      }

      const showPanel = panelOpen
      const rootBox = rootRef.current ? rootRef.current.getBoundingClientRect() : null
      const bubble = selection && !editor && rootBox
        ? h('button', {
          className: 'mdc-bubble',
          style: {
            top: Math.max(8, selection.rect.top - rootBox.top - 6) + 'px',
            left: Math.max(8, selection.rect.left - rootBox.left + selection.rect.width / 2 - 40) + 'px',
          },
          onMouseDown: (event) => event.preventDefault(),
          onClick: beginComment,
        }, '+ 批注')
        : null

      const typoOptions = [{
        id: SYSTEM_THEME, name: '系统自带', desc: '内置排版 · 不套用主题',
        swatch: ['#ffffff', '#e6eaf0', '#3b6ef6'],
      }].concat(THEMES.filter((option) => option.group === 'typo'))
      const paletteOptions = THEMES.filter((option) => option.group === 'palette')

      const docBody = MarkdownText !== null
        ? h(MarkdownBoundary, { fallback: source },
          h(MarkdownText, { text: source, labels: MARKDOWN_LABELS, streaming: false }))
        : h('pre', { className: 'mdc-plain' }, source)

      return h('div', { className: 'mdc-root', ref: rootRef },
        h('div', { className: 'mdc-scroll' },
          h('div', { className: 'mdc-inner', ref: innerRef },
            h('div', { className: 'mdc-doc', ref: docRef, 'data-mdc-theme': theme }, docBody),
            h('div', { className: 'mdc-pins' },
              pins.map((pin) => h('button', {
                key: pin.id,
                className: 'mdc-pin' + (pin.id === active ? ' is-active' : ''),
                style: { top: pin.top + 'px', left: pin.left + 'px' },
                title: '批注 ' + pin.index,
                onClick: () => activate(pin.id),
              }, String(pin.index))))),
        ),
        showPanel ? h('aside', { className: 'mdc-panel' + (drawer ? ' is-drawer' : '') },
          h('div', { className: 'mdc-panel-head' },
            h('span', { className: 'mdc-panel-title' }, '批注'),
            h('span', { className: 'mdc-count' }, state.comments.length + ' 条' + (openComments.length ? ' · ' + openComments.length + ' 待发' : '')),
            h('button', { className: 'mdc-icon-btn', onClick: () => { setPanelOpen(false); }, title: '收起' }, '✕')),
          h('div', { className: 'mdc-themes' },
            h('div', { className: 'mdc-theme-group' },
              h('div', { className: 'mdc-theme-group-title' }, '排版主题'),
              h('div', { className: 'mdc-theme-grid' },
                typoOptions.map((option) => h('button', {
                  key: option.id,
                  className: 'mdc-theme-card' + (theme === option.id ? ' is-active' : ''),
                  title: option.id,
                  onClick: () => setTheme(option.id),
                },
                  h('span', { className: 'mdc-theme-card-name' }, option.name),
                  h('span', { className: 'mdc-theme-card-desc' }, option.desc || ''),
                  option.swatch && option.swatch.length
                    ? h('span', { className: 'mdc-swattches' },
                      option.swatch.map((color, index) => h('i', {
                        key: index,
                        className: 'mdc-swatch',
                        style: { background: color },
                      })))
                    : null)))),
            paletteOptions.length
              ? h('div', { className: 'mdc-theme-group' },
                h('div', { className: 'mdc-theme-group-title' }, '配色主题 · 只换颜色'),
                h('div', { className: 'mdc-theme-row' },
                  paletteOptions.map((option) => h('button', {
                    key: option.id,
                    className: 'mdc-theme-chip' + (theme === option.id ? ' is-active' : ''),
                    title: option.id,
                    onClick: () => setTheme(option.id),
                  }, option.name))))
              : null),
          h('div', { className: 'mdc-list' },
            state.comments.length === 0
              ? h('div', { className: 'mdc-empty' }, '在左侧正文里选中一段文字，点「+ 批注」写意见。')
              : state.comments.map((comment, index) => h('div', {
                key: comment.id,
                className: 'mdc-item' + (comment.id === active ? ' is-active' : ''),
                onClick: () => activate(comment.id),
              },
                h('span', { className: 'mdc-num' }, String(index + 1)),
                h('p', { className: 'mdc-quote' }, comment.quote.length > 120 ? comment.quote.slice(0, 120) + '…' : comment.quote),
                h('p', { className: 'mdc-body' }, comment.body),
                h('div', { className: 'mdc-meta' },
                  h('span', null, comment.line ? '第 ' + comment.line + ' 行' : ''),
                  h('span', null, comment.section || ''),
                  h('span', null, comment.status === 'sent' ? '已发送' : '待发送')),
                h('div', { className: 'mdc-item-actions' },
                  h('button', { className: 'mdc-mini-btn', onClick: (event) => {
                    event.stopPropagation()
                    const next = window.prompt('修改批注', comment.body)
                    if (next !== null && next.trim() !== '') editComment(comment.id, next.trim())
                  } }, '改'),
                  h('button', { className: 'mdc-mini-btn is-danger', onClick: (event) => {
                    event.stopPropagation()
                    removeComment(comment.id)
                  } }, '删'))))
          ),
          h('div', { className: 'mdc-composer' },
            h('textarea', {
              className: 'mdc-note',
              placeholder: '整体意见（可选）',
              value: note,
              onChange: (event) => setNote(event.target.value),
            }),
            h('div', { className: 'mdc-send-row' },
              h('button', { className: 'mdc-send', disabled: openComments.length === 0, onClick: send },
                openComments.length === 0 ? '没有待发送的批注' : '发送 ' + openComments.length + ' 条批注给 AI'),
              state.comments.some((c) => c.status === 'sent')
                ? h('button', { className: 'mdc-icon-btn', onClick: clearSent }, '清除已发送')
                : null)),
          ) : h('button', {
          className: 'mdc-icon-btn mdc-panel-toggle',
          style: { position: 'absolute', right: 10, top: 10, zIndex: 20, background: '#fff', border: '1px solid #e6eaf0' },
          onClick: () => setPanelOpen(true),
        }, '批注 ' + state.comments.length),
        bubble,
        editor ? h('div', { className: 'mdc-editor' },
          h('div', { className: 'mdc-editor-head' },
            h('span', { className: 'mdc-editor-title' }, '新批注'),
            h('span', { className: 'mdc-count' }, editor.line ? '第 ' + editor.line + ' 行' : '')),
          h('p', { className: 'mdc-editor-quote' }, editor.quote),
          h('textarea', {
            autoFocus: true,
            value: editor.draft,
            placeholder: '写下你的意见，Ctrl/⌘ + Enter 保存',
            onChange: (event) => setEditor({ ...editor, draft: event.target.value }),
            onKeyDown: (event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') saveComment()
              if (event.key === 'Escape') cancelEditor()
            },
          }),
          h('div', { className: 'mdc-editor-actions' },
            h('button', { className: 'mdc-ghost', onClick: cancelEditor }, '取消'),
            h('button', { className: 'mdc-primary', disabled: (editor.draft || '').trim() === '', onClick: saveComment }, '保存批注'))) : null,
        toast ? h('div', { className: 'mdc-toast' }, toast) : null,
      )
    }

    /* ------------------------------------------------------------------ */
    /* Plugin body                                                         */
    /* ------------------------------------------------------------------ */

    const plugin = {
      name: 'dsh-sidebar-md-comments',
      inject: ['betterSidebar'],
      apply(ctx) {
        ctx.effect(() => ctx.betterSidebar.registerFileViewer({
          id: VIEWER_ID,
          title: '批注预览',
          exts: ['md', 'markdown'],
          priority: 5,
          fetchStrategy: 'fsRead',
          component: MdCommentsView,
        }), 'sidebar-md-comments: file viewer')
      },
    }

    return { name: plugin.name, inject: plugin.inject, apply: plugin.apply }
  },
})
