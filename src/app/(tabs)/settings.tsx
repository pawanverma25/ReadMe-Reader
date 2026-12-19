import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useTheme } from '../../contexts/ThemeContext';
import {
  BarChart3,
  BookOpen,
  ChevronRight,
  Database,
  Info,
  Palette,
  Shield,
  Sliders,
  Terminal,
} from 'lucide-react-native';

export default function SettingsScreen() {
  const { colors } = useTheme();
  const router = useRouter();

  const appVersion = Constants.expoConfig?.version || '1.4.2';

  const settingSections = [
    {
      title: 'Appearance & Reader',
      items: [
        {
          id: 'appearance',
          title: 'Appearance',
          subtitle: 'Theme, date & time format',
          icon: Palette,
          route: '/settings/appearance',
        },
        {
          id: 'reader',
          title: 'Reader',
          subtitle: 'Reading mode, display, navigation',
          icon: Sliders,
          route: '/settings/reader-settings',
        },
      ],
    },
    {
      title: 'Library & Insights',
      items: [
        {
          id: 'library',
          title: 'Library',
          subtitle: 'Categories, global update, grid layout',
          icon: BookOpen,
          route: '/category-manager',
        },
        {
          id: 'statistics',
          title: 'Statistics',
          subtitle: 'Reading duration, total books, completed entries',
          icon: BarChart3,
          route: '/settings/statistics',
        },
      ],
    },
    {
      title: 'Data & Security',
      items: [
        {
          id: 'data-storage',
          title: 'Data and storage',
          subtitle: 'Manual & automatic backups, storage space',
          icon: Database,
          route: '/settings/data-storage',
        },
        {
          id: 'privacy',
          title: 'Security and privacy',
          subtitle: 'App lock, secure screen',
          icon: Shield,
          route: '/settings/security',
        },
      ],
    },
    {
      title: 'System & About',
      items: [
        {
          id: 'advanced',
          title: 'Advanced',
          subtitle: 'Dump crash logs, battery optimizations',
          icon: Terminal,
          route: '/settings/advanced',
        },
        {
          id: 'about',
          title: 'About',
          subtitle: `ReadMe v${appVersion}`,
          icon: Info,
          route: '/settings/about',
        },
      ],
    },
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Settings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {settingSections.map((section) => (
          <View key={section.title} style={styles.sectionWrapper}>
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
              {section.title}
            </Text>

            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              {section.items.map((item, idx) => {
                const IconComp = item.icon;
                const isLast = idx === section.items.length - 1;

                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[
                      styles.itemRow,
                      !isLast && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.border,
                      },
                    ]}
                    onPress={() => item.route && router.push(item.route as any)}
                    activeOpacity={0.7}
                  >
                    <View
                      style={[
                        styles.iconBadge,
                        { backgroundColor: colors.primaryContainer },
                      ]}
                    >
                      <IconComp size={19} color={colors.primary} />
                    </View>

                    <View style={styles.itemTextContainer}>
                      <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                        {item.title}
                      </Text>
                      <Text style={[styles.itemSubtitle, { color: colors.textSecondary }]}>
                        {item.subtitle}
                      </Text>
                    </View>

                    <ChevronRight size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 32,
  },
  sectionWrapper: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginLeft: 4,
  },
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemTextContainer: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  itemSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
});
