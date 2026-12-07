import { PermissionsAndroid, Platform } from 'react-native';
import {
  requireOptionalNativeModule,
  type EventSubscription,
} from 'expo-modules-core';

export interface NativeSmsItem {
  id: string;
  sender: string;
  body: string;
  receivedAt: number;
}

interface AndroidSmsReaderNativeModule {
  hasSmsPermissions(): boolean;
  readInboxMessagesAsync(
    sinceTimestampMs: number,
    limit: number,
    offset: number
  ): Promise<NativeSmsItem[]>;
  startListening(): boolean;
  stopListening(): void;
  addListener?(
    eventName: 'onSmsReceived',
    listener: (event: NativeSmsItem) => void
  ): EventSubscription;
}

const nativeModule =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<AndroidSmsReaderNativeModule>(
        'AndroidSmsReader'
      )
    : null;

export const AndroidSmsReader = {
  isAvailable(): boolean {
    return Platform.OS === 'android' && nativeModule !== null;
  },

  hasPermissions(): boolean {
    if (!nativeModule) return false;
    try {
      return nativeModule.hasSmsPermissions();
    } catch {
      return false;
    }
  },

  async requestPermissionsAsync(): Promise<boolean> {
    if (Platform.OS !== 'android') return false;
    try {
      const result = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.READ_SMS,
        PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
      ]);
      return (
        result[PermissionsAndroid.PERMISSIONS.READ_SMS] ===
          PermissionsAndroid.RESULTS.GRANTED &&
        result[PermissionsAndroid.PERMISSIONS.RECEIVE_SMS] ===
          PermissionsAndroid.RESULTS.GRANTED
      );
    } catch {
      return false;
    }
  },

  async readInboxMessagesAsync(
    sinceTimestampMs: number,
    limit = 500,
    offset = 0
  ): Promise<NativeSmsItem[]> {
    if (!nativeModule) return [];
    return nativeModule.readInboxMessagesAsync(sinceTimestampMs, limit, offset);
  },

  startListening(): boolean {
    if (!nativeModule) return false;
    return nativeModule.startListening();
  },

  stopListening(): void {
    nativeModule?.stopListening();
  },

  addSmsListener(
    listener: (sms: NativeSmsItem) => void
  ): EventSubscription | null {
    if (!nativeModule || typeof nativeModule.addListener !== 'function') {
      return null;
    }
    return nativeModule.addListener('onSmsReceived', listener);
  },
};
