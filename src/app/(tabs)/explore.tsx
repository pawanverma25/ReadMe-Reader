import React, { useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import { useTheme } from '../../contexts/ThemeContext';
import { useLibrary } from '../../contexts/LibraryContext';
import { AlertConfig, ThemedAlert } from '../../components/common/ThemedAlert';
import { saveBookFilePermanently } from '../../utils/storage';
import {
  BookPlus,
  FolderOpen,
  HardDrive,
  ShieldCheck,
} from 'lucide-react-native';

export default function ExploreScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { books, categories, addBook } = useLibrary();
  const [importing, setImporting] = useState(false);
  const [alertConfig, setAlertConfig] = useState<AlertConfig>({
    visible: false,
    title: '',
    message: '',
  });

  const showAlert = (config: Omit<AlertConfig, 'visible'>) => {
    setAlertConfig({ ...config, visible: true });
  };

  const hideAlert = () => {
    setAlertConfig((prev) => ({ ...prev, visible: false }));
  };

  const handlePickDocument = async () => {
    try {
      setImporting(true);

      // Launch native Storage Access Framework picker (0 permissions required)
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'application/epub+zip'],
        copyToCacheDirectory: true,
        multiple: true,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        let lastBook: Awaited<ReturnType<typeof addBook>> | null = null;
        let importedCount = 0;

        for (const file of res.assets) {
          const fileName = file.name || 'Imported Book';
          const isEpub =
            fileName.toLowerCase().endsWith('.epub') ||
            Boolean(file.mimeType && file.mimeType.toLowerCase().includes('epub'));
          const format = isEpub ? 'epub' : 'pdf';
          const title = fileName.replace(/\.(pdf|epub)$/i, '');

          // Copy from temporary picker cache to persistent internal app storage
          const permanentUri = await saveBookFilePermanently(file.uri, fileName);

          lastBook = await addBook({
            title,
            author: isEpub ? 'Local EPUB Book' : 'Local PDF Document',
            format,
            uri: permanentUri,
            fileSize: file.size || 2500000,
            totalPages: 1,
            coverColor: colors.primary,
            description: `Imported from device storage (${file.name})`,
            categoryIds: ['cat-all'],
          });
          importedCount++;
        }

        if (importedCount === 1 && lastBook) {
          const importedBook = lastBook;
          const label = importedBook.format === 'epub' ? 'EPUB' : 'PDF';
          showAlert({
            title: `${label} Imported Successfully`,
            message: `"${importedBook.title}" has been added to your local library!`,
            type: 'success',
            confirmText: 'Read Now',
            cancelText: 'Library',
            onConfirm: () => {
              hideAlert();
              router.push(`/reader/${importedBook.id}`);
            },
            onCancel: () => {
              hideAlert();
              router.push('/(tabs)');
            },
          });
        } else if (importedCount > 1) {
          showAlert({
            title: 'Books Imported',
            message: `${importedCount} books have been added to your local library!`,
            type: 'success',
            confirmText: 'Go to Library',
            onConfirm: () => {
              hideAlert();
              router.push('/(tabs)');
            },
          });
        }
      }
    } catch (error) {
      console.error('Book file pick error:', error);
      showAlert({
        title: 'Import Error',
        message: 'Could not import selected file. Please select a valid .pdf or .epub file.',
        type: 'error',
        confirmText: 'OK',
        onConfirm: hideAlert,
      });
    } finally {
      setImporting(false);
    }
  };

  const totalReadingMins = books.reduce((acc, b) => acc + (b.readingTimeMinutes || 0), 0);
  const totalBookmarks = books.reduce((acc, b) => acc + (b.bookmarks?.length || 0), 0);
  const totalHighlights = books.reduce((acc, b) => acc + (b.highlights?.length || 0), 0);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Import Books</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Add local PDF &amp; EPUB documents from device storage
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollPadding}>
        {/* Main Import Hero Card */}
        <TouchableOpacity
          style={[
            styles.heroCard,
            { backgroundColor: colors.surfaceVariant, borderColor: colors.border },
          ]}
          onPress={handlePickDocument}
          activeOpacity={0.8}
          disabled={importing}
        >
          <View style={[styles.heroIconBg, { backgroundColor: colors.primary }]}>
            <FolderOpen size={28} color={colors.onPrimary} />
          </View>

          <View style={styles.heroTextContainer}>
            <Text style={[styles.heroTitle, { color: colors.textPrimary }]}>
              {importing ? 'Importing Book...' : 'Select PDF or EPUB File'}
            </Text>
            <Text style={[styles.heroDesc, { color: colors.textSecondary }]}>
              Tap to browse your device files and select any .pdf or .epub document.
            </Text>
          </View>

          <View style={[styles.heroActionBtn, { backgroundColor: colors.primary }]}>
            <BookPlus size={20} color={colors.onPrimary} />
          </View>
        </TouchableOpacity>

        {/* Permission Info Pill */}
        <View style={[styles.permCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <ShieldCheck size={18} color={colors.primary} />
          <Text style={[styles.permText, { color: colors.textSecondary }]}>
            100% Storage Permission Compliant — Uses system document picker intent.
          </Text>
        </View>

        {/* Stats Summary Card */}
        <View
          style={[
            styles.statsCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.statsHeader}>
            <HardDrive size={18} color={colors.primary} />
            <Text style={[styles.statsHeaderTitle, { color: colors.textPrimary }]}>
              Library Overview
            </Text>
          </View>

          <View style={styles.statsGrid}>
            <View style={styles.statItem}>
              <Text style={[styles.statNum, { color: colors.primary }]}>{books.length}</Text>
              <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Books</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={[styles.statNum, { color: colors.primary }]}>{categories.length}</Text>
              <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Categories</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={[styles.statNum, { color: colors.primary }]}>{totalBookmarks}</Text>
              <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Bookmarks</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={[styles.statNum, { color: colors.primary }]}>{totalHighlights}</Text>
              <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Highlights</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={[styles.statNum, { color: colors.primary }]}>{totalReadingMins}m</Text>
              <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Read Time</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Themed Custom Alert */}
      <ThemedAlert {...alertConfig} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  scrollPadding: {
    padding: 16,
    paddingBottom: 40,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  heroIconBg: {
    width: 52,
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroTextContainer: {
    flex: 1,
    marginLeft: 14,
    marginRight: 8,
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  heroDesc: {
    fontSize: 12,
    marginTop: 3,
    lineHeight: 16,
  },
  heroActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  permCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    gap: 10,
  },
  permText: {
    fontSize: 12,
    flex: 1,
  },
  statsCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 20,
  },
  statsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  statsHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
  },
  statNum: {
    fontSize: 18,
    fontWeight: '800',
  },
  statLbl: {
    fontSize: 11,
    marginTop: 2,
  },
});
