import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Book, Highlight, HighlightRect, ReaderSettings, TocItem } from '../../types';
import { ensurePdfJsAssetsReady, PdfJsAssetUris } from '../../utils/pdfjsAssets';

export interface PdfViewerCanvasRef {
  jumpToPage: (page: number) => void;
  nextPage: () => void;
  prevPage: () => void;
  searchText: (query: string) => void;
  nextSearchMatch: () => void;
  prevSearchMatch: () => void;
  clearSearch: () => void;
  submitPassword: (password: string) => void;
  clearSelection: () => void;
  refreshHighlights: (highlights: Highlight[]) => void;
}

export interface TextSelectionPayload {
  page: number;
  text: string;
  rects: HighlightRect[];
  cfiRange?: string;
}

export interface SearchResultsPayload {
  total: number;
  currentIndex: number;
  activePage: number;
}

interface PdfViewerCanvasProps {
  book: Book;
  fileUri: string;
  settings: ReaderSettings;
  currentPage: number;
  highlights?: Highlight[];
  onPageChange: (page: number, totalPages: number) => void;
  onCoverGenerated?: (coverUrl: string) => void;
  onToggleOverlay: () => void;
  onOutlineReady?: (outline: TocItem[]) => void;
  onSearchResults?: (results: SearchResultsPayload) => void;
  onTextSelected?: (payload: TextSelectionPayload | null) => void;
  onPasswordRequired?: (incorrect: boolean) => void;
  onHighlightTapped?: (highlightId: string) => void;
}

export const PdfViewerCanvas = React.forwardRef<PdfViewerCanvasRef, PdfViewerCanvasProps>(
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
      onPasswordRequired,
      onHighlightTapped,
    },
    ref
  ) => {
    const webViewRef = useRef<WebView>(null);
    const pdfLoadedRef = useRef<boolean>(false);
    const [assetUris, setAssetUris] = useState<PdfJsAssetUris | null>(null);

    useEffect(() => {
      ensurePdfJsAssetsReady()
        .then(setAssetUris)
        .catch((err) => {
          console.error('[PdfViewerCanvas] Failed to load offline PDF.js assets:', err);
        });
    }, []);

    // Expose explicit programmatic controls to React Native UI without bidirectional echo
    useImperativeHandle(ref, () => ({
      jumpToPage: (page: number) => {
        console.log('[PdfViewerCanvas] Imperative jumpToPage called:', page);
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
          if (typeof window.searchPDF === 'function') {
            window.searchPDF(${JSON.stringify(query)});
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
      submitPassword: (password: string) => {
        webViewRef.current?.injectJavaScript(`
          if (typeof window.submitPassword === 'function') {
            window.submitPassword(${JSON.stringify(password)});
          }
          true;
        `);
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

    // Inject PDF file URI directly into V8 global window scope (0 JVM Heap allocation)
    const injectedJS = useMemo(() => {
      console.log('[PdfViewerCanvas] Preparing injectedJS payload. File URI:', fileUri);
      return `
        (function() {
          window.__PDF_FILE_URI__ = ${JSON.stringify(fileUri)};
          window.__PDF_INITIAL_PAGE__ = ${currentPage};
          window.__PDF_INITIAL_SETTINGS__ = ${JSON.stringify(settings)};
          window.__PDF_INITIAL_HIGHLIGHTS__ = ${JSON.stringify(highlights)};
          if (typeof window.checkAndLoadPDF === 'function') {
            window.checkAndLoadPDF();
          }
        })();
        true;
      `;
    }, [book.id, fileUri]);

    // Inject dynamic settings updates directly into V8 engine WITHOUT reloading the WebView
    useEffect(() => {
      if (webViewRef.current) {
        console.log('[PdfViewerCanvas] Injecting dynamic settings into V8 engine:', settings);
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
      settings.doubleTapToZoom,
      settings.brightnessDim,
      settings.warmthFilter,
      settings.tapZonePreset,
      settings.invertTapZones,
    ]);

    // Sync persisted highlights into WebView whenever highlights array changes
    useEffect(() => {
      if (webViewRef.current) {
        webViewRef.current.injectJavaScript(`
          if (typeof window.refreshHighlights === 'function') {
            window.refreshHighlights(${JSON.stringify(highlights)});
          }
          true;
        `);
      }
    }, [highlights]);

  // Construct static base HTML string ONCE so WebView source prop NEVER changes
  const htmlContent = useMemo(() => {
    if (!assetUris) return '';
    return `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=3.0, user-scalable=yes">
  <script src="${assetUris.pdfJsUri}"></script>
  <link rel="stylesheet" href="${assetUris.pdfViewerCssUri}">
  <style>
    :root {
      --bg-color: #000000;
      --side-padding: 0%;
      --canvas-filter: none;
      --dim-opacity: 0;
      --warmth-opacity: 0;
    }

    * {
      box-sizing: border-box;
      user-select: none;
      -webkit-user-select: none;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: 100%;
      height: 100%;
      background-color: var(--bg-color);
      color: #FFFFFF;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      overflow: hidden;
      transition: background-color 0.2s ease;
    }
    
    #scroll-container {
      width: 100%;
      height: 100%;
      overflow-x: hidden;
      overflow-y: auto;
      background-color: var(--bg-color);
      box-sizing: border-box;
      transition: background-color 0.2s ease;
      -webkit-overflow-scrolling: touch;
    }

    /* Continuous Long Strip webtoon strip layout */
    .long-strip {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-top: 8px;
      padding-bottom: 8px;
      padding-left: var(--side-padding);
      padding-right: var(--side-padding);
      width: 100%;
      box-sizing: border-box;
      align-items: center;
    }

    .long-strip .page-wrapper {
      width: 100%;
      min-height: 0;
      padding: 0;
      margin: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      box-sizing: border-box;
      position: relative;
    }

    /* Single Page Slider & Touch Swipe Animation */
    .single-page-viewport {
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      position: relative;
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 0;
      margin: 0;
      box-sizing: border-box;
    }

    .single-page-slider {
      display: flex;
      flex-direction: row;
      width: 100vw;
      height: 100vh;
      transition: transform 0.32s cubic-bezier(0.25, 1, 0.5, 1);
      will-change: transform;
    }

    .single-page-slider.vertical {
      flex-direction: column;
    }

    .single-page-viewport .page-wrapper {
      width: 100vw;
      min-width: 100vw;
      max-width: 100vw;
      height: 100vh;
      min-height: 100vh;
      max-height: 100vh;
      flex-shrink: 0;
      flex-grow: 0;
      overflow: hidden;
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 6px;
      padding-left: var(--side-padding);
      padding-right: var(--side-padding);
      box-sizing: border-box;
    }

    .single-page-slider:not(.vertical) .page-wrapper {
      flex-basis: 100vw;
    }

    .single-page-slider.vertical .page-wrapper {
      flex-basis: 100vh;
    }

    #app {
      transition: transform 0.28s cubic-bezier(0.25, 0.1, 0.25, 1);
      will-change: transform;
      transform-origin: center center;
      transform: translateZ(0);
      backface-visibility: hidden;
      transform-style: preserve-3d;
    }

    .page-wrapper {
      transition: transform 0.25s cubic-bezier(0.2, 0, 0, 1);
      will-change: transform;
    }

    .page-container {
      position: relative;
      margin: 0 auto;
      box-shadow: 0 4px 16px rgba(0,0,0,0.5);
      border-radius: 4px;
      overflow: hidden;
      box-sizing: content-box;
    }

    .page-container canvas {
      display: block;
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      box-shadow: none;
      border-radius: 0;
      filter: var(--canvas-filter);
      pointer-events: none;
    }

    .page-container .textLayer {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      overflow: hidden;
      opacity: 1;
      line-height: 1;
      -webkit-text-size-adjust: none;
      text-size-adjust: none;
      forced-color-adjust: none;
      transform-origin: 0 0;
      z-index: 2;
      user-select: text !important;
      -webkit-user-select: text !important;
    }

    .page-container .textLayer :is(span, br) {
      color: transparent !important;
      position: absolute;
      white-space: pre;
      cursor: text;
      transform-origin: 0 0;
      user-select: text !important;
      -webkit-user-select: text !important;
    }

    .page-container .textLayer span.markedContent {
      top: 0;
      height: 0;
    }

    .page-container .textLayer ::selection {
      background: rgba(0, 102, 255, 0.38) !important;
    }

    .page-container .textLayer ::-moz-selection {
      background: rgba(0, 102, 255, 0.38) !important;
    }

    .page-container .textLayer .endOfContent {
      display: block;
      position: absolute;
      inset: 100% 0 0;
      z-index: -1;
      cursor: default;
      user-select: none;
      -webkit-user-select: none;
    }

    .page-placeholder {
      display: flex;
      justify-content: center;
      align-items: center;
      color: #666666;
      font-size: 14px;
      font-weight: 500;
    }

    .loading-text {
      position: absolute;
      top: 45%;
      left: 0;
      right: 0;
      text-align: center;
      font-size: 15px;
      font-weight: 600;
      opacity: 0.85;
    }

    .highlight-layer {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      pointer-events: none;
      z-index: 1;
    }

    .pdf-highlight {
      position: absolute;
      border-radius: 2px;
      pointer-events: none;
    }

    .pdf-highlight.has-note {
      border-bottom: 2px solid rgba(255, 255, 255, 0.85);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
    }

    .page-container .textLayer span.search-match {
      background-color: rgba(255, 193, 7, 0.42) !important;
      border-radius: 2px;
    }

    .page-container .textLayer span.search-match-active {
      background-color: rgba(255, 87, 34, 0.6) !important;
      outline: 1.5px solid rgba(255, 87, 34, 0.9);
      border-radius: 2px;
    }

    #dim-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background-color: #000000;
      opacity: var(--dim-opacity);
      pointer-events: none;
      z-index: 900;
    }

    #warmth-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background-color: rgb(255, 140, 26);
      opacity: var(--warmth-opacity);
      pointer-events: none;
      z-index: 901;
    }
  </style>
</head>
<body>
  <div id="scroll-container">
    <div id="app">
      <div class="loading-text" id="loader">Preparing PDF Document...</div>
    </div>
  </div>
  <div id="dim-overlay"></div>
  <div id="warmth-overlay"></div>

  <script>
    // Forward console logs to React Native
    (function() {
      const origLog = console.log;
      const origErr = console.error;
      const origWarn = console.warn;
      console.log = function(...args) {
        origLog.apply(console, args);
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'CONSOLE_LOG', level: 'LOG', msg: args.join(' ') }));
        }
      };
      console.error = function(...args) {
        origErr.apply(console, args);
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'CONSOLE_LOG', level: 'ERROR', msg: args.join(' ') }));
        }
      };
      console.warn = function(...args) {
        origWarn.apply(console, args);
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'CONSOLE_LOG', level: 'WARN', msg: args.join(' ') }));
        }
      };
    })();

    console.log('[WebView HTML] Initializing WebView PDF script...');

    if (typeof pdfjsLib !== 'undefined') {
      pdfjsLib.GlobalWorkerOptions.workerSrc = ${JSON.stringify(assetUris.pdfWorkerUri)};
      console.log('[WebView HTML] Offline PDF.js workerSrc set successfully.');
    } else {
      console.error('[WebView HTML] ERROR: pdfjsLib is undefined! Local asset failed to load.');
    }

    let pdfDoc = null;
    let totalPages = 1;
    let currentPage = 1;
    let readingMode = "long_strip";
    let volumeKeyNav = false;
    let isInitialJumpDone = false;
    let isCoverGenerated = false;
    let currentSidePadding = 0;

    // Annotations, Search, Password state
    let savedHighlights = [];
    let pendingPasswordCallback = null;
    let searchQuery = '';
    let searchMatches = [];
    let activeSearchIdx = -1;
    let searchGeneration = 0;
    let lastReportedSelection = false;

    // Gesture & Animation queue for Single Page mode (glitch-free back-to-back swiping)
    let isTransitioning = false;
    let pendingNavDirection = 0; // +1 for next, -1 for prev
    let transitionTimeout = null;
    let isUserTouching = false;
    let touchStartX = 0;
    let touchStartY = 0;

    // Estimated page height based on page aspect ratio and dynamic side padding
    let pageAspectRatio = 1.414;
    function getEstimatedPageHeight() {
      const padPct = (readingMode === 'single_page_h') ? 0 : currentSidePadding;
      const availWidth = window.innerWidth * (1 - (padPct * 2) / 100);
      return Math.max(Math.round(availWidth * pageAspectRatio), 180);
    }
    let estimatedPageHeight = getEstimatedPageHeight();

    // Page rendering cache & virtualization maps
    const renderedPages = new Set();
    const renderingPages = new Set();
    let intersectionObserver = null;

    function loadFileAsArrayBuffer(url) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.responseType = 'arraybuffer';
        xhr.onload = function() {
          if ((xhr.status === 200 || xhr.status === 0) && xhr.response && xhr.response.byteLength > 0) {
            resolve(xhr.response);
          } else {
            reject(new Error('XHR status ' + xhr.status + ' loading ' + url));
          }
        };
        xhr.onerror = function() {
          reject(new Error('XHR network error on file URI: ' + url));
        };
        xhr.send();
      });
    }

    window.checkAndLoadPDF = function() {
      if (window.__PDF_INITIAL_HIGHLIGHTS__) {
        savedHighlights = Array.isArray(window.__PDF_INITIAL_HIGHLIGHTS__) ? window.__PDF_INITIAL_HIGHLIGHTS__ : [];
      }
      if (window.__PDF_FILE_URI__ && !pdfDoc) {
        console.log('[WebView HTML] checkAndLoadPDF triggered with URI:', window.__PDF_FILE_URI__);
        initPDFFromFileUri(window.__PDF_FILE_URI__, window.__PDF_INITIAL_PAGE__, window.__PDF_INITIAL_SETTINGS__);
      }
    };

    function createLoadingTask(buffer, fileUri, useWorker) {
      const opts = buffer
        ? { data: buffer, disableWorker: !useWorker }
        : { url: fileUri, disableRange: true, disableStream: true, disableWorker: !useWorker };
      const task = pdfjsLib.getDocument(opts);
      task.onPassword = function(updatePassword, reason) {
        pendingPasswordCallback = updatePassword;
        const incorrect = typeof pdfjsLib !== 'undefined' && pdfjsLib.PasswordResponses
          ? reason === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD
          : reason === 2;
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'PASSWORD_REQUIRED',
            incorrect: Boolean(incorrect)
          }));
        }
      };
      return task;
    }

    window.submitPassword = function(pwd) {
      if (typeof pendingPasswordCallback === 'function') {
        const cb = pendingPasswordCallback;
        pendingPasswordCallback = null;
        cb(pwd);
      }
    };

    async function extractOutline(doc) {
      try {
        const rawOutline = await doc.getOutline();
        if (!rawOutline || !Array.isArray(rawOutline) || rawOutline.length === 0) {
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'OUTLINE_READY', outline: [] }));
          }
          return;
        }

        async function resolvePageNumber(dest) {
          try {
            let resolved = dest;
            if (typeof dest === 'string') {
              resolved = await doc.getDestination(dest);
            }
            if (Array.isArray(resolved) && resolved.length > 0) {
              const ref = resolved[0];
              if (typeof ref === 'number') return ref + 1;
              if (ref && typeof ref === 'object') {
                const idx = await doc.getPageIndex(ref);
                return idx + 1;
              }
            }
          } catch (_) {}
          return 1;
        }

        async function walk(items, level) {
          const result = [];
          for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const page = item.dest ? await resolvePageNumber(item.dest) : 1;
            const children = item.items && item.items.length > 0 ? await walk(item.items, level + 1) : [];
            result.push({
              title: (item.title || 'Untitled').trim(),
              page: Math.max(1, Math.min(doc.numPages, page)),
              level: level,
              children: children
            });
          }
          return result;
        }

        const outline = await walk(rawOutline, 0);
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'OUTLINE_READY', outline: outline }));
        }
      } catch (outlineErr) {
        console.warn('[WebView HTML] Failed to extract outline:', outlineErr);
      }
    }

    async function initPDFFromFileUri(fileUri, initialPage, initialSettings) {
      console.log('[WebView HTML] initPDFFromFileUri called:', fileUri);
      const loader = document.getElementById('loader');
      try {
        if (initialPage) currentPage = initialPage;
        if (initialSettings) applyDynamicSettings(initialSettings);

        let buffer = null;
        try {
          console.log('[WebView HTML] Loading PDF ArrayBuffer via native Chromium XHR...');
          buffer = await loadFileAsArrayBuffer(fileUri);
          console.log('[WebView HTML] ArrayBuffer loaded successfully! Bytes:', buffer.byteLength);
        } catch (xhrErr) {
          console.warn('[WebView HTML] Direct XHR failed, trying encoded URI...', xhrErr);
          try {
            buffer = await loadFileAsArrayBuffer(encodeURI(fileUri));
          } catch (encErr) {
            console.warn('[WebView HTML] Encoded XHR failed, attempting PDF.js direct URL stream...', encErr);
          }
        }

        let passwordPrompted = false;
        let loadingTask = createLoadingTask(buffer, fileUri, true);
        const origOnPw = loadingTask.onPassword;
        loadingTask.onPassword = function(cb, reason) {
          passwordPrompted = true;
          origOnPw(cb, reason);
        };

        try {
          pdfDoc = await loadingTask.promise;
        } catch (workerErr) {
          if (passwordPrompted || (workerErr && workerErr.name === 'PasswordException')) {
            throw workerErr;
          }
          console.warn('[WebView HTML] Worker init failed, falling back to disableWorker: true', workerErr);
          loadingTask = createLoadingTask(buffer, fileUri, false);
          pdfDoc = await loadingTask.promise;
        }

        totalPages = pdfDoc.numPages;
        console.log('[WebView HTML] PDF loaded & parsed! Total pages:', totalPages);

        if (loader) loader.style.display = 'none';
        renderView();
        notifyPageChange();
        extractOutline(pdfDoc);

        // If not starting on page 1, schedule offscreen thumbnail extraction once initial page renders
        if (currentPage > 1) {
          scheduleOffscreenThumbnail(pdfDoc);
        }
      } catch (err) {
        console.error('[WebView HTML] PDF initialization error:', err);
        if (loader) loader.innerText = 'Unable to render PDF document. Error: ' + err.message;
      }
    }

    function extractThumbnailFromCanvas(sourceCanvas) {
      if (isCoverGenerated || !sourceCanvas || !sourceCanvas.width) return;
      try {
        console.log('[WebView HTML] Extracting Page 1 thumbnail directly from canvas...');
        const thumbCanvas = document.createElement('canvas');
        const targetWidth = 180;
        const scale = targetWidth / sourceCanvas.width;
        thumbCanvas.width = targetWidth;
        thumbCanvas.height = Math.max(Math.round(sourceCanvas.height * scale), 140);
        const ctx = thumbCanvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);
        ctx.drawImage(sourceCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);

        const thumbData = thumbCanvas.toDataURL('image/jpeg', 0.82);
        isCoverGenerated = true;
        console.log('[WebView HTML] Extracted Page 1 thumbnail! Bytes:', thumbData.length);

        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'PAGE1_THUMBNAIL',
            coverUrl: thumbData
          }));
        }
      } catch (err) {
        console.warn('[WebView HTML] extractThumbnailFromCanvas error:', err);
      }
    }

    function scheduleOffscreenThumbnail(doc) {
      if (isCoverGenerated || !doc) return;
      setTimeout(async () => {
        if (isCoverGenerated || !doc) return;
        try {
          const page1 = await doc.getPage(1);
          const unscaled = page1.getViewport({ scale: 1.0 });
          const scale = Math.min(180 / (unscaled.width || 1), 0.4);
          const viewport = page1.getViewport({ scale });

          const thumbCanvas = document.createElement('canvas');
          thumbCanvas.width = Math.max(Math.round(viewport.width), 100);
          thumbCanvas.height = Math.max(Math.round(viewport.height), 140);
          const ctx = thumbCanvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);

          await page1.render({ canvasContext: ctx, viewport: viewport }).promise;

          const thumbData = thumbCanvas.toDataURL('image/jpeg', 0.82);
          isCoverGenerated = true;
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'PAGE1_THUMBNAIL',
              coverUrl: thumbData
            }));
          }
        } catch (e) {
          console.warn('[WebView HTML] scheduleOffscreenThumbnail error:', e);
        }
      }, 700);
    }

    function renderView() {
      console.log('[WebView HTML] renderView called. ReadingMode:', readingMode, 'Total pages:', totalPages);
      const app = document.getElementById('app');
      const container = document.getElementById('scroll-container');
      app.innerHTML = '';
      renderedPages.clear();
      renderingPages.clear();

      if (intersectionObserver) {
        intersectionObserver.disconnect();
        intersectionObserver = null;
      }

      if (readingMode === 'long_strip') {
        container.style.overflowY = 'auto';
        const strip = document.createElement('div');
        strip.className = 'long-strip';

        // Pre-create placeholder wrappers with locked uniform minHeight to prevent scroll jumping
        for (let i = 1; i <= totalPages; i++) {
          const wrapper = document.createElement('div');
          wrapper.id = 'page-wrapper-' + i;
          wrapper.className = 'page-wrapper';
          wrapper.setAttribute('data-page', i);
          wrapper.style.minHeight = estimatedPageHeight + 'px';

          const placeholder = document.createElement('div');
          placeholder.className = 'page-placeholder';
          placeholder.id = 'placeholder-' + i;
          placeholder.innerText = 'Page ' + i;
          wrapper.appendChild(placeholder);

          strip.appendChild(wrapper);
        }
        app.appendChild(strip);

        // Virtualized rendering: only render canvases near viewport
        setupVirtualizedLongStrip();
        setupScrollObserver();

        // Always render page 1 so cover thumbnail is extracted immediately
        ensurePageRendered(1);

        if (!isInitialJumpDone) {
          isInitialJumpDone = true;
          if (currentPage > 1) {
            setTimeout(() => {
              const target = document.getElementById('page-wrapper-' + currentPage);
              if (target) {
                target.scrollIntoView({ behavior: 'auto' });
                ensurePageRendered(currentPage);
              }
            }, 150);
          }
        }
      } else {
        container.style.overflowY = 'hidden';
        const viewport = document.createElement('div');
        viewport.className = 'single-page-viewport';

        const slider = document.createElement('div');
        slider.className = readingMode === 'single_page_v' ? 'single-page-slider vertical' : 'single-page-slider';
        slider.id = 'page-slider';

        for (let i = 1; i <= totalPages; i++) {
          const wrapper = document.createElement('div');
          wrapper.className = 'page-wrapper';
          wrapper.id = 'page-wrapper-' + i;
          wrapper.setAttribute('data-page', i);

          const placeholder = document.createElement('div');
          placeholder.className = 'page-placeholder';
          placeholder.innerText = 'Page ' + i;
          wrapper.appendChild(placeholder);

          slider.appendChild(wrapper);
        }

        // Attach transitionend listener to dequeue back-to-back gestures
        slider.addEventListener('transitionend', onSliderTransitionEnd);

        viewport.appendChild(slider);
        app.appendChild(viewport);
        updateSliderPosition(false);
        updateSinglePageRenderWindow();
        ensurePageRendered(1);
      }
    }

    // Virtualized IntersectionObserver for Long Strip mode
    function setupVirtualizedLongStrip() {
      if (!('IntersectionObserver' in window)) {
        for (let i = 1; i <= Math.min(10, totalPages); i++) {
          ensurePageRendered(i);
        }
        return;
      }

      intersectionObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          const wrapper = entry.target;
          const pNum = parseInt(wrapper.getAttribute('data-page'), 10);
          if (entry.isIntersecting) {
            ensurePageRendered(pNum);
          } else {
            // Free canvases that are distant to conserve GPU/RAM, only if memory pressure warrants
            if (Math.abs(pNum - currentPage) > 5 && renderedPages.size > 10) {
              freePageCanvas(pNum);
            }
          }
        });
      }, {
        root: document.getElementById('scroll-container'),
        rootMargin: '120% 0px 120% 0px'
      });

      const wrappers = document.querySelectorAll('.long-strip .page-wrapper');
      wrappers.forEach((wrap) => intersectionObserver.observe(wrap));
    }

    // Ensure a specific page canvas is rendered
    async function ensurePageRendered(pageNum) {
      if (renderedPages.has(pageNum) || renderingPages.has(pageNum)) return;
      const wrapper = document.getElementById('page-wrapper-' + pageNum);
      if (!wrapper) return;

      renderingPages.add(pageNum);

      let pageContainer = wrapper.querySelector('.page-container');
      if (!pageContainer) {
        pageContainer = document.createElement('div');
        pageContainer.className = 'page-container';
        pageContainer.id = 'page-container-' + pageNum;
        wrapper.appendChild(pageContainer);
      }

      let canvas = pageContainer.querySelector('canvas');
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.id = 'page-canvas-' + pageNum;
        pageContainer.appendChild(canvas);
      }

      let highlightLayer = pageContainer.querySelector('.highlight-layer');
      if (!highlightLayer) {
        highlightLayer = document.createElement('div');
        highlightLayer.className = 'highlight-layer';
        highlightLayer.id = 'highlight-layer-' + pageNum;
        pageContainer.appendChild(highlightLayer);
      }

      let textLayer = pageContainer.querySelector('.textLayer');
      if (!textLayer) {
        textLayer = document.createElement('div');
        textLayer.className = 'textLayer';
        textLayer.id = 'text-layer-' + pageNum;
        pageContainer.appendChild(textLayer);
      }

      const placeholder = wrapper.querySelector('.page-placeholder');
      if (placeholder) placeholder.style.display = 'none';

      await renderPageCanvas(pageNum, pageContainer, canvas, textLayer, wrapper);
      renderingPages.delete(pageNum);
      renderedPages.add(pageNum);
    }

    // Free canvas memory for distant pages without collapsing wrapper height
    function freePageCanvas(pageNum) {
      if (pageNum === 1) return; // Keep page 1 for cover thumbnail
      if (!renderedPages.has(pageNum)) return;

      const wrapper = document.getElementById('page-wrapper-' + pageNum);
      if (!wrapper) return;

      const pageContainer = wrapper.querySelector('.page-container');
      if (pageContainer) {
        const canvas = pageContainer.querySelector('canvas');
        if (canvas) {
          canvas.width = 1;
          canvas.height = 1;
          const ctx = canvas.getContext('2d');
          if (ctx) ctx.clearRect(0, 0, 1, 1);
        }
        pageContainer.remove();
      }

      wrapper.style.minHeight = getEstimatedPageHeight() + 'px';

      const placeholder = wrapper.querySelector('.page-placeholder');
      if (placeholder) placeholder.style.display = 'flex';

      renderedPages.delete(pageNum);
    }

    // Sliding window of 3 pages in Single Page mode
    function updateSinglePageRenderWindow() {
      const activeWindow = [currentPage - 1, currentPage, currentPage + 1];
      activeWindow.forEach((p) => {
        if (p >= 1 && p <= totalPages) {
          ensurePageRendered(p);
        }
      });

      for (const p of renderedPages) {
        if (Math.abs(p - currentPage) > 2) {
          freePageCanvas(p);
        }
      }
    }

    const activeRenderTasks = {};

    async function renderPageCanvas(pageNum, pageContainer, canvas, textLayer, wrapper) {
      if (!pdfDoc) return;
      try {
        if (activeRenderTasks[pageNum]) {
          try { activeRenderTasks[pageNum].cancel(); } catch (_) {}
          activeRenderTasks[pageNum] = null;
        }
        const page = await pdfDoc.getPage(pageNum);
        const unscaledViewport = page.getViewport({ scale: 1.0 });

        // Calculate and stabilize uniform page aspect ratio from page 1
        if (pageNum === 1 && unscaledViewport.width > 0) {
          pageAspectRatio = unscaledViewport.height / unscaledViewport.width;
          estimatedPageHeight = getEstimatedPageHeight();
        }

        // Determine target CSS dimensions based on container width/height
        const padPct = (readingMode === 'single_page_h') ? 0 : currentSidePadding;
        let availWidth = (window.innerWidth || document.documentElement.clientWidth || 360) * (1 - (padPct * 2) / 100);

        let cssScale = 1.0;
        if (readingMode === 'long_strip') {
          cssScale = availWidth / unscaledViewport.width;
        } else {
          availWidth = Math.max(availWidth - 12, 100);
          const availHeight = ((window.innerHeight || document.documentElement.clientHeight || 640) - 12) * 0.98;
          const scaleW = availWidth / unscaledViewport.width;
          const scaleH = availHeight / unscaledViewport.height;
          cssScale = Math.min(scaleW, scaleH);
        }

        if (!Number.isFinite(cssScale) || cssScale <= 0) {
          cssScale = 1.0;
        }

        const cssViewport = page.getViewport({ scale: cssScale });
        const rawDpr = window.devicePixelRatio || 1;
        const dpr = Math.min(Math.max(rawDpr, 1.5), 2.0);
        const renderViewport = page.getViewport({ scale: cssScale * dpr });

        const cssWidth = Math.floor(cssViewport.width);
        const cssHeight = Math.floor(cssViewport.height);

        // Explicit CSS dimensions on container, canvas, and text layer
        pageContainer.style.width = cssWidth + 'px';
        pageContainer.style.height = cssHeight + 'px';

        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = cssWidth + 'px';
        canvas.style.height = cssHeight + 'px';

        textLayer.innerHTML = '';
        textLayer.style.width = cssWidth + 'px';
        textLayer.style.height = cssHeight + 'px';
        textLayer.style.setProperty('--scale-factor', cssViewport.scale);

        const context = canvas.getContext('2d');
        const renderTask = page.render({ canvasContext: context, viewport: renderViewport });
        activeRenderTasks[pageNum] = renderTask;
        const renderPromise = renderTask.promise;

        let textPromise = null;
        try {
          const textContent = await page.getTextContent();
          if (pdfjsLib.TextLayer) {
            const textLayerTask = new pdfjsLib.TextLayer({
              textContentSource: textContent,
              container: textLayer,
              viewport: cssViewport,
            });
            textPromise = textLayerTask.render();
          } else if (typeof pdfjsLib.renderTextLayer === 'function') {
            textPromise = pdfjsLib.renderTextLayer({
              textContentSource: textContent,
              textContent: textContent,
              container: textLayer,
              viewport: cssViewport,
              textDivs: []
            }).promise;
          }
        } catch (textErr) {
          console.warn('[WebView HTML] TextLayer render error for page ' + pageNum, textErr);
        }

        await renderPromise;
        if (textPromise) await textPromise;

        renderHighlightsForPage(pageNum);
        applySearchHighlightsToPage(pageNum);

        if (wrapper && readingMode === 'long_strip') {
          wrapper.style.minHeight = 'auto';
        }

        // Extract Page 1 cover thumbnail directly from rendered canvas without re-rendering
        if (pageNum === 1 && !isCoverGenerated) {
          extractThumbnailFromCanvas(canvas);
        }
        if (activeRenderTasks[pageNum] === renderTask) {
          activeRenderTasks[pageNum] = null;
        }
      } catch (e) {
        if (e && e.name === 'RenderingCancelledException') return;
        console.error('[WebView HTML] Error rendering page ' + pageNum, e);
      }
    }

    function updateSliderPosition(animate = true) {
      const slider = document.getElementById('page-slider');
      if (slider) {
        if (!animate) {
          slider.style.transition = 'none';
        } else {
          slider.style.transition = 'transform 0.26s cubic-bezier(0.25, 1, 0.5, 1)';
        }
        const offset = (currentPage - 1) * -100;
        if (readingMode === 'single_page_v') {
          slider.style.transform = 'translateY(' + offset + 'vh)';
        } else {
          slider.style.transform = 'translateX(' + offset + 'vw)';
        }
      }
    }

    function executePageTransition(direction) {
      isTransitioning = true;
      currentPage += direction;
      updateSliderPosition(true);
      updateSinglePageRenderWindow();
      notifyPageChange();

      if (transitionTimeout) clearTimeout(transitionTimeout);
      transitionTimeout = setTimeout(() => {
        onSliderTransitionEnd();
      }, 290);
    }

    function onSliderTransitionEnd() {
      if (transitionTimeout) {
        clearTimeout(transitionTimeout);
        transitionTimeout = null;
      }
      isTransitioning = false;

      // Handle queued gestures sequentially without glitching
      if (pendingNavDirection !== 0) {
        const dir = pendingNavDirection > 0 ? 1 : -1;
        pendingNavDirection = pendingNavDirection > 0 ? pendingNavDirection - 1 : pendingNavDirection + 1;
        requestAnimationFrame(() => {
          if (dir > 0 && currentPage < totalPages) {
            executePageTransition(1);
          } else if (dir < 0 && currentPage > 1) {
            executePageTransition(-1);
          }
        });
      }
    }

    // Scroll observer with Viewport Midpoint Detection for Long Strip mode
    function setupScrollObserver() {
      const container = document.getElementById('scroll-container');
      if (!container) return;

      let isTicking = false;
      container.addEventListener('scroll', () => {
        if (!isTicking) {
          window.requestAnimationFrame(() => {
            const midY = window.innerHeight * 0.4;
            const wrappers = document.querySelectorAll('.long-strip .page-wrapper');
            for (let i = 0; i < wrappers.length; i++) {
              const rect = wrappers[i].getBoundingClientRect();
              if (rect.top <= midY && rect.bottom >= midY) {
                const pNum = parseInt(wrappers[i].getAttribute('data-page'), 10);
                if (pNum && pNum !== currentPage) {
                  currentPage = pNum;
                  notifyPageChange();
                }
                break;
              }
            }
            isTicking = false;
          });
          isTicking = true;
        }
      }, { passive: true });
    }

    let lastTapTimestamp = 0;
    let lastTapX = 0;
    let lastTapY = 0;
    let singleTapTimeout = null;
    let isZoomedIn = false;
    let doubleTapToZoomEnabled = true;
    let tapZonePreset = '';
    let invertTapZonesEnabled = false;

    function resolveTapZoneAction(xRatio, yRatio) {
      const preset = tapZonePreset || (invertTapZonesEnabled ? 'inverted' : 'standard');
      if (preset === 'inverted') {
        if (xRatio < 0.25) return 'next';
        if (xRatio > 0.75) return 'prev';
        return 'hud';
      }
      if (preset === 'right_hand') {
        if (xRatio < 0.20) return 'prev';
        if (xRatio >= 0.50) return 'next';
        return 'hud';
      }
      if (preset === 'left_hand') {
        if (xRatio <= 0.50) return 'next';
        if (xRatio > 0.80) return 'prev';
        return 'hud';
      }
      if (preset === 'l_shape') {
        if (yRatio < 0.22) return 'hud';
        if (yRatio > 0.70 || xRatio > 0.55) return 'next';
        if (xRatio < 0.35) return 'prev';
        return 'hud';
      }
      // standard
      if (xRatio < 0.25) return 'prev';
      if (xRatio > 0.75) return 'next';
      return 'hud';
    }

    function handleDoubleTapZoom(tapX, tapY) {
      const app = document.getElementById('app');
      if (!app) return;

      if (isZoomedIn) {
        app.style.transform = 'scale(1) translateZ(0)';
        isZoomedIn = false;
      } else {
        const originX = Math.round((tapX / window.innerWidth) * 100);
        const originY = Math.round((tapY / window.innerHeight) * 100);
        app.style.transformOrigin = originX + '% ' + originY + '%';
        app.style.transform = 'scale(2.2) translateZ(0)';
        isZoomedIn = true;
      }
    }

    let hadSelectionAtTouchStart = false;

    // Touch events for HUD toggle, double-tap zoom, and single-page swiping
    document.addEventListener('touchstart', (e) => {
      isUserTouching = true;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      const sel = window.getSelection();
      hadSelectionAtTouchStart = !!(sel && sel.toString().trim().length > 0);
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
      const touchEndX = e.changedTouches[0].clientX;
      const touchEndY = e.changedTouches[0].clientY;
      const diffX = touchEndX - touchStartX;
      const diffY = touchEndY - touchStartY;

      setTimeout(() => { isUserTouching = false; }, 150);

      // Selection guard: If user has an active text selection or just dismissed one, ignore HUD/turn gestures
      const currentSelection = window.getSelection();
      const hasSelectionNow = !!(currentSelection && currentSelection.toString().trim().length > 0);
      if (hasSelectionNow || hadSelectionAtTouchStart) {
        hadSelectionAtTouchStart = false;
        return;
      }

      // Tap detection for overlay toggle, double tap zoom, or tap navigation
      if (Math.abs(diffX) < 16 && Math.abs(diffY) < 16) {
        const now = Date.now();
        const timeSinceLastTap = now - lastTapTimestamp;
        const distFromLastTap = Math.hypot(touchEndX - lastTapX, touchEndY - lastTapY);

        if (doubleTapToZoomEnabled && timeSinceLastTap < 320 && distFromLastTap < 35) {
          // Double-tap detected!
          if (singleTapTimeout) {
            clearTimeout(singleTapTimeout);
            singleTapTimeout = null;
          }
          lastTapTimestamp = 0;
          handleDoubleTapZoom(touchEndX, touchEndY);
          return;
        }

        lastTapTimestamp = now;
        lastTapX = touchEndX;
        lastTapY = touchEndY;

        // Debounce single tap so double tap does not accidentally trigger HUD overlay
        if (singleTapTimeout) clearTimeout(singleTapTimeout);
        singleTapTimeout = setTimeout(() => {
          singleTapTimeout = null;
          const sel = window.getSelection();
          if (sel && sel.toString().trim().length > 0) {
            return;
          }
          if (isZoomedIn) {
            // Tapping while zoomed resets zoom
            handleDoubleTapZoom(touchEndX, touchEndY);
            return;
          }
          // Check if user tapped a highlight with a note/comment
          if (typeof document.elementsFromPoint === 'function') {
            const hitEls = document.elementsFromPoint(touchEndX, touchEndY);
            const hlEl = hitEls.find((el) => el.classList && el.classList.contains('pdf-highlight'));
            if (hlEl) {
              const hlId = hlEl.getAttribute('data-highlight-id');
              if (hlId && window.ReactNativeWebView) {
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'HIGHLIGHT_TAPPED', highlightId: hlId }));
                return;
              }
            }
          }
          const screenWidth = window.innerWidth || 1;
          const screenHeight = window.innerHeight || 1;
          const action = resolveTapZoneAction(touchStartX / screenWidth, touchStartY / screenHeight);
          if (action === 'prev') {
            if (readingMode !== 'long_strip') prevPage();
            else window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'TOGGLE_OVERLAY' }));
          } else if (action === 'next') {
            if (readingMode !== 'long_strip') nextPage();
            else window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'TOGGLE_OVERLAY' }));
          } else {
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'TOGGLE_OVERLAY' }));
          }
        }, 220);
      } else if (readingMode === 'single_page_v' && Math.abs(diffY) > 36 && Math.abs(diffY) > Math.abs(diffX)) {
        if (isZoomedIn) {
          handleDoubleTapZoom(touchEndX, touchEndY);
        }
        // Vertical swipe gesture in Single Page Vertical mode
        if (diffY < 0) {
          nextPage();
        } else {
          prevPage();
        }
      } else if (readingMode !== 'long_strip' && Math.abs(diffX) > 36 && Math.abs(diffX) > Math.abs(diffY)) {
        if (isZoomedIn) {
          handleDoubleTapZoom(touchEndX, touchEndY);
        }
        // Horizontal swipe gesture in Single Page mode
        if (diffX < 0) {
          nextPage();
        } else {
          prevPage();
        }
      }
    }, { passive: true });

    function jumpToPage(p) {
      console.log('[WebView HTML] jumpToPage called with target page:', p);
      if (p < 1 || p > totalPages) return;
      if (currentPage === p) return;

      const isConsecutive = Math.abs(p - currentPage) === 1;
      currentPage = p;

      if (readingMode === 'long_strip') {
        const target = document.getElementById('page-wrapper-' + currentPage);
        if (target) {
          target.scrollIntoView({ behavior: isConsecutive ? 'smooth' : 'auto', block: 'start' });
          ensurePageRendered(currentPage);
        }
      } else {
        isTransitioning = false;
        pendingNavDirection = 0;
        if (transitionTimeout) clearTimeout(transitionTimeout);
        updateSliderPosition(isConsecutive);
        updateSinglePageRenderWindow();
      }
      notifyPageChange();
    }
    window.jumpToPage = jumpToPage;

    function nextPage() {
      if (readingMode === 'long_strip') {
        if (currentPage < totalPages) {
          jumpToPage(currentPage + 1);
        }
        return;
      }

      if (isTransitioning) {
        const projectedPage = currentPage + (pendingNavDirection > 0 ? pendingNavDirection + 1 : 1);
        if (projectedPage <= totalPages) {
          pendingNavDirection = pendingNavDirection > 0 ? pendingNavDirection + 1 : 1;
        }
        return;
      }

      if (currentPage < totalPages) {
        executePageTransition(1);
      }
    }
    window.nextPage = nextPage;

    function prevPage() {
      if (readingMode === 'long_strip') {
        if (currentPage > 1) {
          jumpToPage(currentPage - 1);
        }
        return;
      }

      if (isTransitioning) {
        const projectedPage = currentPage + (pendingNavDirection < 0 ? pendingNavDirection - 1 : -1);
        if (projectedPage >= 1) {
          pendingNavDirection = pendingNavDirection < 0 ? pendingNavDirection - 1 : -1;
        }
        return;
      }

      if (currentPage > 1) {
        executePageTransition(-1);
      }
    }
    window.prevPage = prevPage;

    function notifyPageChange() {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'PAGE_CHANGE',
          page: currentPage,
          totalPages: totalPages
        }));
      }
    }

    let paddingRerenderTimer = null;

    // Dynamic CSS Custom Variable updater without page reload
    function applyDynamicSettings(s) {
      console.log('[WebView HTML] applyDynamicSettings called with:', JSON.stringify(s));
      const root = document.documentElement;

      if (s.readerTheme) {
        const bgMap = { oled: '#000000', dark: '#16131B', sepia: '#F4ECD8', light: '#FFFFFF' };
        const bgColor = bgMap[s.readerTheme] || '#000000';
        root.style.setProperty('--bg-color', bgColor);
      }

      if (s.readingMode && s.readingMode !== readingMode) {
        readingMode = s.readingMode;
        renderView();
      }

      // Determine the specific side padding for the active reading mode
      let effectiveSidePadding = currentSidePadding;
      if (readingMode === 'long_strip') {
        if (s.sidePaddingLongStrip !== undefined) {
          effectiveSidePadding = s.sidePaddingLongStrip;
        } else if (s.sidePadding !== undefined) {
          effectiveSidePadding = s.sidePadding;
        }
      } else if (readingMode === 'single_page_h') {
        if (s.sidePaddingPagedLtr !== undefined) {
          effectiveSidePadding = s.sidePaddingPagedLtr;
        } else {
          effectiveSidePadding = 0;
        }
      } else if (readingMode === 'single_page_v') {
        if (s.sidePaddingPagedVertical !== undefined) {
          effectiveSidePadding = s.sidePaddingPagedVertical;
        } else if (s.sidePadding !== undefined) {
          effectiveSidePadding = s.sidePadding;
        }
      }

      if (effectiveSidePadding !== currentSidePadding) {
        currentSidePadding = effectiveSidePadding;
        root.style.setProperty('--side-padding', currentSidePadding + '%');
        if (paddingRerenderTimer) clearTimeout(paddingRerenderTimer);
        paddingRerenderTimer = setTimeout(() => {
          renderedPages.forEach((p) => {
            const wrapper = document.getElementById('page-wrapper-' + p);
            if (wrapper) {
              const container = wrapper.querySelector('.page-container');
              const canvas = container ? container.querySelector('canvas') : null;
              const textLayer = container ? container.querySelector('.textLayer') : null;
              if (container && canvas && textLayer) {
                renderPageCanvas(p, container, canvas, textLayer, wrapper);
              }
            }
          });
        }, 280);
      }

      const estH = getEstimatedPageHeight();
      const unrenderedWrappers = document.querySelectorAll('.long-strip .page-wrapper');
      unrenderedWrappers.forEach((w) => {
        const p = parseInt(w.getAttribute('data-page'), 10);
        if (!renderedPages.has(p)) {
          w.style.minHeight = estH + 'px';
        } else {
          w.style.minHeight = 'auto';
        }
      });

      let filters = [];
      if (s.grayscale) filters.push('grayscale(100%)');
      if (s.inverted) filters.push('invert(100%) hue-rotate(180deg)');
      const filterStr = filters.length > 0 ? filters.join(' ') : 'none';
      root.style.setProperty('--canvas-filter', filterStr);

      if (s.doubleTapToZoom !== undefined) {
        doubleTapToZoomEnabled = s.doubleTapToZoom;
        if (!doubleTapToZoomEnabled && isZoomedIn) {
          handleDoubleTapZoom(0, 0);
        }
      }

      if (s.brightnessDim !== undefined) {
        const dimVal = Math.max(0, Math.min(70, Number(s.brightnessDim) || 0));
        root.style.setProperty('--dim-opacity', String(dimVal / 100));
      }

      if (s.warmthFilter !== undefined) {
        const warmthVal = Math.max(0, Math.min(60, Number(s.warmthFilter) || 0));
        root.style.setProperty('--warmth-opacity', String(warmthVal / 100));
      }

      if (s.tapZonePreset !== undefined) {
        tapZonePreset = s.tapZonePreset || '';
      }

      if (s.invertTapZones !== undefined) {
        invertTapZonesEnabled = Boolean(s.invertTapZones);
      }
    }
    window.applyDynamicSettings = applyDynamicSettings;

    // --- Persistent Highlights Rendering ---
    const HIGHLIGHT_COLOR_MAP = {
      yellow: 'rgba(255, 235, 59, 0.42)',
      green: 'rgba(76, 175, 80, 0.38)',
      blue: 'rgba(33, 150, 243, 0.38)',
      pink: 'rgba(233, 30, 99, 0.36)',
    };

    function renderHighlightsForPage(pageNum) {
      const layer = document.getElementById('highlight-layer-' + pageNum);
      if (!layer) return;
      layer.innerHTML = '';
      const pageHighlights = savedHighlights.filter((h) => h.page === pageNum);
      pageHighlights.forEach((hl) => {
        const bg = HIGHLIGHT_COLOR_MAP[hl.color] || HIGHLIGHT_COLOR_MAP.yellow;
        (hl.rects || []).forEach((r) => {
          const div = document.createElement('div');
          div.className = hl.note ? 'pdf-highlight has-note' : 'pdf-highlight';
          div.setAttribute('data-highlight-id', hl.id);
          div.style.left = (r.x * 100) + '%';
          div.style.top = (r.y * 100) + '%';
          div.style.width = (r.width * 100) + '%';
          div.style.height = (r.height * 100) + '%';
          div.style.backgroundColor = bg;
          layer.appendChild(div);
        });
      });
    }

    window.refreshHighlights = function(list) {
      savedHighlights = Array.isArray(list) ? list : [];
      renderedPages.forEach((p) => renderHighlightsForPage(p));
    };

    // --- Text Selection Detection ---
    let selectionDebounceTimer = null;
    function reportCurrentSelection() {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : '';
      if (!sel || sel.rangeCount === 0 || text.length === 0) {
        if (lastReportedSelection) {
          lastReportedSelection = false;
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'TEXT_SELECTED', cleared: true }));
          }
        }
        return;
      }

      let node = sel.anchorNode;
      while (node && node.nodeType !== 1) {
        node = node.parentNode;
      }
      const pageContainer = node && node.closest ? node.closest('.page-container') : null;
      if (!pageContainer || !pageContainer.id) return;

      const pageNum = parseInt(pageContainer.id.replace('page-container-', ''), 10);
      if (!pageNum || isNaN(pageNum)) return;

      const pageRect = pageContainer.getBoundingClientRect();
      if (!pageRect || pageRect.width <= 0 || pageRect.height <= 0) return;

      const range = sel.getRangeAt(0);
      const clientRects = Array.from(range.getClientRects());
      const rects = [];
      for (let i = 0; i < clientRects.length; i++) {
        const cr = clientRects[i];
        if (cr.width < 2 || cr.height < 2) continue;
        const x = Math.max(0, Math.min(1, (cr.left - pageRect.left) / pageRect.width));
        const y = Math.max(0, Math.min(1, (cr.top - pageRect.top) / pageRect.height));
        const w = Math.max(0, Math.min(1 - x, cr.width / pageRect.width));
        const h = Math.max(0, Math.min(1 - y, cr.height / pageRect.height));
        if (w > 0 && h > 0) {
          rects.push({ x: x, y: y, width: w, height: h });
        }
      }

      if (rects.length > 0) {
        lastReportedSelection = true;
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'TEXT_SELECTED',
            page: pageNum,
            text: text,
            rects: rects
          }));
        }
      }
    }

    document.addEventListener('selectionchange', () => {
      if (selectionDebounceTimer) clearTimeout(selectionDebounceTimer);
      selectionDebounceTimer = setTimeout(reportCurrentSelection, 200);
    });

    window.clearTextSelection = function() {
      const sel = window.getSelection();
      if (sel) sel.removeAllRanges();
      lastReportedSelection = false;
    };

    // --- In-PDF Full-Text Search ---
    function clearSearchHighlights() {
      const spans = document.querySelectorAll('.textLayer span.search-match, .textLayer span.search-match-active');
      spans.forEach((sp) => {
        sp.classList.remove('search-match');
        sp.classList.remove('search-match-active');
      });
    }

    function applySearchHighlightsToPage(pageNum) {
      const textLayer = document.getElementById('text-layer-' + pageNum);
      if (!textLayer) return;
      const existing = textLayer.querySelectorAll('span.search-match, span.search-match-active');
      existing.forEach((sp) => {
        sp.classList.remove('search-match');
        sp.classList.remove('search-match-active');
      });

      if (!searchQuery || searchMatches.length === 0) return;
      const qLower = searchQuery.toLowerCase();
      const activeMatch = activeSearchIdx >= 0 ? searchMatches[activeSearchIdx] : null;
      const spans = Array.from(textLayer.querySelectorAll('span'));
      if (spans.length === 0) return;

      // Build virtual joined text across spans (matching getTextContent().items.join(' '))
      const spanRanges = [];
      let cursor = 0;
      const parts = [];
      for (let i = 0; i < spans.length; i++) {
        const str = spans[i].textContent || '';
        const start = cursor;
        const end = start + str.length;
        spanRanges.push({ sp: spans[i], start: start, end: end });
        parts.push(str);
        cursor = end + 1; // +1 for joining space
      }
      const joinedLower = parts.join(' ').toLowerCase();

      let pos = joinedLower.indexOf(qLower);
      let matchCounter = 0;
      while (pos !== -1) {
        const matchEnd = pos + qLower.length;
        const isActive = Boolean(
          activeMatch && activeMatch.page === pageNum && matchCounter === activeMatch.matchIndexInPage
        );
        for (let i = 0; i < spanRanges.length; i++) {
          const sr = spanRanges[i];
          if (sr.end > pos && sr.start < matchEnd) {
            sr.sp.classList.add('search-match');
            if (isActive) {
              sr.sp.classList.add('search-match-active');
            }
          }
          if (sr.start >= matchEnd) break;
        }
        matchCounter++;
        pos = joinedLower.indexOf(qLower, matchEnd);
      }
    }

    function postSearchResults() {
      if (window.ReactNativeWebView) {
        const activeMatch = activeSearchIdx >= 0 && searchMatches[activeSearchIdx] ? searchMatches[activeSearchIdx] : null;
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'SEARCH_RESULTS',
          total: searchMatches.length,
          currentIndex: activeMatch ? activeSearchIdx + 1 : 0,
          activePage: activeMatch ? activeMatch.page : 0
        }));
      }
    }

    function focusActiveSearchMatch() {
      if (activeSearchIdx < 0 || activeSearchIdx >= searchMatches.length) return;
      const match = searchMatches[activeSearchIdx];
      if (match.page !== currentPage) {
        jumpToPage(match.page);
      }
      renderedPages.forEach((p) => applySearchHighlightsToPage(p));
      if (readingMode === 'long_strip') {
        const activeSpan = document.querySelector('#text-layer-' + match.page + ' span.search-match-active');
        if (activeSpan && typeof activeSpan.scrollIntoView === 'function') {
          activeSpan.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
      postSearchResults();
    }

    window.searchPDF = async function(query) {
      searchGeneration++;
      const gen = searchGeneration;
      searchQuery = (query || '').trim();
      searchMatches = [];
      activeSearchIdx = -1;
      clearSearchHighlights();

      if (!searchQuery || !pdfDoc) {
        postSearchResults();
        return;
      }

      const qLower = searchQuery.toLowerCase();
      for (let p = 1; p <= totalPages; p++) {
        if (gen !== searchGeneration) return;
        try {
          const page = await pdfDoc.getPage(p);
          const tc = await page.getTextContent();
          const fullText = tc.items.map((it) => it.str || '').join(' ').toLowerCase();
          let pos = fullText.indexOf(qLower);
          let matchInPage = 0;
          while (pos !== -1) {
            searchMatches.push({ page: p, matchIndexInPage: matchInPage });
            matchInPage++;
            pos = fullText.indexOf(qLower, pos + qLower.length);
          }
        } catch (_) {}
        if (p % 5 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      if (gen !== searchGeneration) return;
      if (searchMatches.length > 0) {
        activeSearchIdx = 0;
        focusActiveSearchMatch();
      } else {
        postSearchResults();
      }
    };

    window.nextSearchMatch = function() {
      if (searchMatches.length === 0) return;
      activeSearchIdx = (activeSearchIdx + 1) % searchMatches.length;
      focusActiveSearchMatch();
    };

    window.prevSearchMatch = function() {
      if (searchMatches.length === 0) return;
      activeSearchIdx = (activeSearchIdx - 1 + searchMatches.length) % searchMatches.length;
      focusActiveSearchMatch();
    };

    window.clearSearch = function() {
      searchGeneration++;
      searchQuery = '';
      searchMatches = [];
      activeSearchIdx = -1;
      clearSearchHighlights();
      postSearchResults();
    };

    let lastWindowWidth = window.innerWidth;
    window.addEventListener('resize', () => {
      if (Math.abs(window.innerWidth - lastWindowWidth) > 60) {
        lastWindowWidth = window.innerWidth;
        if (pdfDoc) {
          renderView();
        }
      }
    });

    // Safe Message listener from React Native
    window.addEventListener('message', (event) => {
      try {
        if (!event.data || typeof event.data !== 'string') return;
        const data = JSON.parse(event.data);

        if (data.action === 'JUMP_TO_PAGE') {
          jumpToPage(data.page);
        } else if (data.action === 'UPDATE_SETTINGS') {
          applyDynamicSettings(data.settings);
          if (data.settings.volumeKeyNavigation !== undefined) {
            volumeKeyNav = data.settings.volumeKeyNavigation;
          }
        } else if (data.action === 'NEXT_PAGE') {
          nextPage();
        } else if (data.action === 'PREV_PAGE') {
          prevPage();
        }
      } catch (e) {
        console.error('[WebView HTML] window message error:', e);
      }
    });

    document.addEventListener('DOMContentLoaded', () => {
      window.checkAndLoadPDF();
    });
  </script>
</body>
</html>
    `;
  }, [book.id, assetUris]);

  const handleMessage = (event: any) => {
    try {
      if (!event.nativeEvent.data) return;
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'CONSOLE_LOG') {
        console.log(`[WebView ${data.level || 'LOG'}]`, data.msg);
      } else if (data.type === 'TOGGLE_OVERLAY') {
        onToggleOverlay();
      } else if (data.type === 'PAGE_CHANGE') {
        onPageChange(data.page, data.totalPages);
      } else if (data.type === 'PAGE1_THUMBNAIL') {
        console.log('[PdfViewerCanvas] Received PAGE1_THUMBNAIL Data URL from WebView!');
        if (onCoverGenerated && data.coverUrl) {
          onCoverGenerated(data.coverUrl);
        }
      } else if (data.type === 'OUTLINE_READY') {
        if (onOutlineReady && Array.isArray(data.outline)) {
          onOutlineReady(data.outline);
        }
      } else if (data.type === 'SEARCH_RESULTS') {
        if (onSearchResults) {
          onSearchResults({
            total: data.total || 0,
            currentIndex: data.currentIndex || 0,
            activePage: data.activePage || 0,
          });
        }
      } else if (data.type === 'TEXT_SELECTED') {
        if (onTextSelected) {
          if (data.cleared) {
            onTextSelected(null);
          } else if (data.text && data.page && Array.isArray(data.rects)) {
            onTextSelected({
              page: data.page,
              text: data.text,
              rects: data.rects,
            });
          }
        }
      } else if (data.type === 'PASSWORD_REQUIRED') {
        if (onPasswordRequired) {
          onPasswordRequired(Boolean(data.incorrect));
        }
      } else if (data.type === 'HIGHLIGHT_TAPPED') {
        if (onHighlightTapped && data.highlightId) {
          onHighlightTapped(data.highlightId);
        }
      }
    } catch (e) {
      console.error('[PdfViewerCanvas handleMessage] Error:', e);
    }
  };

  const handleWebViewLoad = () => {
    pdfLoadedRef.current = true;
  };

  if (!assetUris) {
    return <View style={styles.container} />;
  }

  return (
    <View style={styles.container}>
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: htmlContent, baseUrl: 'file:///' }}
        injectedJavaScriptBeforeContentLoaded={injectedJS}
        onMessage={handleMessage}
        onLoadEnd={handleWebViewLoad}
        style={styles.webview}
        scrollEnabled={true}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        allowFileAccess={true}
        allowFileAccessFromFileURLs={true}
        allowUniversalAccessFromFileURLs={true}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
