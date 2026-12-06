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
    const THEMES = [{"id":"typo-github","name":"GitHub","desc":"无衬线文档风 · 细线表格 · 浅色/深色自动","swatch":["#f6f8fa","#0d1117","#0969da"],"css":".mdc-scroll:has(> .mdc-inner > .mdc-doc[data-mdc-theme=\"typo-github\"]) > .mdc-inner {\nmax-width: 820px;\npadding: 26px 28px 80px;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"],\n.mdc-doc[data-mdc-theme=\"typo-github\"] :is([class*=\"markdown\"], [class*=\"_markdown_\"]) {\n--tg-ink: #1f2328;\n--tg-soft: #59636e;\n--tg-line: #d1d9e0;\n--tg-line-soft: #e7ebef;\n--tg-link: #0969da;\n--tg-surface: #f6f8fa;\n--tg-code-ink: #1f2328;\n--tg-code-surface: #f6f8fa;\n--tg-code-line: #e7ebef;\n--tg-th-bg: #f6f8fa;\n--tg-row-even: #f6f8fa;\n--tg-sel: #b6d7ff;\n--tg-mono: ui-monospace, \"Cascadia Code\", \"Consolas\", \"Microsoft YaHei\", monospace;\ncolor: var(--tg-ink);\nfont-family: -apple-system, BlinkMacSystemFont, \"Segoe UI\", \"Microsoft YaHei\", \"PingFang SC\", sans-serif;\nfont-size: 15.5px;\nline-height: 1.62;\nletter-spacing: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] h1,\n.mdc-doc[data-mdc-theme=\"typo-github\"] h2,\n.mdc-doc[data-mdc-theme=\"typo-github\"] h3,\n.mdc-doc[data-mdc-theme=\"typo-github\"] h4,\n.mdc-doc[data-mdc-theme=\"typo-github\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-github\"] h6 {\nfont-family: inherit;\ncolor: var(--tg-ink);\nletter-spacing: -0.01em;\npadding-left: 0;\nborder-left: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] h1 {\nfont-size: 30px;\nfont-weight: 600;\nline-height: 1.25;\nmargin: 4px 0 16px;\npadding-bottom: 9px;\nborder-bottom: 1px solid var(--tg-line);\nletter-spacing: -0.025em;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] h2 {\nfont-size: 22px;\nfont-weight: 600;\nline-height: 1.35;\nmargin: 30px 0 14px;\npadding-bottom: 7px;\nborder-bottom: 1px solid var(--tg-line-soft);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] h3 {\nfont-size: 18.5px;\nfont-weight: 600;\nmargin: 24px 0 10px;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] h4 {\nfont-size: 15.5px;\nfont-weight: 600;\nmargin: 20px 0 8px;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-github\"] h6 {\nfont-size: 14px;\nfont-weight: 600;\ncolor: var(--tg-soft);\nmargin: 18px 0 6px;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] p {\nmargin: 11px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] strong {\nfont-weight: 600;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] em {\nfont-style: italic;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] a {\ncolor: var(--tg-link);\ntext-decoration: none;\nborder-bottom: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] a:hover {\ntext-decoration: underline;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] ul,\n.mdc-doc[data-mdc-theme=\"typo-github\"] ol {\nmargin: 11px 0;\npadding-left: 2em;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] li {\nmargin: 4px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] li::marker {\ncolor: var(--tg-soft);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] li > p {\nmargin: 4px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] code {\nfont-family: var(--tg-mono);\nfont-size: 12.8px;\npadding: 2px 6px;\nborder-radius: 6px;\nbackground: var(--tg-code-surface);\nborder: 1px solid var(--tg-code-line);\ncolor: var(--tg-code-ink);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] pre {\nfont-family: var(--tg-mono);\nfont-size: 12.7px;\nline-height: 1.62;\npadding: 14px 16px;\nmargin: 15px 0;\nborder-radius: 8px;\nbackground: var(--tg-code-surface);\ncolor: var(--tg-code-ink);\nborder: 1px solid var(--tg-code-line);\noverflow-x: auto;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] pre code {\nbackground: transparent;\nborder: 0;\npadding: 0;\ncolor: inherit;\nfont-size: inherit;\nborder-radius: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] blockquote {\nmargin: 15px 0;\npadding: 2px 15px;\nborder-left: 3px solid var(--tg-line);\nborder-radius: 0;\nbackground: transparent;\ncolor: var(--tg-soft);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] blockquote p {\nmargin: 5px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] table {\ndisplay: table;\nwidth: 100%;\nmargin: 16px 0;\nfont-size: 13.8px;\nborder-collapse: collapse;\nborder: 1px solid var(--tg-line);\nborder-radius: 0;\nborder-spacing: 0;\noverflow: visible;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] thead th {\nbackground: var(--tg-th-bg);\nfont-weight: 600;\ncolor: var(--tg-ink);\ntext-align: left;\npadding: 7px 13px;\nborder: 1px solid var(--tg-line);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] tbody td {\npadding: 7px 13px;\nborder: 1px solid var(--tg-line);\nvertical-align: top;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] tbody tr:last-child td {\nborder-bottom: 1px solid var(--tg-line);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] tbody tr:nth-child(even) td {\nbackground: var(--tg-row-even);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] hr {\nheight: 1px;\nmargin: 24px 0;\nborder: 0;\nbackground: var(--tg-line);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] img {\nmax-width: 100%;\nborder-radius: 6px;\nborder: 1px solid var(--tg-line-soft);\nmargin: 12px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] del {\ncolor: var(--tg-soft);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] ::selection {\nbackground: var(--tg-sel);\n}\nbody[data-ds-dark-theme] .mdc-doc[data-mdc-theme=\"typo-github\"],\nbody[data-ds-dark-theme] .mdc-doc[data-mdc-theme=\"typo-github\"] :is([class*=\"markdown\"], [class*=\"_markdown_\"]) {\n--tg-ink: #e6edf3;\n--tg-soft: #9198a1;\n--tg-line: #3d444d;\n--tg-line-soft: #2a313a;\n--tg-link: #4493f8;\n--tg-surface: #161b22;\n--tg-code-ink: #e6edf3;\n--tg-code-surface: #161b22;\n--tg-code-line: #2a313a;\n--tg-th-bg: #161b22;\n--tg-row-even: #161b22;\n--tg-sel: #264f78;\n}\nbody[data-ds-dark-theme] .mdc-scroll:has(> .mdc-inner > .mdc-doc[data-mdc-theme=\"typo-github\"]) > .mdc-inner {\nbackground: #0d1117;\n}"},{"id":"typo-vue","name":"Vue 文档","desc":"绿色强调 · 宽松行距 · 浅色/深色自动","swatch":["#f6fbf8","#1b1f24","#42b983"],"css":".mdc-scroll:has(> .mdc-inner > .mdc-doc[data-mdc-theme=\"typo-vue\"]) > .mdc-inner {\nmax-width: 760px;\npadding: 28px 30px 80px;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"],\n.mdc-doc[data-mdc-theme=\"typo-vue\"] :is([class*=\"markdown\"], [class*=\"_markdown_\"]) {\n--tv-green: #42b983;\n--tv-green-deep: #2c8558;\n--tv-ink: #2c3e50;\n--tv-soft: #5c6b7a;\n--tv-line: #eaecef;\n--tv-link: #3eaf7c;\n--tv-code: #282c34;\n--tv-code-ink: #d5dae4;\n--tv-inline-bg: #f3f5f7;\n--tv-inline-ink: #476582;\n--tv-quote-bg: #f6fbf8;\n--tv-quote-ink: #4a5a68;\n--tv-th-bg: #f6fbf8;\n--tv-row-even: #fafbfc;\n--tv-sel: #d3f0e2;\n--tv-mono: \"Inter\", \"Segoe UI\", ui-monospace, \"Cascadia Code\", \"Consolas\", monospace;\ncolor: var(--tv-ink);\nfont-family: \"Inter\", -apple-system, \"Segoe UI\", \"PingFang SC\", \"Microsoft YaHei\", sans-serif;\nfont-size: 16px;\nline-height: 1.75;\nletter-spacing: 0.002em;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h1,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h2,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h3,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h4,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h6 {\nfont-family: inherit;\ncolor: var(--tv-ink);\nletter-spacing: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h1 {\nfont-size: 31px;\nfont-weight: 700;\nline-height: 1.22;\nmargin: 2px 0 20px;\npadding: 0 0 0 0;\nborder: 0;\nletter-spacing: -0.02em;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h2 {\nfont-size: 21px;\nfont-weight: 700;\nline-height: 1.4;\nmargin: 32px 0 14px;\npadding: 2px 0 2px 12px;\nborder-left: 4px solid var(--tv-green);\nborder-bottom: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h3 {\nfont-size: 17.5px;\nfont-weight: 650;\nmargin: 26px 0 10px;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h4 {\nfont-size: 16px;\nfont-weight: 650;\nmargin: 20px 0 8px;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h6 {\nfont-size: 15px;\nfont-weight: 600;\ncolor: var(--tv-soft);\nmargin: 18px 0 6px;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] p {\nmargin: 13px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] strong {\nfont-weight: 650;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] a {\ncolor: var(--tv-link);\ntext-decoration: none;\nborder-bottom: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] a:hover {\ncolor: var(--tv-green-deep);\ntext-decoration: underline;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] ul,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] ol {\nmargin: 13px 0;\npadding-left: 1.6em;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] li {\nmargin: 6px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] li::marker {\ncolor: var(--tv-green);\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] code {\nfont-family: var(--tv-mono);\nfont-size: 13px;\npadding: 2px 6px;\nborder-radius: 4px;\nbackground: var(--tv-inline-bg);\nborder: 0;\ncolor: var(--tv-inline-ink);\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] pre {\nfont-family: var(--tv-mono);\nfont-size: 12.8px;\nline-height: 1.7;\npadding: 16px 18px;\nmargin: 18px 0;\nborder-radius: 6px;\nbackground: var(--tv-code);\ncolor: var(--tv-code-ink);\nborder: 0;\noverflow-x: auto;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] pre code {\nbackground: transparent;\nborder: 0;\npadding: 0;\ncolor: inherit;\nfont-size: inherit;\nborder-radius: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] blockquote {\nmargin: 18px 0;\npadding: 12px 18px;\nborder-left: 4px solid var(--tv-green);\nborder-radius: 0;\nbackground: var(--tv-quote-bg);\ncolor: var(--tv-quote-ink);\nfont-size: 15px;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] blockquote p {\nmargin: 4px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] table {\ndisplay: table;\nwidth: 100%;\nmargin: 18px 0;\nfont-size: 14px;\nborder-collapse: collapse;\nborder: 1px solid var(--tv-line);\nborder-radius: 0;\nborder-spacing: 0;\noverflow: visible;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] thead th {\nbackground: var(--tv-th-bg);\nfont-weight: 650;\ncolor: var(--tv-ink);\ntext-align: left;\npadding: 8px 13px;\nborder: 1px solid var(--tv-line);\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] tbody td {\npadding: 8px 13px;\nborder: 1px solid var(--tv-line);\nvertical-align: top;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] tbody tr:last-child td {\nborder-bottom: 1px solid var(--tv-line);\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] tbody tr:nth-child(even) td {\nbackground: var(--tv-row-even);\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] hr {\nheight: 0;\nmargin: 26px 0;\nborder: 0;\nborder-top: 1px solid var(--tv-line);\nbackground: none;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] img {\nmax-width: 100%;\nborder-radius: 8px;\nborder: 1px solid var(--tv-line);\nmargin: 12px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] ::selection {\nbackground: var(--tv-sel);\n}\nbody[data-ds-dark-theme] .mdc-doc[data-mdc-theme=\"typo-vue\"],\nbody[data-ds-dark-theme] .mdc-doc[data-mdc-theme=\"typo-vue\"] :is([class*=\"markdown\"], [class*=\"_markdown_\"]) {\n--tv-green: #4ec98b;\n--tv-green-deep: #3fb27a;\n--tv-ink: #d7dee7;\n--tv-soft: #8b98a7;\n--tv-line: #30363d;\n--tv-link: #4ec98b;\n--tv-code: #23272e;\n--tv-code-ink: #d5dae4;\n--tv-inline-bg: #262b33;\n--tv-inline-ink: #c8d2dd;\n--tv-quote-bg: #1d2522;\n--tv-quote-ink: #a9b8b2;\n--tv-th-bg: #1d232a;\n--tv-row-even: #171b20;\n--tv-sel: #2f4a3d;\n}\nbody[data-ds-dark-theme] .mdc-scroll:has(> .mdc-inner > .mdc-doc[data-mdc-theme=\"typo-vue\"]) > .mdc-inner {\nbackground: #1b1f24;\n}"},{"id":"typo-newsprint","name":"报纸","desc":"衬线正文 · 三线表 · 夜版自动","swatch":["#fbf8f1","#14110c","#8a3b1f"],"css":".mdc-scroll:has(> .mdc-inner > .mdc-doc[data-mdc-theme=\"typo-newsprint\"]) > .mdc-inner {\nmax-width: 660px;\npadding: 34px 30px 90px;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"],\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] :is([class*=\"markdown\"], [class*=\"_markdown_\"]) {\n--tn-ink: #1c1a17;\n--tn-soft: #6b6357;\n--tn-rule: #1c1a17;\n--tn-rule-soft: #d9d2c3;\n--tn-paper: #fbf8f1;\n--tn-link: #8a3b1f;\n--tn-link-hover-bg: #f0e5d8;\n--tn-inline-bg: #f2ede2;\n--tn-inline-line: #e4dccb;\n--tn-inline-ink: #4a3a28;\n--tn-code-ink: #33291d;\n--tn-code-line: #e4dccb;\n--tn-quote-ink: #4a4235;\n--tn-sel: #efe0c9;\n--tn-serif: Georgia, Cambria, \"Songti SC\", \"SimSun\", \"Noto Serif CJK SC\", serif;\n--tn-mono: \"Courier New\", \"SimSun\", ui-monospace, monospace;\ncolor: var(--tn-ink);\nfont-family: var(--tn-serif);\nfont-size: 17px;\nline-height: 1.88;\nletter-spacing: 0.004em;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h1,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h2,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h3,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h4,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h6 {\nfont-family: var(--tn-serif);\ncolor: var(--tn-ink);\nletter-spacing: 0;\npadding-left: 0;\nborder-left: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h1 {\nfont-size: 33px;\nfont-weight: 700;\nline-height: 1.24;\ntext-align: center;\nmargin: 0 0 26px;\npadding: 18px 0;\nborder-top: 3px double var(--tn-rule);\nborder-bottom: 3px double var(--tn-rule);\nletter-spacing: 0.01em;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h2 {\nfont-size: 20px;\nfont-weight: 700;\nline-height: 1.4;\ntext-align: center;\nmargin: 34px 0 16px;\npadding: 0 0 8px;\nborder-bottom: 1px solid var(--tn-rule-soft);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h3 {\nfont-size: 18px;\nfont-weight: 700;\nmargin: 26px 0 10px;\ntext-align: left;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h4 {\nfont-size: 17px;\nfont-weight: 700;\nmargin: 22px 0 8px;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h6 {\nfont-size: 15.5px;\nfont-weight: 700;\ncolor: var(--tn-soft);\nmargin: 20px 0 6px;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] p {\nmargin: 0 0 14px;\ntext-align: justify;\ntext-indent: 2em;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] li > p {\ntext-indent: 0;\ntext-align: left;\nmargin: 5px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] strong {\nfont-weight: 700;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] em {\nfont-style: italic;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] a {\ncolor: var(--tn-link);\ntext-decoration: none;\nborder-bottom: 1px solid var(--tn-link);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] a:hover {\nbackground: var(--tn-link-hover-bg);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] ul,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] ol {\nmargin: 14px 0;\npadding-left: 1.8em;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] li {\nmargin: 6px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] li::marker {\ncolor: var(--tn-soft);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] code {\nfont-family: var(--tn-mono);\nfont-size: 13.5px;\npadding: 1px 5px;\nborder-radius: 2px;\nbackground: var(--tn-inline-bg);\nborder: 1px solid var(--tn-inline-line);\ncolor: var(--tn-inline-ink);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] pre {\nfont-family: var(--tn-mono);\nfont-size: 13px;\nline-height: 1.7;\npadding: 15px 17px;\nmargin: 18px 0;\nborder-radius: 2px;\nbackground: var(--tn-paper);\ncolor: var(--tn-code-ink);\nborder: 1px solid var(--tn-code-line);\noverflow-x: auto;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] pre code {\nbackground: transparent;\nborder: 0;\npadding: 0;\ncolor: inherit;\nfont-size: inherit;\nborder-radius: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] blockquote {\nmargin: 20px 0;\npadding: 6px 0 6px 18px;\nborder-left: 3px solid var(--tn-rule-soft);\nborder-radius: 0;\nbackground: transparent;\ncolor: var(--tn-quote-ink);\nfont-style: italic;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] blockquote p {\nmargin: 5px 0;\ntext-indent: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] table {\ndisplay: table;\nwidth: 100%;\nmargin: 20px 0;\nfont-size: 14.5px;\nborder: 0;\nborder-collapse: collapse;\nborder-radius: 0;\nborder-spacing: 0;\noverflow: visible;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] thead th {\nbackground: transparent;\nfont-weight: 700;\ncolor: var(--tn-ink);\ntext-align: left;\npadding: 8px 10px;\nborder: 0;\nborder-top: 2px solid var(--tn-rule);\nborder-bottom: 1px solid var(--tn-rule);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] tbody td {\npadding: 7px 10px;\nborder: 0;\nborder-bottom: 1px solid var(--tn-rule-soft);\nvertical-align: top;\nbackground: transparent;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] tbody tr:last-child td {\nborder-bottom: 2px solid var(--tn-rule);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] tbody tr:nth-child(even) td {\nbackground: transparent;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] hr {\nwidth: 38%;\nheight: 1px;\nmargin: 32px auto;\nborder: 0;\nbackground: var(--tn-rule);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] img {\nmax-width: 100%;\nborder-radius: 0;\nborder: 1px solid var(--tn-rule-soft);\nmargin: 14px 0;\nfilter: grayscale(0.15);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] ::selection {\nbackground: var(--tn-sel);\n}\nbody[data-ds-dark-theme] .mdc-doc[data-mdc-theme=\"typo-newsprint\"],\nbody[data-ds-dark-theme] .mdc-doc[data-mdc-theme=\"typo-newsprint\"] :is([class*=\"markdown\"], [class*=\"_markdown_\"]) {\n--tn-ink: #e2dacb;\n--tn-soft: #a4977f;\n--tn-rule: #e2dacb;\n--tn-rule-soft: #3a3327;\n--tn-paper: #1a1611;\n--tn-link: #d98a5a;\n--tn-link-hover-bg: #2b2318;\n--tn-inline-bg: #241f18;\n--tn-inline-line: #3a3327;\n--tn-inline-ink: #c9bda8;\n--tn-code-ink: #cfc4ae;\n--tn-code-line: #3a3327;\n--tn-quote-ink: #b3a894;\n--tn-sel: #3a3221;\n}\nbody[data-ds-dark-theme] .mdc-scroll:has(> .mdc-inner > .mdc-doc[data-mdc-theme=\"typo-newsprint\"]) > .mdc-inner {\nbackground: #14110c;\n}"}]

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
.mdc-subswatches { display: flex; gap: 3px; margin-top: 1px; }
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

      // Every option carries both palettes: the dark half is switched on by the
      // host's body[data-ds-dark-theme] flag, not by a separate selector.
      const themeOptions = [{
        id: SYSTEM_THEME, name: '系统自带', desc: '内置排版 · 自动跟随深浅色',
        swatch: ['#ffffff', '#1e2128', '#3b6ef6'],
      }].concat(THEMES)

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
              h('div', { className: 'mdc-theme-group-title' }, '排版主题 · 自动跟随深浅色'),
              h('div', { className: 'mdc-theme-grid' },
                themeOptions.map((option) => h('button', {
                  key: option.id,
                  className: 'mdc-theme-card' + (theme === option.id ? ' is-active' : ''),
                  title: option.id,
                  onClick: () => setTheme(option.id),
                },
                  h('span', { className: 'mdc-theme-card-name' }, option.name),
                  h('span', { className: 'mdc-theme-card-desc' }, option.desc || ''),
                  option.swatch && option.swatch.length
                    ? h('span', { className: 'mdc-subswatches' },
                      option.swatch.map((color, index) => h('i', {
                        key: index,
                        className: 'mdc-swatch',
                        style: { background: color },
                      })))
                    : null))))),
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
