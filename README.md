# dsh-sidebar-md-comments

在 DSH 右侧边栏的 Markdown 预览里做**批注**：选中一段文字 → 写意见 → 正文留下琥珀色高亮和编号徽标 → 最后一次性把全部批注发给 AI。

对标 PDF 阅读器里的「高亮 + 批注」，只是搬到了 Markdown 文件上。零后端、零数据库，批注存在浏览器 localStorage。

![批注总览](docs/01-comment-list.png)

| 编辑一条批注 | 发送后的面板 |
| --- | --- |
| ![编辑](docs/02-draft.png) | ![发送](docs/03-sent.png) |

> 截图刻意只保留右侧预览与批注面板，不包含左侧会话栏。

## 它解决什么

DSH 侧边栏打开 `.md` 是只读预览，想「就某一段问 AI」只能先复制原文再回对话里贴。本插件把这段流程压成三步：

1. 在预览里选中文字，浮出「+ 批注」；
2. 写下意见（一句话也行），正文出现高亮，右侧面板出现条目；
3. 点「发送 N 条批注给 AI」，所有批注合成一条结构化消息进入当前会话，AI 逐条对照原文回答。

## 安装

前置条件：

- DSH **0.2.2-rc.5**（在桌面版与 `dsh web` 上都验证过；更早版本未测试）
- `dsh-better-sidebar` **≥ 0.32.1**（本插件挂在它自己的文件预览注册表上，没有它不会显示）

从 GitHub 安装：

```bash
dsh plugin --profile desktop add github:li554/dsh-sidebar-md-comments
# 或锁定版本
dsh plugin --profile desktop add github:li554/dsh-sidebar-md-comments#v0.1.0
# 或使用完整 URL
dsh plugin --profile desktop add https://github.com/li554/dsh-sidebar-md-comments
```

装完**重启 DSH**（桌面应用或 `dsh web`）让它加载 bundle。用 Web 版时把 `--profile desktop` 换成对应的 profile 名。

不想用 GitHub 协议时，也可以把仓库克隆到本地后离线安装：

```bash
cd ~/.dsh/profiles/desktop
dsh plugin --profile desktop add file:./.local-plugins/dsh-sidebar-md-comments
```

## 用法

1. 打开右侧边栏 → 文件 → 点开任意 `.md`，标题出现「批注预览」的标记；
2. 选中文字 →「+ 批注」→ 写意见 → `Ctrl/⌘ + Enter` 保存（`Esc` 取消）；
3. 右侧面板里可修改、删除；选中条目时对应高亮会变成更深的橙色；
4. 底部可写「整体意见」，然后点「发送 N 条批注给 AI」；
5. 发送后条目打上「已发送」，可点「清除已发送」清理。

发出去的消息长这样：

```text
我在侧栏 Markdown 预览里给 'docs/design.md' 留了 2 条批注，请逐条处理。

### 批注 1 · 第 12 行 · 安装
> dsh plugin --profile desktop add ...
这里应该补一句需要先装 better-sidebar。

### 批注 2 · 第 27 行 · 用法
> 选中文字 →「+ 批注」
高亮颜色能换成绿色吗？

---
整体意见：请把第二节改写成三个步骤。
```

## 内置排版美化

0.2.0 起，同一个插件同时负责排版。批注查看器（`.mdc-doc`）与 better-sidebar 原生 Markdown 预览容器（`body [class*="_editorMd"]`）都套用同一套版式：

- 正文 15px / 行高 1.85，H1 27px 带下边框，H2 左侧 3px 蓝线
- 行内代码 12.8px 蓝字浅底，代码块 12.6px 深底圆角
- 表格 13.5px，1px 边框、表头浅蓝、偶数行斑马纹
- 引用块浅蓝底 + 左侧蓝线 + 圆角

因此不再需要单独安装 `dsh-sidebar-md-style`。如果之前装过，可以卸载：

```bash
dsh plugin --profile desktop remove dsh-sidebar-md-style
```

## 主题

0.3.0 起，预览支持 5 种主题：`系统自带`（默认，即上面的排版）、`草莓猛男粉`、`钛影`、`高清晰`、`松烟墨黛`。

切换方式：打开批注面板，点顶部主题条即可；选择记在 `localStorage`（`mdc:theme`），刷新与重启后保持。

![草莓猛男粉](docs/06-theme-strawberry.png)

![松烟墨黛](docs/07-theme-pine.png)

![代码块在主题下的样子](docs/08-theme-codeblock.png)

四套主题移植自 [dsh-markdown-xyy](https://github.com/mengnanxyyyy/dsh-markdown-xyy) 2.2.1（MIT），只把选择器从对话区 `[class*="_markdown_"]` 改写到预览容器 `:is(.mdc-doc, body [class*="_editorMd"])`，配色与排版规则未改。主题同样只作用于预览容器，不影响对话区与其它页面。

想加自己的主题：把 CSS 放进 `themes/`，在 `tools/build.mjs` 的映射里登记 `{ file, id, name }`，执行 `npm run build`。

## 实现要点

| 关注点 | 做法 |
| --- | --- |
| 接入方式 | `ctx.betterSidebar.registerFileViewer({ id, exts: ['md','markdown'], priority: 5, fetchStrategy: 'fsRead', component })`，只接管 `.md` 预览，文件树/git/终端不受影响 |
| Markdown 渲染 | 复用宿主 `@deepseek-ai/dsh-client-ui-primitives` 的 `MarkdownText`，排版与内置预览一致；该内部包不可用时降级为 `<pre>`，不会白屏 |
| 文本锚定 | 记录 `quote` + `prefix/suffix` + 行号，文件改动后按上下文重新定位；定位不到会提示「原文已修改」 |
| 高亮 | CSS Custom Highlight API（`CSS.highlights` + `Highlight`），不修改 DOM，滚 Markdown 原文也不会被污染 |
| 编号徽标 | gutter 绝对定位，按 y 轴去重，密集批注自动错开 |
| 持久化 | `localStorage`，key 为 `文件路径 + 会话`，切会话互不串味 |
| 发送 | 复用现有输入通道：`ctx.get('sessions').scope(id)` → `ctx.get('conversation').input.for(actx)` → `setDraft()`，能提交则 `submit()` |

## 已知限制

- 只支持 Markdown 预览；PDF / Word / HTML 请用 `dsh-document-view`。
- 只做批注（高亮 + 编号 + 意见），不做删除线/替换建议式的「修订」。需要版本对比请用 git。
- 窄于 620px 时面板改为抽屉覆盖，个别极端布局下编号徽标可能与文字重叠。
- `MarkdownText` 是宿主内部包，DSH 升级后签名可能变化；插件里已做容错，但大版本升级后请回归一次。
- 批注存在浏览器本地，不跨设备同步；清除站点数据会丢批注。

## 卸载

```bash
dsh plugin --profile desktop remove dsh-sidebar-md-comments
```

重启后 `.md` 预览回到 better-sidebar 自带渲染，插件不会删除或改动任何文件。

## 开发

```bash
git clone https://github.com/li554/dsh-sidebar-md-comments
cd dsh-sidebar-md-comments
node tools/build.mjs     # 由 src/ + themes/ 生成 client.js
node --check client.js
```

本地联调：把整个目录拷到 `%USERPROFILE%\.dsh\profiles\<profile>\.local-plugins\dsh-sidebar-md-comments`，然后在 profile 目录执行 `dsh plugin --profile <profile> add file:./.local-plugins/dsh-sidebar-md-comments`，重启实例即可。改 `client.js` 后重启生效（没有热更新）；改 `src/client.src.js` 或 `themes/` 后先跑 `node tools/build.mjs`。

结构：

```
client.js          构建产物：≈130 KB 客户端插件（注册 viewer、渲染、锚定、高亮、面板、发送、主题）
src/client.src.js  可读源码（含 /*@THEMES@*/ 主题占位）
themes/            四套移植主题 CSS + PROVENANCE.md
tools/build.mjs    注释剥离、选择器改写、主题常量生成
index.js           host 侧空实现，只声明 name/inject/apply
cordis.patch.yml   bundle patch：把插件 insert 进 profile
package.json       dsh.bundle.patch + dsh.client 声明
docs/              README 用的截图
```

## License

MIT © 2026 li554
