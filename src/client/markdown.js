import { Marked } from 'marked'
import markedKatex from 'marked-katex-extension'
import hljs from 'highlight.js/lib/common'
import DOMPurify from 'dompurify'

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch])
}

function isAbsolutePath(value) {
  return /^[a-z]:[\\/]/iu.test(value) || value.startsWith('/') || value.startsWith('\\\\')
}

function resolveLocalImage(documentPath, destination) {
  if (typeof destination !== 'string' || destination === '') return undefined
  const suffix = destination.search(/[?#]/u)
  let path
  try {
    path = decodeURIComponent(suffix === -1 ? destination : destination.slice(0, suffix))
  } catch (error) {
    return undefined
  }
  if (path === '') return undefined
  if (!/^[a-z]:[/\\]/iu.test(path) && /^[a-z][a-z\d+.-]*:/iu.test(path)) return undefined
  if (!isAbsolutePath(path)) {
    if (!documentPath) return undefined
    const separator = documentPath.includes('\\') ? '\\' : '/'
    const last = Math.max(documentPath.lastIndexOf('\\'), documentPath.lastIndexOf('/'))
    if (last < 0) return undefined
    path = documentPath.slice(0, last) + separator + path.replace(/[\\/]+/gu, separator)
  }
  if (!isAbsolutePath(path) || /^[/\\]{2}/u.test(path) || /[\u0000-\u001f\u007f]/u.test(path)) return undefined
  const prefixMatch = path.match(/^[a-z]:/iu)
  const prefix = prefixMatch ? prefixMatch[0] : (path.startsWith('/') ? '/' : '\\\\')
  const separator = path.includes('\\') ? '\\' : '/'
  const rest = path.slice(prefix.length).split(/[\\/]+/u)
  const parts = []
  for (const part of rest) {
    if (!part || part === '.') continue
    if (part === '..') {
      parts.pop()
      continue
    }
    parts.push(part)
  }
  if (prefix === '\\\\') return '\\\\' + parts.join('\\')
  return prefix + (prefix.endsWith(':') ? separator : '') + parts.join(separator)
}

function resolveImageUrl(documentPath, destination) {
  if (typeof destination !== 'string' || destination === '') return undefined
  if (/^(?:https?:|data:image\/)/iu.test(destination)) return destination
  const path = resolveLocalImage(documentPath, destination)
  if (!path) return undefined
  const base = typeof document !== 'undefined' && document.baseURI ? document.baseURI : ''
  if (!/^https?:/u.test(base) && !base.startsWith('dsh-app://app/')) return undefined
  try {
    return new URL(`api/file?path=${encodeURIComponent(path)}`, base).href
  } catch (error) {
    return undefined
  }
}

function parseInline(renderer, tokens) {
  if (renderer && renderer.parser && typeof renderer.parser.parseInline === 'function') {
    return renderer.parser.parseInline(tokens || [])
  }
  return ''
}

export function renderMarkdownHtml(text, documentPath) {
  const source = typeof text === 'string' ? text : ''
  const marked = new Marked({ gfm: true, breaks: false })
  marked.use(markedKatex({ throwOnError: false, trust: false, strict: 'ignore', output: 'htmlAndMathml', nonStandard: true }))
  marked.use({
    renderer: {
      html() {
        return ''
      },
      code(token) {
        const lang = String(token.lang || '').trim().split(/\s+/u)[0].toLowerCase()
        const code = String(token.text || '').replace(/\n$/u, '')
        let highlighted
        if (lang && hljs.getLanguage(lang)) {
          try {
            highlighted = hljs.highlight(code, { language: lang, ignoreIllegals: true }).value
          } catch (error) {
            highlighted = escapeHtml(code)
          }
        } else {
          highlighted = escapeHtml(code)
        }
        const label = lang ? escapeHtml(lang) : 'text'
        return [
          '<div class="dsh-oh-code">',
          `<div data-code-block-banner="true"><span class="dsh-oh-code-lang">${label}</span></div>`,
          `<div data-code-block-content="true"><pre><code class="hljs${lang ? ' language-' + escapeHtml(lang) : ''}">${highlighted}</code></pre></div>`,
          '</div>',
        ].join('')
      },
      link(token) {
        const href = typeof token.href === 'string' ? token.href : ''
        const inner = parseInline(this, token.tokens) || escapeHtml(token.text || '')
        if (!/^(?:https?:|mailto:|#)/iu.test(href)) return inner
        const title = token.title ? ` title="${escapeHtml(token.title)}"` : ''
        return `<a href="${escapeHtml(href)}"${title} target="_blank" rel="noopener noreferrer">${inner}</a>`
      },
      image(token) {
        const src = resolveImageUrl(documentPath, token.href)
        const alt = escapeHtml(token.text || '')
        if (!src) return alt
        const title = token.title ? ` title="${escapeHtml(token.title)}"` : ''
        return `<img src="${escapeHtml(src)}" alt="${alt}"${title} loading="lazy">`
      },
    },
  })
  return marked.parse(source)
}

export function sanitizeMarkdownHtml(html) {
  return DOMPurify.sanitize(String(html || ''), {
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'button', 'textarea', 'select', 'option', 'link', 'meta', 'base'],
    FORBID_ATTR: ['srcset', 'formaction', 'xlink:href'],
    ADD_ATTR: ['target', 'rel'],
  })
}

function parseStyle(text) {
  const style = {}
  for (const declaration of String(text || '').split(';')) {
    const index = declaration.indexOf(':')
    if (index < 0) continue
    const property = declaration.slice(0, index).trim()
    const value = declaration.slice(index + 1).trim()
    if (!property || !value) continue
    if (property.startsWith('--')) style[property] = value
    else style[property.replace(/-([a-z])/gu, (_match, letter) => letter.toUpperCase())] = value
  }
  return style
}

const ATTRIBUTE_NAMES = {
  class: 'className',
  for: 'htmlFor',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
  tabindex: 'tabIndex',
  viewbox: 'viewBox',
  preserveaspectratio: 'preserveAspectRatio',
  gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform',
  patternunits: 'patternUnits',
  markerwidth: 'markerWidth',
  markerheight: 'markerHeight',
  refx: 'refX',
  refy: 'refY',
  textanchor: 'textAnchor',
  dominantbaseline: 'dominantBaseline',
  mathvariant: 'mathVariant',
  mathsize: 'mathSize',
}

function nodesToReact(React, nodes, keyPrefix) {
  const result = []
  let index = 0
  for (const node of Array.from(nodes)) {
    const key = `${keyPrefix}:${index}`
    index += 1
    if (node.nodeType === 3) {
      if (node.nodeValue) result.push(node.nodeValue)
      continue
    }
    if (node.nodeType !== 1) continue
    const tag = node.tagName.toLowerCase()
    const props = { key }
    for (const attr of Array.from(node.attributes)) {
      const name = attr.name
      if (name === 'style') {
        props.style = parseStyle(attr.value)
        continue
      }
      if (name.startsWith('on')) continue
      if (name.startsWith('data-') || name.startsWith('aria-')) {
        props[name] = attr.value
        continue
      }
      const lower = name.toLowerCase()
      const mapped = ATTRIBUTE_NAMES[lower] || lower.replace(/-([a-z])/gu, (_match, letter) => letter.toUpperCase())
      props[mapped] = attr.value
    }
    const children = nodesToReact(React, node.childNodes, key)
    result.push(React.createElement(tag, props, children.length > 0 ? children : undefined))
  }
  return result
}

export function renderMarkdownForDisplay(React, text, documentPath) {
  const html = sanitizeMarkdownHtml(renderMarkdownHtml(text, documentPath))
  const parsed = new DOMParser().parseFromString('<!doctype html><body>' + html + '</body>', 'text/html')
  return nodesToReact(React, parsed.body.childNodes, 'md')
}

export function renderMarkdownForPrint(text, documentPath) {
  return sanitizeMarkdownHtml(renderMarkdownHtml(text, documentPath))
}
