import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { logError, logInfo } from './logger';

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
    const result = {
      jszipUri: a1.localUri || a1.uri,
      epubJsUri: a2.localUri || a2.uri,
    };
    logInfo('EPUB Assets', `Prepared without documentDirectory: ${JSON.stringify(result)}`);
    return result;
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
          logInfo('EPUB Assets', `Cache hit v${EPUBJS_VERSION} (jszip=${jszipInfo.size}, epub=${epubInfo.size})`);
        }
      }
    }
  } catch (err) {
    logError('EPUB Assets Cache Check', err);
    needsRefresh = true;
  }

  if (needsRefresh) {
    logInfo('EPUB Assets', `Copying bundled assets to ${EPUBJS_DIR}`);
    await Promise.all([
      FileSystem.deleteAsync(targetJszip, { idempotent: true }),
      FileSystem.deleteAsync(targetEpubJs, { idempotent: true }),
    ]);

    await Promise.all([
      copyBundledAsset(jszipModule, targetJszip),
      copyBundledAsset(epubJsModule, targetEpubJs),
    ]);

    const [jszipInfo, epubInfo] = await Promise.all([
      FileSystem.getInfoAsync(targetJszip),
      FileSystem.getInfoAsync(targetEpubJs),
    ]);

    if (!jszipInfo.exists || !(jszipInfo.size && jszipInfo.size > 0)) {
      throw new Error(`Copied jszip.min.js is missing or empty at ${targetJszip}`);
    }
    if (!epubInfo.exists || !(epubInfo.size && epubInfo.size > 0)) {
      throw new Error(`Copied epub.min.js is missing or empty at ${targetEpubJs}`);
    }

    await FileSystem.writeAsStringAsync(VERSION_FILE, EPUBJS_VERSION);
    logInfo('EPUB Assets', `Copied v${EPUBJS_VERSION} (jszip=${jszipInfo.size}, epub=${epubInfo.size})`);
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
      logError('EPUB Assets Prepare Failed', err);
      throw err;
    });
  }
  return readyPromise;
}
