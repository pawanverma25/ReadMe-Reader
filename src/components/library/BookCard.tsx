import { Bookmark, BookOpen, CheckCircle2, FileText, Heart } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { useTheme } from '../../contexts/ThemeContext';
import { Book } from '../../types';

interface BookCardProps {
    book: Book;
    onPress: () => void;
    onLongPress?: () => void;
    viewMode: 'grid' | 'compact' | 'list';
    cardWidth?: number;
}

export const BookCard: React.FC<BookCardProps> = ({
    book,
    onPress,
    onLongPress,
    viewMode,
    cardWidth,
}) => {
    const { colors } = useTheme();
    const [imgError, setImgError] = React.useState(false);

    React.useEffect(() => {
        setImgError(false);
    }, [book.coverUrl]);

    const progressPercent = Math.min(
        100,
        Math.round(((book.currentPage || 1) / (book.totalPages || 1)) * 100)
    );

    const coverBg = book.coverColor || colors.primary;
    const hasCoverImage = Boolean(book.coverUrl && book.coverUrl.length > 20 && !imgError);

    if (viewMode === 'list') {
        return (
            <TouchableOpacity
                style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={onPress}
                onLongPress={onLongPress}
                activeOpacity={0.7}
            >
                <View style={[styles.listCover, { backgroundColor: coverBg }]}>
                    {hasCoverImage ? (
                        <Image
                            source={{ uri: book.coverUrl }}
                            style={styles.coverImage}
                            contentFit="cover"
                            transition={200}
                            onError={() => setImgError(true)}
                        />
                    ) : (
                        <View style={styles.fallbackCoverBox}>
                            {book.format === 'epub' ? (
                                <BookOpen size={20} color="#FFFFFF" />
                            ) : (
                                <FileText size={20} color="#FFFFFF" />
                            )}
                        </View>
                    )}

                    {book.status === 'completed' && (
                        <View style={styles.badgeTopRight}>
                            <CheckCircle2 size={14} color="#FFFFFF" />
                        </View>
                    )}
                </View>

                <View style={styles.listDetails}>
                    <View style={styles.titleRow}>
                        <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
                            {book.title}
                        </Text>
                        {book.isFavorite && <Heart size={14} color={colors.primary} fill={colors.primary} style={{ marginLeft: 4 }} />}
                    </View>

                    <Text style={[styles.author, { color: colors.textSecondary }]} numberOfLines={1}>
                        {book.author}
                    </Text>

                    <View style={styles.progressRow}>
                        <View style={[styles.progressBarTrack, { backgroundColor: colors.surfaceVariant }]}>
                            <View
                                style={[
                                    styles.progressBarFill,
                                    { width: `${progressPercent}%`, backgroundColor: colors.primary },
                                ]}
                            />
                        </View>
                        <View style={styles.listProgressFooter}>
                            <Text style={[styles.progressText, { color: colors.textSecondary }]}>
                                Page {book.currentPage} of {book.totalPages || 1} ({progressPercent}%)
                            </Text>
                            <View style={[styles.formatPill, { backgroundColor: colors.surfaceVariant }]}>
                                <Text style={[styles.formatPillText, { color: colors.textSecondary }]}>
                                    {book.format === 'epub' ? 'EPUB' : 'PDF'}
                                </Text>
                            </View>
                        </View>
                    </View>
                </View>

                {book.bookmarks.length > 0 && (
                    <View style={styles.bookmarkBadge}>
                        <Bookmark size={14} color={colors.primary} />
                    </View>
                )}
            </TouchableOpacity>
        );
    }

    // Grid / Compact Grid View
    const isCompact = viewMode === 'compact';

    return (
        <TouchableOpacity
            style={[
                styles.gridCard,
                isCompact && styles.gridCardCompact,
                cardWidth ? { width: cardWidth } : undefined,
                { backgroundColor: colors.card, borderColor: colors.border },
            ]}
            onPress={onPress}
            onLongPress={onLongPress}
            activeOpacity={0.8}
        >
            <View style={[styles.gridCover, { backgroundColor: coverBg }]}>
                {hasCoverImage ? (
                    <Image
                        source={{ uri: book.coverUrl }}
                        style={styles.coverImage}
                        contentFit="cover"
                        transition={200}
                        onError={() => setImgError(true)}
                    />
                ) : (
                    <View style={styles.bookCoverFallbackContainer}>
                        <View style={styles.bookCoverBadgeHeader}>
                            {book.format === 'epub' ? (
                                <BookOpen size={isCompact ? 20 : 28} color="#FFFFFF" />
                            ) : (
                                <FileText size={isCompact ? 20 : 28} color="#FFFFFF" />
                            )}
                            <Text style={styles.pdfPillBadge}>{book.format === 'epub' ? 'EPUB' : 'PDF'}</Text>
                        </View>
                        <Text style={[styles.gridCoverTitleText, isCompact && { fontSize: 12 }]} numberOfLines={2}>
                            {book.title}
                        </Text>
                    </View>
                )}

                {/* Top Badges */}
                <View style={styles.badgeOverlay}>
                    {book.status === 'completed' ? (
                        <View style={[styles.statusTag, { backgroundColor: '#4CAF50' }]}>
                            <Text style={styles.statusTagText}>DONE</Text>
                        </View>
                    ) : book.currentPage > 1 ? (
                        <View style={[styles.statusTag, { backgroundColor: colors.primary }]}>
                            <Text style={styles.statusTagText}>{book.currentPage}/{book.totalPages}</Text>
                        </View>
                    ) : (
                        <View style={[styles.statusTag, { backgroundColor: 'rgba(0,0,0,0.6)' }]}>
                            <Text style={styles.statusTagText}>NEW</Text>
                        </View>
                    )}

                    <View style={styles.topRightIcons}>
                        {book.isFavorite && (
                            <View style={[styles.iconTag, { backgroundColor: 'rgba(0,0,0,0.6)', marginRight: 3 }]}>
                                <Heart size={11} color="#FFC107" fill="#FFC107" />
                            </View>
                        )}

                        {book.bookmarks.length > 0 && (
                            <View style={[styles.iconTag, { backgroundColor: 'rgba(0,0,0,0.6)' }]}>
                                <Bookmark size={11} color="#FFFFFF" />
                            </View>
                        )}
                    </View>
                </View>

                {/* Bottom Progress Bar with subtle dark scrim */}
                <View style={styles.coverBottomScrim}>
                    <View style={styles.coverProgressTrack}>
                        <View
                            style={[
                                styles.coverProgressFill,
                                { width: `${progressPercent}%`, backgroundColor: colors.primary },
                            ]}
                        />
                    </View>
                </View>
            </View>

            <View style={styles.gridInfo}>
                <Text style={[styles.gridTitle, { color: colors.textPrimary }]} numberOfLines={2}>
                    {book.title}
                </Text>
                <View style={styles.gridMetaRow}>
                    {!isCompact ? (
                        <Text style={[styles.gridAuthor, { color: colors.textSecondary }]} numberOfLines={1}>
                            {book.author}
                        </Text>
                    ) : (
                        <View style={{ flex: 1 }} />
                    )}
                    <View style={[styles.formatPill, { backgroundColor: colors.surfaceVariant }]}>
                        <Text style={[styles.formatPillText, { color: colors.textSecondary }]}>
                            {book.format === 'epub' ? 'EPUB' : 'PDF'}
                        </Text>
                    </View>
                </View>
            </View>
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    gridCard: {
        borderRadius: 14,
        overflow: 'hidden',
        borderWidth: 1,
        marginBottom: 14,
        width: '48%',
        elevation: 2,
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 4,
    },
    gridCardCompact: {
        width: '31%',
        marginBottom: 10,
    },
    gridCover: {
        width: '100%',
        aspectRatio: 2 / 3,
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
        overflow: 'hidden',
    },
    coverImage: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        height: '100%',
    },
    bookCoverFallbackContainer: {
        padding: 12,
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        backgroundColor: 'rgba(0,0,0,0.15)',
    },
    bookCoverBadgeHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 8,
    },
    pdfPillBadge: {
        backgroundColor: 'rgba(255,255,255,0.25)',
        color: '#FFFFFF',
        fontSize: 9,
        fontWeight: '800',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    gridCoverTitleText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '700',
        textAlign: 'center',
        lineHeight: 17,
    },
    fallbackCoverBox: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    badgeOverlay: {
        position: 'absolute',
        top: 6,
        left: 6,
        right: 6,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    topRightIcons: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    statusTag: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    statusTagText: {
        color: '#FFFFFF',
        fontSize: 10,
        fontWeight: '700',
    },
    iconTag: {
        padding: 3,
        borderRadius: 6,
    },
    coverBottomScrim: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: 20,
        backgroundColor: 'rgba(0,0,0,0.42)',
        justifyContent: 'flex-end',
    },
    coverProgressTrack: {
        width: '100%',
        height: 4,
        backgroundColor: 'rgba(255,255,255,0.22)',
    },
    coverProgressFill: {
        height: '100%',
    },
    gridInfo: {
        paddingHorizontal: 10,
        paddingVertical: 9,
    },
    gridTitle: {
        fontSize: 13,
        fontWeight: '600',
        lineHeight: 18,
        letterSpacing: -0.1,
    },
    gridMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 4,
        gap: 6,
    },
    gridAuthor: {
        fontSize: 11,
        lineHeight: 15,
        flex: 1,
    },
    formatPill: {
        paddingHorizontal: 5,
        paddingVertical: 1.5,
        borderRadius: 4,
    },
    formatPillText: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.4,
    },
    listProgressFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 4,
    },
    // List View Styles
    listCard: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 10,
        borderRadius: 12,
        borderWidth: 1,
        marginBottom: 10,
    },
    listCover: {
        width: 48,
        height: 64,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
        overflow: 'hidden',
    },
    badgeTopRight: {
        position: 'absolute',
        top: 2,
        right: 2,
        backgroundColor: '#4CAF50',
        borderRadius: 8,
        padding: 1,
    },
    listDetails: {
        flex: 1,
        marginLeft: 12,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    title: {
        fontSize: 15,
        fontWeight: '600',
        flexShrink: 1,
    },
    author: {
        fontSize: 12,
        marginTop: 2,
    },
    progressRow: {
        marginTop: 6,
    },
    progressBarTrack: {
        height: 4,
        borderRadius: 2,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
    },
    progressText: {
        fontSize: 10,
    },
    bookmarkBadge: {
        padding: 6,
    },
});
