import { renderMarkdownForDisplay } from './markdown.js'
import { printMarkdown } from './print.js'

window.__ModuleLoader__.load({
  id: '@local/orangeheart-markdown',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useMemo, useRef, useState } = React;

    const NS = 'orangeheartMarkdown';
    const RENDERER_ID = '@local/orangeheart-markdown';

    const THEME_CSS = __THEME_CSS__;
    const PREVIEW_CSS = __PREVIEW_CSS__;
    const PRINT_CSS = __PRINT_CSS__;
    const TOOLBAR_CSS = __TOOLBAR_CSS__;

    const LOCALE = {
      zh: {
        viewerLabel: 'OrangeHeart',
        exportPdf: '导出 PDF',
        reading: '正在读取完整文档…',
        printing: '正在打开系统打印…',
        printOpened: '已打开系统打印对话框',
        exportFailed: '导出失败',
        noPath: '文档路径尚未就绪',
        noPreview: '预览尚未就绪，请稍后重试',
        changed: '文件在读取过程中发生变化，请重试',
        emptyPage: '文档读取没有返回内容',
        tooManyPages: '文档分页过多，无法导出',
      },
      en: {
        viewerLabel: 'OrangeHeart',
        exportPdf: 'Export PDF',
        reading: 'Reading the full document…',
        printing: 'Opening the system print dialog…',
        printOpened: 'Print dialog opened',
        exportFailed: 'Export failed',
        noPath: 'The document path is not ready yet',
        noPreview: 'Preview is not ready yet, please try again',
        changed: 'The file changed while it was being read, please try again',
        emptyPage: 'The document read returned no content',
        tooManyPages: 'The document has too many pages to export',
      },
    };

    const exportHandlers = new Map();
    let workspaceFilesRemote = null;

    function textOf(t, key, fallback) {
      if (typeof t === 'function') {
        try {
          const value = t(key);
          if (typeof value === 'string' && value !== '' && value !== key) return value;
        } catch (e) {
          // Fall through to the bundled English copy.
        }
      }
      return fallback;
    }

    function bridgeKey(sessionId, tabId) {
      return String(sessionId ?? '') + '::' + String(tabId ?? '');
    }

    function fileNameOf(filePath) {
      const parts = String(filePath || '').split(/[\\/]/);
      return parts[parts.length - 1] || 'document';
    }

    async function readWholeMarkdown(remote, sessionId, filePath, signal) {
      if (!remote || typeof remote.read !== 'function') throw new Error('workspaceFiles.read unavailable');
      let offset = 1;
      const parts = [];
      let version;
      for (let guard = 0; guard < 10000; guard += 1) {
        const result = await remote.read(sessionId, filePath, { offset }, signal);
        if (!result || result.ok !== true) {
          const error = result && result.error ? result.error : {};
          throw new Error(error.message || error.code || 'read failed');
        }
        const page = result.value;
        if (!page || typeof page.text !== 'string') throw new Error('invalid document page');
        if (version !== undefined && page.version !== version) throw new Error('changed');
        version = page.version;
        if (page.lines > 0) parts.push(page.text);
        if (page.eof) return parts.join('\n');
        if (!(page.lines > 0)) throw new Error('emptyPage');
        offset += page.lines;
      }
      throw new Error('tooManyPages');
    }

    function OrangeHeartBody(props) {
      const {
        content, resourceAddress, useTabInfo, useResource, t, sessionId,
      } = props;
      const tabInfo = typeof useTabInfo === 'function' ? useTabInfo() : null;
      const tab = tabInfo && tabInfo.tab ? tabInfo.tab : null;
      const resource = typeof useResource === 'function' ? useResource(resourceAddress) : null;
      const absolutePath = resource && resource.value ? resource.value.absolutePath : undefined;
      const key = bridgeKey(sessionId, tab && tab.id);
      const tabSignal = tab && tab.signal ? tab.signal : undefined;

      const [status, setStatus] = useState(null);
      const [fullDoc, setFullDoc] = useState(null);
      const exportingRef = useRef(false);
      const disposedRef = useRef(false);

      useEffect(() => {
        if (!absolutePath || !workspaceFilesRemote) {
          setFullDoc(null);
          return undefined;
        }
        let cancelled = false;
        readWholeMarkdown(workspaceFilesRemote, sessionId, absolutePath, tabSignal)
          .then((text) => {
            if (!cancelled) setFullDoc({ path: absolutePath, text });
          })
          .catch(() => {
            if (!cancelled) setFullDoc(null);
          });
        return () => {
          cancelled = true;
        };
      }, [absolutePath, content, sessionId, tabSignal]);

      const fullText = fullDoc && fullDoc.path === absolutePath ? fullDoc.text : null;
      const preview = useMemo(() => {
        const text = fullText !== null
          ? fullText
          : (content && content.kind === 'text' ? content.text : '');
        return renderMarkdownForDisplay(React, text, absolutePath);
      }, [content, absolutePath, fullText]);

      useEffect(() => () => {
        disposedRef.current = true;
      }, []);

      useEffect(() => {
        if (!status || status.tone === 'error') return undefined;
        const timer = setTimeout(() => setStatus(null), 4000);
        return () => clearTimeout(timer);
      }, [status]);

      const exportPdf = useCallback(() => {
        if (exportingRef.current) return Promise.resolve();
        const label = (key, fallback) => textOf(t, key, fallback);
        if (!absolutePath) {
          setStatus({ tone: 'error', text: label('noPath', LOCALE.en.noPath) });
          return Promise.resolve();
        }
        if (!workspaceFilesRemote) {
          setStatus({ tone: 'error', text: label('exportFailed', LOCALE.en.exportFailed) });
          return Promise.resolve();
        }
        exportingRef.current = true;
        setStatus({ tone: 'notice', text: label('reading', LOCALE.en.reading) });
        return (async () => {
          try {
            const text = await readWholeMarkdown(workspaceFilesRemote, sessionId, absolutePath, tabSignal);
            if (disposedRef.current) return;
            setStatus({ tone: 'notice', text: label('printing', LOCALE.en.printing) });
            await new Promise((resolve) => setTimeout(resolve, 150));
            if (disposedRef.current) return;
            await printMarkdown({
              title: fileNameOf(absolutePath),
              text,
              documentPath: absolutePath,
              themeCss: THEME_CSS,
              printCss: PRINT_CSS,
            });
            if (!disposedRef.current) {
              setStatus({ tone: 'notice', text: label('printOpened', LOCALE.en.printOpened) });
            }
          } catch (error) {
            const message = error && error.message ? error.message : String(error);
            const translated = message === 'changed' ? label('changed', LOCALE.en.changed)
              : message === 'emptyPage' ? label('emptyPage', LOCALE.en.emptyPage)
                : message === 'tooManyPages' ? label('tooManyPages', LOCALE.en.tooManyPages)
                  : message;
            if (!disposedRef.current) {
              setStatus({ tone: 'error', text: label('exportFailed', LOCALE.en.exportFailed) + ': ' + translated });
            }
          } finally {
            exportingRef.current = false;
          }
        })();
      }, [absolutePath, sessionId, t, tabSignal]);

      useEffect(() => {
        exportHandlers.set(key, exportPdf);
        return () => {
          if (exportHandlers.get(key) === exportPdf) exportHandlers.delete(key);
        };
      }, [exportPdf, key]);

      return h('div', { className: 'dsh-oh-paper', 'data-orangeheart-preview': 'true' },
        h('style', { dangerouslySetInnerHTML: { __html: THEME_CSS + '\n' + PREVIEW_CSS } }),
        h('div', { className: 'dsh-oh-markdown', 'data-document-markdown': 'true' }, preview),
        status
          ? h('div', {
            className: 'dsh-oh-status',
            'data-tone': status.tone,
            role: status.tone === 'error' ? 'alert' : 'status',
          }, status.text)
          : null);
    }

    function OrangeHeartExportAction({ useTabInfo, sessionId, t }) {
      const tabInfo = typeof useTabInfo === 'function' ? useTabInfo() : null;
      const tab = tabInfo && tabInfo.tab ? tabInfo.tab : null;
      const key = bridgeKey(sessionId, tab && tab.id);
      const [busy, setBusy] = useState(false);
      const [missing, setMissing] = useState(false);
      const label = textOf(t, 'exportPdf', LOCALE.en.exportPdf);

      const onClick = useCallback(async () => {
        const handler = exportHandlers.get(key);
        if (!handler) {
          setMissing(true);
          return;
        }
        if (busy) return;
        setMissing(false);
        setBusy(true);
        try {
          await handler();
        } finally {
          setBusy(false);
        }
      }, [busy, key]);

      return h(React.Fragment, null,
        h('style', { dangerouslySetInnerHTML: { __html: TOOLBAR_CSS } }),
        h('button', {
          type: 'button',
          className: 'dsh-oh-export',
          'data-exporting': busy ? 'true' : undefined,
          'data-export-missing': missing ? 'true' : undefined,
          disabled: busy,
          'aria-label': label,
          title: missing ? textOf(t, 'noPreview', LOCALE.en.noPreview) : label,
          onClick,
        },
        h('svg', {
          viewBox: '0 0 16 16',
          width: 16,
          height: 16,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        h('path', { d: 'M4 1.5h5.5L12.5 4.5v9a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Z' }),
        h('path', { d: 'M9.5 1.5v3h3' }),
        h('path', { d: 'M8 7v4.5M6 9.8 8 11.8l2-2' })),
        h('span', { className: 'dsh-oh-export-label' }, label)));
    }

    const plugin = {
      inject: ['slots', 'locale', 'remote', 'remote.workspaceFiles'],
      apply(ctx) {
        workspaceFilesRemote = ctx.remote && ctx.remote.workspaceFiles ? ctx.remote.workspaceFiles : null;
        const t = ctx.locale && typeof ctx.locale.bind === 'function'
          ? ctx.locale.bind(NS)
          : (key) => (LOCALE.en[key] || key);
        ctx.effect(() => ctx.locale.register(NS, { zh: LOCALE.zh, en: LOCALE.en }), 'orangeheart-markdown: locale');
        ctx.inject(['documentPreviews'], (scoped) => {
          scoped.effect(() => scoped.documentPreviews.register({
            id: RENDERER_ID,
            extensions: ['md', 'markdown'],
            priority: 'extension',
            title: () => textOf(t, 'viewerLabel', LOCALE.en.viewerLabel),
            loading: 'text-pages',
            wrap: true,
          }), 'orangeheart-markdown: renderer metadata');
          scoped.effect(() => scoped.slots.inject('sidebar.right.tab.document', () => scoped.slots.register({
            name: 'sidebar.right.tab.document',
            key: RENDERER_ID,
            locale: NS,
          }, OrangeHeartBody)), 'orangeheart-markdown: body');
          scoped.effect(() => scoped.slots.inject('sidebar.right.tab.document.action', () => scoped.slots.register({
            name: 'sidebar.right.tab.document.action',
            key: RENDERER_ID,
            locale: NS,
          }, OrangeHeartExportAction)), 'orangeheart-markdown: export action');
        });
        ctx.effect(() => () => {
          workspaceFilesRemote = null;
          exportHandlers.clear();
        }, 'orangeheart-markdown: cleanup');
      },
    };
    if (typeof globalThis !== 'undefined' && globalThis.__ORANGEHEART_MARKDOWN_TEST__) {
        plugin.__test = { readWholeMarkdown, fileNameOf, textOf };
    }
    return plugin;
  },
});
