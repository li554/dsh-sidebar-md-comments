# Theme provenance

`themes/*.css` are **verbatim copies** of the four built-in themes shipped by
[dsh-markdown-xyy](https://github.com/mengnanxyyyy/dsh-markdown-xyy) v2.2.1,
taken from the npm tarball `dsh-markdown-xyy-2.2.1.tgz`
(`package/plugin/assets/themes/`).

| File | Theme | Upstream file |
| --- | --- | --- |
| `strawberry-mocha.css` | 草莓猛男粉 (Velvet Strawberry Mocha) | `plugin/assets/themes/strawberry-mocha.css` |
| `Cyber-Titanium-native.css` | Cyber Titanium · 钛影 | `plugin/assets/themes/Cyber-Titanium-native.css` |
| `High-Vis-Clarity-native.css` | High-Vis Clarity · 高清晰 | `plugin/assets/themes/High-Vis-Clarity-native.css` |
| `Pine-Smoke-Ink-native.css` | 松烟墨黛 | `plugin/assets/themes/Pine-Smoke-Ink-native.css` |

Upstream license: **MIT**, `Copyright (c) 2026 dsh-markdown-xyy contributors`
(see the upstream `LICENSE`). The MIT notice is preserved in this repository's
`LICENSE` section "Third-party notices".

## What this repository changes

Nothing in the artwork. `tools/build.mjs` rewrites **selectors only**, at build
time, so the styles land on this plugin's preview containers instead of the chat
area:

| Upstream selector | Rewritten to |
| --- | --- |
| `:root {` (typography constants) | `:is(.mdc-doc, body [class*="_editorMd"]) {` |
| `body {` (light tokens) | `:is(.mdc-doc, body [class*="_editorMd"]) {` |
| `body[data-ds-dark-theme] {` (dark tokens) | `body[data-ds-dark-theme] :is(.mdc-doc, body [class*="_editorMd"]) {` |
| `[class*="_markdown_"] …` (element rules) | `:is(.mdc-doc, body [class*="_editorMd"]) …` |
| `::selection` / scrollbar / focus ring | same rules, scoped to the preview containers |

Colors, font sizes, spacing, radii and `!important` are untouched. Comments and
blank lines are stripped to keep `client.js` small; the original files in
`themes/` stay readable.
