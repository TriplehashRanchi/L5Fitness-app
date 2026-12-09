import { useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { NameSheet } from '@/components/community/name-sheet';
import { messageFrom } from '@/lib/http';
import { getCommunity, setCommunityName } from '@/lib/together-api';
import { useT } from '@/providers/language-provider';
import { tc } from '@/lib/theme';

const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

/** The name others see in communities, changed from Profile. Shows only once the member has one. */
export function CommunityNameRow() {
  const t = useT();
  const [name, setName] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      // Without a connection the row just stays as it was.
      getCommunity()
        .then((hub) => setName(hub.profile?.displayName ?? null))
        .catch(() => {});
    }, [])
  );

  if (!name) return null;

  const save = async (next: string) => {
    setBusy(true);
    setError(null);
    try {
      const { profile } = await setCommunityName(next, true);
      setName(profile.displayName);
      setEditing(false);
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Pressable
        onPress={() => {
          setError(null);
          setEditing(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${t('ch.yourName')}. ${name}`}
        className="flex-row items-center active:opacity-70"
        style={{ gap: 12, minHeight: 60, borderTopWidth: 1, borderTopColor: tc('rgba(255,255,255,0.07)') }}>
        <SymbolView name={{ ios: 'person.text.rectangle', android: 'badge', web: 'badge' }} tintColor={tc('#3ddc68')} size={20} />
        <View className="flex-1">
          <Text {...COMPACT_TEXT} className="font-bold text-white" style={{ fontSize: 15 }}>
            {t('ch.yourName')}
          </Text>
          <Text {...COMPACT_TEXT} className="text-muted" style={{ fontSize: 12, marginTop: 1 }}>
            {name}
          </Text>
        </View>
        <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={tc('#5b6b61')} size={14} />
      </Pressable>
      <NameSheet
        key={editing ? 'edit' : 'closed'}
        visible={editing}
        initial={name}
        title={t('ch.yourName')}
        confirmLabel={t('ch.save')}
        needAgree={false}
        busy={busy}
        error={error}
        onSubmit={(next) => void save(next)}
        onCancel={() => setEditing(false)}
      />
    </>
  );
}
