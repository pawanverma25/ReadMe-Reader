import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Book, Highlight, ReaderSettings, TocItem } from '../../types';
import { ensureEpubJsAssetsReady, EpubJsAssetUris } from '../../utils/epubjsAssets';
import { logError, logInfo, logWarn } from '../../utils/logger';
import {
  PdfViewerCanvasRef,
  SearchResultsPayload,
  TextSelectionPayload,
} from './PdfViewerCanvas';

interface EpubViewerCanvasProps {
  book: Book;
  fileUri: string;
  settings: ReaderSettings;
  currentPage: number;
  highlights?: Highlight[];
  onPageChange: (page: number, totalPages: number, cfi?: string) => void;
  onCoverGenerated?: (coverUrl: string) => void;
  onToggleOverlay: () => void;
  onOutlineReady?: (outline: TocItem[]) => void;
  onSearchResults?: (results: SearchResultsPayload) => void;
  onTextSelected?: (payload: TextSelectionPayload | null) => void;
  onHighlightTapped?: (highlightId: string) => void;
  onLoadError?: (message: string) => void;
}

export const EpubViewerCanvas = React.forwardRef<PdfViewerCanvasRef, EpubViewerCanvasProps>(
  (
    {
      book,
      fileUri,
      settings,
      currentPage,
      highlights = [],
      onPageChange,
      onCoverGenerated,
      onToggleOverlay,
      onOutlineReady,
      onSearchResults,
      onTextSelected,
      onHighlightTapped,
      onLoadError,
    },
    ref
  ) => {
    const webViewRef = useRef<WebView>(null);
    const epubLoadedRef = useRef<boolean>(false);
    const firstRenderedRef = useRef<boolean>(false);
    const lastStageRef = useRef<string>('init');
    const nativeWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const onLoadErrorRef = useRef(onLoadError);
    onLoadErrorRef.current = onLoadError;
    const [assetUris, setAssetUris] = useState<EpubJsAssetUris | null>(null);

    const clearNativeWatchdog = () => {
      if (nativeWatchdogRef.current) {
        clearTimeout(nativeWatchdogRef.current);
        nativeWatchdogRef.current = null;
      }
    };

    useEffect(() => {
      let active = true;
      firstRenderedRef.current = false;
      epubLoadedRef.current = false;
      lastStageRef.current = 'assets_start';
      logInfo('EPUB Load', `Start book=${book.id} uri=${fileUri}`);

      clearNativeWatchdog();
      nativeWatchdogRef.current = setTimeout(() => {
        if (!active || firstRenderedRef.current) return;
        const msg = `Timed out opening EPUB at stage "${lastStageRef.current}" (18s).`;
        logError('EPUB Load Timeout', `${msg} book=${book.id} uri=${fileUri}`);
        onLoadErrorRef.current?.(msg);
      }, 18000);

      ensureEpubJsAssetsReady()
        .then((uris) => {
          if (!active) return;
          lastStageRef.current = 'assets_ready';
          logInfo('EPUB Load', `Assets ready: jszip=${uris.jszipUri} epub=${uris.epubJsUri}`);
          setAssetUris(uris);
        })
        .catch((err) => {
          if (!active) return;
          clearNativeWatchdog();
          const msg = err?.message || 'Failed to load offline EPUB.js assets.';
          logError('EPUB Assets Error', `${msg} book=${book.id}`);
          onLoadErrorRef.current?.(msg);
        });

      return () => {
        active = false;
        clearNativeWatchdog();
      };
    }, [book.id, fileUri]);

    useImperativeHandle(ref, () => ({
      jumpToPage: (page: number) => {
        webViewRef.current?.injectJavaScript(`
          if (typeof window.jumpToPage === 'function') {
            window.jumpToPage(${page});
          }
          true;
        `);
      },
      nextPage: () => {
        webViewRef.current?.injectJavaScript(`
          if (typeof window.nextPage === 'function') {
            window.nextPage();
          }
          true;
        `);
      },
      prevPage: () => {
        webViewRef.current?.injectJavaScript(`
          if (typeof window.prevPage === 'function') {
            window.prevPage();
          }
          true;
        `);
      },
      searchText: (query: string) => {
        webViewRef.current?.injectJavaScript(`
          if (typeof window.searchEPUB === 'function') {
            window.searchEPUB(${JSON.stringify(query)});
          }
          true;
        `);
      },
      nextSearchMatch: () => {
        webViewRef.current?.injectJavaScript(`
          if (typeof window.nextSearchMatch === 'function') {
            window.nextSearchMatch();
          }
          true;
        `);
      },
      prevSearchMatch: () => {
        webViewRef.current?.injectJavaScript(`
          if (typeof window.prevSearchMatch === 'function') {
            window.prevSearchMatch();
          }
          true;
        `);
      },
      clearSearch: () => {
        webViewRef.current?.injectJavaScript(`
          if (typeof window.clearSearch === 'function') {
            window.clearSearch();
          }
          true;
        `);
      },
      submitPassword: () => {
        // EPUBs do not use PDF password flow
      },
      clearSelection: () => {
        webViewRef.current?.injectJavaScript(`
          if (typeof window.clearTextSelection === 'function') {
            window.clearTextSelection();
          }
          true;
        `);
      },
      refreshHighlights: (nextHighlights: Highlight[]) => {
        webViewRef.current?.injectJavaScript(`
          if (typeof window.refreshHighlights === 'function') {
            window.refreshHighlights(${JSON.stringify(nextHighlights)});
          }
          true;
        `);
      },
    }));

    const injectedJS = useMemo(() => {
      return `
        (function() {
          window.__EPUB_FILE_URI__ = ${JSON.stringify(fileUri)};
          window.__EPUB_INITIAL_PAGE__ = ${currentPage};
          window.__EPUB_INITIAL_CFI__ = ${JSON.stringify(book.lastCfi || '')};
          window.__EPUB_INITIAL_SETTINGS__ = ${JSON.stringify(settings)};
          window.__EPUB_INITIAL_HIGHLIGHTS__ = ${JSON.stringify(highlights)};
          window.__EPUB_NEEDS_COVER__ = ${JSON.stringify(!book.coverUrl || book.coverUrl.length <= 20)};
          if (typeof window.checkAndLoadEPUB === 'function') {
            window.checkAndLoadEPUB();
          }
        })();
        true;
      `;
    }, [book.id, fileUri]);

    useEffect(() => {
      if (webViewRef.current) {
        webViewRef.current.injectJavaScript(`
          if (typeof window.applyDynamicSettings === 'function') {
            window.applyDynamicSettings(${JSON.stringify(settings)});
          }
          true;
        `);
      }
    }, [
      settings.readerTheme,
      settings.readingMode,
      settings.sidePadding,
      settings.sidePaddingLongStrip,
      settings.sidePaddingPagedLtr,
      settings.sidePaddingPagedVertical,
      settings.grayscale,
      settings.inverted,
      settings.brightnessDim,
      settings.warmthFilter,
      settings.tapZonePreset,
      settings.invertTapZones,
      settings.epubFontSize,
      settings.epubLineHeight,
      settings.epubFontFamily,
    ]);

    useEffect(() => {
      if (webViewRef.current && epubLoadedRef.current) {
        webViewRef.current.injectJavaScript(`
          if (typeof window.refreshHighlights === 'function') {
            window.refreshHighlights(${JSON.stringify(highlights)});
          }
          true;
        `);
      }
    }, [highlights]);

    const handleMessage = (event: any) => {
      try {
        if (!event.nativeEvent.data) return;
        const data = JSON.parse(event.nativeEvent.data);

        switch (data.type) {
          case 'STAGE':
            if (data.stage) {
              lastStageRef.current = String(data.stage);
              logInfo('EPUB Stage', `${data.stage}${data.detail ? ` | ${data.detail}` : ''}`);
            }
            if (data.stage === 'rendition_rendered' || data.stage === 'rendition_displayed') {
              firstRenderedRef.current = true;
              clearNativeWatchdog();
            }
            break;
          case 'PAGE_CHANGE':
            if (!firstRenderedRef.current) {
              firstRenderedRef.current = true;
              clearNativeWatchdog();
            }
            if (typeof data.page === 'number' && typeof data.totalPages === 'number') {
              onPageChange(data.page, data.totalPages, typeof data.cfi === 'string' ? data.cfi : undefined);
            }
            break;
          case 'EPUB_LOADED':
            epubLoadedRef.current = true;
            lastStageRef.current = 'epub_loaded';
            logInfo('EPUB Load', `EPUB_LOADED totalPages=${data.totalPages || 0}`);
            break;
          case 'COVER_GENERATED':
            if (data.coverUrl && onCoverGenerated) {
              onCoverGenerated(data.coverUrl);
            }
            break;
          case 'TOGGLE_OVERLAY':
            onToggleOverlay();
            break;
          case 'OUTLINE_READY':
            if (Array.isArray(data.outline) && onOutlineReady) {
              onOutlineReady(data.outline);
            }
            break;
          case 'SEARCH_RESULTS':
            if (onSearchResults) {
              onSearchResults({
                total: data.total || 0,
                currentIndex: data.currentIndex || 0,
                activePage: data.activePage || 0,
              });
            }
            break;
          case 'TEXT_SELECTED':
            if (onTextSelected) {
              if (data.text) {
                onTextSelected({
                  page: data.page || 1,
                  text: data.text,
                  rects: [],
                  cfiRange: data.cfiRange,
                });
              } else {
                onTextSelected(null);
              }
            }
            break;
          case 'HIGHLIGHT_TAPPED':
            if (data.id && onHighlightTapped) {
              onHighlightTapped(data.id);
            }
            break;
          case 'CONSOLE_LOG':
            if (data.level === 'error') {
              logError('EPUB WebView Console', data.message);
            } else {
              logWarn('EPUB WebView Console', data.message);
            }
            break;
          case 'ERROR':
            clearNativeWatchdog();
            logError('EPUB WebView Error', `[stage=${lastStageRef.current}] ${data.message}`);
            onLoadErrorRef.current?.(data.message || 'Failed to open EPUB file.');
            break;
        }
      } catch (e) {
        logWarn('EPUB Message Parse', e);
      }
    };

    const htmlContent = useMemo(() => {
      if (!assetUris) return '';

      return `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background-color: #000000;
      -webkit-tap-highlight-color: transparent;
    }
    #viewer {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      transition: filter 0.15s ease;
    }
    #dim-overlay {
      position: fixed;
      inset: 0;
      background-color: #000000;
      opacity: 0;
      pointer-events: none;
      z-index: 9998;
    }
    #warmth-overlay {
      position: fixed;
      inset: 0;
      background-color: #FF8A00;
      opacity: 0;
      pointer-events: none;
      mix-blend-mode: multiply;
      z-index: 9999;
    }
    #loading-status {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #A1A1AA;
      font-family: -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: 14px;
      pointer-events: none;
      z-index: 10;
    }
  </style>
  <script>
    window.__EPUB_SCRIPT_ERRORS__ = [];
    window.__onEpubScriptError = function(name, src) {
      window.__EPUB_SCRIPT_ERRORS__.push(name + ' (' + src + ')');
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'ERROR',
          message: 'Failed to load script: ' + name + ' from ' + src
        }));
      }
    };
  </script>
  <script src="${assetUris.jszipUri}" onerror="window.__onEpubScriptError('jszip.min.js', this.src)"></script>
  <script src="${assetUris.epubJsUri}" onerror="window.__onEpubScriptError('epub.min.js', this.src)"></script>
</head>
<body>
  <div id="loading-status">Loading EPUB engine...</div>
  <div id="viewer"></div>
  <div id="dim-overlay"></div>
  <div id="warmth-overlay"></div>

  <script>
    (function() {
      var book = null;
      var rendition = null;
      var isLoadingStarted = false;
      var currentSettings = {};
      var currentHighlights = [];
      var activeHighlightCfis = [];
      var searchMatches = [];
      var searchMatchIndex = -1;
      var activeSearchCfis = [];
      var currentVirtualPage = 1;
      var totalVirtualPages = 1;
      var locationsReady = false;
      var hasActiveSelection = false;
      var firstPageRendered = false;
      var loadWatchdog = null;
      var cachedToc = null;
      var locationsStarted = false;
      var userNavigated = false;
      var pendingInitialPage = 1;

      var THEME_MAP = {
        oled: { bg: '#000000', fg: '#E4E4E7', link: '#8B5CF6' },
        dark: { bg: '#121218', fg: '#E4E4E7', link: '#8B5CF6' },
        sepia: { bg: '#F5ECD8', fg: '#3B2F23', link: '#8B4513' },
        light: { bg: '#FFFFFF', fg: '#18181B', link: '#4F46E5' }
      };

      var HIGHLIGHT_HEX = {
        yellow: '#FDD835',
        green: '#43A047',
        blue: '#1E88E5',
        pink: '#E91E63'
      };

      function postMsg(obj) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify(obj));
        }
      }

      function clearLoadWatchdog() {
        if (loadWatchdog) {
          clearTimeout(loadWatchdog);
          loadWatchdog = null;
        }
      }

      function hideLoadingStatus() {
        var statusEl = document.getElementById('loading-status');
        if (statusEl) statusEl.style.display = 'none';
      }

      function setLoadingStatus(text) {
        var statusEl = document.getElementById('loading-status');
        if (statusEl) {
          statusEl.style.display = 'flex';
          statusEl.textContent = text;
        }
      }

      function reportStage(stage, detail) {
        postMsg({ type: 'STAGE', stage: stage, detail: detail || '' });
      }

      window.onerror = function(message, source, lineno, colno, error) {
        var msg = String(message || (error && error.message) || 'Unknown WebView error');
        if (!firstPageRendered) {
          clearLoadWatchdog();
          postMsg({ type: 'ERROR', message: msg + ' (' + lineno + ':' + colno + ')' });
        } else {
          postMsg({ type: 'CONSOLE_LOG', level: 'error', message: msg + ' (' + lineno + ':' + colno + ')' });
        }
      };

      window.addEventListener('unhandledrejection', function(event) {
        var reason = event && event.reason;
        var msg = reason ? String(reason.message || reason) : 'Unhandled promise rejection in EPUB WebView';
        if (!firstPageRendered) {
          postMsg({ type: 'CONSOLE_LOG', level: 'error', message: 'UnhandledRejection: ' + msg });
        } else {
          postMsg({ type: 'CONSOLE_LOG', level: 'warn', message: 'UnhandledRejection: ' + msg });
        }
      });

      if (typeof console !== 'undefined' && typeof console.error === 'function') {
        var origConsoleError = console.error;
        console.error = function() {
          try {
            var parts = [];
            for (var i = 0; i < arguments.length; i++) {
              parts.push(String(arguments[i]));
            }
            postMsg({ type: 'CONSOLE_LOG', level: 'error', message: parts.join(' ') });
          } catch (_) {}
          return origConsoleError.apply(console, arguments);
        };
      }

      function getSidePaddingPct(s) {
        if (!s) return 4;
        if (s.readingMode === 'long_strip') {
          return typeof s.sidePaddingLongStrip === 'number' ? s.sidePaddingLongStrip : (s.sidePadding || 4);
        }
        if (s.readingMode === 'single_page_v') {
          return typeof s.sidePaddingPagedVertical === 'number' ? s.sidePaddingPagedVertical : (s.sidePadding || 4);
        }
        return typeof s.sidePaddingPagedLtr === 'number' ? s.sidePaddingPagedLtr : (s.sidePadding || 4);
      }

      function getFontFamilyCss(fam) {
        if (fam === 'sans-serif') return '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        if (fam === 'monospace') return '"Courier New", Courier, monospace';
        return 'Georgia, "Times New Roman", serif';
      }

      function applyThemeAndTypography() {
        var s = currentSettings || {};
        var themeKey = s.readerTheme || 'oled';
        var t = THEME_MAP[themeKey] || THEME_MAP.oled;

        document.documentElement.style.backgroundColor = t.bg;
        document.body.style.backgroundColor = t.bg;

        var viewerEl = document.getElementById('viewer');
        if (viewerEl) {
          var filters = [];
          if (s.grayscale) filters.push('grayscale(100%)');
          if (s.inverted) filters.push('invert(100%)');
          viewerEl.style.filter = filters.length ? filters.join(' ') : 'none';
        }

        var dimEl = document.getElementById('dim-overlay');
        if (dimEl) {
          var dimVal = Math.max(0, Math.min(70, Number(s.brightnessDim || 0)));
          dimEl.style.opacity = String(dimVal / 100);
        }

        var warmthEl = document.getElementById('warmth-overlay');
        if (warmthEl) {
          var warmVal = Math.max(0, Math.min(60, Number(s.warmthFilter || 0)));
          warmthEl.style.opacity = String(warmVal / 100);
        }

        if (!rendition) return;

        var fontSize = Number(s.epubFontSize || 18);
        var lineHeight = Number(s.epubLineHeight || 1.6);
        var fontFamily = getFontFamilyCss(s.epubFontFamily || 'serif');
        var padPct = Math.max(0, Math.min(25, getSidePaddingPct(s)));
        var padPx = Math.round((window.innerWidth || 360) * (padPct / 100));
        var hPad = Math.max(12, padPx);

        rendition.themes.default({
          'html': {
            'background-color': t.bg + ' !important',
            'margin': '0 !important',
            'padding': '0 !important'
          },
          'body': {
            'background-color': t.bg + ' !important',
            'color': t.fg + ' !important',
            'font-family': fontFamily + ' !important',
            'font-size': fontSize + 'px !important',
            'line-height': String(lineHeight) + ' !important',
            'padding-left': hPad + 'px !important',
            'padding-right': hPad + 'px !important',
            'box-sizing': 'border-box !important',
            'margin': '0 !important'
          },
          'p, li, blockquote': {
            'color': t.fg + ' !important',
            'font-family': fontFamily + ' !important',
            'font-size': fontSize + 'px !important',
            'line-height': String(lineHeight) + ' !important'
          },
          'div, span, h1, h2, h3, h4, h5, h6': {
            'color': t.fg + ' !important',
            'font-family': fontFamily + ' !important',
            'line-height': String(lineHeight) + ' !important'
          },
          'a': {
            'color': t.link + ' !important'
          },
          'img, svg': {
            'max-width': '100% !important',
            'height': 'auto !important'
          }
        });
      }

      function renderHighlights() {
        if (!rendition || !rendition.annotations) return;
        for (var i = 0; i < activeHighlightCfis.length; i++) {
          try {
            rendition.annotations.remove(activeHighlightCfis[i], 'highlight');
          } catch (_) {}
        }
        activeHighlightCfis = [];

        var list = currentHighlights || [];
        for (var j = 0; j < list.length; j++) {
          var hl = list[j];
          if (!hl || !hl.cfiRange) continue;
          (function(item) {
            var hex = HIGHLIGHT_HEX[item.color] || HIGHLIGHT_HEX.yellow;
            try {
              rendition.annotations.highlight(
                item.cfiRange,
                { id: item.id },
                function() {
                  postMsg({ type: 'HIGHLIGHT_TAPPED', id: item.id });
                },
                'hl-' + item.color,
                { fill: hex, 'fill-opacity': '0.35' }
              );
              activeHighlightCfis.push(item.cfiRange);
            } catch (_) {}
          })(hl);
        }
      }

      function cfiToPage(cfi) {
        if (!book || !cfi || !locationsReady) return 1;
        try {
          var locIdx = book.locations.locationFromCfi(cfi);
          if (typeof locIdx === 'number' && !isNaN(locIdx) && locIdx >= 0) {
            return Math.min(totalVirtualPages, locIdx + 1);
          }
        } catch (_) {}
        return 1;
      }

      function resolveTocHrefToPage(href) {
        if (!book || !href) return 1;
        try {
          var cleanHref = href.split('#')[0];
          var spineItem = book.spine.get(href) || book.spine.get(cleanHref);
          if (!spineItem && book.spine && Array.isArray(book.spine.spineItems)) {
            var targetTail = cleanHref;
            while (targetTail.indexOf('../') === 0) {
              targetTail = targetTail.slice(3);
            }
            for (var i = 0; i < book.spine.spineItems.length; i++) {
              var candidate = book.spine.spineItems[i];
              if (candidate && candidate.href && (candidate.href === cleanHref || candidate.href.endsWith('/' + targetTail) || targetTail.endsWith('/' + candidate.href))) {
                spineItem = candidate;
                break;
              }
            }
          }
          if (spineItem && spineItem.cfiBase) {
            if (locationsReady) {
              var locs = book.locations && book.locations._locations;
              if (Array.isArray(locs)) {
                var prefix = spineItem.cfiBase + '!';
                for (var k = 0; k < locs.length; k++) {
                  if (typeof locs[k] === 'string' && locs[k].indexOf(prefix) !== -1) {
                    return Math.min(totalVirtualPages, k + 1);
                  }
                }
              }
              var cfi = 'epubcfi(' + spineItem.cfiBase + '!/4/2/1:0)';
              var p = cfiToPage(cfi);
              if (p > 0) return p;
            }
            if (typeof spineItem.index === 'number') {
              return Math.max(1, spineItem.index + 1);
            }
          }
        } catch (_) {}
        return 1;
      }

      function mapNavItems(items, level) {
        var result = [];
        if (!Array.isArray(items)) return result;
        for (var i = 0; i < items.length; i++) {
          var item = items[i];
          var mapped = {
            title: (item.label || 'Section').trim(),
            page: resolveTocHrefToPage(item.href),
            level: level
          };
          if (item.subitems && item.subitems.length > 0) {
            mapped.children = mapNavItems(item.subitems, level + 1);
          }
          result.push(mapped);
        }
        return result;
      }

      function createRendition(targetCfiOrPage) {
        if (!book) return;
        var viewerEl = document.getElementById('viewer');
        if (rendition) {
          try { rendition.destroy(); } catch (_) {}
          rendition = null;
        }
        viewerEl.innerHTML = '';

        var isScrolled = (currentSettings && currentSettings.readingMode === 'long_strip');
        var vw = window.innerWidth || document.documentElement.clientWidth || 360;
        var vh = window.innerHeight || document.documentElement.clientHeight || 640;
        reportStage('rendition_create', 'mode=' + (isScrolled ? 'scrolled' : 'paginated') + ' size=' + vw + 'x' + vh);
        rendition = book.renderTo('viewer', {
          width: vw,
          height: vh,
          flow: isScrolled ? 'scrolled-doc' : 'paginated',
          manager: isScrolled ? 'continuous' : 'default',
          allowScriptedContent: true
        });

        applyThemeAndTypography();

        rendition.on('relocated', function(location) {
          if (!location || !location.start) return;
          if (!firstPageRendered) {
            firstPageRendered = true;
            clearLoadWatchdog();
            hideLoadingStatus();
          }
          if (pendingInitialPage > 1 && !locationsReady && !userNavigated) {
            return;
          }
          var page = 1;
          if (locationsReady && location.start.cfi) {
            page = cfiToPage(location.start.cfi);
          } else if (typeof location.start.index === 'number') {
            page = location.start.index + 1;
          }
          currentVirtualPage = page;
          postMsg({
            type: 'PAGE_CHANGE',
            page: page,
            totalPages: totalVirtualPages,
            cfi: location.start.cfi || ''
          });
        });

        rendition.on('selected', function(cfiRange) {
          if (!cfiRange || !book) return;
          book.getRange(cfiRange).then(function(range) {
            var text = range ? String(range.toString()).trim() : '';
            if (text.length > 0) {
              hasActiveSelection = true;
              postMsg({
                type: 'TEXT_SELECTED',
                page: currentVirtualPage,
                text: text,
                cfiRange: cfiRange
              });
            }
          }).catch(function() {});
        });

        rendition.on('click', function(e) {
          try {
            var iframes = document.querySelectorAll('#viewer iframe');
            for (var i = 0; i < iframes.length; i++) {
              var win = iframes[i].contentWindow;
              if (win && win.getSelection && String(win.getSelection().toString()).trim().length > 0) {
                return;
              }
            }
          } catch (_) {}

          if (hasActiveSelection) {
            hasActiveSelection = false;
            postMsg({ type: 'TEXT_SELECTED', text: '' });
            return;
          }

          var w = window.innerWidth || 360;
          var h = window.innerHeight || 640;
          var clientX = w / 2;
          var clientY = h / 2;
          if (e && typeof e.clientX === 'number') {
            var frameEl =
              e.target &&
              e.target.ownerDocument &&
              e.target.ownerDocument.defaultView &&
              e.target.ownerDocument.defaultView.frameElement;
            if (frameEl && typeof frameEl.getBoundingClientRect === 'function') {
              var rect = frameEl.getBoundingClientRect();
              clientX = rect.left + e.clientX;
              if (typeof e.clientY === 'number') {
                clientY = rect.top + e.clientY;
              }
            } else {
              clientX = e.clientX;
              if (typeof e.clientY === 'number') {
                clientY = e.clientY;
              }
            }
          }
          var isPaged = !(currentSettings && currentSettings.readingMode === 'long_strip');
          var preset =
            (currentSettings && currentSettings.tapZonePreset) ||
            (currentSettings && currentSettings.invertTapZones ? 'inverted' : 'standard');
          var xRatio = clientX / w;
          var yRatio = clientY / h;
          var action = 'hud';
          if (preset === 'inverted') {
            if (xRatio < 0.25) action = 'next';
            else if (xRatio > 0.75) action = 'prev';
          } else if (preset === 'right_hand') {
            if (xRatio < 0.20) action = 'prev';
            else if (xRatio >= 0.50) action = 'next';
          } else if (preset === 'left_hand') {
            if (xRatio <= 0.50) action = 'next';
            else if (xRatio > 0.80) action = 'prev';
          } else if (preset === 'l_shape') {
            if (yRatio < 0.22) action = 'hud';
            else if (yRatio > 0.70 || xRatio > 0.55) action = 'next';
            else if (xRatio < 0.35) action = 'prev';
          } else {
            if (xRatio < 0.25) action = 'prev';
            else if (xRatio > 0.75) action = 'next';
          }

          if (isPaged && action === 'prev') {
            userNavigated = true;
            rendition.prev();
          } else if (isPaged && action === 'next') {
            userNavigated = true;
            rendition.next();
          } else {
            postMsg({ type: 'TOGGLE_OVERLAY' });
          }
        });

        rendition.on('rendered', function() {
          firstPageRendered = true;
          clearLoadWatchdog();
          hideLoadingStatus();
          reportStage('rendition_rendered', 'ok');
        });

        var displayTarget = undefined;
        if (typeof targetCfiOrPage === 'string' && targetCfiOrPage.length > 0) {
          displayTarget = targetCfiOrPage;
        } else if (typeof targetCfiOrPage === 'number' && targetCfiOrPage > 1 && locationsReady) {
          displayTarget = book.locations.cfiFromLocation(Math.max(0, targetCfiOrPage - 1));
        }

        setLoadingStatus('Rendering first page...');
        reportStage('rendition_display_start', displayTarget ? String(displayTarget) : 'start');
        rendition.display(displayTarget).then(function() {
          firstPageRendered = true;
          clearLoadWatchdog();
          hideLoadingStatus();
          reportStage('rendition_displayed', 'ok');
          renderHighlights();
          startBackgroundLocations();
        }).catch(function(err) {
          if (displayTarget !== undefined) {
            reportStage('rendition_display_fallback', String(err && err.message ? err.message : err));
            return rendition.display().then(function() {
              firstPageRendered = true;
              clearLoadWatchdog();
              hideLoadingStatus();
              reportStage('rendition_displayed', 'fallback_ok');
              renderHighlights();
              startBackgroundLocations();
            });
          }
          throw err;
        }).catch(function(err) {
          clearLoadWatchdog();
          setLoadingStatus('Failed to display EPUB.');
          postMsg({ type: 'ERROR', message: String(err && err.message ? err.message : err) });
        });
      }

      function loadArrayBuffer(url) {
        return new Promise(function(resolve, reject) {
          function attempt(targetUrl, allowRetry) {
            var xhr = new XMLHttpRequest();
            xhr.open('GET', targetUrl, true);
            xhr.responseType = 'arraybuffer';
            xhr.onload = function() {
              if ((xhr.status === 200 || xhr.status === 0) && xhr.response && xhr.response.byteLength > 0) {
                resolve(xhr.response);
              } else if (allowRetry) {
                var encoded = encodeURI(url);
                if (encoded !== targetUrl) {
                  attempt(encoded, false);
                } else {
                  reject(new Error('XHR status ' + xhr.status + ' (empty=' + !xhr.response + ')'));
                }
              } else {
                reject(new Error('XHR status ' + xhr.status + ' (empty=' + !xhr.response + ')'));
              }
            };
            xhr.onerror = function() {
              if (allowRetry) {
                var encoded = encodeURI(url);
                if (encoded !== targetUrl) {
                  attempt(encoded, false);
                } else {
                  reject(new Error('XHR failed for ' + targetUrl));
                }
              } else {
                reject(new Error('XHR failed for ' + targetUrl));
              }
            };
            xhr.send();
          }
          attempt(url, true);
        });
      }

      window.applyDynamicSettings = function(newSettings) {
        var prevMode = currentSettings ? currentSettings.readingMode : null;
        currentSettings = Object.assign({}, currentSettings, newSettings || {});
        applyThemeAndTypography();

        if (book && rendition && prevMode && prevMode !== currentSettings.readingMode) {
          var loc = rendition.currentLocation();
          var cfi = (loc && loc.start && loc.start.cfi) ? loc.start.cfi : currentVirtualPage;
          createRendition(cfi);
        }
      };

      window.jumpToPage = function(page) {
        if (!book || !rendition) return;
        userNavigated = true;
        var target = Math.max(1, Math.min(totalVirtualPages, Number(page) || 1));
        if (locationsReady) {
          var cfi = book.locations.cfiFromLocation(target - 1);
          if (cfi) {
            rendition.display(cfi);
            return;
          }
        }
        var spineItem = book.spine.get(target - 1);
        if (spineItem) {
          rendition.display(spineItem.href);
        }
      };

      window.nextPage = function() {
        userNavigated = true;
        if (rendition) rendition.next();
      };

      window.prevPage = function() {
        userNavigated = true;
        if (rendition) rendition.prev();
      };

      window.clearTextSelection = function() {
        hasActiveSelection = false;
        try {
          var iframes = document.querySelectorAll('#viewer iframe');
          for (var i = 0; i < iframes.length; i++) {
            var win = iframes[i].contentWindow;
            if (win && win.getSelection) {
              win.getSelection().removeAllRanges();
            }
          }
        } catch (_) {}
      };

      window.refreshHighlights = function(nextHighlights) {
        currentHighlights = Array.isArray(nextHighlights) ? nextHighlights : [];
        renderHighlights();
      };

      function clearSearchHighlights() {
        if (!rendition || !rendition.annotations) return;
        for (var i = 0; i < activeSearchCfis.length; i++) {
          try {
            rendition.annotations.remove(activeSearchCfis[i], 'highlight');
          } catch (_) {}
        }
        activeSearchCfis = [];
        renderHighlights();
      }

      window.clearSearch = function() {
        clearSearchHighlights();
        searchMatches = [];
        searchMatchIndex = -1;
        postMsg({ type: 'SEARCH_RESULTS', total: 0, currentIndex: 0, activePage: 0 });
      };

      function focusSearchMatch(idx) {
        if (!searchMatches.length || idx < 0 || idx >= searchMatches.length) return;
        searchMatchIndex = idx;
        var m = searchMatches[idx];
        var activePage = cfiToPage(m.cfi);
        if (rendition && m.cfi) {
          rendition.display(m.cfi);
        }
        postMsg({
          type: 'SEARCH_RESULTS',
          total: searchMatches.length,
          currentIndex: idx + 1,
          activePage: activePage
        });
      }

      window.nextSearchMatch = function() {
        if (!searchMatches.length) return;
        focusSearchMatch((searchMatchIndex + 1) % searchMatches.length);
      };

      window.prevSearchMatch = function() {
        if (!searchMatches.length) return;
        focusSearchMatch((searchMatchIndex - 1 + searchMatches.length) % searchMatches.length);
      };

      window.searchEPUB = async function(query) {
        clearSearchHighlights();
        searchMatches = [];
        searchMatchIndex = -1;
        var q = String(query || '').trim();
        if (!q || !book) {
          postMsg({ type: 'SEARCH_RESULTS', total: 0, currentIndex: 0, activePage: 0 });
          return;
        }
        try {
          var items = book.spine.spineItems || [];
          for (var i = 0; i < items.length; i++) {
            var item = items[i];
            try {
              await item.load(book.load.bind(book));
              var found = item.find(q);
              if (Array.isArray(found) && found.length > 0) {
                for (var j = 0; j < found.length; j++) {
                  searchMatches.push(found[j]);
                  if (rendition && rendition.annotations && found[j].cfi) {
                    try {
                      rendition.annotations.highlight(
                        found[j].cfi,
                        {},
                        null,
                        'search-hl',
                        { fill: '#FF9800', 'fill-opacity': '0.45' }
                      );
                      activeSearchCfis.push(found[j].cfi);
                    } catch (_) {}
                  }
                }
              }
            } finally {
              try { item.unload(); } catch (_) {}
            }
          }
          if (searchMatches.length > 0) {
            focusSearchMatch(0);
          } else {
            postMsg({ type: 'SEARCH_RESULTS', total: 0, currentIndex: 0, activePage: 0 });
          }
        } catch (err) {
          postMsg({ type: 'SEARCH_RESULTS', total: 0, currentIndex: 0, activePage: 0 });
        }
      };

      function startBackgroundLocations() {
        if (locationsStarted || !book) return;
        locationsStarted = true;
        book.locations.generate(1024).then(function() {
          locationsReady = true;
          var locCount = book.locations.length();
          totalVirtualPages = Math.max(1, locCount || (book.spine ? book.spine.length : 1));
          if (cachedToc) {
            postMsg({ type: 'OUTLINE_READY', outline: mapNavItems(cachedToc, 0) });
          }
          if (pendingInitialPage > 1 && !userNavigated && rendition) {
            var targetPage = Math.min(totalVirtualPages, pendingInitialPage);
            pendingInitialPage = 1;
            var targetCfi = book.locations.cfiFromLocation(Math.max(0, targetPage - 1));
            if (targetCfi) {
              rendition.display(targetCfi).catch(function() {});
              return;
            }
          }
          var currentLoc = rendition && typeof rendition.currentLocation === 'function' ? rendition.currentLocation() : null;
          var currentCfi = (currentLoc && currentLoc.start && currentLoc.start.cfi) ? currentLoc.start.cfi : '';
          var updatedPage = currentCfi ? cfiToPage(currentCfi) : currentVirtualPage;
          currentVirtualPage = updatedPage;
          postMsg({
            type: 'PAGE_CHANGE',
            page: updatedPage,
            totalPages: totalVirtualPages,
            cfi: currentCfi
          });
        }).catch(function() {
          pendingInitialPage = 1;
        });
      }

      window.checkAndLoadEPUB = async function() {
        if (isLoadingStarted) return;
        if (!window.__EPUB_FILE_URI__) return;
        isLoadingStarted = true;

        currentSettings = window.__EPUB_INITIAL_SETTINGS__ || {};
        currentHighlights = window.__EPUB_INITIAL_HIGHLIGHTS__ || [];
        var initialPage = Number(window.__EPUB_INITIAL_PAGE__ || 1);
        var initialCfi = typeof window.__EPUB_INITIAL_CFI__ === 'string' ? window.__EPUB_INITIAL_CFI__ : '';
        pendingInitialPage = (!initialCfi && initialPage > 1) ? initialPage : 1;

        clearLoadWatchdog();
        loadWatchdog = setTimeout(function() {
          if (!firstPageRendered) {
            var statusEl = document.getElementById('loading-status');
            if (statusEl) statusEl.textContent = 'EPUB took too long to open.';
            postMsg({ type: 'ERROR', message: 'Timed out while opening EPUB file (15s).' });
          }
        }, 15000);

        try {
          reportStage('scripts_check', 'JSZip=' + typeof window.JSZip + ' ePub=' + typeof window.ePub);
          if (typeof window.JSZip !== 'function') {
            throw new Error('JSZip library failed to load.');
          }
          if (typeof window.ePub !== 'function') {
            throw new Error('ePub.js library failed to load.');
          }

          setLoadingStatus('Reading EPUB file...');
          reportStage('xhr_start', window.__EPUB_FILE_URI__);
          var buffer = await loadArrayBuffer(window.__EPUB_FILE_URI__);
          reportStage('xhr_done', 'bytes=' + buffer.byteLength);

          setLoadingStatus('Parsing EPUB...');
          var headerBytes = new Uint8Array(buffer.slice(0, 4));
          var headerHex = Array.prototype.map.call(headerBytes, function(b) {
            return ('0' + b.toString(16)).slice(-2);
          }).join('');
          if (headerBytes.length < 2 || headerBytes[0] !== 0x50 || headerBytes[1] !== 0x4b) {
            throw new Error('File is not a valid EPUB/ZIP archive (header=0x' + headerHex + ', bytes=' + buffer.byteLength + ').');
          }

          reportStage('epub_init', 'opening archive header=0x' + headerHex);
          book = window.ePub();
          var openFailedErr = null;
          if (typeof book.on === 'function') {
            book.on('openFailed', function(err) {
              openFailedErr = err || new Error('EPUB openFailed event fired');
            });
          }
          await book.open(buffer);
          if (openFailedErr) {
            throw openFailedErr;
          }
          var initialSpineCount = book.spine ? book.spine.length : 0;
          reportStage('epub_unpacked', 'spine=' + initialSpineCount);
          await Promise.race([
            book.opened,
            new Promise(function(_, reject) {
              setTimeout(function() {
                reject(new Error('Timed out waiting for EPUB book.opened after unpack (10s).'));
              }, 10000);
            })
          ]);

          totalVirtualPages = Math.max(1, book.spine ? book.spine.length : 1);
          reportStage('book_opened', 'spine=' + totalVirtualPages);
          createRendition(initialCfi || initialPage);
          postMsg({ type: 'EPUB_LOADED', totalPages: totalVirtualPages });

          book.loaded.navigation.then(function(nav) {
            if (nav && Array.isArray(nav.toc)) {
              cachedToc = nav.toc;
              postMsg({ type: 'OUTLINE_READY', outline: mapNavItems(cachedToc, 0) });
            }
          }).catch(function() {});

          if (window.__EPUB_NEEDS_COVER__) {
            book.coverUrl().then(function(url) {
              if (!url) return;
              fetch(url)
                .then(function(res) { return res.blob(); })
                .then(function(blob) {
                  var reader = new FileReader();
                  reader.onloadend = function() {
                    if (reader.result) {
                      postMsg({ type: 'COVER_GENERATED', coverUrl: String(reader.result) });
                    }
                  };
                  reader.readAsDataURL(blob);
                })
                .catch(function() {});
            }).catch(function() {});
          }
        } catch (err) {
          clearLoadWatchdog();
          var statusEl = document.getElementById('loading-status');
          if (statusEl) statusEl.textContent = 'Failed to open EPUB.';
          postMsg({ type: 'ERROR', message: String(err && err.message ? err.message : err) });
        }
      };

      if (window.__EPUB_FILE_URI__) {
        window.checkAndLoadEPUB();
      }
    })();
  </script>
</body>
</html>
      `;
    }, [assetUris]);

    if (!assetUris) {
      return (
        <View style={[styles.container, styles.assetLoadingContainer]}>
          <ActivityIndicator size="large" color="#8B5CF6" />
          <Text style={styles.assetLoadingText}>Preparing EPUB engine...</Text>
        </View>
      );
    }

    return (
      <View style={styles.container}>
        <WebView
          ref={webViewRef}
          originWhitelist={['*']}
          source={{ html: htmlContent, baseUrl: 'file:///' }}
          injectedJavaScriptBeforeContentLoaded={injectedJS}
          onMessage={handleMessage}
          onLoadEnd={() => {
            lastStageRef.current = 'webview_load_end';
            logInfo('EPUB Load', 'WebView onLoadEnd fired');
            webViewRef.current?.injectJavaScript(injectedJS);
          }}
          onError={(syntheticEvent) => {
            clearNativeWatchdog();
            const desc = syntheticEvent?.nativeEvent?.description || 'WebView failed to load.';
            logError('EPUB WebView onError', desc);
            onLoadErrorRef.current?.(desc);
          }}
          onHttpError={(syntheticEvent) => {
            const code = syntheticEvent?.nativeEvent?.statusCode;
            logWarn('EPUB WebView onHttpError', `status=${code}`);
          }}
          onRenderProcessGone={(syntheticEvent) => {
            clearNativeWatchdog();
            const didCrash = syntheticEvent?.nativeEvent?.didCrash;
            const msg = `EPUB WebView renderer process stopped (didCrash=${Boolean(didCrash)}).`;
            logError('EPUB WebView Crash', msg);
            onLoadErrorRef.current?.(msg);
          }}
          style={styles.webview}
          allowFileAccess={true}
          allowFileAccessFromFileURLs={true}
          allowUniversalAccessFromFileURLs={true}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
        />
      </View>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  assetLoadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  assetLoadingText: {
    color: '#A1A1AA',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 12,
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
