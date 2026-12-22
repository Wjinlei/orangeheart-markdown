import { renderMarkdownForPrint } from './markdown.js'

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch])
}

function waitForImages(root, timeoutMs = 5000) {
  const images = Array.from(root.querySelectorAll('img'))
  return Promise.all(images.map((img) => {
    if (img.complete) return Promise.resolve()
    return new Promise((resolve) => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        img.removeEventListener('load', finish)
        img.removeEventListener('error', finish)
        resolve()
      }
      const timer = setTimeout(finish, timeoutMs)
      img.addEventListener('load', finish)
      img.addEventListener('error', finish)
    })
  }))
}

function collectKatexCss() {
  const pieces = []
  let sheets
  try {
    sheets = Array.from(document.styleSheets || [])
  } catch (error) {
    return ''
  }
  for (const sheet of sheets) {
    let rules
    try {
      rules = sheet.cssRules
    } catch (error) {
      continue
    }
    if (!rules) continue
    for (const rule of Array.from(rules)) {
      const text = rule && rule.cssText ? rule.cssText : ''
      if (/katex/i.test(text)) pieces.push(text)
    }
  }
  return pieces.join('\n')
}

export function buildPrintHtml(title, bodyHtml, katexCss, themeCss, printCss) {
  const base = typeof document !== 'undefined' && document.baseURI ? document.baseURI : ''
  return [
    '<!doctype html><html><head><meta charset="utf-8">',
    base ? '<base href="' + escapeHtml(base) + '">' : '',
    '<title>' + escapeHtml(title) + '</title>',
    '<style>',
    themeCss,
    '\n',
    printCss,
    '\n',
    katexCss || '',
    '</style></head><body><main class="dsh-oh-paper"><div data-document-markdown="true">',
    bodyHtml || '',
    '</div></main></body></html>',
  ].join('')
}

export async function printMarkdown({ title, text, documentPath, themeCss, printCss }) {
  const bodyHtml = renderMarkdownForPrint(text, documentPath)
  const html = buildPrintHtml(title, bodyHtml, collectKatexCss(), themeCss, printCss)
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;background:#fff;pointer-events:none;'
  const cleanup = () => {
    if (frame.isConnected) frame.remove()
  }
  try {
    const loaded = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('print frame timeout')), 15000)
      frame.addEventListener('load', () => {
        clearTimeout(timer)
        resolve()
      }, { once: true })
    })
    frame.srcdoc = html
    document.body.appendChild(frame)
    await loaded
    const doc = frame.contentDocument
    const win = frame.contentWindow
    if (!doc || !win) throw new Error('print frame unavailable')
    if (doc.fonts && doc.fonts.ready) await doc.fonts.ready
    await waitForImages(doc)
    frame.style.height = Math.max(1123, doc.documentElement.scrollHeight + 20) + 'px'
    win.addEventListener('afterprint', cleanup, { once: true })
    setTimeout(cleanup, 120000)
    win.focus()
    win.print()
  } catch (error) {
    cleanup()
    throw error
  }
}
