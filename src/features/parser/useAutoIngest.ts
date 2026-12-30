import { useEffect } from 'react';
import { AppState } from 'react-native';
import { AndroidNotificationListener } from '@modules/android-notification-listener';
import { AndroidSmsReader } from '@modules/android-sms-reader';
import {
  getMerchantRules,
  getPreference,
  setPreference,
} from '@/db/repository';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { deduplicateAndPairBatch } from './deduplicator';
import {
  ingestRawMessages,
  persistParsedBatch,
  type IngestReport,
} from './ingestService';
import { parseFinancialMessage } from './pipeline';
import { DEFAULT_ALLOWED_NOTIFICATION_PACKAGES } from './providers/registry';
import type { ParsedTransactionCandidate, RawFinancialMessage } from './types';

const LAST_SMS_SYNC_KEY = 'last_sms_sync_ms';

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function emptyReport(durationMs = 0): IngestReport {
  return {
    scanned: 0,
    imported: 0,
    duplicatesSkipped: 0,
    otpIgnored: 0,
    nonTxIgnored: 0,
    transfersPaired: 0,
    needsReviewCount: 0,
    accountsDetected: [],
    durationMs,
  };
}

/**
 * Paginated, chunk-yielding historical Android SMS inbox scan designed for
 * large inboxes (1,000–5,000+ alerts) without freezing React Native animations.
 * Safely guards permission before reading the inbox.
 */
export async function scanHistoricalSmsAsync(
  daysBack: number | null,
  onProgress?: (scannedSoFar: number, stage?: string) => void
): Promise<IngestReport> {
  const startedAt = Date.now();
  if (!AndroidSmsReader.isAvailable() || !AndroidSmsReader.hasPermissions()) {
    return emptyReport(0);
  }

  const sinceMs =
    daysBack !== null ? Date.now() - daysBack * 24 * 60 * 60 * 1000 : 0;

  return scanSmsSinceTimestampAsync(sinceMs, 5000, startedAt, onProgress);
}

/**
 * Lightweight incremental SMS catch-up that scans only messages received since
 * the last sync (with a 5-minute overlap safety buffer) so SMS received while
 * the app was closed are automatically captured on launch or foreground resume.
 */
export async function syncMissedSmsSinceLastCheckAsync(): Promise<IngestReport> {
  const startedAt = Date.now();
  if (!AndroidSmsReader.isAvailable() || !AndroidSmsReader.hasPermissions()) {
    return emptyReport(0);
  }

  const savedRaw = getPreference(LAST_SMS_SYNC_KEY);
  const savedMs = savedRaw ? Number(savedRaw) : 0;
  const fallbackWindowMs = 24 * 60 * 60 * 1000;
  const overlapMs = 5 * 60 * 1000;
  const sinceMs =
    savedMs > 0 ? Math.max(0, savedMs - overlapMs) : startedAt - fallbackWindowMs;

  return scanSmsSinceTimestampAsync(sinceMs, 400, startedAt);
}

async function scanSmsSinceTimestampAsync(
  sinceMs: number,
  maxTotal: number,
  startedAt: number,
  onProgress?: (scannedSoFar: number, stage?: string) => void
): Promise<IngestReport> {
  const allRaw: RawFinancialMessage[] = [];
  const pageSize = 250;
  let offset = 0;

  while (offset < maxTotal) {
    const batch = await AndroidSmsReader.readInboxMessagesAsync(
      sinceMs,
      Math.min(pageSize, maxTotal - offset),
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
    onProgress?.(allRaw.length, 'Reading SMS inbox...');
    await yieldToEventLoop();

    if (batch.length < pageSize) break;
  }

  setPreference(LAST_SMS_SYNC_KEY, String(Date.now()));

  if (allRaw.length === 0) {
    return emptyReport(Math.max(0, Date.now() - startedAt));
  }

  // Parse in cooperative chunks of 300 messages so large inboxes stay 60fps responsive
  const customRules = getMerchantRules();
  const parsed: ParsedTransactionCandidate[] = [];
  let otpIgnored = 0;
  let nonTxIgnored = 0;
  const chunkSize = 300;

  for (let i = 0; i < allRaw.length; i += chunkSize) {
    const end = Math.min(allRaw.length, i + chunkSize);
    for (let j = i; j < end; j++) {
      const outcome = parseFinancialMessage(allRaw[j], customRules);
      if (outcome.status === 'PARSED') {
        parsed.push(outcome.candidate);
      } else if (outcome.reason === 'OTP_OR_SENSITIVE') {
        otpIgnored += 1;
      } else {
        nonTxIgnored += 1;
      }
    }
    onProgress?.(end, 'Parsing & filtering alerts...');
    if (end < allRaw.length) {
      await yieldToEventLoop();
    }
  }

  onProgress?.(allRaw.length, 'Deduplicating & saving vault...');
  await yieldToEventLoop();

  const { candidates, duplicatesRemoved, transfersPaired } =
    deduplicateAndPairBatch(parsed);

  return persistParsedBatch(
    allRaw.length,
    {
      candidates,
      otpIgnored,
      nonTxIgnored,
      duplicatesInBatch: duplicatesRemoved,
      transfersPaired,
    },
    startedAt
  );
}

/**
 * Drains any buffered Android bank/e-wallet notifications captured while the app was closed.
 */
export function drainBufferedNotifications(): IngestReport {
  if (
    !AndroidNotificationListener.isAvailable() ||
    !AndroidNotificationListener.isEnabled()
  ) {
    return emptyReport(0);
  }

  const pending = AndroidNotificationListener.drainPendingNotifications();
  if (pending.length === 0) {
    return emptyReport(0);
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
 * capture active whenever permissions are granted, and automatically re-attaches
 * listeners right after permissions are granted without requiring an app restart.
 */
export function useAutoIngest(enabled: boolean): void {
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);
  const permissionsTick = usePaisaPalStore((s) => s.permissionsTick);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let smsSub: ReturnType<typeof AndroidSmsReader.addSmsListener> = null;

    const attachSmsListenerIfPermitted = () => {
      if (smsSub !== null) return;
      if (AndroidSmsReader.isAvailable() && AndroidSmsReader.hasPermissions()) {
        AndroidSmsReader.startListening();
        smsSub = AndroidSmsReader.addSmsListener((sms) => {
          setPreference(LAST_SMS_SYNC_KEY, String(Date.now()));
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
    };

    const runIncrementalCatchUp = async () => {
      const notifReport = drainBufferedNotifications();
      const smsReport = await syncMissedSmsSinceLastCheckAsync();
      if (
        !cancelled &&
        (notifReport.imported > 0 ||
          notifReport.transfersPaired > 0 ||
          smsReport.imported > 0 ||
          smsReport.transfersPaired > 0)
      ) {
        bumpRevision();
      }
    };

    // 1. Configure whitelisted Nepali bank & e-wallet packages for NotificationListenerService
    if (AndroidNotificationListener.isAvailable()) {
      AndroidNotificationListener.setAllowedPackages(
        DEFAULT_ALLOWED_NOTIFICATION_PACKAGES
      );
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

    // 3. Attach live SMS listener if already granted & run incremental catch-up
    attachSmsListenerIfPermitted();
    void runIncrementalCatchUp();

    // 4. On foreground return, re-check permissions (e.g. user enabled them in Settings) & catch up
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        attachSmsListenerIfPermitted();
        void runIncrementalCatchUp();
      }
    });

    return () => {
      cancelled = true;
      notifSub?.remove();
      smsSub?.remove();
      appStateSub.remove();
      AndroidSmsReader.stopListening();
    };
  }, [enabled, permissionsTick, bumpRevision]);
}
