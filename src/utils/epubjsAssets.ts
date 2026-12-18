import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';

export interface EpubJsAssetUris {
  jszipUri: string;
  epubJsUri: string;
}

const EPUBJS_VERSION = '0.3.93';
const EPUBJS_DIR = FileSystem.documentDirectory ? `${FileSystem.documentDirectory}epubjs/` : '';
const VERSION_FILE = EPUBJS_DIR ? `${EPUBJS_DIR}.version` : '';

let readyPromise: Promise<EpubJsAssetUris> | null = null;

async function copyBundledAsset(moduleRef: number, targetPath: string): Promise<string> {
  const asset = Asset.fromModule(moduleRef);
  if (!asset.localUri) {
    await asset.downloadAsync();
  }
  const sourceUri = asset.localUri || asset.uri;
  if (!sourceUri) {
    throw new Error(`Failed to resolve local URI for bundled EPUB.js asset: ${targetPath}`);
  }

  if (!EPUBJS_DIR) {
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

async function prepareAssets(): Promise<EpubJsAssetUris> {
  const jszipModule = require('../../assets/epubjs/jszip.min.js.asset');
  const epubJsModule = require('../../assets/epubjs/epub.min.js.asset');

  if (!EPUBJS_DIR) {
    const [a1, a2] = await Promise.all([
      Asset.fromModule(jszipModule).downloadAsync(),
      Asset.fromModule(epubJsModule).downloadAsync(),
    ]);
    return {
      jszipUri: a1.localUri || a1.uri,
      epubJsUri: a2.localUri || a2.uri,
    };
  }

  const dirInfo = await FileSystem.getInfoAsync(EPUBJS_DIR);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(EPUBJS_DIR, { intermediates: true });
  }

  const targetJszip = `${EPUBJS_DIR}jszip.min.js`;
  const targetEpubJs = `${EPUBJS_DIR}epub.min.js`;

  let needsRefresh = true;
  try {
    const verInfo = await FileSystem.getInfoAsync(VERSION_FILE);
    if (verInfo.exists) {
      const currentVer = await FileSystem.readAsStringAsync(VERSION_FILE);
      if (currentVer.trim() === EPUBJS_VERSION) {
        const [jszipInfo, epubInfo] = await Promise.all([
          FileSystem.getInfoAsync(targetJszip),
          FileSystem.getInfoAsync(targetEpubJs),
        ]);
        if (
          jszipInfo.exists && (jszipInfo.size || 0) > 0 &&
          epubInfo.exists && (epubInfo.size || 0) > 0
        ) {
          needsRefresh = false;
        }
      }
    }
  } catch {
    needsRefresh = true;
  }

  if (needsRefresh) {
    await Promise.all([
      FileSystem.deleteAsync(targetJszip, { idempotent: true }),
      FileSystem.deleteAsync(targetEpubJs, { idempotent: true }),
    ]);

    await Promise.all([
      copyBundledAsset(jszipModule, targetJszip),
      copyBundledAsset(epubJsModule, targetEpubJs),
    ]);

    await FileSystem.writeAsStringAsync(VERSION_FILE, EPUBJS_VERSION);
  }

  return {
    jszipUri: targetJszip,
    epubJsUri: targetEpubJs,
  };
}

export function ensureEpubJsAssetsReady(): Promise<EpubJsAssetUris> {
  if (!readyPromise) {
    readyPromise = prepareAssets().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}
