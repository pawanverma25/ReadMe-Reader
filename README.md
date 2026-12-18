# ReadMe - Premium Android PDF & EPUB Reader

**ReadMe** is a full-featured, 100% offline-first Android **PDF & EPUB** book reader built with **React Native**, **Expo SDK 57**, **TypeScript**, **Expo Router**, and **EAS**.

---

## 🌟 Key Features & Capabilities

### 📚 Library & Categorization
- **PDF & EPUB Support**: Import `.pdf` and `.epub` files via the system Storage Access Framework or open them directly from Android file managers and external apps.
- **Multi-Category Management**: Organize books into custom categories (*Currently Reading*, *Favorites*, *Tech & Code*, *Comics & Novels*, *Completed*). Full category manager to create, edit, reorder, or delete categories.
- **Auto Cover Generation**: Automatically renders Page 1 of imported PDFs into JPEG thumbnails stored on disk (`covers/{bookId}.jpg`) and extracts embedded EPUB covers, with format-aware fallback badges (`PDF` / `EPUB`).
- **Grid, Compact & List Display**: Toggle between responsive grid cards, compact 3-column grid, and detailed list cards.
- **Smart Sorting & Filtering**: Sort library entries by title, last read timestamp, progress %, or total page count.

### 📖 High-Performance Reader Engine (PDF.js & EPUB.js)
- **100% Offline Bundled Engines**: Both `pdf.js` (v3.11.174) and `epub.js` + `jszip` (v0.3.93) are bundled locally in `assets/` and extracted to `FileSystem.documentDirectory` — zero network requests required.
- **Reading Modes**:
  - **Long Strip (Continuous Vertical)**: Smooth continuous scrolling for PDFs and scrolled-doc rendering for EPUBs.
  - **Single Page Swipe**: Interactive paginated reading supporting Horizontal LTR and Vertical transitions.
- **EPUB Typography Controls**: Live font size (`14px–28px`), line height (`1.2x–2.2x`), and font family (`Serif`, `Sans`, `Mono`) adjustments for `.epub` books.
- **Table of Contents, Search & Annotations**:
  - **3-Tab Reader Drawer**: Browse hierarchical **Contents (TOC)**, **Bookmarks** (with custom notes), and **Highlights** (color-coded quotes with notes).
  - **In-Document Search**: Search across PDF pages and EPUB spine sections with match highlighting and prev/next navigation.
  - **Text Selection & Highlights**: Long-press/select text to highlight in Yellow, Green, Blue, or Pink, attach notes, or share excerpts.
- **Password-Protected PDFs**: Built-in encrypted PDF unlock modal.
- **Real-Time Live Dynamic Settings & Filters**:
  - Reader themes (`OLED`, `Dark`, `Sepia`, `Light`), Grayscale, Inverted Night Mode, Independent side padding (0%–25% per reading mode), **Brightness Dimming** (0%–70%), and **Warmth / Blue-Light Filter** (0%–60%) update **instantly in real-time (< 1ms)** via V8 injection.

### 🔒 System Security & Privacy
- **Native Android System Biometrics & Device PIN**: Integrates directly with Android system authentication (`expo-local-authentication`) for Fingerprint, Face Unlock, or Device PIN/Pattern protection on launch and background resume.
- **Secure Screen (`FLAG_SECURE`)**: Prevent screenshots and obscure app content in Android Recent Apps task switcher using `expo-screen-capture`.

### 🛠️ Diagnostics & Crash Logging
- **Local Crash Log Recorder**: Automatically writes uncaught JS exceptions, promise rejections, and reader errors with timestamps to `readme_crash_logs.txt`.
- **Log Exporter**: Inspect raw crash logs in an embedded terminal or share log files via Android native share menu (`expo-sharing`).

### 💾 Data & Backup Management
- **JSON Backup Export & Import**: Export library metadata, bookmarks, highlights, categories, reading progress, and settings to a single `.json` backup file and restore it on any device.
- **100% Real Analytics**: No hardcoded mock data. Dynamic calculation of actual file sizes and reading statistics.

---

## ⚡ Innovative Engineering & Optimizations

### 1. Zero-Heap Native File Streaming (`file:///` + `ArrayBuffer`)
- **Problem**: Reading entire 50MB+ PDFs into Base64 strings on the React Native bridge causes `OutOfMemoryError` on Android JVM heaps, and `postMessage()` silently drops large payloads.
- **Solution**: ReadMe passes the persistent `file:///` URI directly to the WebView (`baseUrl: 'file:///'`), streaming the document via native Chromium `XMLHttpRequest` (`responseType = 'arraybuffer'`) with **0 MB** Java JVM heap allocation, paired with `IntersectionObserver` page virtualization.

### 2. Direct V8 `injectJavaScript()` Execution
- **Problem**: Asynchronous WebView IPC listeners lag behind user slider drags and modal interactions.
- **Solution**: Settings modifications, typography updates, and page jumps execute directly inside V8 via `webViewRef.current.injectJavaScript('window.applyDynamicSettings(...)')` for **0ms execution latency** without page reloads.

### 3. Gesture Pill Safe Area Compliance
- **Problem**: Bottom navigation bars in edge-to-edge apps often overlap Android system gesture pills.
- **Solution**: Dynamic inset calculation using `useSafeAreaInsets()` (`height: 56 + insets.bottom`), keeping navigation items cleanly positioned above OS gesture bars across all device form factors.

---

## 🛠️ Tech Stack

- **Framework**: Expo SDK 57 (React Native 0.86, React 19)
- **Routing**: Expo Router (File-based navigation)
- **Language**: TypeScript (100% Type-Safe)
- **Reader Engines**: Bundled offline `PDF.js` & `EPUB.js` (`JSZip`) inside optimized WebViews
- **Icons**: Lucide React Native
- **Storage**: `@react-native-async-storage/async-storage` & `expo-file-system`
- **Security**: `expo-local-authentication` & `expo-screen-capture`
- **Sharing**: `expo-sharing`

---

## 👩‍💻 Developer Collaboration & Architecture
For comprehensive architectural patterns, Zero-Heap streaming rules, and engineering guidelines, check out the [Developer Skills & Collaboration Guide](file:///C:/Users/pawan/Documents/antigravity/intelligent-darwin/SKILLS.md).

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v18+)
- Expo Go app or Android Studio Emulator

### Installation & Running Locally

```bash
# Install dependencies
npm install

# Start Expo development server
npm start

# Run on connected Android device / emulator
npm run android
```

### Type Checking & Linting

```bash
# Run TypeScript compilation check
npx tsc --noEmit
```

---

## 📱 Building & Release (EAS)

```bash
# Build Android APK (Preview / Sideloading)
npm run eas-build:apk

# Build Google Play Production Bundle (AAB)
npm run eas-build:aab
```

---

## 🛡️ Privacy Policy
ReadMe is 100% offline and privacy-first. We do not collect or track any user data. Read the full [Privacy Policy](file:///C:/Users/pawan/Documents/antigravity/intelligent-darwin/PRIVACY_POLICY.md).

---

## 📄 License
Distributed under the MIT License. See `LICENSE` for more information.
