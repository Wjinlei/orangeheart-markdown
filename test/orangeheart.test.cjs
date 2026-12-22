const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { pathToFileURL } = require('node:url')

const root = path.resolve(__dirname, '..')

function loadPlugin() {
  let definition
  const documentStub = {
    baseURI: 'http://127.0.0.1:63328/',
    styleSheets: [],
    createElement: () => null,
  }
  const windowStub = {
    __ModuleLoader__: { load(value) { definition = value } },
    document: documentStub,
  }
  const sandbox = {
    window: windowStub,
    document: documentStub,
    globalThis: null,
    console,
    setTimeout,
    clearTimeout,
  }
  sandbox.globalThis = sandbox
  sandbox.__ORANGEHEART_MARKDOWN_TEST__ = true
  vm.runInNewContext(fs.readFileSync(path.join(root, 'client.js'), 'utf8'), sandbox)
  return definition
}

function createContext() {
  const previews = []
  const registrations = []
  const effects = []
  const locales = []
  const ctx = {
    remote: { workspaceFiles: { read: async () => ({ ok: false }) } },
    locale: {
      bind: () => (key) => ({ viewerLabel: 'OrangeHeart', exportPdf: '导出 PDF' }[key] || key),
      register: (ns, dict) => {
        locales.push({ ns, dict })
        return () => {}
      },
    },
    documentPreviews: {
      register: (definition) => {
        previews.push(definition)
        return () => {}
      },
    },
    slots: {
      inject: (_name, callback) => callback(),
      register: (definition, component) => {
        registrations.push({ definition, component })
        return () => {}
      },
    },
    effect: (fn, label) => {
      const dispose = fn()
      effects.push({ label, dispose })
      return dispose
    },
    inject: (_names, callback) => callback(ctx),
  }
  return { ctx, previews, registrations, effects, locales }
}

test('client module registers OrangeHeart renderer and preview/action slots', () => {
  const definition = loadPlugin()
  assert.equal(definition.id, '@local/orangeheart-markdown')
  const React = { createElement() {}, Fragment: Symbol('Fragment'), useState() {}, useEffect() {}, useRef() {}, useCallback() {} }
  const plugin = definition.factory((name) => {
    assert.equal(name, 'react')
    return React
  })
  assert.deepEqual(Array.from(plugin.inject), ['slots', 'locale', 'remote', 'remote.workspaceFiles'])
  const { ctx, previews, registrations, locales } = createContext()
  plugin.apply(ctx)

  assert.equal(previews.length, 1)
  assert.equal(previews[0].id, '@local/orangeheart-markdown')
  assert.deepEqual(Array.from(previews[0].extensions), ['md', 'markdown'])
  assert.equal(previews[0].priority, 'extension')
  assert.equal(previews[0].loading, 'text-pages')
  assert.equal(previews[0].title(), 'OrangeHeart')

  assert.equal(registrations.length, 2)
  assert.equal(registrations[0].definition.name, 'sidebar.right.tab.document')
  assert.equal(registrations[0].definition.key, '@local/orangeheart-markdown')
  assert.equal(registrations[0].definition.locale, 'orangeheartMarkdown')
  assert.equal(registrations[1].definition.name, 'sidebar.right.tab.document.action')
  assert.equal(registrations[1].definition.key, '@local/orangeheart-markdown')
  assert.equal(locales.length, 1)
  assert.equal(locales[0].dict.zh.exportPdf, '导出 PDF')
  assert.equal(locales[0].dict.en.exportFailed, 'Export failed')
})

test('readWholeMarkdown joins every page until eof', async () => {
  const { __test } = loadPlugin().factory(() => ({}))
  const pages = {
    1: { ok: true, value: { text: 'line 1\nline 2', lines: 2, eof: false, version: 'v1' } },
    3: { ok: true, value: { text: 'line 3', lines: 1, eof: true, version: 'v1' } },
  }
  const remote = {
    read: async (_sessionId, _path, request) => {
      assert.ok(Object.hasOwn(pages, request.offset), 'unexpected offset ' + request.offset)
      return pages[request.offset]
    },
  }
  const text = await __test.readWholeMarkdown(remote, 'session-1', 'C:\\work\\doc.md', undefined)
  assert.equal(text, 'line 1\nline 2\nline 3')
})

test('readWholeMarkdown rejects a changed file and read failures', async () => {
  const { __test } = loadPlugin().factory(() => ({}))
  const changed = {
    read: async (_sessionId, _path, request) => request.offset === 1
      ? { ok: true, value: { text: 'a', lines: 1, eof: false, version: 'v1' } }
      : { ok: true, value: { text: 'b', lines: 1, eof: true, version: 'v2' } },
  }
  await assert.rejects(() => __test.readWholeMarkdown(changed, 's', 'p'), /changed/)

  const failed = { read: async () => ({ ok: false, error: { code: 'file/denied', message: 'denied' } }) }
  await assert.rejects(() => __test.readWholeMarkdown(failed, 's', 'p'), /denied/)
})

test('fileNameOf returns the document basename', () => {
  const { __test } = loadPlugin().factory(() => ({}))
  assert.equal(__test.fileNameOf('C:\\work\\笔记.md'), '笔记.md')
  assert.equal(__test.fileNameOf('C:\\work\\notes.markdown'), 'notes.markdown')
})

test('shared theme CSS is canonical and preview/print add only their own layers', () => {
  const theme = fs.readFileSync(path.join(root, 'assets/orangeheart.css'), 'utf8')
  const preview = fs.readFileSync(path.join(root, 'assets/orangeheart.preview.css'), 'utf8')
  const print = fs.readFileSync(path.join(root, 'assets/orangeheart.print.css'), 'utf8')
  const toolbar = fs.readFileSync(path.join(root, 'assets/orangeheart.toolbar.css'), 'utf8')
  const build = fs.readFileSync(path.join(root, 'scripts/build-client.mjs'), 'utf8')
  assert.doesNotMatch(theme, /^\s*#write\b/m)
  assert.doesNotMatch(theme, /^\s*\.CodeMirror\b/m)
  assert.match(theme, /\.dsh-oh-paper \[data-document-markdown\] h2/)
  assert.match(theme, /rgb\(239, 112, 96\)/)
  assert.match(theme, /font-size: 14px/)
  assert.match(theme, /-webkit-font-smoothing: antialiased/)
  assert.match(theme, /white-space: normal/)
  assert.match(theme, /margin: 14px 0/)
  assert.match(theme, /font-family: Consolas, Optima-Regular/)
  assert.match(theme, /font-family: Consolas, Operator Mono/)
  assert.match(theme, /background: #292d3e/)
  assert.match(theme, /\[data-code-block-banner\] \{\s*display: none/)
  assert.match(theme, /\.md-toc/)
  assert.match(theme, /\.md-toc-h2 \.md-toc-inner/)
  assert.match(theme, /\.hljs-keyword/)
  assert.doesNotMatch(theme.replace(/\/\*[\s\S]*?\*\//g, ''), /\drem\b/)
  assert.match(preview, /\.dsh-oh-status/)
  assert.match(preview, /padding: 24px 16px/)
  assert.doesNotMatch(preview, /\[data-document-markdown\] h2/)
  assert.match(print, /@page/)
  assert.match(print, /print-color-adjust: exact/)
  assert.match(print, /\.dsh-oh-paper \[data-document-markdown\] h2/)
  assert.match(print, /break-inside: avoid/)
  assert.match(toolbar, /--dsw-alias-label-secondary/)
  assert.match(toolbar, /font-family: Consolas/)
  assert.match(build, /__THEME_CSS__: read\('assets\/orangeheart\.css'\)/)
  assert.match(build, /__PREVIEW_CSS__: read\('assets\/orangeheart\.preview\.css'\)/)
})

test('export uses the styled system print path only', () => {
  const main = fs.readFileSync(path.join(root, 'src/client/main.js'), 'utf8')
  const print = fs.readFileSync(path.join(root, 'src/client/print.js'), 'utf8')
  assert.doesNotMatch(main, /generatePdf|html2pdf|window\.print/)
  assert.match(main, /printMarkdown\(/)
  assert.match(main, /THEME_CSS \+ '\\n' \+ PREVIEW_CSS/)
  assert.match(main, /themeCss: THEME_CSS/)
  assert.match(main, /setFullDoc\(\{ path: absolutePath, text \}\)/)
  assert.match(main, /const text = fullText !== null/)
  assert.match(print, /win\.print\(/)
  assert.match(print, /data-document-markdown="true"/)
})

test('print HTML includes the theme wrapper, print CSS and KaTeX CSS', async () => {
  const previousDocument = globalThis.document
  globalThis.document = { baseURI: 'http://127.0.0.1:63328/' }
  try {
    const { buildPrintHtml } = await import(pathToFileURL(path.join(root, 'src/client/print.js')).href)
    const html = buildPrintHtml('a&b.md', '<p>正文</p>', '.katex{color:#000}', '.theme{}', '.print{}')
    assert.match(html, /<title>a&amp;b\.md<\/title>/)
    assert.match(html, /<main class="dsh-oh-paper"><div data-document-markdown="true"><p>正文<\/p><\/div><\/main>/)
    assert.match(html, /\.theme\{\}/)
    assert.match(html, /\.print\{\}/)
    assert.match(html, /\.katex\{color:#000\}/)
    assert.match(html, /<base href="http:\/\/127\.0\.0\.1:63328\/">/)
  } finally {
    if (previousDocument === undefined) delete globalThis.document
    else globalThis.document = previousDocument
  }
})

test('markdown parser renders GFM, highlighted code and math while dropping raw HTML', async () => {
  const previousDocument = globalThis.document
  globalThis.document = { baseURI: 'http://127.0.0.1:63328/' }
  try {
    const { renderMarkdownHtml } = await import(pathToFileURL(path.join(root, 'src/client/markdown.js')).href)
    const html = renderMarkdownHtml([
      '# 标题',
      '',
      '## 二级',
      '',
      '| A | B |',
      '| - | - |',
      '| 1 | 2 |',
      '',
      '```js',
      'const x = 1;',
      '```',
      '',
      '$x^2 + y^2$',
      '',
      '![图](images/a.png)',
      '',
      '[链接](https://example.com)',
      '',
      '<script>alert(1)</script>',
    ].join('\n'), 'C:\\work\\doc.md')
    assert.match(html, /<h1 id="md-heading-1"><span>标题<\/span><\/h1>/)
    assert.match(html, /<h2 id="md-heading-2"><span>二级<\/span><\/h2>/)
    assert.match(html, /<table>/)
    assert.match(html, /class="hljs-keyword"/)
    assert.match(html, /class="katex"/)
    assert.match(html, /src="http:\/\/127\.0\.0\.1:63328\/api\/file\?path=C%3A%5Cwork%5Cimages%5Ca\.png"/)
    assert.match(html, /target="_blank" rel="noopener noreferrer"/)
    assert.doesNotMatch(html, /<script/i)
  } finally {
    if (previousDocument === undefined) delete globalThis.document
    else globalThis.document = previousDocument
  }
})

test('Typora TOC and Go token colours get the expected markup', async () => {
  const { renderMarkdownHtml } = await import(pathToFileURL(path.join(root, 'src/client/markdown.js')).href)
  const html = renderMarkdownHtml([
    '[TOC]',
    '',
    '# 一级',
    '',
    '## 二级',
    '',
    '### 小节',
    '',
    '```go',
    'var baseRenderTemplateIDVal int',
    'if req.BaseRenderTemplateID != nil && *req.BaseRenderTemplateID != 0 {',
    '\tbaseRenderTemplateIDVal = *req.BaseRenderTemplateID',
    '}',
    '```',
  ].join('\n'), 'C:\\work\\doc.md')
  assert.match(html, /class="md-toc"[^>]*role="navigation"[^>]*aria-label="目录"/)
  assert.match(html, /class="md-toc-item md-toc-h1"><a class="md-toc-inner" href="#md-heading-1">一级<\/a>/)
  assert.match(html, /class="md-toc-item md-toc-h2"><a class="md-toc-inner" href="#md-heading-2">二级<\/a>/)
  assert.match(html, /class="md-toc-item md-toc-h3"><a class="md-toc-inner" href="#md-heading-3">小节<\/a>/)
  assert.match(html, /<h1 id="md-heading-1"><span>一级<\/span><\/h1>/)
  assert.match(html, /<span class="hljs-keyword">var<\/span> <span class="hljs-variable">baseRenderTemplateIDVal<\/span> <span class="hljs-type">int<\/span>/)
  assert.match(html, /<span class="hljs-operator">!=<\/span>/)
  assert.match(html, /<span class="hljs-operator">\*<\/span>/)
  assert.match(html, /<span class="hljs-operator">&amp;<\/span><span class="hljs-operator">&amp;<\/span>/)
  assert.match(html, /<span class="hljs-variable">req<\/span>/)
  assert.doesNotMatch(html, /<span class="hljs-keyword"><span/)
})

test('manifest and built client are present and contain no build placeholders', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@local/orangeheart-markdown')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.deepEqual(Array.from(pkg.dsh.client.inject), [])
  assert.equal(pkg.devDependencies['html2pdf.js'], undefined)
  const client = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
  assert.doesNotMatch(client, /__[A-Z_]+_CSS__/)
  assert.match(client, /@local\/orangeheart-markdown/)
})
