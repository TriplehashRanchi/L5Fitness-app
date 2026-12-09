import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';

import { useT } from '@/providers/language-provider';
import { tc } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

/**
 * Asks for the community name (and, the first time, the agreement to be shown by it). Used when joining or
 * accepting an invitation without a name yet, and to change the name. The keyboard never covers the box.
 */
export function NameSheet({
  visible,
  initial,
  title,
  confirmLabel,
  needAgree,
  busy,
  error,
  onSubmit,
  onCancel,
}: {
  visible: boolean;
  initial: string;
  title: string;
  confirmLabel: string;
  /** Show the agreement line: the confirm button also means "I agree". */
  needAgree: boolean;
  busy: boolean;
  error: string | null;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}) {
  const t = useT();
  // Starts from `initial` each time it opens: the caller gives it a new `key` per opening.
  const [name, setName] = useState(initial);
  const ok = name.trim().length >= 2;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 items-center justify-center bg-black-a70 px-6">
        <View accessibilityViewIsModal className="w-full max-w-[420px] rounded-3xl bg-card p-6">
          <Text {...COMPACT_TEXT} accessibilityRole="header" className="text-lg font-black text-white">
            {title}
          </Text>
          <Text {...COMPACT_TEXT} className="mb-2 mt-4 text-sm font-semibold text-white">
            {t('care.communityName')}
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={24}
            autoCapitalize="words"
            autoFocus
            placeholder={t('care.communityNickname')}
            placeholderTextColor={tc('#6f8577')}
            selectionColor={BRAND}
            cursorColor={BRAND}
            accessibilityLabel={t('care.communityName')}
            maxFontSizeMultiplier={1.4}
            returnKeyType="done"
            onSubmitEditing={() => ok && !busy && onSubmit(name.trim())}
            className="rounded-xl border border-white-a10 bg-white-a5 px-4 text-base text-white"
            style={{ minHeight: 52 }}
          />
          <Text {...COMPACT_TEXT} className="mt-3 text-xs leading-5 text-muted">
            {needAgree ? t('ch.agreeNote') : t('ch.yourNameNote')}
          </Text>
          {error ? (
            <Text {...COMPACT_TEXT} accessibilityRole="alert" className="mt-3 text-sm font-semibold" style={{ color: tc('#ff7a7a') }}>
              {error}
            </Text>
          ) : null}
          <View className="mt-6 flex-row gap-3">
            <Pressable onPress={onCancel} disabled={busy} accessibilityRole="button" className="flex-1 items-center justify-center rounded-full border border-white-a15 px-3 py-3 active:opacity-70">
              <Text {...COMPACT_TEXT} className="text-center font-bold text-white">
                {t('common.cancel')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onSubmit(name.trim())}
              disabled={busy || !ok}
              accessibilityRole="button"
              accessibilityState={{ disabled: busy || !ok }}
              className="flex-1 items-center justify-center rounded-full px-3 py-3 active:opacity-80"
              style={{ backgroundColor: ok ? BRAND : tc('rgba(255,255,255,0.1)') }}>
              {busy ? (
                <ActivityIndicator color={tc('#050a07')} />
              ) : (
                <Text {...COMPACT_TEXT} className="text-center font-bold" style={{ color: ok ? tc('#050a07') : tc('#8fa396') }}>
                  {confirmLabel}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
