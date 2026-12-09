import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatRow, SymbolPicture } from '@/components/chat/chat-row';
import { DisplayText } from '@/components/display-text';
import { getStaffGroups, type StaffGroup } from '@/lib/chat-api';
import { messageFrom } from '@/lib/http';
import { useLanguage } from '@/providers/language-provider';
import { tc, STATUS_BAR } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const REFRESH_MS = 20_000;
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

/** For dietitians and the admin: the communities they run. Each opens its page: its groups (each a chat), requests and members. */
export default function StaffGroupsScreen() {
  const { t, language } = useLanguage();
  const indic = language !== 'en';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [groups, setGroups] = useState<StaffGroup[] | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const out = await getStaffGroups();
      setGroups(out.groups);
      setIsAdmin(out.canCreate);
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      const id = setInterval(refresh, REFRESH_MS);
      return () => clearInterval(id);
    }, [refresh])
  );

  const preview = (g: StaffGroup) => {
    const last = g.last;
    if (!last) return [t('ch.members', { n: g.members }), t(g.groupCount === 1 ? 'ch.groupCountOne' : 'ch.groupCountMany', { n: g.groupCount })].join(' · ');
    const who = last.mine ? null : last.from === 'admin' ? t('ch.staffTeam') : (last.name ?? t('ch.formerMember'));
    const line = who ? t('ch.someone', { name: who, text: last.body }) : t('ch.you', { text: last.body });
    return last.group ? t('ch.inGroup', { group: last.group, text: line }) : line;
  };

  return (
    <View className="flex-1" style={{ backgroundColor: tc('#000000') }}>
      <StatusBar style={STATUS_BAR} />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24, paddingHorizontal: 20, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.back')} className="-ml-3 h-11 w-11 items-center justify-center active:opacity-60">
          <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} tintColor={tc('white')} size={18} />
        </Pressable>
        <DisplayText {...COMPACT_TEXT} accessibilityRole="header" className="mt-2 text-[30px] leading-9 tracking-tight text-white" style={indic ? { lineHeight: 44 } : undefined}>
          {t('ch.groups')}
        </DisplayText>
        <Text {...COMPACT_TEXT} className="mt-1 text-sm text-muted">
          {isAdmin ? t('ch.groupsSub') : t('ch.groupsHosted')}
        </Text>

        <View style={{ marginTop: 12 }}>
          {groups === null ? (
            error ? (
              <Text {...COMPACT_TEXT} className="py-10 text-center text-sm text-muted">
                {error}
              </Text>
            ) : (
              <ActivityIndicator color={BRAND} style={{ marginTop: 40 }} />
            )
          ) : groups.length === 0 ? (
            <Text {...COMPACT_TEXT} className="py-10 text-center text-sm text-muted">
              {isAdmin ? t('ch.groupsNone') : t('ch.groupsNoneHosted')}
            </Text>
          ) : (
            groups.map((g, i) => {
              const sub = g.requests ? t('ch.requestsCount', { n: g.requests }) : preview(g);
              return (
              <ChatRow
                key={g.id}
                first={i === 0}
                title={g.name}
                subtitle={sub}
                at={g.last?.createdAt}
                unread={g.requests}
                label={`${g.name}. ${sub}`}
                onPress={() => router.push({ pathname: '/community/manage/[id]', params: { id: g.id } })}
                picture={<SymbolPicture name={{ ios: 'person.3.fill', android: 'groups', web: 'groups' }} />}
              />
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}
