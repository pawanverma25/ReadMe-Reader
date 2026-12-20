import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../contexts/ThemeContext';
import { BookOpen, Clock, FolderPlus, Settings } from 'lucide-react-native';

export default function TabLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPadding = insets.bottom > 0 ? insets.bottom : 8;
  const tabBarHeight = 62 + bottomPadding;

  const renderTabIcon = (focused: boolean, icon: React.ReactNode) => (
    <View
      style={[
        styles.iconPill,
        focused && { backgroundColor: colors.primaryContainer },
      ]}
    >
      {icon}
    </View>
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: tabBarHeight,
          paddingBottom: bottomPadding,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Library',
          tabBarIcon: ({ color, size, focused }) =>
            renderTabIcon(focused, <BookOpen size={size ? size - 2 : 20} color={color} />),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
          tabBarIcon: ({ color, size, focused }) =>
            renderTabIcon(focused, <Clock size={size ? size - 2 : 20} color={color} />),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Import',
          tabBarIcon: ({ color, size, focused }) =>
            renderTabIcon(focused, <FolderPlus size={size ? size - 2 : 20} color={color} />),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size, focused }) =>
            renderTabIcon(focused, <Settings size={size ? size - 2 : 20} color={color} />),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
