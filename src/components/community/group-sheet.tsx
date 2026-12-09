import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import type { GroupChatMode, GroupInput } from '@/lib/chat-api';
import { useT } from '@/providers/language-provider';
import { tc } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const BAD = tc('#ff7a7a');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

/** One of the "who can write" choices. */
function Choice({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      className="min-h-11 flex-1 items-center justify-center rounded-full px-3 active:opacity-70"
      style={{ backgroundColor: on ? tc('#ffffff') : 'transparent', borderWidth: on ? 0 : 1, borderColor: tc('rgba(255,255,255,0.18)') }}>
      <Text {...COMPACT_TEXT} className="text-center text-sm font-bold" style={{ color: on ? tc('#050a07') : tc('#ffffff') }}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Adds a group to a community, or changes one: its name, what it is for, and who may write (everyone, or only
 * the team). An existing group can also be deleted from here. The keyboard never covers a box.
 */
export function GroupSheet({
  visible,
  initial,
  busy,
  error,
  onSave,
  onDelete,
  onCancel,
}: {
  visible: boolean;
  /** The group being changed; null to add one. */
  initial: GroupInput | null;
  busy: boolean;
  error: string | null;
  onSave: (g: GroupInput) => void;
  onDelete?: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  // Starts from `initial` each time it opens: the caller gives it a new `key` per opening.
  const [name, setName] = useState(initial?.name ?? '');
  const [about, setAbout] = useState(initial?.description ?? '');
  const [mode, setMode] = useState<GroupChatMode>(initial?.chatMode ?? 'everyone');
  const ok = name.trim().length >= 1;
  const save = () => ok && !busy && onSave({ name: name.trim(), description: about.trim() || null, chatMode: mode });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 bg-black-a70">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32 }}>
          <View accessibilityViewIsModal className="w-full max-w-[420px] self-center rounded-3xl bg-card p-6">
            <Text {...COMPACT_TEXT} accessibilityRole="header" className="text-lg font-black text-white">
              {initial ? t('ch.editGroup') : t('ch.newGroup')}
            </Text>

            <Text {...COMPACT_TEXT} className="mb-2 mt-4 text-sm font-semibold text-white">
              {t('ch.groupName')}
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              maxLength={40}
              autoCapitalize="sentences"
              autoFocus={!initial}
              placeholder={t('ch.groupNamePh')}
              placeholderTextColor={tc('#6f8577')}
              selectionColor={BRAND}
              cursorColor={BRAND}
              accessibilityLabel={t('ch.groupName')}
              maxFontSizeMultiplier={1.4}
              returnKeyType="next"
              className="rounded-xl border border-white-a10 bg-white-a5 px-4 text-base text-white"
              style={{ minHeight: 52 }}
            />

            <Text {...COMPACT_TEXT} className="mb-2 mt-4 text-sm font-semibold text-white">
              {t('ch.groupAbout')}
            </Text>
            <TextInput
              value={about}
              onChangeText={setAbout}
              maxLength={200}
              multiline
              selectionColor={BRAND}
              cursorColor={BRAND}
              accessibilityLabel={t('ch.groupAbout')}
              maxFontSizeMultiplier={1.4}
              className="rounded-xl border border-white-a10 bg-white-a5 px-4 py-3 text-base text-white"
              style={{ minHeight: 76, textAlignVertical: 'top' }}
            />

            <Text {...COMPACT_TEXT} className="mb-2 mt-4 text-sm font-semibold text-white">
              {t('ch.whoWrites')}
            </Text>
            <View accessibilityRole="radiogroup" className="flex-row" style={{ gap: 8 }}>
              <Choice on={mode === 'everyone'} label={t('ch.writeEveryone')} onPress={() => setMode('everyone')} />
              <Choice on={mode === 'staff'} label={t('ch.writeTeam')} onPress={() => setMode('staff')} />
            </View>

            {error ? (
              <Text {...COMPACT_TEXT} accessibilityRole="alert" className="mt-3 text-sm font-semibold" style={{ color: BAD }}>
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
                onPress={save}
                disabled={busy || !ok}
                accessibilityRole="button"
                accessibilityState={{ disabled: busy || !ok }}
                className="flex-1 items-center justify-center rounded-full px-3 py-3 active:opacity-80"
                style={{ backgroundColor: ok ? BRAND : tc('rgba(255,255,255,0.1)') }}>
                {busy ? (
                  <ActivityIndicator color={tc('#050a07')} />
                ) : (
                  <Text {...COMPACT_TEXT} className="text-center font-bold" style={{ color: ok ? tc('#050a07') : tc('#8fa396') }}>
                    {t('ch.save')}
                  </Text>
                )}
              </Pressable>
            </View>

            {onDelete ? (
              <Pressable onPress={onDelete} disabled={busy} accessibilityRole="button" className="mt-3 min-h-11 items-center justify-center active:opacity-70">
                <Text {...COMPACT_TEXT} className="font-bold" style={{ color: BAD }}>
                  {t('ch.delete')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
