import React from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../../contexts/ThemeContext';
import { useReaderSettings } from '../../contexts/ReaderContext';
import { ArrowLeft, RotateCcw } from 'lucide-react-native';
import { NativeSlider } from '../../components/common/NativeSlider';
import { EpubFontFamily, ReadingMode, TapZonePreset } from '../../types';

const TAP_ZONE_PRESETS: { id: TapZonePreset; label: string; desc: string }[] = [
  { id: 'standard', label: 'Standard', desc: 'Left 25% Prev · Center HUD · Right 25% Next' },
  { id: 'inverted', label: 'Inverted', desc: 'Left 25% Next · Center HUD · Right 25% Prev' },
  { id: 'right_hand', label: 'Right-Hand', desc: 'Left 20% Prev · Center HUD · Right 50% Next' },
  { id: 'left_hand', label: 'Left-Hand', desc: 'Left 50% Next · Center HUD · Right 20% Prev' },
  { id: 'l_shape', label: 'L-Shape', desc: 'Top HUD · Left-mid Prev · Bottom & Right Next' },
];

function TapZonePreview({ preset, colors }: { preset: TapZonePreset; colors: any }) {
  const prevBg = 'rgba(33, 150, 243, 0.28)';
  const nextBg = `${colors.primary}44`;
  const hudBg = colors.surfaceVariant;

  return (
    <View style={[styles.miniPhoneFrame, { borderColor: colors.border, backgroundColor: colors.background }]}>
      <View style={[styles.miniPhoneNotch, { backgroundColor: colors.border }]} />
      <View style={styles.miniPhoneScreen}>
        {preset === 'l_shape' ? (
          <View style={{ flex: 1 }}>
            <View style={[styles.miniZone, { flex: 0.22, backgroundColor: hudBg, borderBottomWidth: 1, borderColor: colors.border }]}>
              <Text style={[styles.miniZoneLabel, { color: colors.textSecondary }]}>HUD</Text>
            </View>
            <View style={{ flex: 0.48, flexDirection: 'row' }}>
              <View style={[styles.miniZone, { flex: 0.35, backgroundColor: prevBg, borderRightWidth: 1, borderColor: colors.border }]}>
                <Text style={[styles.miniZoneLabel, { color: colors.textPrimary }]}>Prev</Text>
              </View>
              <View style={[styles.miniZone, { flex: 0.20, backgroundColor: hudBg, borderRightWidth: 1, borderColor: colors.border }]}>
                <Text style={[styles.miniZoneLabel, { color: colors.textSecondary }]}>H</Text>
              </View>
              <View style={[styles.miniZone, { flex: 0.45, backgroundColor: nextBg }]}>
                <Text style={[styles.miniZoneLabel, { color: colors.primary }]}>Next</Text>
              </View>
            </View>
            <View style={[styles.miniZone, { flex: 0.30, backgroundColor: nextBg }]}>
              <Text style={[styles.miniZoneLabel, { color: colors.primary }]}>Next</Text>
            </View>
          </View>
        ) : (
          <View style={{ flex: 1, flexDirection: 'row' }}>
            {(() => {
              const cols: { flex: number; label: string; bg: string; fg: string }[] =
                preset === 'inverted'
                  ? [
                      { flex: 0.25, label: 'N', bg: nextBg, fg: colors.primary },
                      { flex: 0.50, label: 'HUD', bg: hudBg, fg: colors.textSecondary },
                      { flex: 0.25, label: 'P', bg: prevBg, fg: colors.textPrimary },
                    ]
                  : preset === 'right_hand'
                  ? [
                      { flex: 0.20, label: 'P', bg: prevBg, fg: colors.textPrimary },
                      { flex: 0.30, label: 'HUD', bg: hudBg, fg: colors.textSecondary },
                      { flex: 0.50, label: 'Next', bg: nextBg, fg: colors.primary },
                    ]
                  : preset === 'left_hand'
                  ? [
                      { flex: 0.50, label: 'Next', bg: nextBg, fg: colors.primary },
                      { flex: 0.30, label: 'HUD', bg: hudBg, fg: colors.textSecondary },
                      { flex: 0.20, label: 'P', bg: prevBg, fg: colors.textPrimary },
                    ]
                  : [
                      { flex: 0.25, label: 'P', bg: prevBg, fg: colors.textPrimary },
                      { flex: 0.50, label: 'HUD', bg: hudBg, fg: colors.textSecondary },
                      { flex: 0.25, label: 'N', bg: nextBg, fg: colors.primary },
                    ];

              return cols.map((col, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.miniZone,
                    {
                      flex: col.flex,
                      backgroundColor: col.bg,
                      borderRightWidth: idx < cols.length - 1 ? 1 : 0,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.miniZoneLabel, { color: col.fg }]}>{col.label}</Text>
                </View>
              ));
            })()}
          </View>
        )}
      </View>
    </View>
  );
}

export default function ReaderSettingsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { settings, updateSettings, resetSettings } = useReaderSettings();

  const handleReset = () => {
    Alert.alert(
      'Reset Reader Settings',
      'Are you sure you want to restore default reader settings?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => resetSettings(),
        },
      ]
    );
  };

  const readingModes: { id: ReadingMode; label: string; desc: string }[] = [
    { id: 'long_strip', label: 'Long strip', desc: 'Continuous vertical webtoon strip' },
    { id: 'single_page_h', label: 'Paged (LTR)', desc: 'Horizontal single page slider' },
    { id: 'single_page_v', label: 'Paged (Vertical)', desc: 'Vertical single page slider' },
  ];

  const activeTapPreset: TapZonePreset =
    settings.tapZonePreset || (settings.invertTapZones ? 'inverted' : 'standard');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>Reader Settings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Section: Reading Mode */}
        <Text style={[styles.sectionLabel, { color: colors.primary }]}>Reading Mode</Text>

        <Text style={[styles.settingSubTitle, { color: colors.textSecondary }]}>
          Default reading layout when opening books
        </Text>

        <View style={styles.modeCardsContainer}>
          {readingModes.map((m) => {
            const isSelected = settings.readingMode === m.id;
            return (
              <TouchableOpacity
                key={m.id}
                style={[
                  styles.modeCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  isSelected && { borderColor: colors.primary, borderWidth: 2 },
                ]}
                onPress={() => updateSettings({ readingMode: m.id })}
                activeOpacity={0.7}
              >
                <View style={styles.modeCardHeader}>
                  <Text
                    style={[
                      styles.modeCardLabel,
                      { color: isSelected ? colors.primary : colors.textPrimary },
                      isSelected && { fontWeight: '700' },
                    ]}
                  >
                    {m.label}
                  </Text>
                  <View
                    style={[
                      styles.radioCircle,
                      { borderColor: isSelected ? colors.primary : colors.border },
                      isSelected && { backgroundColor: colors.primary },
                    ]}
                  />
                </View>
                <Text style={[styles.modeCardDesc, { color: colors.textSecondary }]}>{m.desc}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Section: Layout & Margins */}
        <Text style={[styles.sectionLabel, { color: colors.primary, marginTop: 24 }]}>
          Layout & Spacing
        </Text>

        {/* Native Side Padding Slider (Mode Specific) */}
        <View style={[styles.sliderBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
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
            helpText="Adjusts side margins specifically for the active reading mode (0% - 25%)."
            onChange={(val) => {
              if (settings.readingMode === 'long_strip') {
                updateSettings({ sidePaddingLongStrip: val, sidePadding: val });
              } else if (settings.readingMode === 'single_page_v') {
                updateSettings({ sidePaddingPagedVertical: val });
              } else {
                updateSettings({ sidePaddingPagedLtr: val });
              }
            }}
          />
        </View>

        <View style={[styles.settingRow, { borderBottomColor: colors.border }]}>
          <View style={styles.labelWrapper}>
            <Text style={[styles.settingTitle, { color: colors.textPrimary }]}>Double tap to zoom</Text>
            <Text style={[styles.settingSub, { color: colors.textSecondary }]}>
              Double tap anywhere on a page to quickly zoom in or out
            </Text>
          </View>
          <Switch
            value={settings.doubleTapToZoom}
            onValueChange={(doubleTapToZoom) => updateSettings({ doubleTapToZoom })}
            trackColor={{ false: colors.surfaceVariant, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        {/* Section: EPUB Typography */}
        <Text style={[styles.sectionLabel, { color: colors.primary, marginTop: 24 }]}>
          EPUB Typography
        </Text>

        <View style={[styles.sliderBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.fontLabel, { color: colors.textPrimary }]}>Font Family</Text>
          <View style={styles.fontRow}>
            {(
              [
                { id: 'serif', label: 'Serif' },
                { id: 'sans-serif', label: 'Sans' },
                { id: 'monospace', label: 'Mono' },
              ] as { id: EpubFontFamily; label: string }[]
            ).map((f) => {
              const active = (settings.epubFontFamily || 'serif') === f.id;
              return (
                <TouchableOpacity
                  key={f.id}
                  style={[
                    styles.fontPill,
                    {
                      backgroundColor: active ? colors.primary : colors.surfaceVariant,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => updateSettings({ epubFontFamily: f.id })}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.fontPillText,
                      { color: active ? colors.onPrimary : colors.textPrimary },
                    ]}
                  >
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.sliderDivider} />

          <NativeSlider
            label="Font size"
            value={settings.epubFontSize ?? 18}
            min={12}
            max={32}
            step={1}
            unit="px"
            helpText="Default text size for EPUB books."
            onChange={(epubFontSize) => updateSettings({ epubFontSize })}
          />

          <View style={styles.sliderDivider} />

          <NativeSlider
            label="Line height"
            value={settings.epubLineHeight ?? 1.6}
            min={1.2}
            max={2.2}
            step={0.1}
            unit="x"
            helpText="Line spacing multiplier for EPUB paragraphs."
            onChange={(epubLineHeight) => updateSettings({ epubLineHeight })}
          />
        </View>

        {/* Section: Display Filters */}
        <Text style={[styles.sectionLabel, { color: colors.primary, marginTop: 24 }]}>
          Display Filters
        </Text>

        <View style={[styles.sliderBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <NativeSlider
            label="Dimming overlay"
            value={settings.brightnessDim ?? 0}
            min={0}
            max={70}
            step={5}
            unit="%"
            helpText="Reduces screen brightness beyond system minimum for night reading."
            onChange={(brightnessDim) => updateSettings({ brightnessDim })}
          />

          <View style={styles.sliderDivider} />

          <NativeSlider
            label="Warmth filter"
            value={settings.warmthFilter ?? 0}
            min={0}
            max={60}
            step={5}
            unit="%"
            helpText="Adds a warm amber tint to reduce blue light."
            onChange={(warmthFilter) => updateSettings({ warmthFilter })}
          />
        </View>

        {/* Section: Tap-Zone Presets */}
        <Text style={[styles.sectionLabel, { color: colors.primary, marginTop: 24 }]}>
          Tap-Zone Presets
        </Text>

        <View style={[styles.sliderBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.tapPresetTopRow}>
            <TapZonePreview preset={activeTapPreset} colors={colors} />
            <View style={styles.tapPresetLegendCol}>
              <Text style={[styles.fontLabel, { color: colors.textPrimary, marginBottom: 4 }]}>
                {TAP_ZONE_PRESETS.find((p) => p.id === activeTapPreset)?.label}
              </Text>
              <Text style={[styles.settingSub, { color: colors.textSecondary, marginBottom: 10 }]}>
                {TAP_ZONE_PRESETS.find((p) => p.id === activeTapPreset)?.desc}
              </Text>
              <View style={styles.legendPillsRow}>
                <View style={[styles.legendSwatch, { backgroundColor: 'rgba(33, 150, 243, 0.38)' }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>Prev</Text>
                <View style={[styles.legendSwatch, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, borderWidth: 1 }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>HUD</Text>
                <View style={[styles.legendSwatch, { backgroundColor: `${colors.primary}66` }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>Next</Text>
              </View>
            </View>
          </View>

          <View style={styles.presetPillsWrap}>
            {TAP_ZONE_PRESETS.map((preset) => {
              const active = activeTapPreset === preset.id;
              return (
                <TouchableOpacity
                  key={preset.id}
                  style={[
                    styles.presetPill,
                    {
                      backgroundColor: active ? colors.primary : colors.surfaceVariant,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() =>
                    updateSettings({
                      tapZonePreset: preset.id,
                      invertTapZones: preset.id === 'inverted',
                    })
                  }
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.presetPillText,
                      { color: active ? colors.onPrimary : colors.textPrimary },
                    ]}
                  >
                    {preset.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Section: Reader Top Bar Actions */}
        <Text style={[styles.sectionLabel, { color: colors.primary, marginTop: 24 }]}>
          Reader Top Bar Actions
        </Text>
        <Text style={[styles.settingSubTitle, { color: colors.textSecondary }]}>
          Back and Settings buttons always remain visible.
        </Text>

        <View style={[styles.settingRow, { borderBottomColor: colors.border }]}>
          <View style={styles.labelWrapper}>
            <Text style={[styles.settingTitle, { color: colors.textPrimary }]}>Search</Text>
            <Text style={[styles.settingSub, { color: colors.textSecondary }]}>
              Show in-book search icon in reader header
            </Text>
          </View>
          <Switch
            value={settings.showReaderSearch ?? true}
            onValueChange={(showReaderSearch) => updateSettings({ showReaderSearch })}
            trackColor={{ false: colors.surfaceVariant, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={[styles.settingRow, { borderBottomColor: colors.border }]}>
          <View style={styles.labelWrapper}>
            <Text style={[styles.settingTitle, { color: colors.textPrimary }]}>Share</Text>
            <Text style={[styles.settingSub, { color: colors.textSecondary }]}>
              Show share / open-with icon in reader header
            </Text>
          </View>
          <Switch
            value={settings.showReaderShare ?? true}
            onValueChange={(showReaderShare) => updateSettings({ showReaderShare })}
            trackColor={{ false: colors.surfaceVariant, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={[styles.settingRow, { borderBottomColor: colors.border }]}>
          <View style={styles.labelWrapper}>
            <Text style={[styles.settingTitle, { color: colors.textPrimary }]}>Quick Bookmark</Text>
            <Text style={[styles.settingSub, { color: colors.textSecondary }]}>
              Show quick bookmark toggle in reader header
            </Text>
          </View>
          <Switch
            value={settings.showReaderBookmark ?? true}
            onValueChange={(showReaderBookmark) => updateSettings({ showReaderBookmark })}
            trackColor={{ false: colors.surfaceVariant, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={[styles.settingRow, { borderBottomColor: colors.border }]}>
          <View style={styles.labelWrapper}>
            <Text style={[styles.settingTitle, { color: colors.textPrimary }]}>Contents &amp; Bookmarks Drawer</Text>
            <Text style={[styles.settingSub, { color: colors.textSecondary }]}>
              Show TOC, bookmarks, and highlights drawer button
            </Text>
          </View>
          <Switch
            value={settings.showReaderDrawer ?? true}
            onValueChange={(showReaderDrawer) => updateSettings({ showReaderDrawer })}
            trackColor={{ false: colors.surfaceVariant, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        {/* Section: Navigation & System */}
        <Text style={[styles.sectionLabel, { color: colors.primary, marginTop: 24 }]}>
          Navigation & System
        </Text>

        <View style={[styles.settingRow, { borderBottomColor: colors.border }]}>
          <View style={styles.labelWrapper}>
            <Text style={[styles.settingTitle, { color: colors.textPrimary }]}>Keep screen awake</Text>
            <Text style={[styles.settingSub, { color: colors.textSecondary }]}>
              Prevent screen timeout while reading documents
            </Text>
          </View>
          <Switch
            value={settings.keepScreenOn}
            onValueChange={(keepScreenOn) => updateSettings({ keepScreenOn })}
            trackColor={{ false: colors.surfaceVariant, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={[styles.settingRow, { borderBottomColor: colors.border }]}>
          <View style={styles.labelWrapper}>
            <Text style={[styles.settingTitle, { color: colors.textPrimary }]}>Incognito Reading Mode</Text>
            <Text style={[styles.settingSub, { color: colors.textSecondary }]}>
              Pause tracking reading history and session statistics
            </Text>
          </View>
          <Switch
            value={Boolean(settings.incognitoMode)}
            onValueChange={(incognitoMode) => updateSettings({ incognitoMode })}
            trackColor={{ false: colors.surfaceVariant, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        {/* Reset Settings Action */}
        <TouchableOpacity
          style={[styles.resetBtn, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}
          onPress={handleReset}
          activeOpacity={0.7}
        >
          <RotateCcw size={16} color={colors.textSecondary} />
          <Text style={[styles.resetBtnText, { color: colors.textSecondary }]}>
            Reset to Default Settings
          </Text>
        </TouchableOpacity>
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
    paddingBottom: 48,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  settingSubTitle: {
    fontSize: 12,
    marginBottom: 12,
  },
  modeCardsContainer: {
    gap: 8,
    marginBottom: 8,
  },
  modeCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  modeCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modeCardLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  modeCardDesc: {
    fontSize: 12,
    marginTop: 4,
  },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
  },
  sliderBox: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginVertical: 8,
  },
  sliderDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(128,128,128,0.25)',
    marginVertical: 14,
  },
  fontLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10,
  },
  fontRow: {
    flexDirection: 'row',
    gap: 8,
  },
  fontPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  fontPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 0.5,
  },
  labelWrapper: {
    flex: 1,
    marginRight: 12,
  },
  settingTitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  settingSub: {
    fontSize: 12,
    marginTop: 2,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 32,
    gap: 8,
  },
  resetBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  tapPresetTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
  },
  miniPhoneFrame: {
    width: 78,
    height: 124,
    borderRadius: 12,
    borderWidth: 2,
    padding: 4,
    alignItems: 'center',
  },
  miniPhoneNotch: {
    width: 24,
    height: 3,
    borderRadius: 2,
    marginBottom: 4,
  },
  miniPhoneScreen: {
    flex: 1,
    width: '100%',
    borderRadius: 6,
    overflow: 'hidden',
  },
  miniZone: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniZoneLabel: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  tapPresetLegendCol: {
    flex: 1,
  },
  legendPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
    marginRight: 6,
  },
  presetPillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  presetPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
