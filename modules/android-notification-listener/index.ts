import { Platform } from 'react-native';
import {
  requireOptionalNativeModule,
  type EventSubscription,
} from 'expo-modules-core';

export interface NativeNotificationItem {
  id: string;
  packageName: string;
  title: string;
  body: string;
  receivedAt: number;
}

interface AndroidNotificationListenerNativeModule {
  isNotificationAccessEnabled(): boolean;
  openNotificationAccessSettings(): boolean;
  setAllowedPackages(packages: string[]): boolean;
  getPendingNotifications(): NativeNotificationItem[];
  clearPendingNotifications(): boolean;
  addListener?(
    eventName: 'onNotificationReceived',
    listener: (event: NativeNotificationItem) => void
  ): EventSubscription;
}

const nativeModule =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<AndroidNotificationListenerNativeModule>(
        'AndroidNotificationListener'
      )
    : null;

export const AndroidNotificationListener = {
  isAvailable(): boolean {
    return Platform.OS === 'android' && nativeModule !== null;
  },

  isEnabled(): boolean {
    if (!nativeModule) return false;
    try {
      return nativeModule.isNotificationAccessEnabled();
    } catch {
      return false;
    }
  },

  openSettings(): boolean {
    if (!nativeModule) return false;
    try {
      return nativeModule.openNotificationAccessSettings();
    } catch {
      return false;
    }
  },

  setAllowedPackages(packages: readonly string[]): boolean {
    if (!nativeModule) return false;
    try {
      return nativeModule.setAllowedPackages([...packages]);
    } catch {
      return false;
    }
  },

  drainPendingNotifications(): NativeNotificationItem[] {
    if (!nativeModule) return [];
    try {
      const items = nativeModule.getPendingNotifications();
      if (items.length > 0) {
        nativeModule.clearPendingNotifications();
      }
      return items;
    } catch {
      return [];
    }
  },

  addNotificationListener(
    listener: (item: NativeNotificationItem) => void
  ): EventSubscription | null {
    if (!nativeModule || typeof nativeModule.addListener !== 'function') {
      return null;
    }
    return nativeModule.addListener('onNotificationReceived', listener);
  },
};
