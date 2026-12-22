# OrangeHeart Markdown

DSH 独立插件：为工作区 `.md` / `.markdown` 文件提供 OrangeHeart 主题预览（支持 `[TOC]` 目录），并通过系统打印对话框保存为 PDF。

## 构建与测试

```sh
node scripts/build-client.mjs
node test/orangeheart.test.cjs
```

## 结构

- `src/client/main.js`：客户端插件源码，注册文档预览渲染器、预览主体和导出工具栏按钮。
- `src/client/markdown.js`：Markdown、Typora `[TOC]` 目录、Go 等代码高亮、KaTeX 公式和安全清洗。
- `src/client/print.js`：把完整文档和主题样式送入系统打印。
- `assets/orangeheart.css`：预览和打印共用的 OrangeHeart 规范主题。
- `assets/orangeheart.preview.css`：仅预览容器外层和导出状态样式，不重复主题规则。
- `assets/orangeheart.print.css`：仅打印页边距、分页和颜色保留覆盖，不重复主题规则。
- `assets/orangeheart.toolbar.css`：工具栏按钮样式，字体和强调色与主题同步。
- `scripts/build-client.mjs`：用 esbuild 把源码、依赖和样式打成可被 DSH 加载的 `client.js`；主题与预览/打印层分别注入。
