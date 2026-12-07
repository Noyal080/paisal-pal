import { useEffect } from 'react';
import { AppState } from 'react-native';
import { AndroidNotificationListener } from '@modules/android-notification-listener';
import { AndroidSmsReader } from '@modules/android-sms-reader';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { ingestRawMessages, type IngestReport } from './ingestService';
import { DEFAULT_ALLOWED_NOTIFICATION_PACKAGES } from './providers/registry';
import type { RawFinancialMessage } from './types';

/**
 * Paginated historical Android SMS inbox scan with progress callback.
 */
export async function scanHistoricalSmsAsync(
  daysBack: number | null,
  onProgress?: (scannedSoFar: number) => void
): Promise<IngestReport> {
  const sinceMs =
    daysBack !== null ? Date.now() - daysBack * 24 * 60 * 60 * 1000 : 0;

  const allRaw: RawFinancialMessage[] = [];
  const pageSize = 250;
  let offset = 0;
  const maxTotal = 3000;

  while (offset < maxTotal) {
    const batch = await AndroidSmsReader.readInboxMessagesAsync(
      sinceMs,
      pageSize,
      offset
    );
    if (batch.length === 0) break;

    for (const item of batch) {
      allRaw.push({
        id: item.id,
        sender: item.sender,
        body: item.body,
        receivedAt: item.receivedAt,
        source: 'SMS',
      });
    }

    offset += batch.length;
    onProgress?.(allRaw.length);

    if (batch.length < pageSize) break;
  }

  return ingestRawMessages(allRaw);
}

/**
 * Drains any buffered Android bank/e-wallet notifications captured while the app was closed.
 */
export function drainBufferedNotifications(): IngestReport {
  if (
    !AndroidNotificationListener.isAvailable() ||
    !AndroidNotificationListener.isEnabled()
  ) {
    return {
      scanned: 0,
      imported: 0,
      duplicatesSkipped: 0,
      otpIgnored: 0,
      nonTxIgnored: 0,
      transfersPaired: 0,
      needsReviewCount: 0,
      accountsDetected: [],
    };
  }

  const pending = AndroidNotificationListener.drainPendingNotifications();
  if (pending.length === 0) {
    return {
      scanned: 0,
      imported: 0,
      duplicatesSkipped: 0,
      otpIgnored: 0,
      nonTxIgnored: 0,
      transfersPaired: 0,
      needsReviewCount: 0,
      accountsDetected: [],
    };
  }

  const rawMessages: RawFinancialMessage[] = pending.map((item) => ({
    id: item.id,
    sender: item.title || item.packageName,
    packageName: item.packageName,
    title: item.title,
    body: item.body,
    receivedAt: item.receivedAt,
    source: 'NOTIFICATION',
  }));

  return ingestRawMessages(rawMessages);
}

/**
 * Root-level hook that keeps real-time Android SMS & e-wallet push notification
 * capture active whenever permissions are granted.
 */
export function useAutoIngest(enabled: boolean): void {
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);

  useEffect(() => {
    if (!enabled) return;

    // 1. Configure whitelisted Nepali bank & e-wallet packages for NotificationListenerService
    if (AndroidNotificationListener.isAvailable()) {
      AndroidNotificationListener.setAllowedPackages(
        DEFAULT_ALLOWED_NOTIFICATION_PACKAGES
      );
      const initialDrain = drainBufferedNotifications();
      if (initialDrain.imported > 0 || initialDrain.transfersPaired > 0) {
        bumpRevision();
      }
    }

    // 2. Subscribe to live Android push notifications
    const notifSub = AndroidNotificationListener.addNotificationListener(
      (item) => {
        const report = ingestRawMessages([
          {
            id: item.id,
            sender: item.title || item.packageName,
            packageName: item.packageName,
            title: item.title,
            body: item.body,
            receivedAt: item.receivedAt,
            source: 'NOTIFICATION',
          },
        ]);
        if (report.imported > 0 || report.transfersPaired > 0) {
          bumpRevision();
        }
      }
    );

    // 3. Subscribe to live Android incoming SMS if permissions are granted
    let smsSub: ReturnType<typeof AndroidSmsReader.addSmsListener> = null;
    if (AndroidSmsReader.isAvailable() && AndroidSmsReader.hasPermissions()) {
      AndroidSmsReader.startListening();
      smsSub = AndroidSmsReader.addSmsListener((sms) => {
        const report = ingestRawMessages([
          {
            id: sms.id,
            sender: sms.sender,
            body: sms.body,
            receivedAt: sms.receivedAt,
            source: 'SMS',
          },
        ]);
        if (report.imported > 0 || report.transfersPaired > 0) {
          bumpRevision();
        }
      });
    }

    // 4. Drain buffered notifications whenever returning to foreground
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        const report = drainBufferedNotifications();
        if (report.imported > 0 || report.transfersPaired > 0) {
          bumpRevision();
        }
      }
    });

    return () => {
      notifSub?.remove();
      smsSub?.remove();
      appStateSub.remove();
      AndroidSmsReader.stopListening();
    };
  }, [enabled, bumpRevision]);
}
