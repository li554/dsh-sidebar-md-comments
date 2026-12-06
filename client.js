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
    const THEMES = [{"id":"typo-github","name":"GitHub","group":"typo","desc":"无衬线文档风 · 细线表格 · 浅色代码块","swatch":["#1f2328","#f6f8fa","#0969da"],"css":".mdc-scroll:has(> .mdc-inner > .mdc-doc[data-mdc-theme=\"typo-github\"]) > .mdc-inner {\nmax-width: 820px;\npadding: 26px 28px 80px;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"],\n.mdc-doc[data-mdc-theme=\"typo-github\"] :is([class*=\"markdown\"], [class*=\"_markdown_\"]) {\n--tg-ink: #1f2328;\n--tg-soft: #59636e;\n--tg-line: #d1d9e0;\n--tg-line-soft: #e7ebef;\n--tg-link: #0969da;\n--tg-surface: #f6f8fa;\n--tg-mono: ui-monospace, \"Cascadia Code\", \"Consolas\", \"Microsoft YaHei\", monospace;\ncolor: var(--tg-ink);\nfont-family: -apple-system, BlinkMacSystemFont, \"Segoe UI\", \"Microsoft YaHei\", \"PingFang SC\", sans-serif;\nfont-size: 15.5px;\nline-height: 1.62;\nletter-spacing: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] h1,\n.mdc-doc[data-mdc-theme=\"typo-github\"] h2,\n.mdc-doc[data-mdc-theme=\"typo-github\"] h3,\n.mdc-doc[data-mdc-theme=\"typo-github\"] h4,\n.mdc-doc[data-mdc-theme=\"typo-github\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-github\"] h6 {\nfont-family: inherit;\ncolor: var(--tg-ink);\nletter-spacing: -0.01em;\npadding-left: 0;\nborder-left: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] h1 {\nfont-size: 30px;\nfont-weight: 600;\nline-height: 1.25;\nmargin: 4px 0 16px;\npadding-bottom: 9px;\nborder-bottom: 1px solid var(--tg-line);\nletter-spacing: -0.025em;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] h2 {\nfont-size: 22px;\nfont-weight: 600;\nline-height: 1.35;\nmargin: 30px 0 14px;\npadding-bottom: 7px;\nborder-bottom: 1px solid var(--tg-line-soft);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] h3 {\nfont-size: 18.5px;\nfont-weight: 600;\nmargin: 24px 0 10px;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] h4 {\nfont-size: 15.5px;\nfont-weight: 600;\nmargin: 20px 0 8px;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-github\"] h6 {\nfont-size: 14px;\nfont-weight: 600;\ncolor: var(--tg-soft);\nmargin: 18px 0 6px;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] p {\nmargin: 11px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] strong {\nfont-weight: 600;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] em {\nfont-style: italic;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] a {\ncolor: var(--tg-link);\ntext-decoration: none;\nborder-bottom: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] a:hover {\ntext-decoration: underline;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] ul,\n.mdc-doc[data-mdc-theme=\"typo-github\"] ol {\nmargin: 11px 0;\npadding-left: 2em;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] li {\nmargin: 4px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] li::marker {\ncolor: var(--tg-soft);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] li > p {\nmargin: 4px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] code {\nfont-family: var(--tg-mono);\nfont-size: 12.8px;\npadding: 2px 6px;\nborder-radius: 6px;\nbackground: var(--tg-surface);\nborder: 1px solid var(--tg-line-soft);\ncolor: #1f2328;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] pre {\nfont-family: var(--tg-mono);\nfont-size: 12.7px;\nline-height: 1.62;\npadding: 14px 16px;\nmargin: 15px 0;\nborder-radius: 8px;\nbackground: var(--tg-surface);\ncolor: #1f2328;\nborder: 1px solid var(--tg-line-soft);\noverflow-x: auto;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] pre code {\nbackground: transparent;\nborder: 0;\npadding: 0;\ncolor: inherit;\nfont-size: inherit;\nborder-radius: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] blockquote {\nmargin: 15px 0;\npadding: 2px 15px;\nborder-left: 3px solid var(--tg-line);\nborder-radius: 0;\nbackground: transparent;\ncolor: var(--tg-soft);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] blockquote p {\nmargin: 5px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] table {\ndisplay: table;\nwidth: 100%;\nmargin: 16px 0;\nfont-size: 13.8px;\nborder-collapse: collapse;\nborder: 1px solid var(--tg-line);\nborder-radius: 0;\nborder-spacing: 0;\noverflow: visible;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] thead th {\nbackground: var(--tg-surface);\nfont-weight: 600;\ncolor: var(--tg-ink);\ntext-align: left;\npadding: 7px 13px;\nborder: 1px solid var(--tg-line);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] tbody td {\npadding: 7px 13px;\nborder: 1px solid var(--tg-line);\nvertical-align: top;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] tbody tr:last-child td {\nborder-bottom: 1px solid var(--tg-line);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] tbody tr:nth-child(even) td {\nbackground: var(--tg-surface);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] hr {\nheight: 1px;\nmargin: 24px 0;\nborder: 0;\nbackground: var(--tg-line);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] img {\nmax-width: 100%;\nborder-radius: 6px;\nborder: 1px solid var(--tg-line-soft);\nmargin: 12px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] del {\ncolor: var(--tg-soft);\n}\n.mdc-doc[data-mdc-theme=\"typo-github\"] ::selection {\nbackground: #b6d7ff;\n}"},{"id":"typo-vue","name":"Vue 文档","group":"typo","desc":"绿色强调 · 宽松行距 · 深色代码块","swatch":["#42b983","#2c3e50","#282c34"],"css":".mdc-scroll:has(> .mdc-inner > .mdc-doc[data-mdc-theme=\"typo-vue\"]) > .mdc-inner {\nmax-width: 760px;\npadding: 28px 30px 80px;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"],\n.mdc-doc[data-mdc-theme=\"typo-vue\"] :is([class*=\"markdown\"], [class*=\"_markdown_\"]) {\n--tv-green: #42b983;\n--tv-green-deep: #2c8558;\n--tv-ink: #2c3e50;\n--tv-soft: #5c6b7a;\n--tv-line: #eaecef;\n--tv-link: #3eaf7c;\n--tv-code: #282c34;\n--tv-mono: \"Inter\", \"Segoe UI\", ui-monospace, \"Cascadia Code\", \"Consolas\", monospace;\ncolor: var(--tv-ink);\nfont-family: \"Inter\", -apple-system, \"Segoe UI\", \"PingFang SC\", \"Microsoft YaHei\", sans-serif;\nfont-size: 16px;\nline-height: 1.75;\nletter-spacing: 0.002em;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h1,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h2,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h3,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h4,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h6 {\nfont-family: inherit;\ncolor: var(--tv-ink);\nletter-spacing: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h1 {\nfont-size: 31px;\nfont-weight: 700;\nline-height: 1.22;\nmargin: 2px 0 20px;\npadding: 0 0 0 0;\nborder: 0;\nletter-spacing: -0.02em;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h2 {\nfont-size: 21px;\nfont-weight: 700;\nline-height: 1.4;\nmargin: 32px 0 14px;\npadding: 2px 0 2px 12px;\nborder-left: 4px solid var(--tv-green);\nborder-bottom: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h3 {\nfont-size: 17.5px;\nfont-weight: 650;\nmargin: 26px 0 10px;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h4 {\nfont-size: 16px;\nfont-weight: 650;\nmargin: 20px 0 8px;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] h6 {\nfont-size: 15px;\nfont-weight: 600;\ncolor: var(--tv-soft);\nmargin: 18px 0 6px;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] p {\nmargin: 13px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] strong {\nfont-weight: 650;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] a {\ncolor: var(--tv-link);\ntext-decoration: none;\nborder-bottom: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] a:hover {\ncolor: var(--tv-green-deep);\ntext-decoration: underline;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] ul,\n.mdc-doc[data-mdc-theme=\"typo-vue\"] ol {\nmargin: 13px 0;\npadding-left: 1.6em;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] li {\nmargin: 6px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] li::marker {\ncolor: var(--tv-green);\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] code {\nfont-family: var(--tv-mono);\nfont-size: 13px;\npadding: 2px 6px;\nborder-radius: 4px;\nbackground: #f3f5f7;\nborder: 0;\ncolor: #476582;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] pre {\nfont-family: var(--tv-mono);\nfont-size: 12.8px;\nline-height: 1.7;\npadding: 16px 18px;\nmargin: 18px 0;\nborder-radius: 6px;\nbackground: var(--tv-code);\ncolor: #d5dae4;\nborder: 0;\noverflow-x: auto;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] pre code {\nbackground: transparent;\nborder: 0;\npadding: 0;\ncolor: inherit;\nfont-size: inherit;\nborder-radius: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] blockquote {\nmargin: 18px 0;\npadding: 12px 18px;\nborder-left: 4px solid var(--tv-green);\nborder-radius: 0;\nbackground: #f6fbf8;\ncolor: #4a5a68;\nfont-size: 15px;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] blockquote p {\nmargin: 4px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] table {\ndisplay: table;\nwidth: 100%;\nmargin: 18px 0;\nfont-size: 14px;\nborder-collapse: collapse;\nborder: 1px solid var(--tv-line);\nborder-radius: 0;\nborder-spacing: 0;\noverflow: visible;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] thead th {\nbackground: #f6fbf8;\nfont-weight: 650;\ncolor: var(--tv-ink);\ntext-align: left;\npadding: 8px 13px;\nborder: 1px solid var(--tv-line);\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] tbody td {\npadding: 8px 13px;\nborder: 1px solid var(--tv-line);\nvertical-align: top;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] tbody tr:last-child td {\nborder-bottom: 1px solid var(--tv-line);\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] tbody tr:nth-child(even) td {\nbackground: #fafbfc;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] hr {\nheight: 0;\nmargin: 26px 0;\nborder: 0;\nborder-top: 1px solid var(--tv-line);\nbackground: none;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] img {\nmax-width: 100%;\nborder-radius: 8px;\nborder: 1px solid var(--tv-line);\nmargin: 12px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-vue\"] ::selection {\nbackground: #d3f0e2;\n}"},{"id":"typo-newsprint","name":"报纸","group":"typo","desc":"衬线正文 · 居中标题 · 三线表","swatch":["#1c1a17","#fbf8f1","#8a3b1f"],"css":".mdc-scroll:has(> .mdc-inner > .mdc-doc[data-mdc-theme=\"typo-newsprint\"]) > .mdc-inner {\nmax-width: 660px;\npadding: 34px 30px 90px;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"],\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] :is([class*=\"markdown\"], [class*=\"_markdown_\"]) {\n--tn-ink: #1c1a17;\n--tn-soft: #6b6357;\n--tn-rule: #1c1a17;\n--tn-rule-soft: #d9d2c3;\n--tn-paper: #fbf8f1;\n--tn-link: #8a3b1f;\n--tn-serif: Georgia, Cambria, \"Songti SC\", \"SimSun\", \"Noto Serif CJK SC\", serif;\n--tn-mono: \"Courier New\", \"SimSun\", ui-monospace, monospace;\ncolor: var(--tn-ink);\nfont-family: var(--tn-serif);\nfont-size: 17px;\nline-height: 1.88;\nletter-spacing: 0.004em;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h1,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h2,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h3,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h4,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h6 {\nfont-family: var(--tn-serif);\ncolor: var(--tn-ink);\nletter-spacing: 0;\npadding-left: 0;\nborder-left: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h1 {\nfont-size: 33px;\nfont-weight: 700;\nline-height: 1.24;\ntext-align: center;\nmargin: 0 0 26px;\npadding: 18px 0;\nborder-top: 3px double var(--tn-rule);\nborder-bottom: 3px double var(--tn-rule);\nletter-spacing: 0.01em;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h2 {\nfont-size: 20px;\nfont-weight: 700;\nline-height: 1.4;\ntext-align: center;\nmargin: 34px 0 16px;\npadding: 0 0 8px;\nborder-bottom: 1px solid var(--tn-rule-soft);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h3 {\nfont-size: 18px;\nfont-weight: 700;\nmargin: 26px 0 10px;\ntext-align: left;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h4 {\nfont-size: 17px;\nfont-weight: 700;\nmargin: 22px 0 8px;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] h6 {\nfont-size: 15.5px;\nfont-weight: 700;\ncolor: var(--tn-soft);\nmargin: 20px 0 6px;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] p {\nmargin: 0 0 14px;\ntext-align: justify;\ntext-indent: 2em;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] li > p {\ntext-indent: 0;\ntext-align: left;\nmargin: 5px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] strong {\nfont-weight: 700;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] em {\nfont-style: italic;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] a {\ncolor: var(--tn-link);\ntext-decoration: none;\nborder-bottom: 1px solid var(--tn-link);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] a:hover {\nbackground: #f0e5d8;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] ul,\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] ol {\nmargin: 14px 0;\npadding-left: 1.8em;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] li {\nmargin: 6px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] li::marker {\ncolor: var(--tn-soft);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] code {\nfont-family: var(--tn-mono);\nfont-size: 13.5px;\npadding: 1px 5px;\nborder-radius: 2px;\nbackground: #f2ede2;\nborder: 1px solid #e4dccb;\ncolor: #4a3a28;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] pre {\nfont-family: var(--tn-mono);\nfont-size: 13px;\nline-height: 1.7;\npadding: 15px 17px;\nmargin: 18px 0;\nborder-radius: 2px;\nbackground: var(--tn-paper);\ncolor: #33291d;\nborder: 1px solid #e4dccb;\noverflow-x: auto;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] pre code {\nbackground: transparent;\nborder: 0;\npadding: 0;\ncolor: inherit;\nfont-size: inherit;\nborder-radius: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] blockquote {\nmargin: 20px 0;\npadding: 6px 0 6px 18px;\nborder-left: 3px solid var(--tn-rule-soft);\nborder-radius: 0;\nbackground: transparent;\ncolor: #4a4235;\nfont-style: italic;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] blockquote p {\nmargin: 5px 0;\ntext-indent: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] table {\ndisplay: table;\nwidth: 100%;\nmargin: 20px 0;\nfont-size: 14.5px;\nborder: 0;\nborder-collapse: collapse;\nborder-radius: 0;\nborder-spacing: 0;\noverflow: visible;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] thead th {\nbackground: transparent;\nfont-weight: 700;\ncolor: var(--tn-ink);\ntext-align: left;\npadding: 8px 10px;\nborder: 0;\nborder-top: 2px solid var(--tn-rule);\nborder-bottom: 1px solid var(--tn-rule);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] tbody td {\npadding: 7px 10px;\nborder: 0;\nborder-bottom: 1px solid var(--tn-rule-soft);\nvertical-align: top;\nbackground: transparent;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] tbody tr:last-child td {\nborder-bottom: 2px solid var(--tn-rule);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] tbody tr:nth-child(even) td {\nbackground: transparent;\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] hr {\nwidth: 38%;\nheight: 1px;\nmargin: 32px auto;\nborder: 0;\nbackground: var(--tn-rule);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] img {\nmax-width: 100%;\nborder-radius: 0;\nborder: 1px solid var(--tn-rule-soft);\nmargin: 14px 0;\nfilter: grayscale(0.15);\n}\n.mdc-doc[data-mdc-theme=\"typo-newsprint\"] ::selection {\nbackground: #efe0c9;\n}"},{"id":"typo-night","name":"夜间","group":"typo","desc":"深色画布 · 薄荷标题 · 等宽正文","swatch":["#0d1117","#7ee787","#58a6ff"],"css":".mdc-scroll:has(> .mdc-inner > .mdc-doc[data-mdc-theme=\"typo-night\"]) {\nbackground: #0d1117;\n}\n.mdc-scroll:has(> .mdc-inner > .mdc-doc[data-mdc-theme=\"typo-night\"]) > .mdc-inner {\nmax-width: 800px;\npadding: 26px 28px 84px;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"],\n.mdc-doc[data-mdc-theme=\"typo-night\"] :is([class*=\"markdown\"], [class*=\"_markdown_\"]) {\n--tn-bg: #0d1117;\n--tn-ink: #c9d1d9;\n--tn-soft: #8b949e;\n--tn-line: #30363d;\n--tn-line-soft: #21262d;\n--tn-mint: #7ee787;\n--tn-blue: #58a6ff;\n--tn-surface: #161b22;\n--tn-mono: \"JetBrains Mono\", \"Cascadia Code\", ui-monospace, \"Consolas\", monospace;\nbackground: var(--tn-bg);\ncolor: var(--tn-ink);\nfont-family: \"JetBrains Mono\", \"Microsoft YaHei\", \"PingFang SC\", ui-monospace, monospace;\nfont-size: 14.5px;\nline-height: 1.82;\nletter-spacing: 0.001em;\npadding: 4px 0 40px;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] h1,\n.mdc-doc[data-mdc-theme=\"typo-night\"] h2,\n.mdc-doc[data-mdc-theme=\"typo-night\"] h3,\n.mdc-doc[data-mdc-theme=\"typo-night\"] h4,\n.mdc-doc[data-mdc-theme=\"typo-night\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-night\"] h6 {\nfont-family: inherit;\ncolor: var(--tn-mint);\nletter-spacing: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] h1 {\nfont-size: 25px;\nfont-weight: 700;\nline-height: 1.3;\nmargin: 4px 0 18px;\npadding-bottom: 10px;\nborder-bottom: 1px solid var(--tn-line);\ncolor: #f0f6fc;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] h2 {\nfont-size: 19px;\nfont-weight: 650;\nline-height: 1.42;\nmargin: 30px 0 12px;\npadding: 1px 0 1px 11px;\nborder-left: 2px solid var(--tn-mint);\nborder-bottom: 0;\ncolor: var(--tn-mint);\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] h3 {\nfont-size: 16.5px;\nfont-weight: 650;\nmargin: 24px 0 9px;\ncolor: #a5d6ff;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] h4 {\nfont-size: 15px;\nfont-weight: 650;\nmargin: 20px 0 7px;\ncolor: #a5d6ff;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] h5,\n.mdc-doc[data-mdc-theme=\"typo-night\"] h6 {\nfont-size: 14px;\nfont-weight: 600;\ncolor: var(--tn-soft);\nmargin: 18px 0 6px;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] p {\nmargin: 12px 0;\ncolor: var(--tn-ink);\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] strong {\nfont-weight: 700;\ncolor: #f0f6fc;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] a {\ncolor: var(--tn-blue);\ntext-decoration: none;\nborder-bottom: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] a:hover {\ntext-decoration: underline;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] ul,\n.mdc-doc[data-mdc-theme=\"typo-night\"] ol {\nmargin: 12px 0;\npadding-left: 1.7em;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] li {\nmargin: 5px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] li::marker {\ncolor: var(--tn-mint);\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] code {\nfont-family: var(--tn-mono);\nfont-size: 12.6px;\npadding: 2px 6px;\nborder-radius: 5px;\nbackground: #1f2937;\nborder: 1px solid #30363d;\ncolor: #ffa657;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] pre {\nfont-family: var(--tn-mono);\nfont-size: 12.4px;\nline-height: 1.7;\npadding: 15px 17px;\nmargin: 16px 0;\nborder-radius: 8px;\nbackground: #0b0f14;\ncolor: #c9d1d9;\nborder: 1px solid var(--tn-line);\noverflow-x: auto;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] pre code {\nbackground: transparent;\nborder: 0;\npadding: 0;\ncolor: inherit;\nfont-size: inherit;\nborder-radius: 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] blockquote {\nmargin: 17px 0;\npadding: 10px 16px;\nborder-left: 3px solid #3fb950;\nborder-radius: 0 8px 8px 0;\nbackground: #11161d;\ncolor: #a8b3bd;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] blockquote p {\nmargin: 4px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] table {\ndisplay: table;\nwidth: 100%;\nmargin: 17px 0;\nfont-size: 13.4px;\nborder: 1px solid var(--tn-line);\nborder-collapse: collapse;\nborder-radius: 0;\nborder-spacing: 0;\noverflow: visible;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] thead th {\nbackground: var(--tn-surface);\nfont-weight: 650;\ncolor: #f0f6fc;\ntext-align: left;\npadding: 8px 12px;\nborder: 1px solid var(--tn-line);\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] tbody td {\npadding: 7px 12px;\nborder: 1px solid var(--tn-line);\nvertical-align: top;\nbackground: transparent;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] tbody tr:last-child td {\nborder-bottom: 1px solid var(--tn-line);\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] tbody tr:nth-child(even) td {\nbackground: #0f141a;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] hr {\nheight: 1px;\nmargin: 26px 0;\nborder: 0;\nbackground: var(--tn-line);\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] img {\nmax-width: 100%;\nborder-radius: 8px;\nborder: 1px solid var(--tn-line);\nmargin: 12px 0;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] ::selection {\nbackground: #1f6feb;\ncolor: #fff;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] ::highlight(mdc-hl) {\nbackground-color: #a16207;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] ::highlight(mdc-hl-active) {\nbackground-color: #eab308;\n}\n.mdc-doc[data-mdc-theme=\"typo-night\"] ::highlight(mdc-hl-draft) {\nbackground-color: #1d4ed8;\n}"},{"id":"strawberry-mocha","name":"草莓猛男粉","group":"palette","desc":"只换配色","swatch":["#BE185D","#F4E8EE","#E11D48"],"css":":is(.mdc-doc, body [class*=\"_editorMd\"]) {\n--mdvr-mm: 2;\n--mdvr-lineheight-body: 1.6;\n--mdvr-lineheight-list: 1.65;\n--mdvr-lineheight-heading: 1.25;\n--mdvr-lineheight-code: 1.45;\n--mdvr-para-gap: 0.45em;\n--mdvr-para-letterspacing: 0.01em;\n--mdvr-heading-gap-top: 1.7em;\n--mdvr-heading-gap-bottom: 0.55em;\n--mdvr-heading-letterspacing: -0.01em;\n--mdvr-h1-size: 1.9em;\n--mdvr-h2-size: 1.45em;\n--mdvr-h3-size: 1.25em;\n--mdvr-h4-size: 1.1em;\n--mdvr-h5-size: 1.0em;\n--mdvr-h6-size: 0.88em;\n--mdvr-list-gap: 0.8em;\n--mdvr-li-gap: 0.35em;\n--mdvr-mark-font-size: 0.95em;\n--mdvr-list-pad: 1.6em;\n--mdvr-list-pad-nested: 1.2em;\n--mdvr-radius-card: 8px;\n--mdvr-radius-chip: 4.5px;\n--mdvr-radius-table: 10px;\n--mdvr-radius-check: 4px;\n--mdvr-border-code: 1px;\n--mdvr-ribbon-code: 3.5px;\n--mdvr-border-quote: 4px;\n--mdvr-gap-block: 0.8em;\n--mdvr-pad-pre: 8px 12px;\n--mdvr-pad-code-inline: 0.15em 0.38em;\n--mdvr-pad-cell: 0.68em 1em;\n--mdvr-pad-quote: 0.6em 1.1em;\n--mdvr-code-size: 0.85em;\n--mdvr-table-size: 0.9em;\n--mdvr-scrollbar-size: 6px;\n--mdvr-focus-width: 2px;\n--mdvr-focus-offset: 3px;\n--mdvr-supsub-size: 0.76em;\n--mdvr-check-mark: #FFFFFF;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) {\n--dsw-alias-bg-base: #FAF6F8;\n--dsw-alias-bg-layer-1: #FFFFFF;\n--dsw-alias-bg-layer-2: #F4E8EE;\n--dsw-alias-bg-overlay: #FFFFFF;\n--dsw-alias-border-l1: #D9A6BC;\n--dsw-alias-border-l2: #C192AC;\n--dsw-alias-brand-primary: #D93B68;\n--dsw-alias-label-primary: #23181C;\n--dsw-alias-label-secondary: #6B5560;\n--dsw-alias-state-error-primary: #C74330;\n--dsw-alias-state-idle-primary: #9CA3AF;\n--dsw-alias-state-success-primary: #237834;\n--dsw-alias-state-warn-primary: #965B00;\n--dsw-specific-sidebar-fill: #F5EDF1;\n--mdvr-h1: #BE185D;\n--mdvr-h2: #9D174D;\n--mdvr-h3: #6D28D9;\n--mdvr-h4: #B45309;\n--mdvr-h5: #047857;\n--mdvr-h6: #6B5E65;\n--mdvr-strong: #181114;\n--mdvr-italic: #9D174D;\n--mdvr-bold-italic: #BE185D;\n--mdvr-link: #0284C7;\n--mdvr-link-hover: #BE185D;\n--mdvr-highlight: #9F1239;\n--mdvr-highlight-soft: #FDE8EF;\n--mdvr-subsup: #6D28D9;\n--mdvr-del: #9CA3AF;\n--mdvr-accent: #D93B68;\n--mdvr-accent-text: #9F1239;\n--mdvr-accent-soft: #FBECF1;\n--mdvr-accent-faint: #EBA4B8;\n--mdvr-accent-fainter: #F3CAD6;\n--mdvr-accent-rgb: 217, 59, 104;\n--mdvr-quote-border: #D93B68;\n--mdvr-quote-bg: #FAF0F4;\n--mdvr-code-border: #C492AA;\n--mdvr-table-head-bg: #F7E4EC;\n--mdvr-table-head-text: #881337;\n--mdvr-bullet-l1: #BE185D;\n--mdvr-bullet-l2: #6D28D9;\n--mdvr-bullet-l3: #047857;\n--mdvr-checkbox-checked: #D93B68;\n--hl-keyword: #6D28D9;\n--hl-string: #237834;\n--hl-number: #0284C7;\n--hl-property: #B45309;\n--hl-function: #BE185D;\n--hl-comment: #8C7E87;\n--shiki-token-keyword: var(--hl-keyword);\n--shiki-token-string: var(--hl-string);\n--shiki-token-string-expression: var(--hl-string);\n--shiki-token-constant: var(--hl-number);\n--shiki-token-function: var(--hl-function);\n--shiki-token-comment: var(--hl-comment);\n--shiki-token-parameter: var(--hl-property);\n--shiki-token-punctuation: var(--dsw-alias-label-secondary);\n--shiki-token-link: var(--mdvr-link);\n--mdvr-inline-code-bg: #F4E8EE;\n--mdvr-inline-code-text: #9F1239;\n--mdvr-selection-bg: rgba(203, 166, 247, 0.35);\n--mdvr-selection-text: #6D28D9;\n--mdvr-shadow-code-inline: 0 1px 2px rgba(203, 166, 247, 0.35);\n--mdvr-shadow-kbd: 0 2px 4px rgba(203, 166, 247, 0.3);\n--mdvr-shadow-img-drop: 0 8px 20px rgba(203, 166, 247, 0.25);\n}\nbody[data-ds-dark-theme] :is(.mdc-doc, body [class*=\"_editorMd\"]) {\n--dsw-alias-bg-base: #1E1E2E;\n--dsw-alias-bg-layer-1: #181825;\n--dsw-alias-bg-layer-2: #14141E;\n--dsw-alias-bg-overlay: #25233A;\n--dsw-alias-border-l1: #313244;\n--dsw-alias-border-l2: #45475A;\n--dsw-alias-brand-primary: #FB7185;\n--dsw-alias-label-primary: #CDD6F4;\n--dsw-alias-label-secondary: #908CAA;\n--dsw-alias-state-error-primary: #F38BA8;\n--dsw-alias-state-idle-primary: #6C7086;\n--dsw-alias-state-success-primary: #A6E3A1;\n--dsw-alias-state-warn-primary: #F9E2AF;\n--dsw-specific-sidebar-fill: #14141F;\n--mdvr-h1: #FB7185;\n--mdvr-h2: #F472B6;\n--mdvr-h3: #CBA6F7;\n--mdvr-h4: #FAB387;\n--mdvr-h5: #94E2D5;\n--mdvr-h6: #9399B2;\n--mdvr-strong: #ffb486;\n--mdvr-italic: #F5C2E7;\n--mdvr-bold-italic: #F472B6;\n--mdvr-link: #89DCEB;\n--mdvr-link-hover: #F5C2E7;\n--mdvr-highlight: #FDA4AF;\n--mdvr-highlight-soft: #381E2B;\n--mdvr-subsup: #CBA6F7;\n--mdvr-del: #6C7086;\n--mdvr-accent: #FB7185;\n--mdvr-accent-text: #FDA4AF;\n--mdvr-accent-soft: #291D29;\n--mdvr-accent-faint: #6A3343;\n--mdvr-accent-fainter: #482633;\n--mdvr-accent-rgb: 251, 113, 133;\n--mdvr-quote-border: #FB7185;\n--mdvr-quote-bg: #241D2B;\n--mdvr-code-border: #4E3243;\n--mdvr-table-head-bg: #221E2C;\n--mdvr-table-head-text: #FDA4AF;\n--mdvr-bullet-l1: #FB7185;\n--mdvr-bullet-l2: #CBA6F7;\n--mdvr-bullet-l3: #94E2D5;\n--mdvr-checkbox-checked: #FB7185;\n--hl-keyword: #CBA6F7;\n--hl-string: #A6E3A1;\n--hl-number: #89DCEB;\n--hl-property: #FAB387;\n--hl-function: #F472B6;\n--hl-comment: #6C7086;\n--shiki-token-keyword: var(--hl-keyword);\n--shiki-token-string: var(--hl-string);\n--shiki-token-string-expression: var(--hl-string);\n--shiki-token-constant: var(--hl-number);\n--shiki-token-function: var(--hl-function);\n--shiki-token-comment: var(--hl-comment);\n--shiki-token-parameter: var(--hl-property);\n--shiki-token-punctuation: var(--dsw-alias-label-secondary);\n--shiki-token-link: var(--mdvr-link);\n--mdvr-inline-code-bg: #14121E;\n--mdvr-inline-code-text: #F472B6;\n--mdvr-selection-bg: rgba(203, 166, 247, 0.35);\n--mdvr-selection-text: #F5E0DC;\n--mdvr-shadow-code-inline: 0 1px 2px rgba(0, 0, 0, 0.45);\n--mdvr-shadow-kbd: 0 2px 4px rgba(0, 0, 0, 0.45);\n--mdvr-shadow-img-drop: 0 8px 20px rgba(0, 0, 0, 0.45);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) {\ncolor: var(--dsw-alias-label-primary);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h1, h2, h3, h4, h5, h6) {\nline-height: var(--mdvr-lineheight-heading) !important;\nfont-weight: 700 !important;\nmargin-top: var(--mdvr-heading-gap-top) !important;\nmargin-bottom: var(--mdvr-heading-gap-bottom) !important;\nletter-spacing: var(--mdvr-heading-letterspacing) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h1) {\nfont-size: var(--mdvr-h1-size) !important;\ncolor: var(--mdvr-h1) !important;\npadding-bottom: 0.3em;\nborder-bottom: 1.5px solid var(--mdvr-accent-faint) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h2) { font-size: var(--mdvr-h2-size) !important; color: var(--mdvr-h2) !important; padding-bottom: 0.15em; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h3) { font-size: var(--mdvr-h3-size) !important; color: var(--mdvr-h3) !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h4) { font-size: var(--mdvr-h4-size) !important; color: var(--mdvr-h4) !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h5) { font-size: var(--mdvr-h5-size) !important; color: var(--mdvr-h5) !important; font-weight: 600 !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h6) {\nfont-size: var(--mdvr-h6-size) !important;\ncolor: var(--mdvr-h6) !important;\nfont-weight: 600 !important;\ntext-transform: uppercase;\nletter-spacing: 0.05em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h1, h2, h3, h4, h5, h6) + :where(p, ul, ol, blockquote, div) {\nmargin-top: 0.2em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(p) {\nmargin: var(--mdvr-para-gap) 0 !important;\nline-height: var(--mdvr-lineheight-body) !important;\ncolor: var(--dsw-alias-label-primary) !important;\nletter-spacing: var(--mdvr-para-letterspacing) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(strong, b) {\nfont-weight: 700 !important;\ncolor: var(--mdvr-strong) !important;\nletter-spacing: var(--mdvr-para-letterspacing);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(em, i) {\ncolor: var(--mdvr-italic) !important;\nfont-style: italic !important;\npadding-inline: 0.05em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(strong em, em strong, b i, i b) {\ncolor: var(--mdvr-bold-italic) !important;\nfont-weight: 700 !important;\nfont-style: italic !important;\npadding-inline: 0.05em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(del, s) {\ncolor: var(--mdvr-del) !important;\ntext-decoration: line-through 1.5px var(--mdvr-accent) !important;\nopacity: 0.65;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(sup, sub) {\nfont-size: var(--mdvr-supsub-size) !important;\nline-height: 0 !important;\nvertical-align: baseline;\nposition: relative;\ncolor: var(--mdvr-subsup) !important;\nfont-weight: 700 !important;\npadding: 0 0.1em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(sup) { top: -0.45em; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(sub) { bottom: -0.25em; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(var) {\nfont-style: italic;\ncolor: var(--mdvr-subsup) !important;\nfont-weight: 700;\npadding: 0 0.15em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.katex, .MathJax, .math-inline, span.math, mjx-container) {\ncolor: var(--mdvr-subsup) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block) {\nposition: relative !important;\nbackground: var(--dsw-alias-bg-layer-2) !important;\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l1) !important;\nborder-left: var(--mdvr-ribbon-code) solid var(--mdvr-accent) !important;\nborder-radius: 0 var(--mdvr-radius-card) var(--mdvr-radius-card) 0 !important;\nmargin: var(--mdvr-gap-block) 0 !important;\npadding: 0 !important;\noverflow: hidden !important;\nbox-shadow: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block > div:not(:first-child)) {\nbackground: transparent !important;\nborder: none !important;\nmargin: 0 !important;\npadding: 0 !important;\nborder-radius: 0 !important;\nbox-shadow: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block > div:first-child) {\nbackground: rgba(var(--mdvr-accent-rgb), 0.04) !important;\nborder-bottom: 1px solid var(--dsw-alias-border-l1) !important;\nmin-height: 28px !important;\npadding: 2px 12px !important;\ndisplay: flex !important;\nalign-items: center !important;\nbox-sizing: border-box !important;\nwidth: 100% !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block > div:first-child > div) {\nbackground: transparent !important;\nborder: none !important;\ndisplay: flex !important;\nalign-items: center !important;\nwidth: 100% !important;\npadding: 0 !important;\nmargin: 0 !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block [data-code-block-banner] > :first-child) {\ncolor: var(--mdvr-accent) !important;\nfont-weight: 700 !important;\nfont-size: 0.75em !important;\nletter-spacing: 0.04em !important;\ntext-transform: uppercase !important;\nmargin-right: auto !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block button) {\nmargin-left: auto !important;\npadding: 0 8px !important;\nheight: 18px !important;\nfont-size: 0.75em !important;\ncolor: var(--dsw-alias-label-secondary) !important;\nbackground: transparent !important;\nborder: none !important;\nborder-radius: 20px !important;\ncursor: pointer !important;\ntransition: all 0.2s ease !important;\ndisplay: flex !important;\nalign-items: center !important;\njustify-content: center !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block button:hover) {\ncolor: var(--mdvr-accent) !important;\nbackground: rgba(var(--mdvr-accent-rgb), 0.12) !important;\nbox-shadow: 0 0 6px rgba(var(--mdvr-accent-rgb), 0.15) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block pre) {\nbackground: transparent !important;\nborder: none !important;\nborder-radius: 0 !important;\nmargin: 0 !important;\npadding: var(--mdvr-pad-pre) !important;\nbox-shadow: none !important;\noverflow-x: auto !important;\nfont-size: var(--mdvr-code-size) !important;\nline-height: var(--mdvr-lineheight-code) !important;\nfont-variant-ligatures: normal;\ntab-size: 2;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(pre) {\nbackground: var(--dsw-alias-bg-layer-2);\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l1);\nborder-left: var(--mdvr-ribbon-code) solid var(--mdvr-accent);\nborder-radius: 0 var(--mdvr-radius-card) var(--mdvr-radius-card) 0;\nmargin: var(--mdvr-gap-block) 0;\npadding: var(--mdvr-pad-pre);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(pre code) {\nbackground: transparent !important;\nborder: none !important;\npadding: 0 !important;\nmargin: 0 !important;\ncolor: var(--dsw-alias-label-primary) !important;\nfont-size: inherit !important;\nfont-weight: normal !important;\nwhite-space: pre !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(code:not(pre code), samp) {\nfont-size: var(--mdvr-code-size) !important;\ndisplay: inline !important;\nbox-decoration-break: clone !important;\n-webkit-box-decoration-break: clone !important;\npadding: var(--mdvr-pad-code-inline) !important;\nmargin: 0 0.15em !important;\nvertical-align: baseline !important;\nline-height: inherit !important;\nbackground: var(--mdvr-inline-code-bg) !important;\ncolor: var(--mdvr-inline-code-text) !important;\nborder: var(--mdvr-border-code) solid var(--mdvr-code-border) !important;\nborder-radius: var(--mdvr-radius-chip) !important;\nfont-weight: 600 !important;\nbox-shadow: var(--mdvr-shadow-code-inline) !important;\nwhite-space: break-spaces;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(kbd) {\nfont-size: 0.82em !important;\ndisplay: inline !important;\nbox-decoration-break: clone !important;\n-webkit-box-decoration-break: clone !important;\npadding: 0.12em 0.4em !important;\nmargin: 0 0.15em !important;\nvertical-align: baseline !important;\nline-height: inherit !important;\nbackground: var(--dsw-alias-bg-layer-2);\ncolor: var(--dsw-alias-label-primary);\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l2);\nborder-bottom: 2px solid var(--mdvr-accent-faint);\nborder-radius: var(--mdvr-radius-chip);\nbox-shadow: var(--mdvr-shadow-kbd);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(table) {\ndisplay: table !important;\nwidth: 100% !important;\nborder-collapse: separate !important;\nborder-spacing: 0 !important;\nmargin: 1.1em 0 !important;\nborder-radius: var(--mdvr-radius-table) !important;\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l1) !important;\nbackground: var(--dsw-alias-bg-layer-1) !important;\noverflow: hidden !important;\nfont-size: var(--mdvr-table-size) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(th, td) {\npadding: var(--mdvr-pad-cell) !important;\nvertical-align: middle !important;\ntext-align: left !important;\nborder-bottom: 1px solid var(--dsw-alias-border-l1) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(th) {\nbackground: var(--mdvr-table-head-bg) !important;\ncolor: var(--mdvr-table-head-text) !important;\nfont-weight: 700 !important;\nborder-bottom: 1.5px solid var(--dsw-alias-border-l2) !important;\nletter-spacing: 0.02em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(tr:last-child td) { border-bottom: none !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(tbody tr:hover) { background: rgba(var(--mdvr-accent-rgb), 0.04) !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li::before, ol > li::before) {\ncontent: none !important;\nposition: static !important;\nleft: auto !important;\ntop: auto !important;\nwidth: auto !important;\nheight: auto !important;\nmargin: 0 !important;\npadding: 0 !important;\nbackground: transparent !important;\nborder: none !important;\nborder-radius: 0 !important;\nbox-shadow: none !important;\ntransform: none !important;\nopacity: 1 !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul, ol) {\nmargin: var(--mdvr-list-gap) 0 !important;\ncolor: var(--dsw-alias-label-primary) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li) {\nmargin: var(--mdvr-li-gap) 0 !important;\nline-height: var(--mdvr-lineheight-list) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li p:first-child) { display: inline !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li > ul, li > ol) {\nmargin: 0.2em 0 0.3em !important;\npadding-left: var(--mdvr-list-pad-nested) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li)::marker {\ncolor: var(--mdvr-bullet-l1) !important;\nfont-size: var(--mdvr-mark-font-size) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li > ul > li)::marker {\ncolor: var(--mdvr-bullet-l2) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li > ul > li > ul > li)::marker {\ncolor: var(--mdvr-bullet-l3) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ol > li)::marker {\ncolor: var(--mdvr-bullet-l1) !important;\nfont-size: 0.82em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ol > li > ol > li)::marker {\ncolor: var(--mdvr-bullet-l2) !important;\nfont-size: 0.82em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ol > li > ol > li > ol > li)::marker {\ncolor: var(--mdvr-bullet-l3) !important;\nfont-size: 0.82em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(:not(li) > ul, :not(li) > ol) {\npadding-left: var(--mdvr-list-pad) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li.task-list-item, li:has(input[type=\"checkbox\"])) {\nlist-style-type: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"],\nli.task-list-item input[type=\"checkbox\"]) {\nappearance: none !important;\n-webkit-appearance: none !important;\nwidth: 15px !important;\nheight: 15px !important;\nmargin: 0 0.5em 0 0 !important;\nvertical-align: middle !important;\nborder-radius: var(--mdvr-radius-check) !important;\nbackground: var(--dsw-alias-bg-layer-2) !important;\nborder: 1.5px solid var(--dsw-alias-border-l2) !important;\ncursor: pointer !important;\ndisplay: inline-grid !important;\nplace-content: center !important;\ntransition: all 0.2s ease !important;\nposition: relative !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"]:hover,\nli.task-list-item input[type=\"checkbox\"]:hover) {\nborder-color: var(--mdvr-accent) !important;\nbackground: rgba(var(--mdvr-accent-rgb), 0.08) !important;\nbox-shadow: 0 0 6px rgba(var(--mdvr-accent-rgb), 0.2) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"]:checked,\nli.task-list-item input[type=\"checkbox\"]:checked) {\nbackground: var(--mdvr-checkbox-checked) !important;\nborder-color: var(--mdvr-checkbox-checked) !important;\nbox-shadow: 0 0 8px rgba(var(--mdvr-accent-rgb), 0.45) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"]:checked)::after,\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li.task-list-item input[type=\"checkbox\"]:checked)::after {\ncontent: \"\" !important;\nwidth: 8px !important;\nheight: 4.5px !important;\nborder-left: 2px solid var(--mdvr-check-mark) !important;\nborder-bottom: 2px solid var(--mdvr-check-mark) !important;\ntransform: rotate(-45deg) translate(0.5px, -0.5px) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li:has(input[type=\"checkbox\"]:checked)) {\ncolor: var(--dsw-alias-label-secondary) !important;\nopacity: 0.8;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote) {\nmargin: 1.1em 0 !important;\npadding: var(--mdvr-pad-quote) !important;\nborder-left: var(--mdvr-border-quote) solid var(--mdvr-quote-border) !important;\nborder-radius: 0 10px 10px 0 !important;\nbackground: var(--mdvr-quote-bg) !important;\ncolor: var(--dsw-alias-label-primary) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote p:first-child) { margin-top: 0 !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote p:last-child) { margin-bottom: 0 !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote blockquote) {\nmargin: 0.5em 0;\nborder-left-color: var(--mdvr-h3);\nbackground: var(--mdvr-accent-soft);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(hr) {\nborder: none !important;\nheight: 1px !important;\nbackground: linear-gradient(90deg, transparent, var(--mdvr-accent-faint), transparent) !important;\nmargin: 1.8em 0 !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(a) {\ncolor: var(--mdvr-link) !important;\ntext-decoration: none !important;\nborder-bottom: 1.5px solid transparent !important;\ntransition: all 0.2s ease !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(a:hover) {\ncolor: var(--mdvr-link-hover) !important;\nborder-bottom-color: var(--mdvr-link-hover) !important;\ntext-decoration: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where([class*=\"fileMention\"]) {\ncolor: var(--mdvr-link) !important;\ntext-decoration: none !important;\nborder-bottom: 1.5px solid transparent !important;\ntransition: all 0.2s ease !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where([class*=\"fileMention\"]:hover) {\ncolor: var(--mdvr-link-hover) !important;\nborder-bottom-color: var(--mdvr-link-hover) !important;\ntext-decoration: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(img) {\nmax-width: 100%;\nborder-radius: var(--mdvr-radius-table);\nbox-shadow: 0 0 0 1px var(--dsw-alias-border-l1), var(--mdvr-shadow-img-drop);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::selection {\nbackground: var(--mdvr-selection-bg) !important;\ncolor: var(--mdvr-selection-text) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar { width: var(--mdvr-scrollbar-size); height: var(--mdvr-scrollbar-size); }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar-thumb {\nbackground: var(--mdvr-accent-faint);\nborder-radius: 3px;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar-thumb:hover { background: var(--mdvr-accent); }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar-track { background: transparent; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(a:focus-visible, input:focus-visible) {\noutline: var(--mdvr-focus-width) solid var(--mdvr-accent) !important;\noutline-offset: var(--mdvr-focus-offset) !important;\n}"},{"id":"cyber-titanium","name":"钛影","group":"palette","desc":"只换配色","swatch":["#635BFF","#12141F","#8B5CF6"],"css":":is(.mdc-doc, body [class*=\"_editorMd\"]) {\n--mdvr-mm: 2;\n--mdvr-lineheight-body: 1.6;\n--mdvr-lineheight-list: 1.65;\n--mdvr-lineheight-heading: 1.25;\n--mdvr-lineheight-code: 1.45;\n--mdvr-para-gap: 0.45em;\n--mdvr-para-letterspacing: 0.01em;\n--mdvr-heading-gap-top: 1.7em;\n--mdvr-heading-gap-bottom: 0.55em;\n--mdvr-heading-letterspacing: -0.01em;\n--mdvr-h1-size: 1.9em;\n--mdvr-h2-size: 1.45em;\n--mdvr-h3-size: 1.25em;\n--mdvr-h4-size: 1.1em;\n--mdvr-h5-size: 1.0em;\n--mdvr-h6-size: 0.88em;\n--mdvr-list-gap: 0.8em;\n--mdvr-li-gap: 0.35em;\n--mdvr-mark-font-size: 0.95em;\n--mdvr-list-pad: 1.6em;\n--mdvr-list-pad-nested: 1.2em;\n--mdvr-radius-card: 8px;\n--mdvr-radius-chip: 4.5px;\n--mdvr-radius-table: 10px;\n--mdvr-radius-check: 4px;\n--mdvr-border-code: 1px;\n--mdvr-ribbon-code: 3.5px;\n--mdvr-border-quote: 4px;\n--mdvr-gap-block: 0.8em;\n--mdvr-pad-pre: 8px 12px;\n--mdvr-pad-code-inline: 0.15em 0.38em;\n--mdvr-pad-cell: 0.68em 1em;\n--mdvr-pad-quote: 0.6em 1.1em;\n--mdvr-code-size: 0.85em;\n--mdvr-table-size: 0.9em;\n--mdvr-scrollbar-size: 6px;\n--mdvr-focus-width: 2px;\n--mdvr-focus-offset: 3px;\n--mdvr-supsub-size: 0.76em;\n--mdvr-check-mark: #FFFFFF;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) {\n--dsw-alias-bg-base: #F5F6F9;\n--dsw-alias-bg-layer-1: #FFFFFF;\n--dsw-alias-bg-layer-2: #EBEEF5;\n--dsw-alias-bg-overlay: #FFFFFF;\n--dsw-alias-border-l1: #A3ACC4;\n--dsw-alias-border-l2: #8E98B3;\n--dsw-alias-brand-primary: #635BFF;\n--dsw-alias-label-primary: #1A1D26;\n--dsw-alias-label-secondary: #60687A;\n--dsw-alias-state-error-primary: #E11D48;\n--dsw-alias-state-idle-primary: #94A3B8;\n--dsw-alias-state-success-primary: #059669;\n--dsw-alias-state-warn-primary: #D97706;\n--dsw-specific-sidebar-fill: #ECEFF5;\n--mdvr-h1: #635BFF;\n--mdvr-h2: #0284C7;\n--mdvr-h3: #7C3AED;\n--mdvr-h4: #D97706;\n--mdvr-h5: #059669;\n--mdvr-h6: #64748B;\n--mdvr-strong: #0F172A;\n--mdvr-italic: #7C3AED;\n--mdvr-bold-italic: #635BFF;\n--mdvr-link: #0284C7;\n--mdvr-link-hover: #635BFF;\n--mdvr-highlight: #7C3AED;\n--mdvr-highlight-soft: #EDE9FE;\n--mdvr-subsup: #635BFF;\n--mdvr-del: #94A3B8;\n--mdvr-accent: #635BFF;\n--mdvr-accent-text: #4F46E5;\n--mdvr-accent-soft: #EEF2FF;\n--mdvr-accent-faint: #C7D2FE;\n--mdvr-accent-fainter: #E0E7FF;\n--mdvr-accent-rgb: 99, 91, 255;\n--mdvr-quote-border: #635BFF;\n--mdvr-quote-bg: #F0F4FF;\n--mdvr-code-border: #9AA4BE;\n--mdvr-table-head-bg: #EEF2FF;\n--mdvr-table-head-text: #4338CA;\n--mdvr-bullet-l1: #635BFF;\n--mdvr-bullet-l2: #0284C7;\n--mdvr-bullet-l3: #059669;\n--mdvr-checkbox-checked: #635BFF;\n--hl-keyword: #DB2777;\n--hl-string: #059669;\n--hl-number: #D97706;\n--hl-property: #0284C7;\n--hl-function: #635BFF;\n--hl-comment: #94A3B8;\n--shiki-token-keyword: var(--hl-keyword);\n--shiki-token-string: var(--hl-string);\n--shiki-token-string-expression: var(--hl-string);\n--shiki-token-constant: var(--hl-number);\n--shiki-token-function: var(--hl-function);\n--shiki-token-comment: var(--hl-comment);\n--shiki-token-parameter: var(--hl-property);\n--shiki-token-punctuation: var(--dsw-alias-label-secondary);\n--shiki-token-link: var(--mdvr-link);\n--mdvr-inline-code-bg: #EBEEF5;\n--mdvr-inline-code-text: #4F46E5;\n--mdvr-selection-bg: rgba(124, 114, 255, 0.35);\n--mdvr-selection-text: #4338CA;\n--mdvr-shadow-code-inline: 0 1px 2px rgba(99, 91, 255, 0.35);\n--mdvr-shadow-kbd: 0 2px 4px rgba(99, 91, 255, 0.3);\n--mdvr-shadow-img-drop: 0 8px 20px rgba(99, 91, 255, 0.25);\n}\nbody[data-ds-dark-theme] :is(.mdc-doc, body [class*=\"_editorMd\"]) {\n--dsw-alias-bg-base: #111216;\n--dsw-alias-bg-layer-1: #171920;\n--dsw-alias-bg-layer-2: #0B0C0E;\n--dsw-alias-bg-overlay: #1F222B;\n--dsw-alias-border-l1: #252834;\n--dsw-alias-border-l2: #383D4E;\n--dsw-alias-brand-primary: #7C72FF;\n--dsw-alias-label-primary: #E2E4EB;\n--dsw-alias-label-secondary: #888E9E;\n--dsw-alias-state-error-primary: #FF5A78;\n--dsw-alias-state-idle-primary: #475569;\n--dsw-alias-state-success-primary: #34D399;\n--dsw-alias-state-warn-primary: #FBBF24;\n--dsw-specific-sidebar-fill: #0E0F13;\n--mdvr-h1: #8B82FF;\n--mdvr-h2: #5EEAD4;\n--mdvr-h3: #A78BFA;\n--mdvr-h4: #38BDF8;\n--mdvr-h5: #94A3B8;\n--mdvr-h6: #64748B;\n--mdvr-strong: #99F6E4;\n--mdvr-italic: #C4B5FD;\n--mdvr-bold-italic: #5EEAD4;\n--mdvr-link: #38BDF8;\n--mdvr-link-hover: #99F6E4;\n--mdvr-highlight: #A5F3FC;\n--mdvr-highlight-soft: #1E2838;\n--mdvr-subsup: #818CF8;\n--mdvr-del: #475569;\n--mdvr-accent: #7C72FF;\n--mdvr-accent-text: #A59EFE;\n--mdvr-accent-soft: #1C1B33;\n--mdvr-accent-faint: #443F8A;\n--mdvr-accent-fainter: #2C2959;\n--mdvr-accent-rgb: 124, 114, 255;\n--mdvr-quote-border: #7C72FF;\n--mdvr-quote-bg: #181827;\n--mdvr-code-border: #3D3970;\n--mdvr-table-head-bg: #191B28;\n--mdvr-table-head-text: #A59EFE;\n--mdvr-bullet-l1: #8B82FF;\n--mdvr-bullet-l2: #5EEAD4;\n--mdvr-bullet-l3: #38BDF8;\n--mdvr-checkbox-checked: #7C72FF;\n--hl-keyword: #F472B6;\n--hl-string: #5EEAD4;\n--hl-number: #FBBF24;\n--hl-property: #38BDF8;\n--hl-function: #8B82FF;\n--hl-comment: #52596D;\n--shiki-token-keyword: var(--hl-keyword);\n--shiki-token-string: var(--hl-string);\n--shiki-token-string-expression: var(--hl-string);\n--shiki-token-constant: var(--hl-number);\n--shiki-token-function: var(--hl-function);\n--shiki-token-comment: var(--hl-comment);\n--shiki-token-parameter: var(--hl-property);\n--shiki-token-punctuation: var(--dsw-alias-label-secondary);\n--shiki-token-link: var(--mdvr-link);\n--mdvr-inline-code-bg: #0B0C0E;\n--mdvr-inline-code-text: #A59EFE;\n--mdvr-selection-bg: rgba(124, 114, 255, 0.35);\n--mdvr-selection-text: #E2E4EB;\n--mdvr-shadow-code-inline: 0 1px 2px rgba(0, 0, 0, 0.45);\n--mdvr-shadow-kbd: 0 2px 4px rgba(0, 0, 0, 0.45);\n--mdvr-shadow-img-drop: 0 8px 20px rgba(0, 0, 0, 0.45);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) {\ncolor: var(--dsw-alias-label-primary);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h1, h2, h3, h4, h5, h6) {\nline-height: var(--mdvr-lineheight-heading) !important;\nfont-weight: 700 !important;\nmargin-top: var(--mdvr-heading-gap-top) !important;\nmargin-bottom: var(--mdvr-heading-gap-bottom) !important;\nletter-spacing: var(--mdvr-heading-letterspacing) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h1) {\nfont-size: var(--mdvr-h1-size) !important;\ncolor: var(--mdvr-h1) !important;\npadding-bottom: 0.3em;\nborder-bottom: 1.5px solid var(--mdvr-accent-faint) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h2) { font-size: var(--mdvr-h2-size) !important; color: var(--mdvr-h2) !important; padding-bottom: 0.15em; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h3) { font-size: var(--mdvr-h3-size) !important; color: var(--mdvr-h3) !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h4) { font-size: var(--mdvr-h4-size) !important; color: var(--mdvr-h4) !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h5) { font-size: var(--mdvr-h5-size) !important; color: var(--mdvr-h5) !important; font-weight: 600 !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h6) {\nfont-size: var(--mdvr-h6-size) !important;\ncolor: var(--mdvr-h6) !important;\nfont-weight: 600 !important;\ntext-transform: uppercase;\nletter-spacing: 0.05em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h1, h2, h3, h4, h5, h6) + :where(p, ul, ol, blockquote, div) {\nmargin-top: 0.2em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(p) {\nmargin: var(--mdvr-para-gap) 0 !important;\nline-height: var(--mdvr-lineheight-body) !important;\ncolor: var(--dsw-alias-label-primary) !important;\nletter-spacing: var(--mdvr-para-letterspacing) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(strong, b) {\nfont-weight: 700 !important;\ncolor: var(--mdvr-strong) !important;\nletter-spacing: var(--mdvr-para-letterspacing);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(em, i) {\ncolor: var(--mdvr-italic) !important;\nfont-style: italic !important;\npadding-inline: 0.05em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(strong em, em strong, b i, i b) {\ncolor: var(--mdvr-bold-italic) !important;\nfont-weight: 700 !important;\nfont-style: italic !important;\npadding-inline: 0.05em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(del, s) {\ncolor: var(--mdvr-del) !important;\ntext-decoration: line-through 1.5px var(--mdvr-accent) !important;\nopacity: 0.65;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(sup, sub) {\nfont-size: var(--mdvr-supsub-size) !important;\nline-height: 0 !important;\nvertical-align: baseline;\nposition: relative;\ncolor: var(--mdvr-subsup) !important;\nfont-weight: 700 !important;\npadding: 0 0.1em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(sup) { top: -0.45em; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(sub) { bottom: -0.25em; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(var) {\nfont-style: italic;\ncolor: var(--mdvr-subsup) !important;\nfont-weight: 700;\npadding: 0 0.15em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.katex, .MathJax, .math-inline, span.math, mjx-container) {\ncolor: var(--mdvr-subsup) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block) {\nposition: relative !important;\nbackground: var(--dsw-alias-bg-layer-2) !important;\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l1) !important;\nborder-left: var(--mdvr-ribbon-code) solid var(--mdvr-accent) !important;\nborder-radius: 0 var(--mdvr-radius-card) var(--mdvr-radius-card) 0 !important;\nmargin: var(--mdvr-gap-block) 0 !important;\npadding: 0 !important;\noverflow: hidden !important;\nbox-shadow: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block > div:not(:first-child)) {\nbackground: transparent !important;\nborder: none !important;\nmargin: 0 !important;\npadding: 0 !important;\nborder-radius: 0 !important;\nbox-shadow: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block > div:first-child) {\nbackground: rgba(var(--mdvr-accent-rgb), 0.04) !important;\nborder-bottom: 1px solid var(--dsw-alias-border-l1) !important;\nmin-height: 28px !important;\npadding: 2px 12px !important;\ndisplay: flex !important;\nalign-items: center !important;\nbox-sizing: border-box !important;\nwidth: 100% !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block > div:first-child > div) {\nbackground: transparent !important;\nborder: none !important;\ndisplay: flex !important;\nalign-items: center !important;\nwidth: 100% !important;\npadding: 0 !important;\nmargin: 0 !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block [data-code-block-banner] > :first-child) {\ncolor: var(--mdvr-accent) !important;\nfont-weight: 700 !important;\nfont-size: 0.75em !important;\nletter-spacing: 0.04em !important;\ntext-transform: uppercase !important;\nmargin-right: auto !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block button) {\nmargin-left: auto !important;\npadding: 0 8px !important;\nheight: 18px !important;\nfont-size: 0.75em !important;\ncolor: var(--dsw-alias-label-secondary) !important;\nbackground: transparent !important;\nborder: none !important;\nborder-radius: 20px !important;\ncursor: pointer !important;\ntransition: all 0.2s ease !important;\ndisplay: flex !important;\nalign-items: center !important;\njustify-content: center !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block button:hover) {\ncolor: var(--mdvr-accent) !important;\nbackground: rgba(var(--mdvr-accent-rgb), 0.12) !important;\nbox-shadow: 0 0 6px rgba(var(--mdvr-accent-rgb), 0.15) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block pre) {\nbackground: transparent !important;\nborder: none !important;\nborder-radius: 0 !important;\nmargin: 0 !important;\npadding: var(--mdvr-pad-pre) !important;\nbox-shadow: none !important;\noverflow-x: auto !important;\nfont-size: var(--mdvr-code-size) !important;\nline-height: var(--mdvr-lineheight-code) !important;\nfont-variant-ligatures: normal;\ntab-size: 2;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(pre) {\nbackground: var(--dsw-alias-bg-layer-2);\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l1);\nborder-left: var(--mdvr-ribbon-code) solid var(--mdvr-accent);\nborder-radius: 0 var(--mdvr-radius-card) var(--mdvr-radius-card) 0;\nmargin: var(--mdvr-gap-block) 0;\npadding: var(--mdvr-pad-pre);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(pre code) {\nbackground: transparent !important;\nborder: none !important;\npadding: 0 !important;\nmargin: 0 !important;\ncolor: var(--dsw-alias-label-primary) !important;\nfont-size: inherit !important;\nfont-weight: normal !important;\nwhite-space: pre !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(code:not(pre code), samp) {\nfont-size: var(--mdvr-code-size) !important;\ndisplay: inline !important;\nbox-decoration-break: clone !important;\n-webkit-box-decoration-break: clone !important;\npadding: var(--mdvr-pad-code-inline) !important;\nmargin: 0 0.15em !important;\nvertical-align: baseline !important;\nline-height: inherit !important;\nbackground: var(--mdvr-inline-code-bg) !important;\ncolor: var(--mdvr-inline-code-text) !important;\nborder: var(--mdvr-border-code) solid var(--mdvr-code-border) !important;\nborder-radius: var(--mdvr-radius-chip) !important;\nfont-weight: 600 !important;\nbox-shadow: var(--mdvr-shadow-code-inline) !important;\nwhite-space: break-spaces;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(kbd) {\nfont-size: 0.82em !important;\ndisplay: inline !important;\nbox-decoration-break: clone !important;\n-webkit-box-decoration-break: clone !important;\npadding: 0.12em 0.4em !important;\nmargin: 0 0.15em !important;\nvertical-align: baseline !important;\nline-height: inherit !important;\nbackground: var(--dsw-alias-bg-layer-2);\ncolor: var(--dsw-alias-label-primary);\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l2);\nborder-bottom: 2px solid var(--mdvr-accent-faint);\nborder-radius: var(--mdvr-radius-chip);\nbox-shadow: var(--mdvr-shadow-kbd);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(table) {\ndisplay: table !important;\nwidth: 100% !important;\nborder-collapse: separate !important;\nborder-spacing: 0 !important;\nmargin: 1.1em 0 !important;\nborder-radius: var(--mdvr-radius-table) !important;\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l1) !important;\nbackground: var(--dsw-alias-bg-layer-1) !important;\noverflow: hidden !important;\nfont-size: var(--mdvr-table-size) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(th, td) {\npadding: var(--mdvr-pad-cell) !important;\nvertical-align: middle !important;\ntext-align: left !important;\nborder-bottom: 1px solid var(--dsw-alias-border-l1) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(th) {\nbackground: var(--mdvr-table-head-bg) !important;\ncolor: var(--mdvr-table-head-text) !important;\nfont-weight: 700 !important;\nborder-bottom: 1.5px solid var(--dsw-alias-border-l2) !important;\nletter-spacing: 0.02em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(tr:last-child td) { border-bottom: none !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(tbody tr:hover) { background: rgba(var(--mdvr-accent-rgb), 0.04) !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li::before, ol > li::before) {\ncontent: none !important;\nposition: static !important;\nleft: auto !important;\ntop: auto !important;\nwidth: auto !important;\nheight: auto !important;\nmargin: 0 !important;\npadding: 0 !important;\nbackground: transparent !important;\nborder: none !important;\nborder-radius: 0 !important;\nbox-shadow: none !important;\ntransform: none !important;\nopacity: 1 !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul, ol) {\nmargin: var(--mdvr-list-gap) 0 !important;\ncolor: var(--dsw-alias-label-primary) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li) {\nmargin: var(--mdvr-li-gap) 0 !important;\nline-height: var(--mdvr-lineheight-list) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li p:first-child) { display: inline !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li > ul, li > ol) {\nmargin: 0.2em 0 0.3em !important;\npadding-left: var(--mdvr-list-pad-nested) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li)::marker {\ncolor: var(--mdvr-bullet-l1) !important;\nfont-size: var(--mdvr-mark-font-size) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li > ul > li)::marker {\ncolor: var(--mdvr-bullet-l2) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li > ul > li > ul > li)::marker {\ncolor: var(--mdvr-bullet-l3) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ol > li)::marker {\ncolor: var(--mdvr-bullet-l1) !important;\nfont-size: 0.82em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ol > li > ol > li)::marker {\ncolor: var(--mdvr-bullet-l2) !important;\nfont-size: 0.82em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ol > li > ol > li > ol > li)::marker {\ncolor: var(--mdvr-bullet-l3) !important;\nfont-size: 0.82em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(:not(li) > ul, :not(li) > ol) {\npadding-left: var(--mdvr-list-pad) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li.task-list-item, li:has(input[type=\"checkbox\"])) {\nlist-style-type: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"],\nli.task-list-item input[type=\"checkbox\"]) {\nappearance: none !important;\n-webkit-appearance: none !important;\nwidth: 15px !important;\nheight: 15px !important;\nmargin: 0 0.5em 0 0 !important;\nvertical-align: middle !important;\nborder-radius: var(--mdvr-radius-check) !important;\nbackground: var(--dsw-alias-bg-layer-2) !important;\nborder: 1.5px solid var(--dsw-alias-border-l2) !important;\ncursor: pointer !important;\ndisplay: inline-grid !important;\nplace-content: center !important;\ntransition: all 0.2s ease !important;\nposition: relative !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"]:hover,\nli.task-list-item input[type=\"checkbox\"]:hover) {\nborder-color: var(--mdvr-accent) !important;\nbackground: rgba(var(--mdvr-accent-rgb), 0.08) !important;\nbox-shadow: 0 0 6px rgba(var(--mdvr-accent-rgb), 0.2) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"]:checked,\nli.task-list-item input[type=\"checkbox\"]:checked) {\nbackground: var(--mdvr-checkbox-checked) !important;\nborder-color: var(--mdvr-checkbox-checked) !important;\nbox-shadow: 0 0 8px rgba(var(--mdvr-accent-rgb), 0.45) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"]:checked)::after,\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li.task-list-item input[type=\"checkbox\"]:checked)::after {\ncontent: \"\" !important;\nwidth: 8px !important;\nheight: 4.5px !important;\nborder-left: 2px solid var(--mdvr-check-mark) !important;\nborder-bottom: 2px solid var(--mdvr-check-mark) !important;\ntransform: rotate(-45deg) translate(0.5px, -0.5px) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li:has(input[type=\"checkbox\"]:checked)) {\ncolor: var(--dsw-alias-label-secondary) !important;\nopacity: 0.8;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote) {\nmargin: 1.1em 0 !important;\npadding: var(--mdvr-pad-quote) !important;\nborder-left: var(--mdvr-border-quote) solid var(--mdvr-quote-border) !important;\nborder-radius: 0 10px 10px 0 !important;\nbackground: var(--mdvr-quote-bg) !important;\ncolor: var(--dsw-alias-label-primary) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote p:first-child) { margin-top: 0 !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote p:last-child) { margin-bottom: 0 !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote blockquote) {\nmargin: 0.5em 0;\nborder-left-color: var(--mdvr-h3);\nbackground: var(--mdvr-accent-soft);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(hr) {\nborder: none !important;\nheight: 1px !important;\nbackground: linear-gradient(90deg, transparent, var(--mdvr-accent-faint), transparent) !important;\nmargin: 1.8em 0 !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(a) {\ncolor: var(--mdvr-link) !important;\ntext-decoration: none !important;\nborder-bottom: 1.5px solid transparent !important;\ntransition: all 0.2s ease !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(a:hover) {\ncolor: var(--mdvr-link-hover) !important;\nborder-bottom-color: var(--mdvr-link-hover) !important;\ntext-decoration: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where([class*=\"fileMention\"]) {\ncolor: var(--mdvr-link) !important;\ntext-decoration: none !important;\nborder-bottom: 1.5px solid transparent !important;\ntransition: all 0.2s ease !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where([class*=\"fileMention\"]:hover) {\ncolor: var(--mdvr-link-hover) !important;\nborder-bottom-color: var(--mdvr-link-hover) !important;\ntext-decoration: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(img) {\nmax-width: 100%;\nborder-radius: var(--mdvr-radius-table);\nbox-shadow: 0 0 0 1px var(--dsw-alias-border-l1), var(--mdvr-shadow-img-drop);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::selection {\nbackground: var(--mdvr-selection-bg) !important;\ncolor: var(--mdvr-selection-text) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar { width: var(--mdvr-scrollbar-size); height: var(--mdvr-scrollbar-size); }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar-thumb {\nbackground: var(--mdvr-accent-faint);\nborder-radius: 3px;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar-thumb:hover { background: var(--mdvr-accent); }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar-track { background: transparent; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(a:focus-visible, input:focus-visible) {\noutline: var(--mdvr-focus-width) solid var(--mdvr-accent) !important;\noutline-offset: var(--mdvr-focus-offset) !important;\n}"},{"id":"high-visibility","name":"高清晰","group":"palette","desc":"只换配色","swatch":["#007AD9","#F2F7FC","#0F172A"],"css":":is(.mdc-doc, body [class*=\"_editorMd\"]) {\n--mdvr-mm: 2;\n--mdvr-lineheight-body: 1.6;\n--mdvr-lineheight-list: 1.65;\n--mdvr-lineheight-heading: 1.25;\n--mdvr-lineheight-code: 1.45;\n--mdvr-para-gap: 0.45em;\n--mdvr-para-letterspacing: 0.01em;\n--mdvr-heading-gap-top: 1.7em;\n--mdvr-heading-gap-bottom: 0.55em;\n--mdvr-heading-letterspacing: -0.01em;\n--mdvr-h1-size: 1.9em;\n--mdvr-h2-size: 1.45em;\n--mdvr-h3-size: 1.25em;\n--mdvr-h4-size: 1.1em;\n--mdvr-h5-size: 1.0em;\n--mdvr-h6-size: 0.88em;\n--mdvr-list-gap: 0.8em;\n--mdvr-li-gap: 0.35em;\n--mdvr-mark-font-size: 0.95em;\n--mdvr-list-pad: 1.6em;\n--mdvr-list-pad-nested: 1.2em;\n--mdvr-radius-card: 8px;\n--mdvr-radius-chip: 4.5px;\n--mdvr-radius-table: 10px;\n--mdvr-radius-check: 4px;\n--mdvr-border-code: 1px;\n--mdvr-ribbon-code: 3.5px;\n--mdvr-border-quote: 4px;\n--mdvr-gap-block: 0.8em;\n--mdvr-pad-pre: 8px 12px;\n--mdvr-pad-code-inline: 0.15em 0.38em;\n--mdvr-pad-cell: 0.68em 1em;\n--mdvr-pad-quote: 0.6em 1.1em;\n--mdvr-code-size: 0.85em;\n--mdvr-table-size: 0.9em;\n--mdvr-scrollbar-size: 6px;\n--mdvr-focus-width: 2px;\n--mdvr-focus-offset: 3px;\n--mdvr-supsub-size: 0.76em;\n--mdvr-check-mark: #FFFFFF;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) {\n--dsw-alias-bg-base: #F4F6F9;\n--dsw-alias-bg-layer-1: #FFFFFF;\n--dsw-alias-bg-layer-2: #E8EDF2;\n--dsw-alias-bg-overlay: #FFFFFF;\n--dsw-alias-border-l1: #9CA8B4;\n--dsw-alias-border-l2: #8D99A6;\n--dsw-alias-brand-primary: #007AD9;\n--dsw-alias-label-primary: #11161B;\n--dsw-alias-label-secondary: #556473;\n--dsw-alias-state-error-primary: #D63939;\n--dsw-alias-state-idle-primary: #8C959F;\n--dsw-alias-state-success-primary: #1F883D;\n--dsw-alias-state-warn-primary: #B07200;\n--dsw-specific-sidebar-fill: #EAEFF4;\n--mdvr-h1: #007AD9;\n--mdvr-h2: #1F883D;\n--mdvr-h3: #8250DF;\n--mdvr-h4: #B07200;\n--mdvr-h5: #057A55;\n--mdvr-h6: #57606A;\n--mdvr-strong: #0A0D10;\n--mdvr-italic: #007AD9;\n--mdvr-bold-italic: #007AD9;\n--mdvr-link: #007AD9;\n--mdvr-link-hover: #005699;\n--mdvr-highlight: #B07200;\n--mdvr-highlight-soft: #FFF3D6;\n--mdvr-subsup: #007AD9;\n--mdvr-del: #8C959F;\n--mdvr-accent: #007AD9;\n--mdvr-accent-text: #005699;\n--mdvr-accent-soft: #EBF5FF;\n--mdvr-accent-faint: #B6DEFF;\n--mdvr-accent-fainter: #D9EFFF;\n--mdvr-accent-rgb: 0, 122, 217;\n--mdvr-quote-border: #007AD9;\n--mdvr-quote-bg: #F0F6FC;\n--mdvr-code-border: #95A1AE;\n--mdvr-table-head-bg: #EAEFF5;\n--mdvr-table-head-text: #005699;\n--mdvr-bullet-l1: #007AD9;\n--mdvr-bullet-l2: #1F883D;\n--mdvr-bullet-l3: #B07200;\n--mdvr-checkbox-checked: #007AD9;\n--hl-keyword: #CF222E;\n--hl-string: #116329;\n--hl-number: #0550AE;\n--hl-property: #953800;\n--hl-function: #8250DF;\n--hl-comment: #6E7781;\n--shiki-token-keyword: var(--hl-keyword);\n--shiki-token-string: var(--hl-string);\n--shiki-token-string-expression: var(--hl-string);\n--shiki-token-constant: var(--hl-number);\n--shiki-token-function: var(--hl-function);\n--shiki-token-comment: var(--hl-comment);\n--shiki-token-parameter: var(--hl-property);\n--shiki-token-punctuation: var(--dsw-alias-label-secondary);\n--shiki-token-link: var(--mdvr-link);\n--mdvr-inline-code-bg: #E8EDF2;\n--mdvr-inline-code-text: #005699;\n--mdvr-selection-bg: rgba(0, 122, 217, 0.35);\n--mdvr-selection-text: #00457D;\n--mdvr-shadow-code-inline: 0 1px 2px rgba(0, 122, 217, 0.35);\n--mdvr-shadow-kbd: 0 2px 4px rgba(0, 122, 217, 0.3);\n--mdvr-shadow-img-drop: 0 8px 20px rgba(0, 122, 217, 0.25);\n}\nbody[data-ds-dark-theme] :is(.mdc-doc, body [class*=\"_editorMd\"]) {\n--dsw-alias-bg-base: #14171A;\n--dsw-alias-bg-layer-1: #1E2328;\n--dsw-alias-bg-layer-2: #0E1012;\n--dsw-alias-bg-overlay: #252B31;\n--dsw-alias-border-l1: #38424B;\n--dsw-alias-border-l2: #4F5D6B;\n--dsw-alias-brand-primary: #38A9FF;\n--dsw-alias-label-primary: #F0F4F8;\n--dsw-alias-label-secondary: #9DB0C0;\n--dsw-alias-state-error-primary: #FF5C5C;\n--dsw-alias-state-idle-primary: #546E7A;\n--dsw-alias-state-success-primary: #3DDC84;\n--dsw-alias-state-warn-primary: #FFB300;\n--dsw-specific-sidebar-fill: #0E1012;\n--mdvr-h1: #38A9FF;\n--mdvr-h2: #3DDC84;\n--mdvr-h3: #FFA726;\n--mdvr-h4: #4DD0E1;\n--mdvr-h5: #B0BEC5;\n--mdvr-h6: #78909C;\n--mdvr-strong: #FFD54F;\n--mdvr-italic: #4DD0E1;\n--mdvr-bold-italic: #38A9FF;\n--mdvr-link: #38A9FF;\n--mdvr-link-hover: #80D8FF;\n--mdvr-highlight: #FFE082;\n--mdvr-highlight-soft: #372E14;\n--mdvr-subsup: #38A9FF;\n--mdvr-del: #546E7A;\n--mdvr-accent: #38A9FF;\n--mdvr-accent-text: #70BFFF;\n--mdvr-accent-soft: #122B40;\n--mdvr-accent-faint: #1C5480;\n--mdvr-accent-fainter: #163E5E;\n--mdvr-accent-rgb: 56, 169, 255;\n--mdvr-quote-border: #38A9FF;\n--mdvr-quote-bg: #18232C;\n--mdvr-code-border: #2C567A;\n--mdvr-table-head-bg: #1C2630;\n--mdvr-table-head-text: #70BFFF;\n--mdvr-bullet-l1: #38A9FF;\n--mdvr-bullet-l2: #3DDC84;\n--mdvr-bullet-l3: #FFA726;\n--mdvr-checkbox-checked: #38A9FF;\n--hl-keyword: #FF6E97;\n--hl-string: #3DDC84;\n--hl-number: #FFB300;\n--hl-property: #4DD0E1;\n--hl-function: #38A9FF;\n--hl-comment: #78909C;\n--shiki-token-keyword: var(--hl-keyword);\n--shiki-token-string: var(--hl-string);\n--shiki-token-string-expression: var(--hl-string);\n--shiki-token-constant: var(--hl-number);\n--shiki-token-function: var(--hl-function);\n--shiki-token-comment: var(--hl-comment);\n--shiki-token-parameter: var(--hl-property);\n--shiki-token-punctuation: var(--dsw-alias-label-secondary);\n--shiki-token-link: var(--mdvr-link);\n--mdvr-inline-code-bg: #0E1012;\n--mdvr-inline-code-text: #70BFFF;\n--mdvr-selection-bg: rgba(56, 169, 255, 0.35);\n--mdvr-selection-text: #F0F4F8;\n--mdvr-shadow-code-inline: 0 1px 2px rgba(0, 0, 0, 0.45);\n--mdvr-shadow-kbd: 0 2px 4px rgba(0, 0, 0, 0.45);\n--mdvr-shadow-img-drop: 0 8px 20px rgba(0, 0, 0, 0.45);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) {\ncolor: var(--dsw-alias-label-primary);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h1, h2, h3, h4, h5, h6) {\nline-height: var(--mdvr-lineheight-heading) !important;\nfont-weight: 700 !important;\nmargin-top: var(--mdvr-heading-gap-top) !important;\nmargin-bottom: var(--mdvr-heading-gap-bottom) !important;\nletter-spacing: var(--mdvr-heading-letterspacing) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h1) {\nfont-size: var(--mdvr-h1-size) !important;\ncolor: var(--mdvr-h1) !important;\npadding-bottom: 0.3em;\nborder-bottom: 1.5px solid var(--mdvr-accent-faint) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h2) { font-size: var(--mdvr-h2-size) !important; color: var(--mdvr-h2) !important; padding-bottom: 0.15em; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h3) { font-size: var(--mdvr-h3-size) !important; color: var(--mdvr-h3) !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h4) { font-size: var(--mdvr-h4-size) !important; color: var(--mdvr-h4) !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h5) { font-size: var(--mdvr-h5-size) !important; color: var(--mdvr-h5) !important; font-weight: 600 !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h6) {\nfont-size: var(--mdvr-h6-size) !important;\ncolor: var(--mdvr-h6) !important;\nfont-weight: 600 !important;\ntext-transform: uppercase;\nletter-spacing: 0.05em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h1, h2, h3, h4, h5, h6) + :where(p, ul, ol, blockquote, div) {\nmargin-top: 0.2em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(p) {\nmargin: var(--mdvr-para-gap) 0 !important;\nline-height: var(--mdvr-lineheight-body) !important;\ncolor: var(--dsw-alias-label-primary) !important;\nletter-spacing: var(--mdvr-para-letterspacing) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(strong, b) {\nfont-weight: 700 !important;\ncolor: var(--mdvr-strong) !important;\nletter-spacing: var(--mdvr-para-letterspacing);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(em, i) {\ncolor: var(--mdvr-italic) !important;\nfont-style: italic !important;\npadding-inline: 0.05em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(strong em, em strong, b i, i b) {\ncolor: var(--mdvr-bold-italic) !important;\nfont-weight: 700 !important;\nfont-style: italic !important;\npadding-inline: 0.05em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(del, s) {\ncolor: var(--mdvr-del) !important;\ntext-decoration: line-through 1.5px var(--mdvr-accent) !important;\nopacity: 0.65;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(sup, sub) {\nfont-size: var(--mdvr-supsub-size) !important;\nline-height: 0 !important;\nvertical-align: baseline;\nposition: relative;\ncolor: var(--mdvr-subsup) !important;\nfont-weight: 700 !important;\npadding: 0 0.1em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(sup) { top: -0.45em; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(sub) { bottom: -0.25em; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(var) {\nfont-style: italic;\ncolor: var(--mdvr-subsup) !important;\nfont-weight: 700;\npadding: 0 0.15em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.katex, .MathJax, .math-inline, span.math, mjx-container) {\ncolor: var(--mdvr-subsup) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block) {\nposition: relative !important;\nbackground: var(--dsw-alias-bg-layer-2) !important;\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l1) !important;\nborder-left: var(--mdvr-ribbon-code) solid var(--mdvr-accent) !important;\nborder-radius: 0 var(--mdvr-radius-card) var(--mdvr-radius-card) 0 !important;\nmargin: var(--mdvr-gap-block) 0 !important;\npadding: 0 !important;\noverflow: hidden !important;\nbox-shadow: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block > div:not(:first-child)) {\nbackground: transparent !important;\nborder: none !important;\nmargin: 0 !important;\npadding: 0 !important;\nborder-radius: 0 !important;\nbox-shadow: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block > div:first-child) {\nbackground: rgba(var(--mdvr-accent-rgb), 0.04) !important;\nborder-bottom: 1px solid var(--dsw-alias-border-l1) !important;\nmin-height: 28px !important;\npadding: 2px 12px !important;\ndisplay: flex !important;\nalign-items: center !important;\nbox-sizing: border-box !important;\nwidth: 100% !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block > div:first-child > div) {\nbackground: transparent !important;\nborder: none !important;\ndisplay: flex !important;\nalign-items: center !important;\nwidth: 100% !important;\npadding: 0 !important;\nmargin: 0 !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block [data-code-block-banner] > :first-child) {\ncolor: var(--mdvr-accent) !important;\nfont-weight: 700 !important;\nfont-size: 0.75em !important;\nletter-spacing: 0.04em !important;\ntext-transform: uppercase !important;\nmargin-right: auto !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block button) {\nmargin-left: auto !important;\npadding: 0 8px !important;\nheight: 18px !important;\nfont-size: 0.75em !important;\ncolor: var(--dsw-alias-label-secondary) !important;\nbackground: transparent !important;\nborder: none !important;\nborder-radius: 20px !important;\ncursor: pointer !important;\ntransition: all 0.2s ease !important;\ndisplay: flex !important;\nalign-items: center !important;\njustify-content: center !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block button:hover) {\ncolor: var(--mdvr-accent) !important;\nbackground: rgba(var(--mdvr-accent-rgb), 0.12) !important;\nbox-shadow: 0 0 6px rgba(var(--mdvr-accent-rgb), 0.15) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block pre) {\nbackground: transparent !important;\nborder: none !important;\nborder-radius: 0 !important;\nmargin: 0 !important;\npadding: var(--mdvr-pad-pre) !important;\nbox-shadow: none !important;\noverflow-x: auto !important;\nfont-size: var(--mdvr-code-size) !important;\nline-height: var(--mdvr-lineheight-code) !important;\nfont-variant-ligatures: normal;\ntab-size: 2;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(pre) {\nbackground: var(--dsw-alias-bg-layer-2);\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l1);\nborder-left: var(--mdvr-ribbon-code) solid var(--mdvr-accent);\nborder-radius: 0 var(--mdvr-radius-card) var(--mdvr-radius-card) 0;\nmargin: var(--mdvr-gap-block) 0;\npadding: var(--mdvr-pad-pre);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(pre code) {\nbackground: transparent !important;\nborder: none !important;\npadding: 0 !important;\nmargin: 0 !important;\ncolor: var(--dsw-alias-label-primary) !important;\nfont-size: inherit !important;\nfont-weight: normal !important;\nwhite-space: pre !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(code:not(pre code), samp) {\nfont-size: var(--mdvr-code-size) !important;\ndisplay: inline !important;\nbox-decoration-break: clone !important;\n-webkit-box-decoration-break: clone !important;\npadding: var(--mdvr-pad-code-inline) !important;\nmargin: 0 0.15em !important;\nvertical-align: baseline !important;\nline-height: inherit !important;\nbackground: var(--mdvr-inline-code-bg) !important;\ncolor: var(--mdvr-inline-code-text) !important;\nborder: var(--mdvr-border-code) solid var(--mdvr-code-border) !important;\nborder-radius: var(--mdvr-radius-chip) !important;\nfont-weight: 600 !important;\nbox-shadow: var(--mdvr-shadow-code-inline) !important;\nwhite-space: break-spaces;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(kbd) {\nfont-size: 0.82em !important;\ndisplay: inline !important;\nbox-decoration-break: clone !important;\n-webkit-box-decoration-break: clone !important;\npadding: 0.12em 0.4em !important;\nmargin: 0 0.15em !important;\nvertical-align: baseline !important;\nline-height: inherit !important;\nbackground: var(--dsw-alias-bg-layer-2);\ncolor: var(--dsw-alias-label-primary);\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l2);\nborder-bottom: 2px solid var(--mdvr-accent-faint);\nborder-radius: var(--mdvr-radius-chip);\nbox-shadow: var(--mdvr-shadow-kbd);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(table) {\ndisplay: table !important;\nwidth: 100% !important;\nborder-collapse: separate !important;\nborder-spacing: 0 !important;\nmargin: 1.1em 0 !important;\nborder-radius: var(--mdvr-radius-table) !important;\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l1) !important;\nbackground: var(--dsw-alias-bg-layer-1) !important;\noverflow: hidden !important;\nfont-size: var(--mdvr-table-size) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(th, td) {\npadding: var(--mdvr-pad-cell) !important;\nvertical-align: middle !important;\ntext-align: left !important;\nborder-bottom: 1px solid var(--dsw-alias-border-l1) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(th) {\nbackground: var(--mdvr-table-head-bg) !important;\ncolor: var(--mdvr-table-head-text) !important;\nfont-weight: 700 !important;\nborder-bottom: 1.5px solid var(--dsw-alias-border-l2) !important;\nletter-spacing: 0.02em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(tr:last-child td) { border-bottom: none !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(tbody tr:hover) { background: rgba(var(--mdvr-accent-rgb), 0.04) !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li::before, ol > li::before) {\ncontent: none !important;\nposition: static !important;\nleft: auto !important;\ntop: auto !important;\nwidth: auto !important;\nheight: auto !important;\nmargin: 0 !important;\npadding: 0 !important;\nbackground: transparent !important;\nborder: none !important;\nborder-radius: 0 !important;\nbox-shadow: none !important;\ntransform: none !important;\nopacity: 1 !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul, ol) {\nmargin: var(--mdvr-list-gap) 0 !important;\ncolor: var(--dsw-alias-label-primary) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li) {\nmargin: var(--mdvr-li-gap) 0 !important;\nline-height: var(--mdvr-lineheight-list) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li p:first-child) { display: inline !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li > ul, li > ol) {\nmargin: 0.2em 0 0.3em !important;\npadding-left: var(--mdvr-list-pad-nested) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li)::marker {\ncolor: var(--mdvr-bullet-l1) !important;\nfont-size: var(--mdvr-mark-font-size) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li > ul > li)::marker {\ncolor: var(--mdvr-bullet-l2) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li > ul > li > ul > li)::marker {\ncolor: var(--mdvr-bullet-l3) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ol > li)::marker {\ncolor: var(--mdvr-bullet-l1) !important;\nfont-size: 0.82em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ol > li > ol > li)::marker {\ncolor: var(--mdvr-bullet-l2) !important;\nfont-size: 0.82em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ol > li > ol > li > ol > li)::marker {\ncolor: var(--mdvr-bullet-l3) !important;\nfont-size: 0.82em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(:not(li) > ul, :not(li) > ol) {\npadding-left: var(--mdvr-list-pad) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li.task-list-item, li:has(input[type=\"checkbox\"])) {\nlist-style-type: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"],\nli.task-list-item input[type=\"checkbox\"]) {\nappearance: none !important;\n-webkit-appearance: none !important;\nwidth: 15px !important;\nheight: 15px !important;\nmargin: 0 0.5em 0 0 !important;\nvertical-align: middle !important;\nborder-radius: var(--mdvr-radius-check) !important;\nbackground: var(--dsw-alias-bg-layer-2) !important;\nborder: 1.5px solid var(--dsw-alias-border-l2) !important;\ncursor: pointer !important;\ndisplay: inline-grid !important;\nplace-content: center !important;\ntransition: all 0.2s ease !important;\nposition: relative !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"]:hover,\nli.task-list-item input[type=\"checkbox\"]:hover) {\nborder-color: var(--mdvr-accent) !important;\nbackground: rgba(var(--mdvr-accent-rgb), 0.08) !important;\nbox-shadow: 0 0 6px rgba(var(--mdvr-accent-rgb), 0.2) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"]:checked,\nli.task-list-item input[type=\"checkbox\"]:checked) {\nbackground: var(--mdvr-checkbox-checked) !important;\nborder-color: var(--mdvr-checkbox-checked) !important;\nbox-shadow: 0 0 8px rgba(var(--mdvr-accent-rgb), 0.45) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"]:checked)::after,\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li.task-list-item input[type=\"checkbox\"]:checked)::after {\ncontent: \"\" !important;\nwidth: 8px !important;\nheight: 4.5px !important;\nborder-left: 2px solid var(--mdvr-check-mark) !important;\nborder-bottom: 2px solid var(--mdvr-check-mark) !important;\ntransform: rotate(-45deg) translate(0.5px, -0.5px) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li:has(input[type=\"checkbox\"]:checked)) {\ncolor: var(--dsw-alias-label-secondary) !important;\nopacity: 0.8;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote) {\nmargin: 1.1em 0 !important;\npadding: var(--mdvr-pad-quote) !important;\nborder-left: var(--mdvr-border-quote) solid var(--mdvr-quote-border) !important;\nborder-radius: 0 10px 10px 0 !important;\nbackground: var(--mdvr-quote-bg) !important;\ncolor: var(--dsw-alias-label-primary) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote p:first-child) { margin-top: 0 !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote p:last-child) { margin-bottom: 0 !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote blockquote) {\nmargin: 0.5em 0;\nborder-left-color: var(--mdvr-h3);\nbackground: var(--mdvr-accent-soft);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(hr) {\nborder: none !important;\nheight: 1px !important;\nbackground: linear-gradient(90deg, transparent, var(--mdvr-accent-faint), transparent) !important;\nmargin: 1.8em 0 !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(a) {\ncolor: var(--mdvr-link) !important;\ntext-decoration: none !important;\nborder-bottom: 1.5px solid transparent !important;\ntransition: all 0.2s ease !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(a:hover) {\ncolor: var(--mdvr-link-hover) !important;\nborder-bottom-color: var(--mdvr-link-hover) !important;\ntext-decoration: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where([class*=\"fileMention\"]) {\ncolor: var(--mdvr-link) !important;\ntext-decoration: none !important;\nborder-bottom: 1.5px solid transparent !important;\ntransition: all 0.2s ease !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where([class*=\"fileMention\"]:hover) {\ncolor: var(--mdvr-link-hover) !important;\nborder-bottom-color: var(--mdvr-link-hover) !important;\ntext-decoration: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(img) {\nmax-width: 100%;\nborder-radius: var(--mdvr-radius-table);\nbox-shadow: 0 0 0 1px var(--dsw-alias-border-l1), var(--mdvr-shadow-img-drop);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::selection {\nbackground: var(--mdvr-selection-bg) !important;\ncolor: var(--mdvr-selection-text) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar { width: var(--mdvr-scrollbar-size); height: var(--mdvr-scrollbar-size); }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar-thumb {\nbackground: var(--mdvr-accent-faint);\nborder-radius: 3px;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar-thumb:hover { background: var(--mdvr-accent); }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar-track { background: transparent; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(a:focus-visible, input:focus-visible) {\noutline: var(--mdvr-focus-width) solid var(--mdvr-accent) !important;\noutline-offset: var(--mdvr-focus-offset) !important;\n}"},{"id":"pine-smoke-ink","name":"松烟墨黛","group":"palette","desc":"只换配色","swatch":["#B23D35","#F6F1E7","#3F4A5C"],"css":":is(.mdc-doc, body [class*=\"_editorMd\"]) {\n--mdvr-mm: 2;\n--mdvr-lineheight-body: 1.6;\n--mdvr-lineheight-list: 1.65;\n--mdvr-lineheight-heading: 1.25;\n--mdvr-lineheight-code: 1.45;\n--mdvr-para-gap: 0.45em;\n--mdvr-para-letterspacing: 0.01em;\n--mdvr-heading-gap-top: 1.7em;\n--mdvr-heading-gap-bottom: 0.55em;\n--mdvr-heading-letterspacing: -0.01em;\n--mdvr-h1-size: 1.9em;\n--mdvr-h2-size: 1.45em;\n--mdvr-h3-size: 1.25em;\n--mdvr-h4-size: 1.1em;\n--mdvr-h5-size: 1.0em;\n--mdvr-h6-size: 0.88em;\n--mdvr-list-gap: 0.8em;\n--mdvr-li-gap: 0.35em;\n--mdvr-mark-font-size: 0.95em;\n--mdvr-list-pad: 1.6em;\n--mdvr-list-pad-nested: 1.2em;\n--mdvr-radius-card: 8px;\n--mdvr-radius-chip: 4.5px;\n--mdvr-radius-table: 10px;\n--mdvr-radius-check: 4px;\n--mdvr-border-code: 1px;\n--mdvr-ribbon-code: 3.5px;\n--mdvr-border-quote: 4px;\n--mdvr-gap-block: 0.8em;\n--mdvr-pad-pre: 8px 12px;\n--mdvr-pad-code-inline: 0.15em 0.38em;\n--mdvr-pad-cell: 0.68em 1em;\n--mdvr-pad-quote: 0.6em 1.1em;\n--mdvr-code-size: 0.85em;\n--mdvr-table-size: 0.9em;\n--mdvr-scrollbar-size: 6px;\n--mdvr-focus-width: 2px;\n--mdvr-focus-offset: 3px;\n--mdvr-supsub-size: 0.76em;\n--mdvr-check-mark: #FFFFFF;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) {\n--dsw-alias-bg-base: #FAF7F2;\n--dsw-alias-bg-layer-1: #FFFFFF;\n--dsw-alias-bg-layer-2: #F2ECE4;\n--dsw-alias-bg-overlay: #FFFFFF;\n--dsw-alias-border-l1: #C1AA90;\n--dsw-alias-border-l2: #AF9783;\n--dsw-alias-brand-primary: #B23D35;\n--dsw-alias-label-primary: #24201D;\n--dsw-alias-label-secondary: #6E6862;\n--dsw-alias-state-error-primary: #B23D35;\n--dsw-alias-state-idle-primary: #9C9791;\n--dsw-alias-state-success-primary: #4A7A61;\n--dsw-alias-state-warn-primary: #B87E3B;\n--dsw-specific-sidebar-fill: #F4EFEA;\n--mdvr-h1: #B23D35;\n--mdvr-h2: #4A7A61;\n--mdvr-h3: #4E6E85;\n--mdvr-h4: #B87E3B;\n--mdvr-h5: #5E6D59;\n--mdvr-h6: #70757B;\n--mdvr-strong: #1A1715;\n--mdvr-italic: #4A7A61;\n--mdvr-bold-italic: #B23D35;\n--mdvr-link: #3B728C;\n--mdvr-link-hover: #B23D35;\n--mdvr-highlight: #8A4F1D;\n--mdvr-highlight-soft: #F7EBD9;\n--mdvr-subsup: #4E6E85;\n--mdvr-del: #9C9791;\n--mdvr-accent: #B23D35;\n--mdvr-accent-text: #8C2922;\n--mdvr-accent-soft: #F9EBEA;\n--mdvr-accent-faint: #DDA29E;\n--mdvr-accent-fainter: #EECAC7;\n--mdvr-accent-rgb: 178, 61, 53;\n--mdvr-quote-border: #B23D35;\n--mdvr-quote-bg: #F7F0ED;\n--mdvr-code-border: #C0988D;\n--mdvr-table-head-bg: #F5EAE8;\n--mdvr-table-head-text: #7A241E;\n--mdvr-bullet-l1: #B23D35;\n--mdvr-bullet-l2: #4E6E85;\n--mdvr-bullet-l3: #4A7A61;\n--mdvr-checkbox-checked: #B23D35;\n--hl-keyword: #4E6E85;\n--hl-string: #4A7A61;\n--hl-number: #B87E3B;\n--hl-property: #9C5B42;\n--hl-function: #B23D35;\n--hl-comment: #8A857F;\n--shiki-token-keyword: var(--hl-keyword);\n--shiki-token-string: var(--hl-string);\n--shiki-token-string-expression: var(--hl-string);\n--shiki-token-constant: var(--hl-number);\n--shiki-token-function: var(--hl-function);\n--shiki-token-comment: var(--hl-comment);\n--shiki-token-parameter: var(--hl-property);\n--shiki-token-punctuation: var(--dsw-alias-label-secondary);\n--shiki-token-link: var(--mdvr-link);\n--mdvr-inline-code-bg: #F2ECE4;\n--mdvr-inline-code-text: #8C2922;\n--mdvr-selection-bg: rgba(178, 61, 53, 0.35);\n--mdvr-selection-text: #8C2922;\n--mdvr-shadow-code-inline: 0 1px 2px rgba(78, 110, 133, 0.35);\n--mdvr-shadow-kbd: 0 2px 4px rgba(78, 110, 133, 0.3);\n--mdvr-shadow-img-drop: 0 8px 20px rgba(78, 110, 133, 0.25);\n}\nbody[data-ds-dark-theme] :is(.mdc-doc, body [class*=\"_editorMd\"]) {\n--dsw-alias-bg-base: #141618;\n--dsw-alias-bg-layer-1: #1B1E21;\n--dsw-alias-bg-layer-2: #101214;\n--dsw-alias-bg-overlay: #23272B;\n--dsw-alias-border-l1: #2B3036;\n--dsw-alias-border-l2: #3E454D;\n--dsw-alias-brand-primary: #C34A42;\n--dsw-alias-label-primary: #D8D6D0;\n--dsw-alias-label-secondary: #8B9096;\n--dsw-alias-state-error-primary: #C34A42;\n--dsw-alias-state-idle-primary: #5C6269;\n--dsw-alias-state-success-primary: #5E8B72;\n--dsw-alias-state-warn-primary: #C99355;\n--dsw-specific-sidebar-fill: #101214;\n--mdvr-h1: #D2584E;\n--mdvr-h2: #7AA68F;\n--mdvr-h3: #7592A8;\n--mdvr-h4: #D39E62;\n--mdvr-h5: #8C9987;\n--mdvr-h6: #70757B;\n--mdvr-strong: #E6D7B8;\n--mdvr-italic: #A3B899;\n--mdvr-bold-italic: #D2584E;\n--mdvr-link: #82AAB8;\n--mdvr-link-hover: #D2584E;\n--mdvr-highlight: #F5D399;\n--mdvr-highlight-soft: #38291F;\n--mdvr-subsup: #88A6B8;\n--mdvr-del: #5C6269;\n--mdvr-accent: #C34A42;\n--mdvr-accent-text: #E57368;\n--mdvr-accent-soft: #291B1A;\n--mdvr-accent-faint: #5E2A27;\n--mdvr-accent-fainter: #3E1E1C;\n--mdvr-accent-rgb: 195, 74, 66;\n--mdvr-quote-border: #C34A42;\n--mdvr-quote-bg: #1C1919;\n--mdvr-code-border: #442F2D;\n--mdvr-table-head-bg: #201D1E;\n--mdvr-table-head-text: #E57368;\n--mdvr-bullet-l1: #C34A42;\n--mdvr-bullet-l2: #7592A8;\n--mdvr-bullet-l3: #7AA68F;\n--mdvr-checkbox-checked: #C34A42;\n--hl-keyword: #82AAB8;\n--hl-string: #7AA68F;\n--hl-number: #D39E62;\n--hl-property: #C9886E;\n--hl-function: #C34A42;\n--hl-comment: #5C6269;\n--shiki-token-keyword: var(--hl-keyword);\n--shiki-token-string: var(--hl-string);\n--shiki-token-string-expression: var(--hl-string);\n--shiki-token-constant: var(--hl-number);\n--shiki-token-function: var(--hl-function);\n--shiki-token-comment: var(--hl-comment);\n--shiki-token-parameter: var(--hl-property);\n--shiki-token-punctuation: var(--dsw-alias-label-secondary);\n--shiki-token-link: var(--mdvr-link);\n--mdvr-inline-code-bg: #0E1113;\n--mdvr-inline-code-text: #E57368;\n--mdvr-selection-bg: rgba(195, 74, 66, 0.4);\n--mdvr-selection-text: #E6D7B8;\n--mdvr-shadow-code-inline: 0 1px 2px rgba(0, 0, 0, 0.45);\n--mdvr-shadow-kbd: 0 2px 4px rgba(0, 0, 0, 0.45);\n--mdvr-shadow-img-drop: 0 8px 20px rgba(0, 0, 0, 0.45);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) {\ncolor: var(--dsw-alias-label-primary);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h1, h2, h3, h4, h5, h6) {\nline-height: var(--mdvr-lineheight-heading) !important;\nfont-weight: 700 !important;\nmargin-top: var(--mdvr-heading-gap-top) !important;\nmargin-bottom: var(--mdvr-heading-gap-bottom) !important;\nletter-spacing: var(--mdvr-heading-letterspacing) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h1) {\nfont-size: var(--mdvr-h1-size) !important;\ncolor: var(--mdvr-h1) !important;\npadding-bottom: 0.3em;\nborder-bottom: 1.5px solid var(--mdvr-accent-faint) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h2) { font-size: var(--mdvr-h2-size) !important; color: var(--mdvr-h2) !important; padding-bottom: 0.15em; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h3) { font-size: var(--mdvr-h3-size) !important; color: var(--mdvr-h3) !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h4) { font-size: var(--mdvr-h4-size) !important; color: var(--mdvr-h4) !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h5) { font-size: var(--mdvr-h5-size) !important; color: var(--mdvr-h5) !important; font-weight: 600 !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h6) {\nfont-size: var(--mdvr-h6-size) !important;\ncolor: var(--mdvr-h6) !important;\nfont-weight: 600 !important;\ntext-transform: uppercase;\nletter-spacing: 0.05em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(h1, h2, h3, h4, h5, h6) + :where(p, ul, ol, blockquote, div) {\nmargin-top: 0.2em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(p) {\nmargin: var(--mdvr-para-gap) 0 !important;\nline-height: var(--mdvr-lineheight-body) !important;\ncolor: var(--dsw-alias-label-primary) !important;\nletter-spacing: var(--mdvr-para-letterspacing) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(strong, b) {\nfont-weight: 700 !important;\ncolor: var(--mdvr-strong) !important;\nletter-spacing: var(--mdvr-para-letterspacing);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(em, i) {\ncolor: var(--mdvr-italic) !important;\nfont-style: italic !important;\npadding-inline: 0.05em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(strong em, em strong, b i, i b) {\ncolor: var(--mdvr-bold-italic) !important;\nfont-weight: 700 !important;\nfont-style: italic !important;\npadding-inline: 0.05em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(del, s) {\ncolor: var(--mdvr-del) !important;\ntext-decoration: line-through 1.5px var(--mdvr-accent) !important;\nopacity: 0.65;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(sup, sub) {\nfont-size: var(--mdvr-supsub-size) !important;\nline-height: 0 !important;\nvertical-align: baseline;\nposition: relative;\ncolor: var(--mdvr-subsup) !important;\nfont-weight: 700 !important;\npadding: 0 0.1em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(sup) { top: -0.45em; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(sub) { bottom: -0.25em; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(var) {\nfont-style: italic;\ncolor: var(--mdvr-subsup) !important;\nfont-weight: 700;\npadding: 0 0.15em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.katex, .MathJax, .math-inline, span.math, mjx-container) {\ncolor: var(--mdvr-subsup) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block) {\nposition: relative !important;\nbackground: var(--dsw-alias-bg-layer-2) !important;\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l1) !important;\nborder-left: var(--mdvr-ribbon-code) solid var(--mdvr-accent) !important;\nborder-radius: 0 var(--mdvr-radius-card) var(--mdvr-radius-card) 0 !important;\nmargin: var(--mdvr-gap-block) 0 !important;\npadding: 0 !important;\noverflow: hidden !important;\nbox-shadow: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block > div:not(:first-child)) {\nbackground: transparent !important;\nborder: none !important;\nmargin: 0 !important;\npadding: 0 !important;\nborder-radius: 0 !important;\nbox-shadow: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block > div:first-child) {\nbackground: rgba(var(--mdvr-accent-rgb), 0.04) !important;\nborder-bottom: 1px solid var(--dsw-alias-border-l1) !important;\nmin-height: 28px !important;\npadding: 2px 12px !important;\ndisplay: flex !important;\nalign-items: center !important;\nbox-sizing: border-box !important;\nwidth: 100% !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block > div:first-child > div) {\nbackground: transparent !important;\nborder: none !important;\ndisplay: flex !important;\nalign-items: center !important;\nwidth: 100% !important;\npadding: 0 !important;\nmargin: 0 !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block [data-code-block-banner] > :first-child) {\ncolor: var(--mdvr-accent) !important;\nfont-weight: 700 !important;\nfont-size: 0.75em !important;\nletter-spacing: 0.04em !important;\ntext-transform: uppercase !important;\nmargin-right: auto !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block button) {\nmargin-left: auto !important;\npadding: 0 8px !important;\nheight: 18px !important;\nfont-size: 0.75em !important;\ncolor: var(--dsw-alias-label-secondary) !important;\nbackground: transparent !important;\nborder: none !important;\nborder-radius: 20px !important;\ncursor: pointer !important;\ntransition: all 0.2s ease !important;\ndisplay: flex !important;\nalign-items: center !important;\njustify-content: center !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block button:hover) {\ncolor: var(--mdvr-accent) !important;\nbackground: rgba(var(--mdvr-accent-rgb), 0.12) !important;\nbox-shadow: 0 0 6px rgba(var(--mdvr-accent-rgb), 0.15) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(.md-code-block pre) {\nbackground: transparent !important;\nborder: none !important;\nborder-radius: 0 !important;\nmargin: 0 !important;\npadding: var(--mdvr-pad-pre) !important;\nbox-shadow: none !important;\noverflow-x: auto !important;\nfont-size: var(--mdvr-code-size) !important;\nline-height: var(--mdvr-lineheight-code) !important;\nfont-variant-ligatures: normal;\ntab-size: 2;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(pre) {\nbackground: var(--dsw-alias-bg-layer-2);\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l1);\nborder-left: var(--mdvr-ribbon-code) solid var(--mdvr-accent);\nborder-radius: 0 var(--mdvr-radius-card) var(--mdvr-radius-card) 0;\nmargin: var(--mdvr-gap-block) 0;\npadding: var(--mdvr-pad-pre);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(pre code) {\nbackground: transparent !important;\nborder: none !important;\npadding: 0 !important;\nmargin: 0 !important;\ncolor: var(--dsw-alias-label-primary) !important;\nfont-size: inherit !important;\nfont-weight: normal !important;\nwhite-space: pre !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(code:not(pre code), samp) {\nfont-size: var(--mdvr-code-size) !important;\ndisplay: inline !important;\nbox-decoration-break: clone !important;\n-webkit-box-decoration-break: clone !important;\npadding: var(--mdvr-pad-code-inline) !important;\nmargin: 0 0.15em !important;\nvertical-align: baseline !important;\nline-height: inherit !important;\nbackground: var(--mdvr-inline-code-bg) !important;\ncolor: var(--mdvr-inline-code-text) !important;\nborder: var(--mdvr-border-code) solid var(--mdvr-code-border) !important;\nborder-radius: var(--mdvr-radius-chip) !important;\nfont-weight: 600 !important;\nbox-shadow: var(--mdvr-shadow-code-inline) !important;\nwhite-space: break-spaces;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(kbd) {\nfont-size: 0.82em !important;\ndisplay: inline !important;\nbox-decoration-break: clone !important;\n-webkit-box-decoration-break: clone !important;\npadding: 0.12em 0.4em !important;\nmargin: 0 0.15em !important;\nvertical-align: baseline !important;\nline-height: inherit !important;\nbackground: var(--dsw-alias-bg-layer-2);\ncolor: var(--dsw-alias-label-primary);\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l2);\nborder-bottom: 2px solid var(--mdvr-accent-faint);\nborder-radius: var(--mdvr-radius-chip);\nbox-shadow: var(--mdvr-shadow-kbd);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(table) {\ndisplay: table !important;\nwidth: 100% !important;\nborder-collapse: separate !important;\nborder-spacing: 0 !important;\nmargin: 1.1em 0 !important;\nborder-radius: var(--mdvr-radius-table) !important;\nborder: var(--mdvr-border-code) solid var(--dsw-alias-border-l1) !important;\nbackground: var(--dsw-alias-bg-layer-1) !important;\noverflow: hidden !important;\nfont-size: var(--mdvr-table-size) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(th, td) {\npadding: var(--mdvr-pad-cell) !important;\nvertical-align: middle !important;\ntext-align: left !important;\nborder-bottom: 1px solid var(--dsw-alias-border-l1) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(th) {\nbackground: var(--mdvr-table-head-bg) !important;\ncolor: var(--mdvr-table-head-text) !important;\nfont-weight: 700 !important;\nborder-bottom: 1.5px solid var(--dsw-alias-border-l2) !important;\nletter-spacing: 0.02em;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(tr:last-child td) { border-bottom: none !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(tbody tr:hover) { background: rgba(var(--mdvr-accent-rgb), 0.04) !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li::before, ol > li::before) {\ncontent: none !important;\nposition: static !important;\nleft: auto !important;\ntop: auto !important;\nwidth: auto !important;\nheight: auto !important;\nmargin: 0 !important;\npadding: 0 !important;\nbackground: transparent !important;\nborder: none !important;\nborder-radius: 0 !important;\nbox-shadow: none !important;\ntransform: none !important;\nopacity: 1 !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul, ol) {\nmargin: var(--mdvr-list-gap) 0 !important;\ncolor: var(--dsw-alias-label-primary) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li) {\nmargin: var(--mdvr-li-gap) 0 !important;\nline-height: var(--mdvr-lineheight-list) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li p:first-child) { display: inline !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li > ul, li > ol) {\nmargin: 0.2em 0 0.3em !important;\npadding-left: var(--mdvr-list-pad-nested) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li)::marker {\ncolor: var(--mdvr-bullet-l1) !important;\nfont-size: var(--mdvr-mark-font-size) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li > ul > li)::marker {\ncolor: var(--mdvr-bullet-l2) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul > li > ul > li > ul > li)::marker {\ncolor: var(--mdvr-bullet-l3) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ol > li)::marker {\ncolor: var(--mdvr-bullet-l1) !important;\nfont-size: 0.82em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ol > li > ol > li)::marker {\ncolor: var(--mdvr-bullet-l2) !important;\nfont-size: 0.82em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ol > li > ol > li > ol > li)::marker {\ncolor: var(--mdvr-bullet-l3) !important;\nfont-size: 0.82em !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(:not(li) > ul, :not(li) > ol) {\npadding-left: var(--mdvr-list-pad) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li.task-list-item, li:has(input[type=\"checkbox\"])) {\nlist-style-type: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"],\nli.task-list-item input[type=\"checkbox\"]) {\nappearance: none !important;\n-webkit-appearance: none !important;\nwidth: 15px !important;\nheight: 15px !important;\nmargin: 0 0.5em 0 0 !important;\nvertical-align: middle !important;\nborder-radius: var(--mdvr-radius-check) !important;\nbackground: var(--dsw-alias-bg-layer-2) !important;\nborder: 1.5px solid var(--dsw-alias-border-l2) !important;\ncursor: pointer !important;\ndisplay: inline-grid !important;\nplace-content: center !important;\ntransition: all 0.2s ease !important;\nposition: relative !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"]:hover,\nli.task-list-item input[type=\"checkbox\"]:hover) {\nborder-color: var(--mdvr-accent) !important;\nbackground: rgba(var(--mdvr-accent-rgb), 0.08) !important;\nbox-shadow: 0 0 6px rgba(var(--mdvr-accent-rgb), 0.2) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"]:checked,\nli.task-list-item input[type=\"checkbox\"]:checked) {\nbackground: var(--mdvr-checkbox-checked) !important;\nborder-color: var(--mdvr-checkbox-checked) !important;\nbox-shadow: 0 0 8px rgba(var(--mdvr-accent-rgb), 0.45) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(ul.contains-task-list input[type=\"checkbox\"]:checked)::after,\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li.task-list-item input[type=\"checkbox\"]:checked)::after {\ncontent: \"\" !important;\nwidth: 8px !important;\nheight: 4.5px !important;\nborder-left: 2px solid var(--mdvr-check-mark) !important;\nborder-bottom: 2px solid var(--mdvr-check-mark) !important;\ntransform: rotate(-45deg) translate(0.5px, -0.5px) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(li:has(input[type=\"checkbox\"]:checked)) {\ncolor: var(--dsw-alias-label-secondary) !important;\nopacity: 0.8;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote) {\nmargin: 1.1em 0 !important;\npadding: var(--mdvr-pad-quote) !important;\nborder-left: var(--mdvr-border-quote) solid var(--mdvr-quote-border) !important;\nborder-radius: 0 10px 10px 0 !important;\nbackground: var(--mdvr-quote-bg) !important;\ncolor: var(--dsw-alias-label-primary) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote p:first-child) { margin-top: 0 !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote p:last-child) { margin-bottom: 0 !important; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(blockquote blockquote) {\nmargin: 0.5em 0;\nborder-left-color: var(--mdvr-h3);\nbackground: var(--mdvr-accent-soft);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(hr) {\nborder: none !important;\nheight: 1px !important;\nbackground: linear-gradient(90deg, transparent, var(--mdvr-accent-faint), transparent) !important;\nmargin: 1.8em 0 !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(a) {\ncolor: var(--mdvr-link) !important;\ntext-decoration: none !important;\nborder-bottom: 1.5px solid transparent !important;\ntransition: all 0.2s ease !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(a:hover) {\ncolor: var(--mdvr-link-hover) !important;\nborder-bottom-color: var(--mdvr-link-hover) !important;\ntext-decoration: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where([class*=\"fileMention\"]) {\ncolor: var(--mdvr-link) !important;\ntext-decoration: none !important;\nborder-bottom: 1.5px solid transparent !important;\ntransition: all 0.2s ease !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where([class*=\"fileMention\"]:hover) {\ncolor: var(--mdvr-link-hover) !important;\nborder-bottom-color: var(--mdvr-link-hover) !important;\ntext-decoration: none !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(img) {\nmax-width: 100%;\nborder-radius: var(--mdvr-radius-table);\nbox-shadow: 0 0 0 1px var(--dsw-alias-border-l1), var(--mdvr-shadow-img-drop);\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::selection {\nbackground: var(--mdvr-selection-bg) !important;\ncolor: var(--mdvr-selection-text) !important;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar { width: var(--mdvr-scrollbar-size); height: var(--mdvr-scrollbar-size); }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar-thumb {\nbackground: var(--mdvr-accent-faint);\nborder-radius: 3px;\n}\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar-thumb:hover { background: var(--mdvr-accent); }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) ::-webkit-scrollbar-track { background: transparent; }\n:is(.mdc-doc, body [class*=\"_editorMd\"]) :where(a:focus-visible, input:focus-visible) {\noutline: var(--mdvr-focus-width) solid var(--mdvr-accent) !important;\noutline-offset: var(--mdvr-focus-offset) !important;\n}"}]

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
