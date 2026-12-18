# ReadMe Development Skills & Collaboration Guide

This document outlines the core architectural patterns, engineering conventions, security rules, and development workflows for contributors and AI coding agents working on **ReadMe**.

---

## 🏛️ Project Architecture Overview

ReadMe is an offline-first, privacy-focused **PDF & EPUB** Book Reader for Android built with **Expo SDK 57**, **React Native 0.86**, **React 19**, and **Expo Router**.

### 📂 Directory Structure

```
├── src/
│   ├── app/                              # Expo Router file-based navigation
│   │   ├── (tabs)/                       # Bottom tab screens (library, explore, settings)
│   │   ├── reader/[id].tsx               # Unified PDF & EPUB reader entrypoint
│   │   ├── settings/                     # Settings sub-routes (appearance, security, backup, logs, etc.)
│   │   └── _layout.tsx                   # Root provider stack (Security, Theme, Library, Reader)
│   ├── components/                       # Modular UI components
│   │   ├── common/                       # NativeSlider, ThumbnailGenerator, ThemedAlert, LockScreen, ErrorBoundary
│   │   ├── library/                      # BookCard, CategoryTabs, LibraryHeader, modals
│   │   └── reader/                       # PdfViewerCanvas, EpubViewerCanvas, ReaderOverlay
│   ├── contexts/                         # Global React contexts
│   │   ├── LibraryContext.tsx            # Books, categories, bookmarks, highlights, reading progress
│   │   ├── ReaderContext.tsx             # Reader settings & typography persistence
│   │   ├── ThemeContext.tsx              # Palette tokens (OLED, Catppuccin, Nord, Dracula, etc.)
│   │   └── SecurityContext.tsx           # Biometric app lock & FLAG_SECURE management
│   ├── types/index.ts                    # Shared TypeScript interfaces (Book, Highlight, ReaderSettings, TocItem)
│   └── utils/                            # Utility modules
│       ├── storage.ts                    # AsyncStorage, permanent book/cover storage, JSON backup
│       ├── fileImport.ts                 # Android external intent URI normalization & ingestion
│       ├── pdfjsAssets.ts                # Offline PDF.js asset extractor to documentDirectory/pdfjs/
│       ├── epubjsAssets.ts               # Offline EPUB.js + JSZip asset extractor to documentDirectory/epubjs/
│       ├── crashLogger.ts                # File-based crash diagnostics recorder
│       └── sampleData.ts                 # Default categories & initial reader settings
├── assets/
│   ├── epubjs/                           # Bundled jszip.min.js.asset & epub.min.js.asset
│   ├── pdfjs/                            # Bundled pdf.min.js.asset, pdf.worker.min.js.asset, pdf_viewer.min.css
│   └── images/                           # App icons, adaptive layers, Play Store assets
├── plugins/                              # Custom Expo config plugins (withRemovePermissions.js)
├── app.json                              # Expo application manifest & Android intent filters
└── eas.json                              # Cloud build & release profiles
```

---

## ⚡ Core Engineering Conventions

### 1. Zero-Heap Native File Loading & Page Virtualization (50MB+ PDF & EPUB Architecture)
- **The Issue**: Loading entire documents into React Native/Java memory as Base64 strings via `FileSystem.readAsStringAsync` causes immediate `java.lang.OutOfMemoryError` on Android for files > 40-50 MB (exceeding Android JVM's 256 MB heap growth limit). Rendering all canvases simultaneously on 500+ page books crashes the WebView GPU.
- **The Rule**:
  - Pass the local `file:///` URI directly to the WebView (`baseUrl: 'file:///'`). Both `PdfViewerCanvas` and `EpubViewerCanvas` load the file directly through native Chromium C++ `XMLHttpRequest` into an `ArrayBuffer`, keeping Java JVM heap allocation at **0 MB**.
  - **Virtualized Page Rendering**: In continuous scroll (`long_strip`), only render PDF page canvases near the viewport via `IntersectionObserver` and free distant canvases. In `single_page`, render only a 3-page sliding window (`currentPage ± 1`).
  - **Active Render Task Cancellation**: Track per-page PDF.js `RenderTask` instances in `activeRenderTasks` and cancel in-flight tasks before re-rendering or evicting canvases to prevent `canvas` corruption and race conditions.
  - **Bidirectional Echo Lock**: Never bounce `jumpToPage()` back to the WebView when a page change was initiated by the WebView's own user scroll/swipe gesture.

### 2. Zero-Latency Dynamic Settings Injection
- **The Rule**: When the user adjusts reader settings (theme, invert colors, side margins, brightness/warmth filters, EPUB typography), inject code directly via `webViewRef.current.injectJavaScript('window.applyDynamicSettings(...)')`.
- This ensures **< 1ms response latency** without remounting or reloading the WebView.

### 3. `NativeSlider` Controlled-Prop Rule
- **The Issue**: Echoing `onValueChange` back into the Jetpack Compose `@expo/ui/community/slider` `value` prop on every frame causes thumb jitter and feedback loops.
- **The Rule**: `NativeSlider` maintains `sliderPropValue` separately and only syncs it when `value` changes externally (`value !== lastEmittedRef.current`). Use `step` (< 1 for fractional values like `epubLineHeight`) to control rounding precision.

### 4. Android Gesture Pill Safe Area Compliance
- Edge-to-edge screens must calculate bottom padding dynamically using `useSafeAreaInsets()`:
  ```typescript
  const insets = useSafeAreaInsets();
  const bottomBarHeight = 56 + insets.bottom;
  ```
- Never use fixed bottom pixel offsets for navigation toolbars.

### 5. Native Hardware Security
- **App Lock**: Use `expo-local-authentication` (`LocalAuthentication.authenticateAsync`). Never build custom PIN screens or store plain-text passwords.
- **Secure Screen**: Use `expo-screen-capture` (`preventScreenCaptureAsync`) to enforce Android `FLAG_SECURE`.

### 6. Mode-Specific Dynamic Reader Padding
- **The Rule**: Each reading mode maintains independent side margin configuration (`sidePaddingLongStrip`, `sidePaddingPagedLtr`, `sidePaddingPagedVertical`).
- Settings injection translates padding per active mode inside the WebView, preserving strict bounds for single-page containment.

### 7. Resilient Library Persistence & Multi-File Ingestion
- **The Rule**: Never rely on in-memory state closures when adding or migrating books.
- `LibraryContext.addBook` must always read current books directly from disk (`await getStoredBooks()`) before prepending and persisting.
- All mutations must use functional state updates (`setBooks(prev => ...)`).
- File import deduplicates by persistent file URI, not generic fallback titles.

### 8. Local Crash Diagnostics & Error Boundary
- Hook unhandled exceptions via `ErrorUtils.setGlobalHandler` and wrap the root component tree in `<ErrorBoundary>`.
- Use a sequential write queue (`writeQueue`) to append errors to `readme_crash_logs.txt` without race conditions or file corruptions.

### 9. Offline-First Data Storage
- Store metadata (books, categories, bookmarks, highlights, timestamps) in `@react-native-async-storage/async-storage`.
- Store document files (`books/`), cover thumbnails (`covers/`), and extracted WebView engines (`pdfjs/`, `epubjs/`) exclusively in `FileSystem.documentDirectory`.
- No network requests or telemetry SDKs allowed.

---

## 🎨 Design System & UI Rules

- **Theme Palette**: Dark-mode first (`#0E0D14` canvas, `#161420` card surfaces, `#E11D48` crimson magenta accent).
- **Icons**: Exclusively use `lucide-react-native`. Do not import unoptimized PNG icons for buttons.
- **Typography & Layout**: Clean typography with consistent line heights and fluid responsive cards.

---

## 🛠️ Development & Build Directives

### Local Development
```bash
# Start Metro bundler
npm start

# Run on connected Android device/emulator
npm run android

# Verify TypeScript compilation (MUST be 0 errors)
npx tsc --noEmit
```

### 🚨 Critical EAS Build Rule for AI Agents & Contributors
- **NEVER trigger `eas build` or cloud builds automatically.**
- All code changes must be validated locally via `npx tsc --noEmit` and local testing before requesting user deployment.
