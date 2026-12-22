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
- 只使用系统打印对话框生成 PDF；打印文档使用 `data-document-markdown` 包裹，并注入完整 OrangeHeart 样式、KaTeX 样式和打印颜色保留规则。
- 使用 `marked` 解析 GFM，`highlight.js` 做代码高亮，`KaTeX` 渲染公式，`DOMPurify` 清洗输出；原始 HTML 会被丢弃，本地图片通过 DSH 的文件接口读取。

## 主题来源

`assets/orangeheart.css` 复制自用户提供的 Typora OrangeHeart 主题；`assets/orangeheart.preview.css` 和 `assets/orangeheart.print.css` 是作用域适配和打印适配。
