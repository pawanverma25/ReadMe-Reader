import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Slider from '@expo/ui/community/slider';
import { useTheme } from '../../contexts/ThemeContext';

export interface NativeSliderProps {
  label?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  helpText?: string;
  onChange: (val: number) => void;
}

export const NativeSlider: React.FC<NativeSliderProps> = ({
  label,
  value,
  min = 0,
  max = 25,
  step = 1,
  unit = '%',
  helpText,
  onChange,
}) => {
  const { colors } = useTheme();
  const [displayValue, setDisplayValue] = React.useState(value);
  const [sliderPropValue, setSliderPropValue] = React.useState(value);
  const lastEmittedRef = React.useRef(value);

  // Only sync the native Slider's controlled value prop when `value` changes externally
  // (e.g., reset or mode switch), never echoing our own onValueChange back into Compose.
  React.useEffect(() => {
    if (value !== lastEmittedRef.current) {
      lastEmittedRef.current = value;
      setDisplayValue(value);
      setSliderPropValue(value);
    }
  }, [value]);

  return (
    <View style={styles.outerContainer}>
      {/* Header with Title and Value Badge */}
      {Boolean(label) && (
        <View style={styles.headerRow}>
          <Text style={[styles.labelTitle, { color: colors.textPrimary }]}>{label}</Text>
          <View style={[styles.valueBadge, { backgroundColor: colors.primaryContainer }]}>
            <Text style={[styles.valueBadgeText, { color: colors.primary }]}>
              {displayValue}
              {unit}
            </Text>
          </View>
        </View>
      )}

      {/* Native Material 3 Jetpack Compose Slider from @expo/ui (continuous step=0 for uniform smooth look) */}
      <View style={styles.sliderWrapper}>
        <Slider
          style={styles.nativeSlider}
          value={sliderPropValue}
          minimumValue={min}
          maximumValue={max}
          step={0}
          minimumTrackTintColor={colors.primary}
          maximumTrackTintColor={colors.surfaceVariant}
          thumbTintColor={colors.primary}
          onValueChange={(val) => {
            const rounded =
              step > 0 && step < 1
                ? Math.round(Math.round(val / step) * step * 100) / 100
                : Math.round(val);
            setDisplayValue(rounded);
            if (rounded !== lastEmittedRef.current) {
              lastEmittedRef.current = rounded;
              onChange(rounded);
            }
          }}
        />
      </View>

      {/* Optional Helper Text */}
      {Boolean(helpText) && (
        <Text style={[styles.helpText, { color: colors.textSecondary }]}>{helpText}</Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  outerContainer: {
    marginVertical: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  labelTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  valueBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  valueBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sliderWrapper: {
    height: 44,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  nativeSlider: {
    width: '100%',
    height: 40,
  },
  helpText: {
    fontSize: 12,
    marginTop: 6,
    lineHeight: 16,
  },
});
