import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppLockGate } from '@/components/AppLockGate';
import { useAutoIngest } from '@/features/parser/useAutoIngest';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';

export default function RootLayout() {
  const isReady = usePaisaPalStore((s) => s.isReady);
  const isLocked = usePaisaPalStore((s) => s.isLocked);
  const onboardingCompleted = usePaisaPalStore((s) => s.onboardingCompleted);
  const initApp = usePaisaPalStore((s) => s.initApp);
  const { colors, isDark } = usePaisaPalTheme();
  const onboardingLaunchedRef = useRef(false);

  useEffect(() => {
    initApp();
  }, [initApp]);

  useEffect(() => {
    if (
      isReady &&
      !isLocked &&
      !onboardingCompleted &&
      !onboardingLaunchedRef.current
    ) {
      onboardingLaunchedRef.current = true;
      router.push('/modals/onboarding-permissions');
    }
  }, [isReady, isLocked, onboardingCompleted]);

  useAutoIngest(isReady);

  if (!isReady) {
    return (
      <SafeAreaProvider>
        <View
          style={[
            styles.bootContainer,
            { backgroundColor: colors.heroBg },
          ]}
        >
          <ActivityIndicator size="large" color="#FBBF24" />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="modals/add-transaction"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Record Entry',
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="modals/add-account"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Add Bank or E-Wallet',
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="modals/import-messages"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'SMS & E-Wallet Sync',
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="modals/review-queue"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Review & Merchant Rules',
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="modals/security-lock"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Vault Lock & Biometrics',
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="modals/backup-export"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'CSV Export & Encrypted Backup',
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="modals/onboarding-permissions"
          options={{
            presentation: 'fullScreenModal',
            headerShown: false,
            gestureEnabled: false,
          }}
        />
      </Stack>
      <AppLockGate />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  bootContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
