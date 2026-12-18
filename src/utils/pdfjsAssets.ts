import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';

export interface PdfJsAssetUris {
  pdfJsUri: string;
  pdfWorkerUri: string;
  pdfViewerCssUri: string;
}

const PDFJS_VERSION = '3.11.174';
const PDFJS_DIR = FileSystem.documentDirectory ? `${FileSystem.documentDirectory}pdfjs/` : '';
const VERSION_FILE = PDFJS_DIR ? `${PDFJS_DIR}.version` : '';

let readyPromise: Promise<PdfJsAssetUris> | null = null;

async function copyBundledAsset(moduleRef: number, targetPath: string): Promise<string> {
  const asset = Asset.fromModule(moduleRef);
  if (!asset.localUri) {
    await asset.downloadAsync();
  }
  const sourceUri = asset.localUri || asset.uri;
  if (!sourceUri) {
    throw new Error(`Failed to resolve local URI for bundled PDF.js asset: ${targetPath}`);
  }

  if (!PDFJS_DIR) {
    return sourceUri;
  }

  const existing = await FileSystem.getInfoAsync(targetPath);
  if (existing.exists && existing.size && existing.size > 0) {
    return targetPath;
  }

  await FileSystem.copyAsync({
    from: sourceUri,
    to: targetPath,
  });

  return targetPath;
}

async function prepareAssets(): Promise<PdfJsAssetUris> {
  const pdfJsModule = require('../../assets/pdfjs/pdf.min.js.asset');
  const pdfWorkerModule = require('../../assets/pdfjs/pdf.worker.min.js.asset');
  const pdfCssModule = require('../../assets/pdfjs/pdf_viewer.min.css');

  if (!PDFJS_DIR) {
    const [a1, a2, a3] = await Promise.all([
      Asset.fromModule(pdfJsModule).downloadAsync(),
      Asset.fromModule(pdfWorkerModule).downloadAsync(),
      Asset.fromModule(pdfCssModule).downloadAsync(),
    ]);
    return {
      pdfJsUri: a1.localUri || a1.uri,
      pdfWorkerUri: a2.localUri || a2.uri,
      pdfViewerCssUri: a3.localUri || a3.uri,
    };
  }

  const dirInfo = await FileSystem.getInfoAsync(PDFJS_DIR);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(PDFJS_DIR, { intermediates: true });
  }

  const targetJs = `${PDFJS_DIR}pdf.min.js`;
  const targetWorker = `${PDFJS_DIR}pdf.worker.min.js`;
  const targetCss = `${PDFJS_DIR}pdf_viewer.min.css`;

  let needsRefresh = true;
  try {
    const verInfo = await FileSystem.getInfoAsync(VERSION_FILE);
    if (verInfo.exists) {
      const currentVer = await FileSystem.readAsStringAsync(VERSION_FILE);
      if (currentVer.trim() === PDFJS_VERSION) {
        const [jsInfo, workerInfo, cssInfo] = await Promise.all([
          FileSystem.getInfoAsync(targetJs),
          FileSystem.getInfoAsync(targetWorker),
          FileSystem.getInfoAsync(targetCss),
        ]);
        if (
          jsInfo.exists && (jsInfo.size || 0) > 0 &&
          workerInfo.exists && (workerInfo.size || 0) > 0 &&
          cssInfo.exists && (cssInfo.size || 0) > 0
        ) {
          needsRefresh = false;
        }
      }
    }
  } catch {
    needsRefresh = true;
  }

  if (needsRefresh) {
    // Delete stale files if upgrading version
    await Promise.all([
      FileSystem.deleteAsync(targetJs, { idempotent: true }),
      FileSystem.deleteAsync(targetWorker, { idempotent: true }),
      FileSystem.deleteAsync(targetCss, { idempotent: true }),
    ]);

    await Promise.all([
      copyBundledAsset(pdfJsModule, targetJs),
      copyBundledAsset(pdfWorkerModule, targetWorker),
      copyBundledAsset(pdfCssModule, targetCss),
    ]);

    await FileSystem.writeAsStringAsync(VERSION_FILE, PDFJS_VERSION);
  }

  return {
    pdfJsUri: targetJs,
    pdfWorkerUri: targetWorker,
    pdfViewerCssUri: targetCss,
  };
}

export function ensurePdfJsAssetsReady(): Promise<PdfJsAssetUris> {
  if (!readyPromise) {
    readyPromise = prepareAssets().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}
