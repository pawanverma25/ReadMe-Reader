import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { setStatusBarHidden } from 'expo-status-bar';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as DocumentPicker from 'expo-document-picker';
import { AlertTriangle, ArrowLeft, Lock, RefreshCw } from 'lucide-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { useLibrary } from '../../contexts/LibraryContext';
import { useReaderSettings } from '../../contexts/ReaderContext';
import {
  PdfViewerCanvas,
  PdfViewerCanvasRef,
  SearchResultsPayload,
  TextSelectionPayload,
} from '../../components/reader/PdfViewerCanvas';
import { EpubViewerCanvas } from '../../components/reader/EpubViewerCanvas';
import { ReaderOverlay } from '../../components/reader/ReaderOverlay';
import { Highlight, HighlightColor, TocItem } from '../../types';
import { resolveBookUri, saveBookFilePermanently, saveCoverImage } from '../../utils/storage';
import { logError, logInfo } from '../../utils/logger';

export default function ReaderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const {
    books,
    updateBookProgress,
    recordReadingTime,
    updateBookCover,
    updateBookUri,
    toggleBookmark,
    addHighlight,
  } = useLibrary();
  const { settings, updateSettings } = useReaderSettings();

  const book = books.find((b) => b.id === id);
  const [currentPage, setCurrentPage] = useState<number>(book?.currentPage || 1);
  const [overlayVisible, setOverlayVisible] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorKind, setLoadErrorKind] = useState<'missing' | 'open'>('missing');
  const [isRelinking, setIsRelinking] = useState<boolean>(false);
  const [resolvedUri, setResolvedUri] = useState<string | null>(null);

  // Power Features & Annotations State
  const [outline, setOutline] = useState<TocItem[]>([]);
  const [searchResults, setSearchResults] = useState<SearchResultsPayload>({
    total: 0,
    currentIndex: 0,
    activePage: 0,
  });
  const [selectedTextPayload, setSelectedTextPayload] = useState<TextSelectionPayload | null>(null);
  const [tappedHighlight, setTappedHighlight] = useState<Highlight | null>(null);
  const [passwordPrompt, setPasswordPrompt] = useState<{ visible: boolean; incorrect: boolean }>({
    visible: false,
    incorrect: false,
  });
  const [passwordInput, setPasswordInput] = useState('');

  const canvasRef = useRef<PdfViewerCanvasRef>(null);
  const saveProgressTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep screen awake while reading without violating React hook rules
  useEffect(() => {
    const TAG = 'readme-reader-screen';
    if (settings.keepScreenOn) {
      activateKeepAwakeAsync(TAG);
    } else {
      deactivateKeepAwake(TAG);
    }
    return () => {
      deactivateKeepAwake(TAG);
    };
  }, [settings.keepScreenOn]);

  // Track actual active wall-clock reading time
  useEffect(() => {
    if (!book) return;

    let sessionStart = Date.now();
    let accumulatedSeconds = 0;

    const flushReadingTime = () => {
      if (settings.incognitoMode) return;
      const now = Date.now();
      const elapsed = Math.floor((now - sessionStart) / 1000);
      const totalToAdd = accumulatedSeconds + elapsed;
      if (totalToAdd > 0) {
        recordReadingTime(book.id, totalToAdd, settings.incognitoMode);
      }
      accumulatedSeconds = 0;
      sessionStart = Date.now();
    };

    // Periodic flush every 30 seconds
    const interval = setInterval(flushReadingTime, 30000);

    // Pause timer when app is minimized or backgrounded, resume when active
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        sessionStart = Date.now();
      } else {
        flushReadingTime();
      }
    });

    return () => {
      appStateSub.remove();
      clearInterval(interval);
      flushReadingTime();
    };
  }, [book?.id, settings.incognitoMode]);

  // Manage Status Bar hiding
  useEffect(() => {
    setStatusBarHidden(!overlayVisible, 'slide');
    return () => {
      setStatusBarHidden(false, 'fade');
    };
  }, [overlayVisible]);

  // Clean up debounced storage write on unmount
  useEffect(() => {
    return () => {
      if (saveProgressTimeoutRef.current) {
        clearTimeout(saveProgressTimeoutRef.current);
      }
    };
  }, []);

  // Debounced progress saver to prevent Android AsyncStorage disk lock contention during rapid scrolling
  const debouncedSaveProgress = (page: number, tPages: number, cfi?: string) => {
    if (!book) return;
    if (saveProgressTimeoutRef.current) {
      clearTimeout(saveProgressTimeoutRef.current);
    }
    saveProgressTimeoutRef.current = setTimeout(() => {
      updateBookProgress(book.id, page, tPages, settings.incognitoMode, cfi);
    }, 500);
  };

  // Verify file existence and heal path if necessary without loading entire file into JVM string memory
  useEffect(() => {
    let isMounted = true;
    async function verifyPdfFile() {
      if (!book || !book.uri) {
        if (isMounted) setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setLoadError(null);
        setLoadErrorKind('missing');
        logInfo('ReaderScreen', `Opening book=${book.id} format=${book.format || 'pdf'} uri=${book.uri}`);

        const realUri = await resolveBookUri(book.uri);
        if (!realUri) {
          if (isMounted) {
            const label = book.format === 'epub' ? 'EPUB book' : 'PDF document';
            const msg = `${label} was moved, cleared from cache during an update, or is no longer accessible.`;
            logError('ReaderScreen Missing File', `book=${book.id} uri=${book.uri}`);
            setLoadErrorKind('missing');
            setLoadError(msg);
          }
          return;
        }

        // If path healed/changed (e.g. from /data/user/0 to /data/data or found in documents)
        if (realUri !== book.uri) {
          logInfo('ReaderScreen', `Healed URI: ${book.uri} -> ${realUri}`);
          await updateBookUri(book.id, realUri);
        }

        if (isMounted) {
          setResolvedUri(realUri);
          setLoading(false);
        }
      } catch (err: any) {
        logError('ReaderScreen Verify Error', err);
        if (isMounted) {
          const label = book.format === 'epub' ? 'EPUB' : 'PDF';
          setLoadErrorKind('missing');
          setLoadError(`Unable to open ${label} file (${err.message || 'File error'}).`);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    verifyPdfFile();
    return () => {
      isMounted = false;
    };
  }, [book?.id, book?.uri]);

  const handleRelinkPdf = async () => {
    if (!book) return;
    try {
      setIsRelinking(true);
      const isEpub = book.format === 'epub' || book.uri?.toLowerCase().endsWith('.epub');
      const result = await DocumentPicker.getDocumentAsync({
        type: isEpub ? 'application/epub+zip' : 'application/pdf',
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        setIsRelinking(false);
        return;
      }

      const pickedAsset = result.assets[0];
      const permanentUri = await saveBookFilePermanently(
        pickedAsset.uri,
        pickedAsset.name || book.title || (isEpub ? 'document.epub' : 'document.pdf')
      );

      await updateBookUri(book.id, permanentUri, pickedAsset.size);
      setResolvedUri(permanentUri);
      setLoadError(null);
    } catch (err: any) {
      console.error('[ReaderScreen] Failed to relink file:', err);
      Alert.alert('Relink Failed', 'Could not save the selected book file. Please try again.');
    } finally {
      setIsRelinking(false);
    }
  };

  if (!book) {
    router.replace('/(tabs)');
    return null;
  }

  // Triggered when WebView scrolls or swipes (receiver only: no echo loop)
  const handlePageChange = (page: number, totalPages: number, cfi?: string) => {
    setCurrentPage(page);
    debouncedSaveProgress(page, totalPages, cfi);
  };

  // Triggered only by user actions in React Native HUD (Next/Prev button, jump dialog, bookmark)
  const handlePageSelect = (page: number) => {
    setCurrentPage(page);
    canvasRef.current?.jumpToPage(page);
    debouncedSaveProgress(page, book.totalPages || totalPages);
  };

  const handleCoverGenerated = async (coverUrl: string) => {
    if (!coverUrl) return;
    try {
      const permanentCoverUri = await saveCoverImage(book.id, coverUrl);
      if (permanentCoverUri) {
        await updateBookCover(book.id, permanentCoverUri);
      }
    } catch (err) {
      console.warn('[ReaderScreen] Failed to save generated cover:', err);
    }
  };

  const totalPages = book.totalPages && book.totalPages > 1 ? book.totalPages : 1;

  const handleAddHighlight = async (color: HighlightColor, note?: string) => {
    if (!selectedTextPayload) return;
    await addHighlight(book.id, {
      page: selectedTextPayload.page,
      text: selectedTextPayload.text,
      color,
      rects: selectedTextPayload.rects,
      ...(selectedTextPayload.cfiRange ? { cfiRange: selectedTextPayload.cfiRange } : {}),
      ...(note ? { note } : {}),
    });
    setSelectedTextPayload(null);
    canvasRef.current?.clearSelection();
  };

  const handleClearSelection = () => {
    setSelectedTextPayload(null);
    canvasRef.current?.clearSelection();
  };

  const handlePasswordSubmit = () => {
    if (!passwordInput) return;
    setPasswordPrompt({ visible: false, incorrect: false });
    canvasRef.current?.submitPassword(passwordInput);
    setPasswordInput('');
  };

  const handlePasswordCancel = () => {
    setPasswordPrompt({ visible: false, incorrect: false });
    setPasswordInput('');
    router.back();
  };

  const isEpub = book.format === 'epub' || book.uri?.toLowerCase().endsWith('.epub');

  return (
    <View style={[styles.container, { backgroundColor: '#000000' }]}>
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textPrimary }]}>
            {isEpub ? 'Loading EPUB Book...' : 'Loading PDF Document...'}
          </Text>
        </View>
      ) : loadError ? (
        <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.errorCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.errorIconBg, { backgroundColor: colors.danger + '18' }]}>
              <AlertTriangle size={36} color={colors.danger} />
            </View>
            <Text style={[styles.errorTitle, { color: colors.textPrimary }]}>
              {loadErrorKind === 'open'
                ? `Unable to Open ${isEpub ? 'EPUB' : 'PDF'}`
                : isEpub
                ? 'EPUB File Not Found'
                : 'PDF File Not Found'}
            </Text>
            <Text style={[styles.errorDescription, { color: colors.textSecondary }]}>
              {loadError}
            </Text>
            <Text style={[styles.errorSubtext, { color: colors.textSecondary }]}>
              {loadErrorKind === 'open'
                ? 'Check Settings → Advanced & Diagnostics for the recorded diagnostic log, or try relinking a valid file.'
                : `Select the ${isEpub ? 'EPUB' : 'PDF'} file again to relink it. Your reading progress, bookmarks, and notes will be preserved.`}
            </Text>

            <TouchableOpacity
              style={[styles.relinkButton, { backgroundColor: colors.primary }]}
              onPress={handleRelinkPdf}
              disabled={isRelinking}
              activeOpacity={0.8}
            >
              {isRelinking ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <RefreshCw size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
                  <Text style={styles.relinkButtonText}>
                    {isEpub ? 'Relink EPUB File' : 'Relink PDF File'}
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.backButton, { borderColor: colors.border }]}
              onPress={() => router.back()}
              activeOpacity={0.7}
            >
              <ArrowLeft size={18} color={colors.textPrimary} style={{ marginRight: 6 }} />
              <Text style={[styles.backButtonText, { color: colors.textPrimary }]}>
                Back to Library
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : isEpub ? (
        <EpubViewerCanvas
          ref={canvasRef}
          book={book}
          fileUri={resolvedUri || book.uri}
          settings={settings}
          currentPage={currentPage}
          highlights={book.highlights || []}
          onPageChange={handlePageChange}
          onCoverGenerated={handleCoverGenerated}
          onToggleOverlay={() => setOverlayVisible((prev) => !prev)}
          onOutlineReady={setOutline}
          onSearchResults={setSearchResults}
          onTextSelected={setSelectedTextPayload}
          onHighlightTapped={(hlId) => {
            const found = (book.highlights || []).find((h) => h.id === hlId);
            if (found) setTappedHighlight(found);
          }}
          onLoadError={(msg) => {
            logError('ReaderScreen EPUB LoadError', `book=${book.id} msg=${msg}`);
            setLoadErrorKind('open');
            setLoadError(msg);
          }}
        />
      ) : (
        <PdfViewerCanvas
          ref={canvasRef}
          book={book}
          fileUri={resolvedUri || book.uri}
          settings={settings}
          currentPage={currentPage}
          highlights={book.highlights || []}
          onPageChange={handlePageChange}
          onCoverGenerated={handleCoverGenerated}
          onToggleOverlay={() => setOverlayVisible((prev) => !prev)}
          onOutlineReady={setOutline}
          onSearchResults={setSearchResults}
          onTextSelected={setSelectedTextPayload}
          onPasswordRequired={(incorrect) => {
            setPasswordPrompt({ visible: true, incorrect });
          }}
          onHighlightTapped={(hlId) => {
            const found = (book.highlights || []).find((h) => h.id === hlId);
            if (found) setTappedHighlight(found);
          }}
        />
      )}

      {/* Top Header & Bottom Control Overlay HUD with Inset Safe Areas */}
      {!loading && !loadError && (
        <ReaderOverlay
          book={book}
          settings={settings}
          currentPage={currentPage}
          totalPages={totalPages}
          visible={overlayVisible}
          outline={outline}
          searchResults={searchResults}
          selectedTextPayload={selectedTextPayload}
          tappedHighlight={tappedHighlight}
          onDismissTappedHighlight={() => setTappedHighlight(null)}
          onBack={() => router.back()}
          onPageSelect={handlePageSelect}
          onToggleBookmark={() => toggleBookmark(book.id, currentPage)}
          onUpdateSettings={updateSettings}
          onSearch={(q) => canvasRef.current?.searchText(q)}
          onNextSearchMatch={() => canvasRef.current?.nextSearchMatch()}
          onPrevSearchMatch={() => canvasRef.current?.prevSearchMatch()}
          onClearSearch={() => canvasRef.current?.clearSearch()}
          onAddHighlight={handleAddHighlight}
          onClearSelection={handleClearSelection}
        />
      )}

      {/* Password-Protected PDF Modal */}
      <Modal
        visible={passwordPrompt.visible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={handlePasswordCancel}
      >
        <View style={styles.pwOverlay}>
          <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
          <View style={[styles.pwCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.pwIconBg, { backgroundColor: colors.primaryContainer }]}>
              <Lock size={26} color={colors.primary} />
            </View>
            <Text style={[styles.pwTitle, { color: colors.textPrimary }]}>Password Protected PDF</Text>
            <Text style={[styles.pwSubtitle, { color: passwordPrompt.incorrect ? colors.danger : colors.textSecondary }]}>
              {passwordPrompt.incorrect
                ? 'Incorrect password. Please try again.'
                : 'Enter the document password to unlock and view this PDF.'}
            </Text>

            <TextInput
              style={[
                styles.pwInput,
                {
                  color: colors.textPrimary,
                  borderColor: passwordPrompt.incorrect ? colors.danger : colors.border,
                  backgroundColor: colors.surface,
                },
              ]}
              value={passwordInput}
              onChangeText={setPasswordInput}
              placeholder="Document password"
              placeholderTextColor={colors.textSecondary}
              secureTextEntry
              autoFocus
              onSubmitEditing={handlePasswordSubmit}
            />

            <View style={styles.pwActions}>
              <TouchableOpacity
                style={[styles.pwBtn, { backgroundColor: colors.surfaceVariant }]}
                onPress={handlePasswordCancel}
              >
                <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.pwBtn, { backgroundColor: colors.primary }]}
                onPress={handlePasswordSubmit}
              >
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>Unlock</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: {
    fontSize: 15,
    fontWeight: '600',
    marginTop: 14,
  },
  errorCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
  },
  errorIconBg: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  errorDescription: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 10,
  },
  errorSubtext: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 24,
    opacity: 0.8,
  },
  relinkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: 48,
    borderRadius: 14,
    marginBottom: 12,
  },
  relinkButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
  },
  backButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  pwOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  pwCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    alignItems: 'center',
  },
  pwIconBg: {
    width: 54,
    height: 54,
    borderRadius: 27,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  pwTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 6,
    textAlign: 'center',
  },
  pwSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 16,
  },
  pwInput: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
    marginBottom: 18,
  },
  pwActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    width: '100%',
    gap: 10,
  },
  pwBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
