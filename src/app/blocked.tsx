import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { DisplayText } from '@/components/display-text';
import { getMyBlocks, unblockPerson, type BlockedPerson } from '@/lib/chat-api';
import { messageFrom } from '@/lib/http';
import { STATUS_BAR, tc } from '@/lib/theme';
import { useLanguage } from '@/providers/language-provider';

const HAIRLINE = tc('rgba(255,255,255,0.07)');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

/** Members this person blocked in community chats, each with a button to unblock. Opened from Settings. */
export default function BlockedScreen() {
  const { t, language } = useLanguage();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [list, setList] = useState<BlockedPerson[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setList((await getMyBlocks()).blocks);
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const unblock = async (b: BlockedPerson) => {
    setBusyId(b.id);
    try {
      await unblockPerson(b.id);
      setList((prev) => (prev ? prev.filter((x) => x.id !== b.id) : prev));
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View className="flex-1" style={{ backgroundColor: tc('#000000') }}>
      <StatusBar style={STATUS_BAR} />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 80, width: '100%', maxWidth: 840, alignSelf: 'center' }}
        showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center gap-3 px-5 pb-2">
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            className="h-11 w-11 items-center justify-center rounded-full border border-white-a10 active:opacity-70">
            <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} tintColor={tc('white')} size={16} />
          </Pressable>
          <DisplayText className="flex-1 text-[30px] font-bold tracking-tight text-white">{t('ch.blocked')}</DisplayText>
        </View>
        <Text {...COMPACT_TEXT} className={`px-5 text-sm text-muted ${language === 'en' ? 'leading-5' : 'leading-6'}`}>
          {t('ch.blockedIntro')}
        </Text>

        <View className="px-5" style={{ marginTop: 20 }}>
          {list === null && !error ? <ActivityIndicator color={tc('#8fa396')} style={{ marginTop: 24 }} /> : null}
          {list?.length === 0 ? (
            <Text {...COMPACT_TEXT} className="py-10 text-center text-sm text-muted">
              {t('ch.blockedEmpty')}
            </Text>
          ) : null}
          {list?.map((b, i) => (
            <View key={b.id} className="min-h-16 flex-row items-center" style={{ gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: HAIRLINE }}>
              <Avatar name={b.name ?? t('ch.thisMember')} size={36} />
              <Text {...COMPACT_TEXT} numberOfLines={1} className="flex-1 text-base font-semibold text-white">
                {b.name ?? t('ch.formerMember')}
              </Text>
              <Pressable
                onPress={() => void unblock(b)}
                disabled={busyId === b.id}
                accessibilityRole="button"
                accessibilityLabel={`${t('ch.unblock')}: ${b.name ?? t('ch.formerMember')}`}
                className="min-h-10 justify-center rounded-full border border-white-a15 px-4 active:opacity-70">
                {busyId === b.id ? <ActivityIndicator color={tc('#ffffff')} /> : <Text {...COMPACT_TEXT} className="text-sm font-bold text-white">{t('ch.unblock')}</Text>}
              </Pressable>
            </View>
          ))}
          {error ? (
            <Text {...COMPACT_TEXT} accessibilityRole="alert" className="mt-4 text-center text-xs font-semibold" style={{ color: tc('#ff7a7a') }}>
              {error}
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
