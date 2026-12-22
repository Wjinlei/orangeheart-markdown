# OrangeHeart Markdown

DSH 独立插件：为工作区 `.md` / `.markdown` 文件提供 OrangeHeart 主题预览，并通过系统打印对话框保存为 PDF。

## 构建与测试

```sh
node scripts/build-client.mjs
node test/orangeheart.test.cjs
```

## 结构

- `src/client/main.js`：客户端插件源码，注册文档预览渲染器、预览主体和导出工具栏按钮。
- `src/client/markdown.js`：Markdown、代码高亮、KaTeX 公式和安全清洗。
- `src/client/print.js`：把完整文档和主题样式送入系统打印。
- `assets/orangeheart.css`：用户提供的 Typora 原始主题副本。
- `assets/orangeheart.preview.css`：作用域到预览容器的 OrangeHeart 样式。
- `assets/orangeheart.print.css`：打印分页、颜色保留和打印专用样式。
- `scripts/build-client.mjs`：用 esbuild 把源码、依赖和样式打成可被 DSH 加载的 `client.js`。
