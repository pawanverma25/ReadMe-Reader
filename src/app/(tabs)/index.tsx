import React, { useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  PanResponder,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../../contexts/ThemeContext';
import { SortOption, useLibrary } from '../../contexts/LibraryContext';
import { CategoryTabs } from '../../components/library/CategoryTabs';
import { BookCard } from '../../components/library/BookCard';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import {
  ArrowUpDown,
  BookOpen,
  Check,
  FileText,
  Grid,
  LayoutGrid,
  List,
  Play,
  Plus,
  Search,
  X,
  BookPlus,
} from 'lucide-react-native';

export default function LibraryScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const {
    books,
    categories,
    activeCategoryId,
    setActiveCategoryId,
    searchQuery,
    setSearchQuery,
    sortOption,
    setSortOption,
    viewMode,
    setViewMode,
  } = useLibrary();

  const { width: windowWidth } = useWindowDimensions();
  const horizontalPadding = 14;
  const availableWidth = windowWidth - horizontalPadding * 2;

  const compactGap = 10;
  const compactCardWidth = Math.floor((availableWidth - 2 * compactGap) / 3);

  const gridGap = 12;
  const gridCardWidth = Math.floor((availableWidth - gridGap) / 2);

  const currentCardWidth =
    viewMode === 'compact'
      ? compactCardWidth
      : viewMode === 'grid'
      ? gridCardWidth
      : undefined;

  const [isSearching, setIsSearching] = useState(false);
  const [showSortModal, setShowSortModal] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);

  // Auto-hide header animation (0 = visible, 1 = collapsed)
  const HEADER_HEIGHT = 60;
  const headerCollapseAnim = useRef(new Animated.Value(0)).current;
  const isHeaderHiddenRef = useRef(false);
  const lastScrollYRef = useRef(0);

  const animateHeader = (hidden: boolean) => {
    if (isHeaderHiddenRef.current === hidden) return;
    isHeaderHiddenRef.current = hidden;
    Animated.timing(headerCollapseAnim, {
      toValue: hidden ? 1 : 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
  };

  React.useEffect(() => {
    if (isSearching) {
      animateHeader(false);
    }
  }, [isSearching]);

  React.useEffect(() => {
    lastScrollYRef.current = 0;
    animateHeader(false);
  }, [activeCategoryId]);

  const handleListScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (isSearching) return;
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const y = Math.max(0, contentOffset.y);
    const dy = y - lastScrollYRef.current;
    lastScrollYRef.current = y;
    const canCollapse = contentSize.height - layoutMeasurement.height > HEADER_HEIGHT + 24;

    if (y <= 12) {
      animateHeader(false);
    } else if (dy > 8 && y > 40 && canCollapse) {
      animateHeader(true);
    } else if (dy < -6) {
      animateHeader(false);
    }
  };

  const animatedHeaderHeight = headerCollapseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [HEADER_HEIGHT, 0],
  });
  const animatedHeaderOpacity = headerCollapseAnim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [1, 0.2, 0],
  });
  const animatedHeaderTranslateY = headerCollapseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -18],
  });

  // Swipeable categories via horizontal PanResponder
  const categoriesRef = useRef(categories);
  const activeCategoryIdRef = useRef(activeCategoryId);
  const setActiveCategoryIdRef = useRef(setActiveCategoryId);
  categoriesRef.current = categories;
  activeCategoryIdRef.current = activeCategoryId;
  setActiveCategoryIdRef.current = setActiveCategoryId;

  const categoryPanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, gestureState) => {
        const absDx = Math.abs(gestureState.dx);
        const absDy = Math.abs(gestureState.dy);
        return absDx > 20 && absDx > absDy * 1.6;
      },
      onPanResponderRelease: (_evt, gestureState) => {
        const cats = categoriesRef.current;
        if (cats.length <= 1) return;
        const { dx, vx } = gestureState;
        const passedThreshold = Math.abs(dx) > 55 || (Math.abs(vx) > 0.5 && Math.abs(dx) > 30);
        if (!passedThreshold) return;

        const currentIdx = cats.findIndex((c) => c.id === activeCategoryIdRef.current);
        if (currentIdx === -1) return;

        if (dx < 0 && currentIdx < cats.length - 1) {
          setActiveCategoryIdRef.current(cats[currentIdx + 1].id);
        } else if (dx > 0 && currentIdx > 0) {
          setActiveCategoryIdRef.current(cats[currentIdx - 1].id);
        }
      },
    })
  ).current;

  // Most recently read active/started book for the Continue Reading hero card
  const continueBook = React.useMemo(() => {
    if (activeCategoryId !== 'cat-all' || searchQuery.trim().length > 0) return null;
    const active = books.filter(
      (b) => b.status === 'reading' || (b.currentPage > 1 && b.status !== 'completed')
    );
    if (active.length === 0) return null;
    return [...active].sort(
      (a, b) => (new Date(b.lastReadAt).getTime() || 0) - (new Date(a.lastReadAt).getTime() || 0)
    )[0];
  }, [books, activeCategoryId, searchQuery]);

  React.useEffect(() => {
    setHeroImgError(false);
  }, [continueBook?.coverUrl]);

  // Filter books by active category and search query
  const filteredBooks = books.filter((b) => {
    let matchesCategory = true;
    if (activeCategoryId === 'cat-reading') {
      matchesCategory = b.status === 'reading';
    } else if (activeCategoryId === 'cat-favorites') {
      matchesCategory = b.categoryIds.includes('cat-favorites') || b.rating === 5;
    } else if (activeCategoryId === 'cat-completed') {
      matchesCategory = b.status === 'completed';
    } else if (activeCategoryId !== 'cat-all') {
      matchesCategory = b.categoryIds.includes(activeCategoryId);
    }

    let matchesSearch = true;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      matchesSearch =
        b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q);
    }

    return matchesCategory && matchesSearch;
  });

  // Sort books
  const sortedBooks = [...filteredBooks].sort((a, b) => {
    if (sortOption === 'title') return a.title.localeCompare(b.title);
    if (sortOption === 'lastRead')
      return new Date(b.lastReadAt).getTime() - new Date(a.lastReadAt).getTime();
    if (sortOption === 'progress') {
      const progA = a.currentPage / (a.totalPages || 1);
      const progB = b.currentPage / (b.totalPages || 1);
      return progB - progA;
    }
    if (sortOption === 'dateAdded')
      return new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();
    return 0;
  });

  const getCategoryCount = (catId: string) => {
    if (catId === 'cat-all') return books.length;
    if (catId === 'cat-reading') return books.filter((b) => b.status === 'reading').length;
    if (catId === 'cat-favorites')
      return books.filter((b) => b.categoryIds.includes('cat-favorites') || b.rating === 5).length;
    if (catId === 'cat-completed') return books.filter((b) => b.status === 'completed').length;
    return books.filter((b) => b.categoryIds.includes(catId)).length;
  };

  const toggleViewMode = () => {
    if (viewMode === 'grid') setViewMode('compact');
    else if (viewMode === 'compact') setViewMode('list');
    else setViewMode('grid');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      {/* Top Header (Auto-hides on scroll down, reveals on scroll up) */}
      <Animated.View
        style={{
          height: animatedHeaderHeight,
          opacity: animatedHeaderOpacity,
          overflow: 'hidden',
          transform: [{ translateY: animatedHeaderTranslateY }],
        }}
      >
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
        {isSearching ? (
          <View style={[styles.searchBar, { backgroundColor: colors.surface }]}>
            <Search size={18} color={colors.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: colors.textPrimary }]}
              placeholder="Search library books & authors..."
              placeholderTextColor={colors.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus
            />
            <TouchableOpacity
              onPress={() => {
                setSearchQuery('');
                setIsSearching(false);
              }}
            >
              <X size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={styles.titleRow}>
              <Text style={[styles.appTitle, { color: colors.textPrimary }]}>ReadMe</Text>
              <Text style={[styles.subTitle, { color: colors.primary }]}>Library</Text>
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.actionIcon}
                onPress={() => setIsSearching(true)}
              >
                <Search size={22} color={colors.textPrimary} />
              </TouchableOpacity>

              <TouchableOpacity style={styles.actionIcon} onPress={toggleViewMode}>
                {viewMode === 'grid' ? (
                  <LayoutGrid size={22} color={colors.textPrimary} />
                ) : viewMode === 'compact' ? (
                  <Grid size={22} color={colors.textPrimary} />
                ) : (
                  <List size={22} color={colors.textPrimary} />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionIcon}
                onPress={() => setShowSortModal(true)}
              >
                <ArrowUpDown size={22} color={colors.textPrimary} />
                {sortOption !== 'lastRead' && (
                  <View style={[styles.sortActiveDot, { backgroundColor: colors.primary }]} />
                )}
              </TouchableOpacity>
            </View>
          </>
        )}
        </View>
      </Animated.View>

      {/* Category Tabs */}
      <CategoryTabs
        categories={categories}
        activeCategoryId={activeCategoryId}
        onSelectCategory={setActiveCategoryId}
        onManageCategories={() => router.push('/category-manager')}
        getCategoryCount={getCategoryCount}
      />

      {/* Book Grid / List (Swipe left/right to switch categories) */}
      <View style={styles.swipeArea} {...categoryPanResponder.panHandlers}>
      {sortedBooks.length === 0 ? (
        <View style={styles.emptyContainer}>
          <BookPlus size={54} color={colors.textSecondary} style={{ opacity: 0.5 }} />
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No Books Found</Text>
          <Text style={[styles.emptyDesc, { color: colors.textSecondary }]}>
            {searchQuery
              ? `No books match "${searchQuery}"`
              : 'This library category is empty. Import a PDF book or select another category.'}
          </Text>
          <TouchableOpacity
            style={[styles.importBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push('/explore')}
          >
            <Text style={[styles.importBtnText, { color: colors.onPrimary }]}>
              + Import PDF Book
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={sortedBooks}
          keyExtractor={(item) => item.id}
          numColumns={viewMode === 'list' ? 1 : viewMode === 'compact' ? 3 : 2}
          key={viewMode} // Force re-render when switching grid columns
          contentContainerStyle={styles.listPadding}
          onScroll={handleListScroll}
          scrollEventThrottle={16}
          ListHeaderComponent={
            continueBook ? (() => {
              const hasTotalPages = Boolean(continueBook.totalPages && continueBook.totalPages > 0);
              const total = continueBook.totalPages || 0;
              const page = continueBook.currentPage || 1;
              const pct = hasTotalPages ? Math.min(100, Math.round((page / total) * 100)) : 0;
              const hasHeroCover = Boolean(
                continueBook.coverUrl && continueBook.coverUrl.length > 20 && !heroImgError
              );
              return (
                <TouchableOpacity
                  style={[
                    styles.heroCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                  onPress={() => router.push(`/reader/${continueBook.id}`)}
                  onLongPress={() => router.push(`/book/${continueBook.id}`)}
                  activeOpacity={0.85}
                >
                  <View
                    style={[
                      styles.heroCover,
                      { backgroundColor: continueBook.coverColor || colors.primary },
                    ]}
                  >
                    {hasHeroCover ? (
                      <Image
                        source={{ uri: continueBook.coverUrl }}
                        style={styles.heroCoverImage}
                        contentFit="cover"
                        transition={200}
                        onError={() => setHeroImgError(true)}
                      />
                    ) : continueBook.format === 'epub' ? (
                      <BookOpen size={22} color="#FFFFFF" />
                    ) : (
                      <FileText size={22} color="#FFFFFF" />
                    )}
                  </View>

                  <View style={styles.heroInfo}>
                    <Text style={[styles.heroEyebrow, { color: colors.primary }]}>
                      CONTINUE READING
                    </Text>
                    <Text
                      style={[styles.heroTitle, { color: colors.textPrimary }]}
                      numberOfLines={1}
                    >
                      {continueBook.title}
                    </Text>
                    <View style={[styles.heroTrack, { backgroundColor: colors.surfaceVariant }]}>
                      <View
                        style={[
                          styles.heroFill,
                          { width: `${pct}%`, backgroundColor: colors.primary },
                        ]}
                      />
                    </View>
                    <Text style={[styles.heroMeta, { color: colors.textSecondary }]}>
                      {hasTotalPages ? `Page ${page} of ${total} (${pct}%)` : `Page ${page}`}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={[styles.heroResumeBtn, { backgroundColor: colors.primary }]}
                    onPress={() => router.push(`/reader/${continueBook.id}`)}
                    activeOpacity={0.8}
                  >
                    <Play size={13} color={colors.onPrimary} fill={colors.onPrimary} />
                    <Text style={[styles.heroResumeText, { color: colors.onPrimary }]}>
                      Resume
                    </Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            })() : null
          }
          columnWrapperStyle={
            viewMode === 'compact'
              ? [styles.columnWrapperLeft, { gap: compactGap }]
              : viewMode === 'grid'
              ? [styles.columnWrapperLeft, { gap: gridGap }]
              : undefined
          }
          renderItem={({ item }) => (
            <BookCard
              book={item}
              viewMode={viewMode}
              cardWidth={currentCardWidth}
              onPress={() => router.push(`/reader/${item.id}`)}
              onLongPress={() => router.push(`/book/${item.id}`)}
            />
          )}
        />
      )}
      </View>

      {/* Floating Add Book FAB */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.primary }]}
        onPress={() => router.push('/explore')}
        activeOpacity={0.85}
        accessibilityLabel="Import Book"
      >
        <Plus size={26} color={colors.onPrimary} />
      </TouchableOpacity>

      {/* Sort & View Filter Modal */}
      <Modal
        visible={showSortModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowSortModal(false)}
      >
        <View style={styles.modalOverlay}>
          <BlurView intensity={35} tint="dark" style={StyleSheet.absoluteFill} />
          <View
            style={[
              styles.sortModalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} />
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                Filter &amp; Sort Library
              </Text>
              <TouchableOpacity onPress={() => setShowSortModal(false)}>
                <X size={22} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.sectionLabel, { color: colors.primary }]}>SORT BY</Text>
            {(
              [
                { id: 'lastRead', label: 'Last Read Timestamp' },
                { id: 'title', label: 'Book Title (A-Z)' },
                { id: 'progress', label: 'Reading Completion %' },
                { id: 'dateAdded', label: 'Date Added' },
              ] as { id: SortOption; label: string }[]
            ).map((opt) => {
              const isSelected = sortOption === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[
                    styles.sortItem,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                    isSelected && { borderColor: colors.primary, backgroundColor: colors.primaryContainer },
                  ]}
                  onPress={() => {
                    setSortOption(opt.id);
                    setShowSortModal(false);
                  }}
                >
                  <Text
                    style={[
                      styles.sortItemText,
                      { color: colors.textPrimary },
                      isSelected && { color: colors.primary, fontWeight: '700' },
                    ]}
                  >
                    {opt.label}
                  </Text>
                  {isSelected && <Check size={18} color={colors.primary} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  appTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 6,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionIcon: {
    padding: 8,
    marginLeft: 4,
    position: 'relative',
  },
  sortActiveDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 20,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
  },
  swipeArea: {
    flex: 1,
  },
  listPadding: {
    padding: 14,
    paddingBottom: 92,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 5,
  },
  heroCover: {
    width: 48,
    height: 72,
    borderRadius: 8,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroCoverImage: {
    width: '100%',
    height: '100%',
  },
  heroInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 10,
  },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  heroTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  heroTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: 8,
  },
  heroFill: {
    height: '100%',
  },
  heroMeta: {
    fontSize: 11,
    marginTop: 4,
    fontWeight: '500',
  },
  heroResumeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  heroResumeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  columnWrapperLeft: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 16,
  },
  emptyDesc: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  importBtn: {
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 20,
  },
  importBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  fab: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sortModalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 10,
    letterSpacing: 1,
  },
  sortItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  sortItemText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
