import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  PanResponder,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import * as Sharing from 'expo-sharing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Book,
  Bookmark as BookmarkType,
  EpubFontFamily,
  Highlight,
  HighlightColor,
  ReaderSettings,
  ReaderTheme,
  ReadingMode,
  TocItem,
} from '../../types';
import { SearchResultsPayload, TextSelectionPayload } from './PdfViewerCanvas';
import { useTheme } from '../../contexts/ThemeContext';
import { useLibrary } from '../../contexts/LibraryContext';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Highlighter,
  ListOrdered,
  MessageSquare,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react-native';
import { NativeSlider } from '../common/NativeSlider';

interface ReaderOverlayProps {
  book: Book;
  settings: ReaderSettings;
  currentPage: number;
  totalPages: number;
  visible: boolean;
  outline?: TocItem[];
  searchResults?: SearchResultsPayload;
  selectedTextPayload?: TextSelectionPayload | null;
  tappedHighlight?: Highlight | null;
  onDismissTappedHighlight?: () => void;
  onBack: () => void;
  onPageSelect: (page: number) => void;
  onToggleBookmark: () => void;
  onUpdateSettings: (newSettings: Partial<ReaderSettings>) => void;
  onSearch?: (query: string) => void;
  onNextSearchMatch?: () => void;
  onPrevSearchMatch?: () => void;
  onClearSearch?: () => void;
  onAddHighlight?: (color: HighlightColor, note?: string) => void;
  onClearSelection?: () => void;
}

type ReaderSheetTab = 'reading_mode' | 'general' | 'custom_filter';
type DrawerTab = 'contents' | 'bookmarks' | 'highlights';

const HIGHLIGHT_SWATCHES: { color: HighlightColor; hex: string }[] = [
  { color: 'yellow', hex: '#FDD835' },
  { color: 'green', hex: '#43A047' },
  { color: 'blue', hex: '#1E88E5' },
  { color: 'pink', hex: '#E91E63' },
];

function flattenOutline(items: TocItem[]): TocItem[] {
  const flat: TocItem[] = [];
  for (const item of items) {
    flat.push(item);
    if (item.children && item.children.length > 0) {
      flat.push(...flattenOutline(item.children));
    }
  }
  return flat;
}

export const ReaderOverlay: React.FC<ReaderOverlayProps> = ({
  book,
  settings,
  currentPage,
  totalPages,
  visible,
  outline = [],
  searchResults = { total: 0, currentIndex: 0, activePage: 0 },
  selectedTextPayload = null,
  tappedHighlight = null,
  onDismissTappedHighlight,
  onBack,
  onPageSelect,
  onToggleBookmark,
  onUpdateSettings,
  onSearch,
  onNextSearchMatch,
  onPrevSearchMatch,
  onClearSearch,
  onAddHighlight,
  onClearSelection,
}) => {
  const { colors } = useTheme();
  const { updateBookmarkNote, deleteBookmark, updateHighlightNote, deleteHighlight } = useLibrary();
  const insets = useSafeAreaInsets();
  const [showJumpModal, setShowJumpModal] = useState(false);
  const [jumpPageInput, setJumpPageInput] = useState('');
  const [showBookmarksDrawer, setShowBookmarksDrawer] = useState(false);
  const [activeDrawerTab, setActiveDrawerTab] = useState<DrawerTab>('bookmarks');
  const [showReaderSettingsSheet, setShowReaderSettingsSheet] = useState(false);
  const [activeSheetTab, setActiveSheetTab] = useState<ReaderSheetTab>('reading_mode');
  const [editingBookmark, setEditingBookmark] = useState<BookmarkType | null>(null);
  const [bookmarkNoteInput, setBookmarkNoteInput] = useState('');

  // Search bar state
  const [searchMode, setSearchMode] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Interactive scrub slider state
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubPage, setScrubPage] = useState(currentPage);
  const [trackWidth, setTrackWidth] = useState(0);
  const scrubTrackRef = useRef<View | null>(null);
  const trackPageXRef = useRef(0);
  const trackWidthRef = useRef(0);
  const totalPagesRef = useRef(totalPages);
  const scrubPageRef = useRef(currentPage);
  const onPageSelectRef = useRef(onPageSelect);
  const isGestureActiveRef = useRef(false);

  useEffect(() => {
    totalPagesRef.current = totalPages;
  }, [totalPages]);

  useEffect(() => {
    onPageSelectRef.current = onPageSelect;
  }, [onPageSelect]);

  useEffect(() => {
    if (!isScrubbing) {
      setScrubPage(currentPage);
      scrubPageRef.current = currentPage;
    }
  }, [currentPage, isScrubbing]);

  const computePageFromX = (pageX: number) => {
    const width = trackWidthRef.current;
    const total = totalPagesRef.current;
    if (width <= 0 || total <= 1) return 1;
    const relX = Math.max(0, Math.min(width, pageX - trackPageXRef.current));
    const ratio = relX / width;
    return Math.max(1, Math.min(total, Math.round(1 + ratio * (total - 1))));
  };

  const scrubPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => totalPagesRef.current > 1,
      onMoveShouldSetPanResponder: () => totalPagesRef.current > 1,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        isGestureActiveRef.current = true;
        const pageX = evt.nativeEvent.pageX;
        const initialPage = computePageFromX(pageX);
        scrubPageRef.current = initialPage;
        setIsScrubbing(true);
        setScrubPage(initialPage);

        if (scrubTrackRef.current && typeof scrubTrackRef.current.measureInWindow === 'function') {
          scrubTrackRef.current.measureInWindow((x, _y, w) => {
            if (w > 0) {
              trackPageXRef.current = x;
              trackWidthRef.current = w;
              setTrackWidth(w);
            }
            if (!isGestureActiveRef.current) return;
            const next = computePageFromX(pageX);
            if (next !== scrubPageRef.current) {
              scrubPageRef.current = next;
              setScrubPage(next);
            }
          });
        }
      },
      onPanResponderMove: (evt) => {
        if (!isGestureActiveRef.current) return;
        const next = computePageFromX(evt.nativeEvent.pageX);
        if (next !== scrubPageRef.current) {
          scrubPageRef.current = next;
          setScrubPage(next);
        }
      },
      onPanResponderRelease: (evt) => {
        isGestureActiveRef.current = false;
        const finalPage = computePageFromX(evt.nativeEvent.pageX);
        scrubPageRef.current = finalPage;
        setScrubPage(finalPage);
        setIsScrubbing(false);
        onPageSelectRef.current(finalPage);
      },
      onPanResponderTerminate: () => {
        isGestureActiveRef.current = false;
        setIsScrubbing(false);
      },
    })
  ).current;

  // Highlight note creation / editing state
  const [newHighlightNoteModal, setNewHighlightNoteModal] = useState(false);
  const [newHighlightColor, setNewHighlightColor] = useState<HighlightColor>('yellow');
  const [newHighlightNoteInput, setNewHighlightNoteInput] = useState('');
  const [editingHighlight, setEditingHighlight] = useState<Highlight | null>(null);
  const [editHighlightNoteInput, setEditHighlightNoteInput] = useState('');
  const [editHighlightColor, setEditHighlightColor] = useState<HighlightColor>('yellow');

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  useEffect(() => {
    if (tappedHighlight) {
      setEditingHighlight(tappedHighlight);
      setEditHighlightNoteInput(tappedHighlight.note || '');
      setEditHighlightColor(tappedHighlight.color);
      onDismissTappedHighlight?.();
    }
  }, [tappedHighlight]);

  if (!visible && !selectedTextPayload && !newHighlightNoteModal) return null;

  const isBookmarked = book.bookmarks.some((b) => b.page === currentPage);
  const displayedPage = isScrubbing ? scrubPage : currentPage;
  const progressPct = Math.round((displayedPage / (totalPages || 1)) * 100);
  const scrubDenominator = Math.max(1, totalPages - 1);
  const scrubRatio = totalPages > 1 ? Math.max(0, Math.min(1, (displayedPage - 1) / scrubDenominator)) : 0;
  const tooltipWidth = totalPages >= 1000 ? 124 : totalPages >= 100 ? 112 : 104;
  const tooltipLeft =
    trackWidth > 0
      ? Math.max(0, Math.min(trackWidth - tooltipWidth, scrubRatio * trackWidth - tooltipWidth / 2))
      : 0;
  const bookmarkPages = Array.from(
    new Set(
      book.bookmarks
        .map((b) => b.page)
        .filter((p) => typeof p === 'number' && p >= 1 && p <= Math.max(1, totalPages))
    )
  );
  const showSearch = settings.showReaderSearch ?? true;
  const showShare = settings.showReaderShare ?? true;
  const showBookmark = settings.showReaderBookmark ?? true;
  const showDrawer = settings.showReaderDrawer ?? true;
  const flatOutline = flattenOutline(outline);
  const highlightsList = book.highlights || [];

  const handleSearchTextChange = (text: string) => {
    setSearchInput(text);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      onSearch?.(text);
    }, 350);
  };

  const handleCloseSearch = () => {
    setSearchMode(false);
    setSearchInput('');
    onClearSearch?.();
  };

  const handleShareSelectedText = async () => {
    if (!selectedTextPayload?.text) return;
    try {
      await Share.share({ message: selectedTextPayload.text });
      onClearSelection?.();
    } catch (err) {
      console.warn('[ReaderOverlay] Share selected text error:', err);
    }
  };

  const handleSaveNewHighlightWithNote = () => {
    onAddHighlight?.(newHighlightColor, newHighlightNoteInput.trim());
    setNewHighlightNoteModal(false);
    setNewHighlightNoteInput('');
  };

  const handleSaveEditedHighlight = async () => {
    if (!editingHighlight) return;
    await updateHighlightNote(book.id, editingHighlight.id, editHighlightNoteInput.trim(), editHighlightColor);
    setEditingHighlight(null);
    setEditHighlightNoteInput('');
  };

  const handleJumpSubmit = () => {
    const pageNum = parseInt(jumpPageInput, 10);
    if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= totalPages) {
      onPageSelect(pageNum);
      setShowJumpModal(false);
      setJumpPageInput('');
    }
  };

  const handleOpenWith = async () => {
    try {
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert('Sharing Unavailable', 'File sharing is not supported on this device.');
        return;
      }
      await Sharing.shareAsync(book.uri, {
        mimeType: 'application/pdf',
        dialogTitle: `Open ${book.title} with...`,
        UTI: 'com.adobe.pdf',
      });
    } catch (err: any) {
      console.warn('[ReaderOverlay] Error opening with external app:', err);
    }
  };

  const handleOpenCommentModal = (bm: BookmarkType) => {
    setEditingBookmark(bm);
    setBookmarkNoteInput(bm.note || '');
  };

  const handleSaveComment = async () => {
    if (!editingBookmark) return;
    await updateBookmarkNote(book.id, editingBookmark.id, bookmarkNoteInput.trim());
    setEditingBookmark(null);
    setBookmarkNoteInput('');
  };

  const handleDeleteBookmark = async (bmId: string) => {
    await deleteBookmark(book.id, bmId);
  };

  const topPadding = insets.top > 0 ? insets.top : 12;
  const bottomPadding = insets.bottom > 0 ? insets.bottom : 14;

  return (
    <View style={styles.overlayContainer} pointerEvents="box-none">
      {/* Top Header Bar with Safe Area Top Inset */}
      {visible && (
        <View
          style={[
            styles.topBar,
            {
              backgroundColor: colors.surface,
              borderBottomColor: colors.border,
              paddingTop: topPadding,
              height: 56 + topPadding,
            },
          ]}
        >
          {searchMode ? (
            <View style={styles.searchBarRow}>
              <TouchableOpacity style={styles.iconBtn} onPress={handleCloseSearch} activeOpacity={0.7}>
                <ArrowLeft size={20} color={colors.textPrimary} />
              </TouchableOpacity>
              <TextInput
                style={[
                  styles.searchInput,
                  { color: colors.textPrimary, backgroundColor: colors.surfaceVariant, borderColor: colors.border },
                ]}
                value={searchInput}
                onChangeText={handleSearchTextChange}
                onSubmitEditing={() => onSearch?.(searchInput)}
                placeholder="Search in PDF..."
                placeholderTextColor={colors.textSecondary}
                returnKeyType="search"
                autoFocus
              />
              <Text style={[styles.searchCounter, { color: colors.textSecondary }]}>
                {searchResults.total > 0 ? `${searchResults.currentIndex}/${searchResults.total}` : '0/0'}
              </Text>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={onPrevSearchMatch}
                disabled={searchResults.total === 0}
                activeOpacity={0.7}
              >
                <ChevronLeft size={20} color={searchResults.total > 0 ? colors.textPrimary : colors.border} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={onNextSearchMatch}
                disabled={searchResults.total === 0}
                activeOpacity={0.7}
              >
                <ChevronRight size={20} color={searchResults.total > 0 ? colors.textPrimary : colors.border} />
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <TouchableOpacity style={styles.iconBtn} onPress={onBack} activeOpacity={0.7}>
                <ArrowLeft size={22} color={colors.textPrimary} />
              </TouchableOpacity>

              <View style={styles.headerTitleContainer}>
                <Text style={[styles.bookTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                  {book.title}
                </Text>
                <Text style={[styles.bookAuthor, { color: colors.textSecondary }]} numberOfLines={1}>
                  {book.author}
                </Text>
              </View>

              <View style={styles.topActions}>
                {showSearch && (
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => setSearchMode(true)}
                    activeOpacity={0.7}
                    accessibilityLabel="Search in PDF"
                  >
                    <Search size={21} color={colors.textPrimary} />
                  </TouchableOpacity>
                )}

                {showShare && (
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={handleOpenWith}
                    activeOpacity={0.7}
                    accessibilityLabel="Open with or Share"
                  >
                    <Share2 size={21} color={colors.textPrimary} />
                  </TouchableOpacity>
                )}

                {showBookmark && (
                  <TouchableOpacity style={styles.iconBtn} onPress={onToggleBookmark} activeOpacity={0.7}>
                    {isBookmarked ? (
                      <BookmarkCheck size={21} color={colors.primary} />
                    ) : (
                      <Bookmark size={21} color={colors.textPrimary} />
                    )}
                  </TouchableOpacity>
                )}

                {showDrawer && (
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => setShowBookmarksDrawer(true)}
                    activeOpacity={0.7}
                  >
                    <ListOrdered size={21} color={colors.textPrimary} />
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => setShowReaderSettingsSheet(true)}
                  activeOpacity={0.7}
                >
                  <SlidersHorizontal size={21} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      )}

      {/* Floating Text Selection Action Bar */}
      {Boolean(selectedTextPayload) && (
        <View
          style={[
            styles.selectionBar,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              bottom: (visible ? 100 : 20) + bottomPadding,
            },
          ]}
        >
          <TouchableOpacity style={styles.selectionActionBtn} onPress={handleShareSelectedText} activeOpacity={0.7}>
            <Share2 size={15} color={colors.textPrimary} />
            <Text style={[styles.selectionActionText, { color: colors.textPrimary }]}>Share</Text>
          </TouchableOpacity>

          <View style={[styles.selectionDivider, { backgroundColor: colors.border }]} />

          <View style={styles.swatchesRow}>
            {HIGHLIGHT_SWATCHES.map((sw) => (
              <TouchableOpacity
                key={sw.color}
                style={[styles.colorSwatch, { backgroundColor: sw.hex }]}
                onPress={() => onAddHighlight?.(sw.color)}
                activeOpacity={0.8}
                accessibilityLabel={`Highlight ${sw.color}`}
              />
            ))}
          </View>

          <View style={[styles.selectionDivider, { backgroundColor: colors.border }]} />

          <TouchableOpacity
            style={styles.selectionActionBtn}
            onPress={() => {
              setNewHighlightColor('yellow');
              setNewHighlightNoteInput('');
              setNewHighlightNoteModal(true);
            }}
            activeOpacity={0.7}
          >
            <Edit3 size={16} color={colors.primary} />
            <Text style={[styles.selectionActionText, { color: colors.primary }]}>+ Note</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.selectionCloseBtn} onPress={onClearSelection} activeOpacity={0.7}>
            <X size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      )}

      {/* Clean Bottom Control HUD Bar with Safe Area Bottom Inset */}
      {visible && (
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              paddingBottom: bottomPadding,
            },
          ]}
        >
        {/* Interactive Scrub Slider with Bookmark Tick Markers */}
        <View style={styles.scrubContainer}>
          <View
            ref={scrubTrackRef}
            style={styles.scrubTouchArea}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              trackWidthRef.current = w;
              setTrackWidth(w);
              scrubTrackRef.current?.measureInWindow?.((x) => {
                trackPageXRef.current = x;
              });
            }}
            {...scrubPanResponder.panHandlers}
          >
            {isScrubbing && (
              <View
                pointerEvents="none"
                style={[
                  styles.scrubTooltip,
                  {
                    backgroundColor: colors.primary,
                    left: tooltipLeft,
                    width: tooltipWidth,
                  },
                ]}
              >
                <Text
                  style={[styles.scrubTooltipText, { color: colors.onPrimary }]}
                  numberOfLines={1}
                >
                  Page {displayedPage} • {progressPct}%
                </Text>
              </View>
            )}

            <View style={[styles.scrubTrack, { backgroundColor: colors.surfaceVariant }]}>
              <View
                style={[
                  styles.scrubFill,
                  {
                    width: `${scrubRatio * 100}%`,
                    backgroundColor: colors.primary,
                  },
                ]}
              />

              {totalPages > 1 &&
                bookmarkPages.map((bmPage) => {
                  const pct = ((bmPage - 1) / scrubDenominator) * 100;
                  return (
                    <View
                      key={bmPage}
                      style={[
                        styles.bookmarkTick,
                        {
                          left: `${pct}%`,
                          backgroundColor: '#FFC107',
                          borderColor: colors.surface,
                        },
                      ]}
                    />
                  );
                })}
            </View>

            <View
              pointerEvents="none"
              style={[
                styles.scrubThumb,
                {
                  left: `${scrubRatio * 100}%`,
                  backgroundColor: colors.primary,
                  borderColor: colors.surface,
                  transform: [{ translateX: -9 }, { scale: isScrubbing ? 1.2 : 1 }],
                },
              ]}
            />
          </View>
        </View>

        <View style={styles.pageStatusRow}>
          <TouchableOpacity
            style={styles.pageNavBtn}
            onPress={() => currentPage > 1 && onPageSelect(currentPage - 1)}
            disabled={currentPage <= 1}
            activeOpacity={0.7}
          >
            <ChevronLeft size={22} color={currentPage <= 1 ? colors.border : colors.textPrimary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.pageIndicatorPill,
              { backgroundColor: colors.surfaceVariant, borderColor: colors.border },
            ]}
            onPress={() => {
              setJumpPageInput(String(currentPage));
              setShowJumpModal(true);
            }}
            activeOpacity={0.7}
          >
            <Text style={[styles.pageIndicatorText, { color: colors.textPrimary }]} numberOfLines={1}>
              Page {displayedPage} / {totalPages} • {progressPct}%
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.pageNavBtn}
            onPress={() => currentPage < totalPages && onPageSelect(currentPage + 1)}
            disabled={currentPage >= totalPages}
            activeOpacity={0.7}
          >
            <ChevronRight
              size={22}
              color={currentPage >= totalPages ? colors.border : colors.textPrimary}
            />
          </TouchableOpacity>
        </View>
        </View>
      )}

      {/* Jump To Page Dialog */}
      <Modal visible={showJumpModal} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setShowJumpModal(false)}>
        <View style={styles.modalOverlay}>
          <BlurView intensity={35} tint="dark" style={StyleSheet.absoluteFill} />
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setShowJumpModal(false)} />
          <View style={[styles.jumpModalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Jump to Page</Text>
            <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
              Enter page number between 1 and {totalPages}
            </Text>

            <TextInput
              style={[
                styles.jumpInput,
                { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.surface },
              ]}
              keyboardType="number-pad"
              value={jumpPageInput}
              onChangeText={setJumpPageInput}
              placeholder={`1 - ${totalPages}`}
              placeholderTextColor={colors.textSecondary}
              autoFocus
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.surfaceVariant }]}
                onPress={() => setShowJumpModal(false)}
              >
                <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                onPress={handleJumpSubmit}
              >
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>Go</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 3-Tab Side Drawer: Contents | Bookmarks | Highlights */}
      <Modal visible={showBookmarksDrawer} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setShowBookmarksDrawer(false)}>
        <View style={styles.drawerOverlay}>
          <BlurView intensity={35} tint="dark" style={StyleSheet.absoluteFill} />
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setShowBookmarksDrawer(false)} />
          <View style={[styles.bookmarksDrawer, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.drawerHeader, { borderBottomColor: colors.border }]}>
              <View style={styles.drawerTabsRow}>
                <TouchableOpacity
                  style={[styles.drawerTabBtn, activeDrawerTab === 'contents' && { borderBottomColor: colors.primary, borderBottomWidth: 2 }]}
                  onPress={() => setActiveDrawerTab('contents')}
                >
                  <Text numberOfLines={1} style={[styles.drawerTabText, { color: activeDrawerTab === 'contents' ? colors.primary : colors.textSecondary }]}>
                    Contents
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.drawerTabBtn, activeDrawerTab === 'bookmarks' && { borderBottomColor: colors.primary, borderBottomWidth: 2 }]}
                  onPress={() => setActiveDrawerTab('bookmarks')}
                >
                  <Text numberOfLines={1} style={[styles.drawerTabText, { color: activeDrawerTab === 'bookmarks' ? colors.primary : colors.textSecondary }]}>
                    Bookmarks ({book.bookmarks.length})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.drawerTabBtn, activeDrawerTab === 'highlights' && { borderBottomColor: colors.primary, borderBottomWidth: 2 }]}
                  onPress={() => setActiveDrawerTab('highlights')}
                >
                  <Text numberOfLines={1} style={[styles.drawerTabText, { color: activeDrawerTab === 'highlights' ? colors.primary : colors.textSecondary }]}>
                    Highlights ({highlightsList.length})
                  </Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity onPress={() => setShowBookmarksDrawer(false)} style={{ padding: 4 }}>
                <X size={22} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.bookmarksListContent} showsVerticalScrollIndicator={false}>
              {activeDrawerTab === 'contents' && (
                flatOutline.length === 0 ? (
                  <View style={styles.emptyBmBox}>
                    <BookOpen size={40} color={colors.textSecondary} style={{ opacity: 0.4 }} />
                    <Text style={[styles.emptyBmText, { color: colors.textSecondary }]}>
                      No embedded Table of Contents found in this PDF document.
                    </Text>
                  </View>
                ) : (
                  flatOutline.map((item, idx) => (
                    <TouchableOpacity
                      key={`${item.page}-${idx}`}
                      style={[
                        styles.tocRow,
                        {
                          paddingLeft: 12 + Math.min(item.level, 4) * 16,
                          borderBottomColor: colors.border,
                        },
                      ]}
                      onPress={() => {
                        onPageSelect(item.page);
                        setShowBookmarksDrawer(false);
                      }}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.tocTitle,
                          { color: colors.textPrimary, fontWeight: item.level === 0 ? '600' : '400' },
                        ]}
                        numberOfLines={2}
                      >
                        {item.title}
                      </Text>
                      <View style={[styles.bmBadge, { backgroundColor: colors.primaryContainer }]}>
                        <Text style={[styles.bmBadgeText, { color: colors.primary }]}>p. {item.page}</Text>
                      </View>
                    </TouchableOpacity>
                  ))
                )
              )}

              {activeDrawerTab === 'bookmarks' && (
                book.bookmarks.length === 0 ? (
                  <View style={styles.emptyBmBox}>
                    <Bookmark size={40} color={colors.textSecondary} style={{ opacity: 0.4 }} />
                    <Text style={[styles.emptyBmText, { color: colors.textSecondary }]}>
                      No saved bookmarks for this book yet. Tap the bookmark icon in the top header to pin your favorite pages!
                    </Text>
                  </View>
                ) : (
                  book.bookmarks.map((bm) => (
                    <View
                      key={bm.id}
                      style={[
                        styles.bookmarkCard,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <TouchableOpacity
                        style={styles.bmMainTouchable}
                        onPress={() => {
                          onPageSelect(bm.page);
                          setShowBookmarksDrawer(false);
                        }}
                        activeOpacity={0.7}
                      >
                        <View style={[styles.bmBadge, { backgroundColor: colors.primaryContainer }]}>
                          <Text style={[styles.bmBadgeText, { color: colors.primary }]}>
                            Page {bm.page}
                          </Text>
                        </View>

                        <View style={styles.bmInfo}>
                          <Text style={[styles.bmTitleText, { color: colors.textPrimary }]}>
                            {bm.title || `Bookmark Page ${bm.page}`}
                          </Text>
                          <Text style={[styles.bmDateText, { color: colors.textSecondary }]}>
                            Saved on {new Date(bm.createdAt).toLocaleDateString()}
                          </Text>
                          {Boolean(bm.note) && (
                            <View style={[styles.bmNoteBox, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
                              <MessageSquare size={13} color={colors.primary} style={{ marginTop: 2, marginRight: 6 }} />
                              <Text style={[styles.bmNoteText, { color: colors.textPrimary }]}>
                                {bm.note}
                              </Text>
                            </View>
                          )}
                        </View>
                      </TouchableOpacity>

                      <View style={styles.bmActionCol}>
                        <TouchableOpacity
                          style={[styles.bmActionBtn, { backgroundColor: colors.surfaceVariant }]}
                          onPress={() => handleOpenCommentModal(bm)}
                          activeOpacity={0.7}
                          accessibilityLabel="Add or edit note"
                        >
                          {bm.note ? (
                            <Edit3 size={15} color={colors.primary} />
                          ) : (
                            <MessageSquare size={15} color={colors.textSecondary} />
                          )}
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.bmActionBtn, { backgroundColor: colors.surfaceVariant }]}
                          onPress={() => handleDeleteBookmark(bm.id)}
                          activeOpacity={0.7}
                          accessibilityLabel="Delete bookmark"
                        >
                          <Trash2 size={15} color={colors.danger} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )
              )}

              {activeDrawerTab === 'highlights' && (
                highlightsList.length === 0 ? (
                  <View style={styles.emptyBmBox}>
                    <Highlighter size={40} color={colors.textSecondary} style={{ opacity: 0.4 }} />
                    <Text style={[styles.emptyBmText, { color: colors.textSecondary }]}>
                      No highlights yet. Long-press any text on a page to select and highlight it!
                    </Text>
                  </View>
                ) : (
                  highlightsList.map((hl) => {
                    const swatchHex = HIGHLIGHT_SWATCHES.find((s) => s.color === hl.color)?.hex || '#FDD835';
                    return (
                      <View
                        key={hl.id}
                        style={[
                          styles.bookmarkCard,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}
                      >
                        <View style={[styles.hlColorBar, { backgroundColor: swatchHex }]} />
                        <TouchableOpacity
                          style={styles.bmMainTouchable}
                          onPress={() => {
                            onPageSelect(hl.page);
                            setShowBookmarksDrawer(false);
                          }}
                          activeOpacity={0.7}
                        >
                          <View style={styles.bmInfo}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                              <View style={[styles.bmBadge, { backgroundColor: colors.primaryContainer }]}>
                                <Text style={[styles.bmBadgeText, { color: colors.primary }]}>Page {hl.page}</Text>
                              </View>
                              <Text style={[styles.bmDateText, { color: colors.textSecondary }]}>
                                {new Date(hl.createdAt).toLocaleDateString()}
                              </Text>
                            </View>
                            <Text style={[styles.hlQuoteText, { color: colors.textPrimary }]} numberOfLines={3}>
                              “{hl.text}”
                            </Text>
                            {Boolean(hl.note) && (
                              <View style={[styles.bmNoteBox, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
                                <MessageSquare size={13} color={colors.primary} style={{ marginTop: 2, marginRight: 6 }} />
                                <Text style={[styles.bmNoteText, { color: colors.textPrimary }]}>{hl.note}</Text>
                              </View>
                            )}
                          </View>
                        </TouchableOpacity>

                        <View style={styles.bmActionCol}>
                          <TouchableOpacity
                            style={[styles.bmActionBtn, { backgroundColor: colors.surfaceVariant }]}
                            onPress={() => {
                              setEditingHighlight(hl);
                              setEditHighlightNoteInput(hl.note || '');
                              setEditHighlightColor(hl.color);
                            }}
                            activeOpacity={0.7}
                            accessibilityLabel="Edit highlight note"
                          >
                            <Edit3 size={15} color={hl.note ? colors.primary : colors.textSecondary} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.bmActionBtn, { backgroundColor: colors.surfaceVariant }]}
                            onPress={() => deleteHighlight(book.id, hl.id)}
                            activeOpacity={0.7}
                            accessibilityLabel="Delete highlight"
                          >
                            <Trash2 size={15} color={colors.danger} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })
                )
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Edit Bookmark Note Modal */}
      <Modal visible={Boolean(editingBookmark)} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setEditingBookmark(null)}>
        <View style={styles.modalOverlay}>
          <BlurView intensity={45} tint="dark" style={StyleSheet.absoluteFill} />
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setEditingBookmark(null)} />
          <View style={[styles.commentModalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.commentModalHeader}>
              <View style={styles.commentModalHeaderTitle}>
                <MessageSquare size={18} color={colors.primary} />
                <Text style={[styles.modalTitle, { color: colors.textPrimary, marginLeft: 8 }]}>
                  Bookmark Note (Page {editingBookmark?.page})
                </Text>
              </View>
              <TouchableOpacity onPress={() => setEditingBookmark(null)}>
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
              Add annotations, comments, or thoughts for this page.
            </Text>

            <TextInput
              style={[
                styles.commentInput,
                { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.surface },
              ]}
              multiline
              numberOfLines={4}
              value={bookmarkNoteInput}
              onChangeText={setBookmarkNoteInput}
              placeholder="Write a note or comment..."
              placeholderTextColor={colors.textSecondary}
              autoFocus
              textAlignVertical="top"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.surfaceVariant }]}
                onPress={() => setEditingBookmark(null)}
              >
                <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                onPress={handleSaveComment}
              >
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>Save Note</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* In-Reader Bottom Settings Sheet */}
      <Modal visible={showReaderSettingsSheet} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setShowReaderSettingsSheet(false)}>
        <View style={styles.sheetBackdropOverlay}>
          <BlurView intensity={35} tint="dark" style={StyleSheet.absoluteFill} />
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setShowReaderSettingsSheet(false)}
          />
          <View style={[styles.readerSettingsSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {/* Sheet Header */}
            <View style={styles.sheetHeaderTitleRow}>
              <Text style={[styles.sheetHeaderTitle, { color: colors.textPrimary }]}>Reader Settings</Text>
              <TouchableOpacity onPress={() => setShowReaderSettingsSheet(false)} style={{ padding: 4 }}>
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Sheet Tabs Header */}
            <View style={[styles.sheetTabsHeader, { borderBottomColor: colors.border }]}>
              <TouchableOpacity
                style={[styles.sheetTab, activeSheetTab === 'reading_mode' && { borderBottomColor: colors.primary, borderBottomWidth: 2 }]}
                onPress={() => setActiveSheetTab('reading_mode')}
              >
                <Text
                  style={[
                    styles.sheetTabText,
                    { color: colors.textSecondary },
                    activeSheetTab === 'reading_mode' && { color: colors.primary, fontWeight: '700' },
                  ]}
                >
                  Reading mode
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.sheetTab, activeSheetTab === 'general' && { borderBottomColor: colors.primary, borderBottomWidth: 2 }]}
                onPress={() => setActiveSheetTab('general')}
              >
                <Text
                  style={[
                    styles.sheetTabText,
                    { color: colors.textSecondary },
                    activeSheetTab === 'general' && { color: colors.primary, fontWeight: '700' },
                  ]}
                >
                  General
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.sheetTab, activeSheetTab === 'custom_filter' && { borderBottomColor: colors.primary, borderBottomWidth: 2 }]}
                onPress={() => setActiveSheetTab('custom_filter')}
              >
                <Text
                  style={[
                    styles.sheetTabText,
                    { color: colors.textSecondary },
                    activeSheetTab === 'custom_filter' && { color: colors.primary, fontWeight: '700' },
                  ]}
                >
                  Custom filter
                </Text>
              </TouchableOpacity>
            </View>

            {/* Sheet Tab Contents */}
            <ScrollView style={{ maxHeight: 340, paddingVertical: 8 }}>
              {activeSheetTab === 'reading_mode' && (
                <View>
                  <Text style={[styles.sheetSectionTitle, { color: colors.primary }]}>Reading mode</Text>
                  <View style={styles.pillsRow}>
                    {(['long_strip', 'single_page_h', 'single_page_v'] as ReadingMode[]).map((m) => {
                      const isActive = settings.readingMode === m;
                      const label = m === 'long_strip' ? 'Long strip' : m === 'single_page_h' ? 'Paged (LTR)' : 'Paged (Vertical)';
                      return (
                        <TouchableOpacity
                          key={m}
                          style={[
                            styles.optionPill,
                            { backgroundColor: colors.surface, borderColor: colors.border },
                            isActive && { backgroundColor: colors.primary, borderColor: colors.primary },
                          ]}
                          onPress={() => onUpdateSettings({ readingMode: m })}
                        >
                          <Text style={[styles.optionPillText, { color: isActive ? colors.onPrimary : colors.textPrimary }]}>
                            {label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* Native Side Padding Slider Section (Per Reading Mode) */}
                  <View style={styles.sidePaddingSection}>
                    <NativeSlider
                      label={
                        settings.readingMode === 'long_strip'
                          ? 'Side padding (Long Strip)'
                          : settings.readingMode === 'single_page_v'
                          ? 'Side padding (Vertical)'
                          : 'Side padding (Paged LTR)'
                      }
                      value={
                        settings.readingMode === 'long_strip'
                          ? (settings.sidePaddingLongStrip ?? settings.sidePadding ?? 0)
                          : settings.readingMode === 'single_page_v'
                          ? (settings.sidePaddingPagedVertical ?? settings.sidePadding ?? 0)
                          : (settings.sidePaddingPagedLtr ?? 0)
                      }
                      min={0}
                      max={25}
                      step={1}
                      helpText="Adjusts side margins specifically for this reading mode (0% - 25%)."
                      onChange={(val) => {
                        if (settings.readingMode === 'long_strip') {
                          onUpdateSettings({ sidePaddingLongStrip: val, sidePadding: val });
                        } else if (settings.readingMode === 'single_page_v') {
                          onUpdateSettings({ sidePaddingPagedVertical: val });
                        } else {
                          onUpdateSettings({ sidePaddingPagedLtr: val });
                        }
                      }}
                    />
                  </View>
                </View>
              )}

              {activeSheetTab === 'general' && (
                <View>
                  <Text style={[styles.sheetSectionTitle, { color: colors.primary }]}>Background color</Text>
                  <View style={styles.pillsRow}>
                    {(['oled', 'dark', 'sepia', 'light'] as ReaderTheme[]).map((thm) => {
                      const isActive = settings.readerTheme === thm;
                      return (
                        <TouchableOpacity
                          key={thm}
                          style={[
                            styles.optionPill,
                            { backgroundColor: colors.surface, borderColor: colors.border },
                            isActive && { backgroundColor: colors.primary, borderColor: colors.primary },
                          ]}
                          onPress={() => onUpdateSettings({ readerTheme: thm })}
                        >
                          <Text style={[styles.optionPillText, { color: isActive ? colors.onPrimary : colors.textPrimary }]}>
                            {thm.toUpperCase()}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {(book.format === 'epub' || book.uri?.toLowerCase().endsWith('.epub')) && (
                    <View style={{ marginTop: 8, marginBottom: 8 }}>
                      <Text style={[styles.sheetSectionTitle, { color: colors.primary }]}>EPUB Typography</Text>
                      <NativeSlider
                        label="Font Size"
                        value={settings.epubFontSize ?? 18}
                        min={14}
                        max={28}
                        step={1}
                        unit="px"
                        onChange={(epubFontSize) => onUpdateSettings({ epubFontSize })}
                      />
                      <NativeSlider
                        label="Line Height"
                        value={settings.epubLineHeight ?? 1.6}
                        min={1.2}
                        max={2.2}
                        step={0.1}
                        unit="x"
                        onChange={(epubLineHeight) => onUpdateSettings({ epubLineHeight })}
                      />
                      <Text style={[styles.sheetSectionTitle, { color: colors.textSecondary, fontSize: 12, marginTop: 4 }]}>
                        Font Family
                      </Text>
                      <View style={styles.pillsRow}>
                        {([
                          { key: 'serif', label: 'Serif' },
                          { key: 'sans-serif', label: 'Sans' },
                          { key: 'monospace', label: 'Mono' },
                        ] as { key: EpubFontFamily; label: string }[]).map((fam) => {
                          const isActive = (settings.epubFontFamily ?? 'serif') === fam.key;
                          return (
                            <TouchableOpacity
                              key={fam.key}
                              style={[
                                styles.optionPill,
                                { backgroundColor: colors.surface, borderColor: colors.border },
                                isActive && { backgroundColor: colors.primary, borderColor: colors.primary },
                              ]}
                              onPress={() => onUpdateSettings({ epubFontFamily: fam.key })}
                            >
                              <Text style={[styles.optionPillText, { color: isActive ? colors.onPrimary : colors.textPrimary }]}>
                                {fam.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  <View style={[styles.settingRowSheet, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.settingTitleSheet, { color: colors.textPrimary }]}>Keep screen awake</Text>
                    <Switch
                      value={settings.keepScreenOn}
                      onValueChange={(keepScreenOn) => onUpdateSettings({ keepScreenOn })}
                      trackColor={{ false: colors.surfaceVariant, true: colors.primary }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  <View style={[styles.settingRowSheet, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.settingTitleSheet, { color: colors.textPrimary }]}>Double tap to zoom</Text>
                    <Switch
                      value={settings.doubleTapToZoom}
                      onValueChange={(doubleTapToZoom) => onUpdateSettings({ doubleTapToZoom })}
                      trackColor={{ false: colors.surfaceVariant, true: colors.primary }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                </View>
              )}

              {activeSheetTab === 'custom_filter' && (
                <View>
                  <Text style={[styles.sheetSectionTitle, { color: colors.primary }]}>Display Filters</Text>

                  <View style={[styles.settingRowSheet, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.settingTitleSheet, { color: colors.textPrimary }]}>Grayscale (Black & White)</Text>
                    <Switch
                      value={Boolean(settings.grayscale)}
                      onValueChange={(grayscale) => onUpdateSettings({ grayscale })}
                      trackColor={{ false: colors.surfaceVariant, true: colors.primary }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  <View style={[styles.settingRowSheet, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.settingTitleSheet, { color: colors.textPrimary }]}>Inverted Colors (Night Mode)</Text>
                    <Switch
                      value={Boolean(settings.inverted)}
                      onValueChange={(inverted) => onUpdateSettings({ inverted })}
                      trackColor={{ false: colors.surfaceVariant, true: colors.primary }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  <View style={styles.sidePaddingSection}>
                    <NativeSlider
                      label="Dimming (Brightness)"
                      value={settings.brightnessDim ?? 0}
                      min={0}
                      max={70}
                      step={1}
                      unit="%"
                      helpText="Reduces screen glare in dark environments (0% - 70%)."
                      onChange={(brightnessDim) => onUpdateSettings({ brightnessDim })}
                    />

                    <NativeSlider
                      label="Warmth (Blue-Light Filter)"
                      value={settings.warmthFilter ?? 0}
                      min={0}
                      max={60}
                      step={1}
                      unit="%"
                      helpText="Applies an amber night-reading tint without reloading (0% - 60%)."
                      onChange={(warmthFilter) => onUpdateSettings({ warmthFilter })}
                    />
                  </View>
                </View>
              )}
            </ScrollView>

            <TouchableOpacity
              style={[styles.closeSheetBtn, { backgroundColor: colors.primary }]}
              onPress={() => setShowReaderSettingsSheet(false)}
            >
              <Text style={{ color: colors.onPrimary, fontWeight: '700', fontSize: 14 }}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* New Highlight + Note Modal */}
      <Modal
        visible={newHighlightNoteModal}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setNewHighlightNoteModal(false)}
      >
        <View style={styles.modalOverlay}>
          <BlurView intensity={45} tint="dark" style={StyleSheet.absoluteFill} />
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setNewHighlightNoteModal(false)} />
          <View style={[styles.commentModalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.commentModalHeader}>
              <View style={styles.commentModalHeaderTitle}>
                <Highlighter size={18} color={colors.primary} />
                <Text style={[styles.modalTitle, { color: colors.textPrimary, marginLeft: 8 }]}>
                  Add Highlight Note
                </Text>
              </View>
              <TouchableOpacity onPress={() => setNewHighlightNoteModal(false)}>
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={[styles.swatchesRow, { marginBottom: 12, marginTop: 4 }]}>
              {HIGHLIGHT_SWATCHES.map((sw) => (
                <TouchableOpacity
                  key={sw.color}
                  style={[
                    styles.colorSwatchLarge,
                    { backgroundColor: sw.hex },
                    newHighlightColor === sw.color && { borderWidth: 2.5, borderColor: colors.textPrimary },
                  ]}
                  onPress={() => setNewHighlightColor(sw.color)}
                />
              ))}
            </View>

            <TextInput
              style={[
                styles.commentInput,
                { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.surface },
              ]}
              multiline
              numberOfLines={4}
              value={newHighlightNoteInput}
              onChangeText={setNewHighlightNoteInput}
              placeholder="Write a note for this highlight..."
              placeholderTextColor={colors.textSecondary}
              autoFocus
              textAlignVertical="top"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.surfaceVariant }]}
                onPress={() => setNewHighlightNoteModal(false)}
              >
                <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                onPress={handleSaveNewHighlightWithNote}
              >
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>Save Highlight</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Existing Highlight Note Modal */}
      <Modal
        visible={Boolean(editingHighlight)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setEditingHighlight(null)}
      >
        <View style={styles.modalOverlay}>
          <BlurView intensity={45} tint="dark" style={StyleSheet.absoluteFill} />
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setEditingHighlight(null)} />
          <View style={[styles.commentModalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.commentModalHeader}>
              <View style={styles.commentModalHeaderTitle}>
                <Highlighter size={18} color={colors.primary} />
                <Text style={[styles.modalTitle, { color: colors.textPrimary, marginLeft: 8 }]}>
                  Highlight Note (Page {editingHighlight?.page})
                </Text>
              </View>
              <TouchableOpacity onPress={() => setEditingHighlight(null)}>
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {Boolean(editingHighlight?.text) && (
              <View style={[styles.bmNoteBox, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, marginBottom: 12 }]}>
                <Text style={[styles.hlQuoteText, { color: colors.textPrimary }]} numberOfLines={3}>
                  “{editingHighlight?.text}”
                </Text>
              </View>
            )}

            <View style={[styles.swatchesRow, { marginBottom: 12, marginTop: 4 }]}>
              {HIGHLIGHT_SWATCHES.map((sw) => (
                <TouchableOpacity
                  key={sw.color}
                  style={[
                    styles.colorSwatchLarge,
                    { backgroundColor: sw.hex },
                    editHighlightColor === sw.color && { borderWidth: 2.5, borderColor: colors.textPrimary },
                  ]}
                  onPress={() => setEditHighlightColor(sw.color)}
                />
              ))}
            </View>

            <TextInput
              style={[
                styles.commentInput,
                { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.surface },
              ]}
              multiline
              numberOfLines={4}
              value={editHighlightNoteInput}
              onChangeText={setEditHighlightNoteInput}
              placeholder="Write a note or comment..."
              placeholderTextColor={colors.textSecondary}
              autoFocus
              textAlignVertical="top"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.surfaceVariant }]}
                onPress={async () => {
                  if (editingHighlight) {
                    await deleteHighlight(book.id, editingHighlight.id);
                    setEditingHighlight(null);
                  }
                }}
              >
                <Text style={{ color: colors.danger, fontWeight: '600' }}>Delete</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.surfaceVariant }]}
                onPress={() => setEditingHighlight(null)}
              >
                <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                onPress={handleSaveEditedHighlight}
              >
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  overlayContainer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'space-between',
    zIndex: 1000,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  iconBtn: {
    padding: 10,
  },
  headerTitleContainer: {
    flex: 1,
    marginLeft: 8,
  },
  bookTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  bookAuthor: {
    fontSize: 12,
    marginTop: 2,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingTop: 8,
    paddingHorizontal: 16,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  scrubContainer: {
    paddingHorizontal: 10,
    marginBottom: 2,
  },
  scrubTouchArea: {
    height: 30,
    justifyContent: 'center',
    position: 'relative',
  },
  scrubTrack: {
    height: 5,
    borderRadius: 3,
    width: '100%',
    position: 'relative',
    justifyContent: 'center',
  },
  scrubFill: {
    height: '100%',
    borderRadius: 3,
  },
  bookmarkTick: {
    position: 'absolute',
    top: -2,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
    transform: [{ translateX: -4 }],
  },
  scrubThumb: {
    position: 'absolute',
    top: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
  },
  scrubTooltip: {
    position: 'absolute',
    top: -34,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  scrubTooltipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  pageStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pageNavBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 22,
  },
  pageIndicatorPill: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    minHeight: 38,
    flexShrink: 1,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pageIndicatorText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  jumpModalCard: {
    width: '90%',
    maxWidth: 360,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 13,
    marginBottom: 16,
  },
  jumpInput: {
    height: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 16,
    marginBottom: 20,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  modalBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  // Bookmarks Drawer
  drawerOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'flex-end',
  },
  bookmarksDrawer: {
    width: '100%',
    height: '70%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 20,
  },
  drawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    paddingBottom: 14,
    marginBottom: 14,
  },
  bookmarksListContent: {
    paddingBottom: 20,
  },
  emptyBmBox: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 40,
    paddingHorizontal: 20,
  },
  emptyBmText: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 18,
  },
  bookmarkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 10,
  },
  bmMainTouchable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  bmBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  bmBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  bmInfo: {
    marginLeft: 12,
    flex: 1,
  },
  bmTitleText: {
    fontSize: 14,
    fontWeight: '600',
  },
  bmDateText: {
    fontSize: 11,
    marginTop: 2,
  },
  bmNoteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  bmNoteText: {
    fontSize: 12,
    lineHeight: 16,
    flex: 1,
    fontStyle: 'italic',
  },
  bmActionCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 8,
  },
  bmActionBtn: {
    padding: 7,
    borderRadius: 8,
  },
  // Comment Modal
  commentModalCard: {
    width: '90%',
    maxWidth: 380,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
  },
  commentModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  commentModalHeaderTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  commentInput: {
    minHeight: 90,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    marginBottom: 18,
    textAlignVertical: 'top',
  },
  // Settings Sheet
  sheetBackdropOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  readerSettingsSheet: {
    width: '100%',
    maxWidth: 460,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
  },
  sheetHeaderTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sheetHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  sheetTabsHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    marginBottom: 12,
  },
  sheetTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  sheetTabText: {
    fontSize: 13,
    fontWeight: '500',
  },
  sheetSectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  optionPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  optionPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  // Native Side Padding Slider
  sidePaddingSection: {
    marginTop: 12,
    marginBottom: 8,
  },
  sliderHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  settingRowSheet: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 0.5,
  },
  settingTitleSheet: {
    fontSize: 14,
    fontWeight: '500',
  },
  closeSheetBtn: {
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 14,
  },
  // Inline Search Bar
  searchBarRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  searchInput: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 14,
  },
  searchCounter: {
    fontSize: 12,
    fontWeight: '600',
    minWidth: 36,
    textAlign: 'center',
  },
  // 3-Tab Drawer
  drawerTabsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  drawerTabBtn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
    flexShrink: 1,
  },
  drawerTabText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingRight: 8,
    borderBottomWidth: 0.5,
    gap: 10,
  },
  tocTitle: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
  },
  hlColorBar: {
    width: 4,
    alignSelf: 'stretch',
    borderRadius: 2,
    marginRight: 10,
  },
  hlQuoteText: {
    fontSize: 13,
    lineHeight: 18,
    fontStyle: 'italic',
  },
  // Floating Selection Bar
  selectionBar: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 24,
    borderWidth: 1,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    gap: 10,
  },
  selectionActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  selectionActionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  selectionDivider: {
    width: 1,
    height: 20,
  },
  swatchesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  colorSwatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  colorSwatchLarge: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  selectionCloseBtn: {
    padding: 4,
  },
});
