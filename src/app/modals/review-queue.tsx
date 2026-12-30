import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CheckCircle2,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import {
  approveReviewedTransaction,
  createMerchantRule,
  deleteMerchantRule,
  deleteTransaction,
  getCategories,
  getMerchantRules,
  getReviewQueueTransactions,
} from '@/db/repository';
import type { TransactionWithMeta } from '@/db/types';
import { formatDateForMode } from '@/features/calendar/bsCalendar';
import { formatNpr } from '@/features/finance/currency';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

export default function ReviewQueueModal() {
  const { colors } = usePaisaPalTheme();
  const insets = useSafeAreaInsets();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);
  const revision = usePaisaPalStore((s) => s.revision);
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);

  const [selectedCategories, setSelectedCategories] = useState<
    Record<string, string>
  >({});
  const [rememberFlags, setRememberFlags] = useState<Record<string, boolean>>(
    {}
  );

  const reviewItems = useMemo(() => {
    void revision;
    return getReviewQueueTransactions();
  }, [revision]);

  const rules = useMemo(() => {
    void revision;
    return getMerchantRules();
  }, [revision]);

  const expenseCategories = useMemo(() => getCategories('EXPENSE'), []);
  const incomeCategories = useMemo(() => getCategories('INCOME'), []);

  const handleApprove = (tx: TransactionWithMeta) => {
    const chosenCat = selectedCategories[tx.id] ?? tx.categoryId;
    approveReviewedTransaction(tx.id, { categoryId: chosenCat });

    if (rememberFlags[tx.id] && chosenCat && tx.merchant.trim().length >= 2) {
      createMerchantRule(tx.merchant.trim(), chosenCat, tx.type);
    }
    bumpRevision();
  };

  const handleMarkTransfer = (tx: TransactionWithMeta) => {
    approveReviewedTransaction(tx.id, { type: 'TRANSFER', categoryId: null });
    bumpRevision();
  };

  const handleDeleteTx = (tx: TransactionWithMeta) => {
    deleteTransaction(tx.id);
    bumpRevision();
  };

  const handleDeleteRule = (ruleId: string, pattern: string) => {
    Alert.alert(`Remove rule for "${pattern}"?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          deleteMerchantRule(ruleId);
          bumpRevision();
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: insets.bottom + 36 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.sectionTitle, { color: colors.text }]}>
        Pending Review ({reviewItems.length})
      </Text>
      <Text style={[styles.sectionSub, { color: colors.textMuted }]}>
        Messages parsed via generic fallback or lower confidence appear here so
        you can verify categories and train custom rules.
      </Text>

      {reviewItems.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          <CheckCircle2 size={28} color={colors.gain} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            All caught up!
          </Text>
          <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
            Every parsed Nepali bank and e-wallet transaction has been verified.
          </Text>
        </View>
      ) : (
        reviewItems.map((tx) => {
          const cats =
            tx.type === 'INCOME' ? incomeCategories : expenseCategories;
          const activeCatId = selectedCategories[tx.id] ?? tx.categoryId ?? '';
          const remember = rememberFlags[tx.id] ?? false;

          return (
            <View
              key={tx.id}
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderSubtle,
                },
              ]}
            >
              <View style={styles.cardTop}>
                <View style={styles.cardTitleWrap}>
                  <Text style={[styles.merchant, { color: colors.text }]}>
                    {tx.merchant}
                  </Text>
                  <Text style={[styles.meta, { color: colors.textMuted }]}>
                    {tx.accountName} •{' '}
                    {formatDateForMode(tx.occurredAt, calendarMode, {
                      compact: true,
                      nepaliDigits,
                    })}{' '}
                    • {Math.round(tx.confidenceScore * 100)}% match
                  </Text>
                </View>
                <Text
                  style={[
                    styles.amount,
                    {
                      color:
                        tx.type === 'INCOME' ? colors.gain : colors.expense,
                    },
                  ]}
                >
                  {formatNpr(tx.amountPaisa, {
                    trimZeroDecimals: true,
                    nepaliDigits,
                  })}
                </Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.catStrip}
              >
                {cats.map((c) => {
                  const active = activeCatId === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() =>
                        setSelectedCategories((prev) => ({
                          ...prev,
                          [tx.id]: c.id,
                        }))
                      }
                      style={[
                        styles.catPill,
                        {
                          backgroundColor: active
                            ? colors.primary
                            : colors.surfaceMuted,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.catPillText,
                          { color: active ? '#FFFFFF' : colors.textSecondary },
                        ]}
                      >
                        {c.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.rememberRow}>
                <View style={styles.rememberLeft}>
                  <Sparkles size={14} color={colors.accentGold} />
                  <Text
                    style={[
                      styles.rememberText,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Always categorize &ldquo;{tx.merchant}&rdquo; this way
                  </Text>
                </View>
                <Switch
                  value={remember}
                  onValueChange={(val) =>
                    setRememberFlags((prev) => ({ ...prev, [tx.id]: val }))
                  }
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <View style={styles.actions}>
                <Pressable
                  onPress={() => handleApprove(tx)}
                  style={[styles.btn, { backgroundColor: colors.primary }]}
                >
                  <Text style={styles.btnPrimaryText}>Approve</Text>
                </Pressable>
                <Pressable
                  onPress={() => handleMarkTransfer(tx)}
                  style={[
                    styles.btn,
                    { backgroundColor: colors.transferSoft },
                  ]}
                >
                  <Text style={[styles.btnText, { color: colors.transfer }]}>
                    Self-Transfer
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => handleDeleteTx(tx)}
                  style={[
                    styles.iconBtn,
                    { backgroundColor: colors.expenseSoft },
                  ]}
                >
                  <Trash2 size={16} color={colors.expense} />
                </Pressable>
              </View>
            </View>
          );
        })
      )}

      {/* Trained Custom Merchant Rules */}
      <Text
        style={[
          styles.sectionTitle,
          { color: colors.text, marginTop: 14 },
        ]}
      >
        Your Trained Merchant Rules ({rules.length})
      </Text>
      {rules.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          <Text style={[styles.emptySub, { color: colors.textMuted }]}>
            No custom rules saved yet. Toggle &ldquo;Always categorize&rdquo;
            when reviewing an alert to teach PaisaPal your preferred merchants.
          </Text>
        </View>
      ) : (
        rules.map((rule) => (
          <View
            key={rule.id}
            style={[
              styles.ruleRow,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderSubtle,
              },
            ]}
          >
            <View style={styles.cardTitleWrap}>
              <Text style={[styles.merchant, { color: colors.text }]}>
                &ldquo;{rule.matchPattern}&rdquo;
              </Text>
              <Text style={[styles.meta, { color: colors.textMuted }]}>
                → {rule.categoryName ?? rule.targetType} ({rule.targetType})
              </Text>
            </View>
            <Pressable
              onPress={() => handleDeleteRule(rule.id, rule.matchPattern)}
              hitSlop={8}
            >
              <Trash2 size={16} color={colors.textMuted} />
            </Pressable>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: SPACING.lg,
    paddingBottom: 40,
    gap: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  sectionSub: { fontSize: 12, lineHeight: 17, marginBottom: 4 },
  emptyCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  emptySub: { fontSize: 12, textAlign: 'center', lineHeight: 17 },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 10,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  cardTitleWrap: { flex: 1, gap: 2 },
  merchant: { fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 11 },
  amount: { fontSize: 15, fontWeight: '800' },
  catStrip: { gap: 6 },
  catPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  catPillText: { fontSize: 11, fontWeight: '700' },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rememberLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  rememberText: { fontSize: 12, flex: 1 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  btn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  btnPrimaryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  btnText: { fontSize: 13, fontWeight: '700' },
  iconBtn: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.md,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
});
