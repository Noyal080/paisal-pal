import React from 'react';
import { StyleSheet, Text, View, type ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  LayoutDashboard,
  ListOrdered,
  PiggyBank,
  Settings,
  type LucideIcon,
} from 'lucide-react-native';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';

interface TabBarIconBadgeProps {
  focused: boolean;
  color: ColorValue;
  size: number;
  Icon: LucideIcon;
  activeBg: string;
  activeBorder: string;
}

function TabBarIconBadge({
  focused,
  color,
  size,
  Icon,
  activeBg,
  activeBorder,
}: TabBarIconBadgeProps) {
  return (
    <View
      style={[
        styles.iconPill,
        focused && {
          backgroundColor: activeBg,
          borderColor: activeBorder,
          borderWidth: 1,
        },
      ]}
    >
      <Icon
        size={Math.max(18, size - 4)}
        color={color}
        strokeWidth={focused ? 2.4 : 1.8}
      />
    </View>
  );
}

export default function TabsLayout() {
  const { colors } = usePaisaPalTheme();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.tabBarActive,
        tabBarInactiveTintColor: colors.tabBarInactive,
        tabBarIconStyle: styles.tabIconWrap,
        tabBarStyle: {
          backgroundColor: colors.tabBarBg,
          borderTopColor: colors.tabBarBorder,
          borderTopWidth: 1,
          height: 68 + insets.bottom,
          paddingBottom: Math.max(8, insets.bottom),
          paddingTop: 6,
        },
        tabBarLabel: ({ focused, color, children }) => (
          <Text
            style={[
              styles.tabLabel,
              { color, fontWeight: focused ? '700' : '500' },
            ]}
            numberOfLines={1}
          >
            {children}
          </Text>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Overview',
          tabBarIcon: ({ focused, color, size }) => (
            <TabBarIconBadge
              focused={focused}
              color={color}
              size={size}
              Icon={LayoutDashboard}
              activeBg={colors.tabBarActiveBg}
              activeBorder={colors.tabBarActiveBorder}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'Ledger',
          tabBarIcon: ({ focused, color, size }) => (
            <TabBarIconBadge
              focused={focused}
              color={color}
              size={size}
              Icon={ListOrdered}
              activeBg={colors.tabBarActiveBg}
              activeBorder={colors.tabBarActiveBorder}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="budgets"
        options={{
          title: 'Vaults',
          tabBarIcon: ({ focused, color, size }) => (
            <TabBarIconBadge
              focused={focused}
              color={color}
              size={size}
              Icon={PiggyBank}
              activeBg={colors.tabBarActiveBg}
              activeBorder={colors.tabBarActiveBorder}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ focused, color, size }) => (
            <TabBarIconBadge
              focused={focused}
              color={color}
              size={size}
              Icon={Settings}
              activeBg={colors.tabBarActiveBg}
              activeBorder={colors.tabBarActiveBorder}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabIconWrap: {
    width: 54,
    height: 30,
  },
  iconPill: {
    width: 52,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 11,
    marginTop: 2,
  },
});
