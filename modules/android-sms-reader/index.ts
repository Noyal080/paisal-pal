import { Linking, PermissionsAndroid, Platform } from 'react-native';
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

export type SmsPermissionRequestStatus =
  | 'granted'
  | 'denied'
  | 'never_ask_again'
  | 'unavailable';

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

  async requestPermissionsDetailedAsync(): Promise<SmsPermissionRequestStatus> {
    if (Platform.OS !== 'android' || !nativeModule) return 'unavailable';
    if (this.hasPermissions()) return 'granted';

    try {
      const result = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.READ_SMS,
        PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
      ]);
      const readStatus = result[PermissionsAndroid.PERMISSIONS.READ_SMS];
      const receiveStatus = result[PermissionsAndroid.PERMISSIONS.RECEIVE_SMS];

      if (
        readStatus === PermissionsAndroid.RESULTS.GRANTED &&
        receiveStatus === PermissionsAndroid.RESULTS.GRANTED
      ) {
        return 'granted';
      }

      if (
        readStatus === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ||
        receiveStatus === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
      ) {
        return 'never_ask_again';
      }

      return 'denied';
    } catch {
      return 'denied';
    }
  },

  async requestPermissionsAsync(): Promise<boolean> {
    const status = await this.requestPermissionsDetailedAsync();
    return status === 'granted';
  },

  async openAppSettingsAsync(): Promise<void> {
    try {
      await Linking.openSettings();
    } catch {
      // Ignore if settings cannot be opened on unsupported platforms
    }
  },

  async readInboxMessagesAsync(
    sinceTimestampMs: number,
    limit = 500,
    offset = 0
  ): Promise<NativeSmsItem[]> {
    if (!nativeModule || !this.hasPermissions()) return [];
    return nativeModule.readInboxMessagesAsync(sinceTimestampMs, limit, offset);
  },

  startListening(): boolean {
    if (!nativeModule || !this.hasPermissions()) return false;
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
