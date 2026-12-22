# OrangeHeart Markdown

在 DSH 右侧文档预览中以 OrangeHeart 主题查看工作区 `.md` / `.markdown` 文件。

## 使用

1. 在文件树中打开 Markdown 文件。
2. 在预览器下拉中选择 **OrangeHeart**（插件安装后默认使用）。
3. 在预览工具栏点击“导出 PDF”，在系统打印对话框中选择“另存为 PDF”。

## 行为

- 预览和 PDF 内容始终采用浅色纸张风格，不受 DSH 暗色模式影响。
- 只改变 Markdown 预览与 PDF 内容，不修改聊天区、内置 Markdown 渲染器或其他 DSH 界面。
- 导出前读取文件到末尾；读取失败时不会打开打印对话框。
- 预览与导出都通过 `readWholeMarkdown` 读取完整文件，不再使用 DSH 分页拼接后的 `content.text`；预览不再只显示分页片段。
- 主题按 Typora `base.css` 在正文根容器显式设置 `white-space: normal`，避免宿主继承的 `pre-wrap` 把 Markdown 块标签之间的换行渲染成额外空白行；预览与打印因此保持一致。
- 只使用系统打印对话框生成 PDF；打印文档使用 `data-document-markdown` 包裹，并注入完整 OrangeHeart 样式、KaTeX 样式和打印颜色保留规则。
- 使用 `marked` 解析 GFM，`highlight.js` 做代码高亮，`KaTeX` 渲染公式，`DOMPurify` 清洗输出；原始 HTML 会被丢弃，本地图片通过 DSH 的文件接口读取。

## 主题来源

`assets/orangeheart.css` 是从用户提供的 Typora OrangeHeart 主题适配出的**唯一主题源**，预览和打印都注入它。`assets/orangeheart.preview.css` 只放预览容器外层和导出状态，`assets/orangeheart.print.css` 只放打印页边距、分页和颜色保留覆盖，`assets/orangeheart.toolbar.css` 只放工具栏按钮样式；后三者不再重复主题规则，避免预览与导出分叉。

为匹配 Typora 实际显示，预览按 Typora `base.css` 的 `html { font-size: 14px }` 将主题中的 `rem` 换算为像素，补齐 Typora 基础段落、列表、表格规则，并把标题内容包在 `span` 中，使 OrangeHeart 的 h2 高亮样式能够生效。正文字体按用户要求优先使用 Consolas。

代码块按 Typora OrangeHeart 的实际呈现统一为 `#292d3e` 背景、`#a6accd` 正文色与 `Consolas` 字体，不再显示 Typora 主题中没有的语言标题栏；Go 代码按 Typora CodeMirror 的颜色规则把普通标识符映射为变量色、运算符映射为运算符色。Markdown 中的 `[TOC]` 会生成可点击的目录，标题带锚点，目录样式来自 Typora `base.css` 的 `.md-toc` 规则；预览和打印共用同一套规则。
