import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NEPALI_PROVIDER_PRESETS } from '@/db/presets';
import { createAccount } from '@/db/repository';
import type { NepaliProviderPreset } from '@/db/types';
import type { AccountType } from '@/features/finance/analytics';
import { parseAmountToPaisa } from '@/features/finance/currency';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

export default function AddAccountModal() {
  const { colors } = usePaisaPalTheme();
  const insets = useSafeAreaInsets();
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);

  const [type, setType] = useState<AccountType>('BANK');
  const [name, setName] = useState('');
  const [providerCode, setProviderCode] = useState('CUSTOM');
  const [color, setColor] = useState('#0F766E');
  const [maskedNumber, setMaskedNumber] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');

  const filteredPresets = NEPALI_PROVIDER_PRESETS.filter(
    (p) => p.type === type
  );

  const handleSelectPreset = (preset: NepaliProviderPreset) => {
    setName(preset.name);
    setProviderCode(preset.code);
    setColor(preset.color);
    setType(preset.type);
  };

  const handleSave = () => {
    if (!name.trim()) {
      Alert.alert('Account Name Required', 'Select a bank/wallet or enter a name.');
      return;
    }

    const balancePaisa = openingBalance.trim()
      ? parseAmountToPaisa(openingBalance)
      : 0;

    if (balancePaisa === null) {
      Alert.alert('Invalid Balance', 'Enter a valid NPR opening balance.');
      return;
    }

    createAccount({
      name: name.trim(),
      type,
      providerCode,
      maskedNumber: maskedNumber.trim() || null,
      balancePaisa,
      color,
    });

    bumpRevision();
    router.back();
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior="padding"
      keyboardVerticalOffset={
        Platform.OS === 'ios' ? insets.top + 44 : insets.top + 56
      }
    >
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 36 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          Vault Type
        </Text>
        <View style={styles.typeRow}>
          {(
            [
              { key: 'BANK', label: 'Nepali Bank' },
              { key: 'EWALLET', label: 'E-Wallet' },
              { key: 'CASH', label: 'Cash' },
            ] as const
          ).map((item) => {
            const active = type === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => {
                  setType(item.key);
                  setProviderCode('CUSTOM');
                }}
                style={[
                  styles.typeBtn,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.borderSubtle,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.typeBtnText,
                    { color: active ? '#FFFFFF' : colors.textSecondary },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Quick Presets */}
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          Quick Pick Popular Nepali Providers
        </Text>
        <View style={styles.presetGrid}>
          {filteredPresets.map((preset) => {
            const active = providerCode === preset.code;
            return (
              <Pressable
                key={preset.code}
                onPress={() => handleSelectPreset(preset)}
                style={[
                  styles.presetChip,
                  {
                    backgroundColor: active ? preset.color : colors.surface,
                    borderColor: active ? preset.color : colors.borderSubtle,
                  },
                ]}
              >
                <View
                  style={[
                    styles.presetDot,
                    { backgroundColor: active ? '#FFFFFF' : preset.color },
                  ]}
                />
                <Text
                  style={[
                    styles.presetText,
                    { color: active ? '#FFFFFF' : colors.text },
                  ]}
                >
                  {preset.name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.textSecondary }]}>
          Display Name
        </Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="e.g. Nabil Savings, eSewa Personal"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderSubtle,
              color: colors.text,
            },
          ]}
        />

        <Text style={[styles.label, { color: colors.textSecondary }]}>
          Last 4 Digits / Wallet Handle (Optional)
        </Text>
        <TextInput
          value={maskedNumber}
          onChangeText={setMaskedNumber}
          placeholder="e.g. 4821 or 9841****89"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderSubtle,
              color: colors.text,
            },
          ]}
        />

        <Text style={[styles.label, { color: colors.textSecondary }]}>
          Current Balance (NPR)
        </Text>
        <TextInput
          value={openingBalance}
          onChangeText={setOpeningBalance}
          placeholder="0.00"
          placeholderTextColor={colors.textMuted}
          keyboardType="decimal-pad"
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderSubtle,
              color: colors.text,
            },
          ]}
        />

        <Pressable
          onPress={handleSave}
          style={[styles.saveBtn, { backgroundColor: colors.primary }]}
        >
          <Text style={styles.saveBtnText}>Add Vault</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    padding: SPACING.lg,
    paddingBottom: 40,
    gap: 12,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  typeBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  typeBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  presetDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  presetText: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    height: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  saveBtn: {
    marginTop: 12,
    paddingVertical: 15,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
