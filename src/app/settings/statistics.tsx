import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../../contexts/ThemeContext';
import { useLibrary } from '../../contexts/LibraryContext';
import { ArrowLeft, Bookmark, BookOpen, CheckCircle, Clock, FileText, Highlighter } from 'lucide-react-native';

export default function StatisticsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { books } = useLibrary();

  const totalReadSecs = books.reduce(
    (acc, b) => acc + (b.readingTimeSeconds ?? ((b.readingTimeMinutes || 0) * 60)),
    0
  );
  const totalReadMins = Math.floor(totalReadSecs / 60);
  const hours = Math.floor(totalReadMins / 60);
  const mins = totalReadMins % 60;
  const secs = totalReadSecs % 60;

  const readDurationText =
    hours > 0
      ? `${hours}h ${mins}m`
      : mins > 0
      ? `${mins}m ${secs}s`
      : `${secs}s`;

  const completedCount = books.filter((b) => b.status === 'completed').length;
  const startedCount = books.filter((b) => b.currentPage > 1).length;
  const epubCount = books.filter((b) => b.format === 'epub' || b.uri?.toLowerCase().endsWith('.epub')).length;
  const pdfCount = Math.max(0, books.length - epubCount);
  const totalBookmarks = books.reduce((acc, b) => acc + (b.bookmarks?.length || 0), 0);
  const totalHighlights = books.reduce((acc, b) => acc + (b.highlights?.length || 0), 0);
  const overallCompletionPct =
    books.length > 0 ? Math.round((completedCount / books.length) * 100) : 0;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>Statistics</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Section: Overview */}
        <Text style={[styles.sectionLabel, { color: colors.primary }]}>Overview</Text>

        <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.statGridRow}>
            <View style={styles.statBox}>
              <Text style={[styles.statNum, { color: colors.textPrimary }]}>{books.length}</Text>
              <Text style={[styles.statSub, { color: colors.textSecondary }]}>In library</Text>
              <BookOpen size={18} color={colors.primary} style={{ marginTop: 6 }} />
            </View>

            <View style={styles.statBox}>
              <Text style={[styles.statNum, { color: colors.textPrimary }]}>{readDurationText}</Text>
              <Text style={[styles.statSub, { color: colors.textSecondary }]}>Read duration</Text>
              <Clock size={18} color={colors.primary} style={{ marginTop: 6 }} />
            </View>

            <View style={styles.statBox}>
              <Text style={[styles.statNum, { color: colors.textPrimary }]}>{completedCount}</Text>
              <Text style={[styles.statSub, { color: colors.textSecondary }]}>Completed entries</Text>
              <CheckCircle size={18} color={colors.primary} style={{ marginTop: 6 }} />
            </View>
          </View>
        </View>

        {/* Section: Entries */}
        <Text style={[styles.sectionLabel, { color: colors.primary, marginTop: 24 }]}>Entries</Text>

        <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.statGridRow}>
            <View style={styles.statBox}>
              <Text style={[styles.statNum, { color: colors.textPrimary }]}>{startedCount}</Text>
              <Text style={[styles.statSub, { color: colors.textSecondary }]}>Started</Text>
            </View>

            <View style={styles.statBox}>
              <Text style={[styles.statNum, { color: colors.textPrimary }]}>{pdfCount}</Text>
              <Text style={[styles.statSub, { color: colors.textSecondary }]}>PDFs</Text>
              <FileText size={16} color={colors.primary} style={{ marginTop: 6 }} />
            </View>

            <View style={styles.statBox}>
              <Text style={[styles.statNum, { color: colors.textPrimary }]}>{epubCount}</Text>
              <Text style={[styles.statSub, { color: colors.textSecondary }]}>EPUBs</Text>
              <BookOpen size={16} color={colors.primary} style={{ marginTop: 6 }} />
            </View>
          </View>

          <View style={styles.completionWrap}>
            <View style={styles.completionHeader}>
              <Text style={[styles.completionLabel, { color: colors.textSecondary }]}>
                Overall Completion
              </Text>
              <Text style={[styles.completionPct, { color: colors.primary }]}>
                {overallCompletionPct}%
              </Text>
            </View>
            <View style={[styles.progressTrack, { backgroundColor: colors.surfaceVariant }]}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${overallCompletionPct}%`, backgroundColor: colors.primary },
                ]}
              />
            </View>
          </View>
        </View>

        {/* Section: Annotations */}
        <Text style={[styles.sectionLabel, { color: colors.primary, marginTop: 24 }]}>
          Bookmarks &amp; Highlights
        </Text>

        <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.statGridRow}>
            <View style={styles.statBox}>
              <Text style={[styles.statNum, { color: colors.textPrimary }]}>{totalBookmarks}</Text>
              <Text style={[styles.statSub, { color: colors.textSecondary }]}>Bookmarks</Text>
              <Bookmark size={16} color={colors.primary} style={{ marginTop: 6 }} />
            </View>

            <View style={styles.statBox}>
              <Text style={[styles.statNum, { color: colors.textPrimary }]}>{totalHighlights}</Text>
              <Text style={[styles.statSub, { color: colors.textSecondary }]}>Highlights</Text>
              <Highlighter size={16} color={colors.primary} style={{ marginTop: 6 }} />
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginLeft: 12,
  },
  scrollContent: {
    padding: 18,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 10,
    letterSpacing: 0.5,
  },
  statCard: {
    padding: 20,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
  },
  statGridRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  statBox: {
    alignItems: 'center',
  },
  statNum: {
    fontSize: 20,
    fontWeight: '800',
  },
  statSub: {
    fontSize: 11,
    marginTop: 3,
  },
  completionWrap: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.25)',
  },
  completionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  completionLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  completionPct: {
    fontSize: 13,
    fontWeight: '800',
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
});
