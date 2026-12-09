import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { ChatRow, SymbolPicture } from '@/components/chat/chat-row';
import { ClientsList } from '@/components/clients-list';
import { CoachLogo } from '@/components/coach-logo';
import { DisplayText } from '@/components/display-text';
import { BottomTabInset } from '@/constants/theme';
import { getMyChats, type LastMessage, type MyChats } from '@/lib/chat-api';
import { messageFrom } from '@/lib/http';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/providers/language-provider';
import { useProfile } from '@/providers/profile-provider';
import { tc, STATUS_BAR } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const WEB_TOP_BAR = 72;
const PICTURE = 52;
/** How often the open list asks again, so a new message shows without pulling. */
const REFRESH_MS = 20_000;
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

export default function DietScreen() {
  const { role } = useProfile();
  // A member picks a chat here: their dietitian, their community group, or the AI coach.
  // Dietitians and the admin get their client list.
  return role === 'member' ? <ChatsList /> : <ClientsList />;
}

/** The AI coach's conversation is kept on the phone (see app/ai.tsx): its last line, for the list. */
async function lastCoachLine(userId: string) {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(`l5-coach-chat:${userId}`)) ?? '[]') as { role: string; content: string }[];
    const last = [...saved].reverse().find((m) => m.content?.trim());
    return last ? { mine: last.role === 'user', body: last.content.trim().replace(/\s+/g, ' ') } : null;
  } catch {
    return null;
  }
}

function ChatsList() {
  const { t, language } = useLanguage();
  const indic = language !== 'en';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.user.id ?? 'nobody';
  const [chats, setChats] = useState<MyChats | null>(null);
  const [coach, setCoach] = useState<{ mine: boolean; body: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    void lastCoachLine(userId).then(setCoach);
    try {
      setChats(await getMyChats());
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      const id = setInterval(refresh, REFRESH_MS);
      return () => clearInterval(id);
    }, [refresh])
  );

  const preview = (last: LastMessage | null, fallback: string) => {
    if (!last) return fallback;
    if (last.mine) return t('ch.you', { text: last.body });
    if (last.name || last.from) {
      const who = last.from === 'admin' ? t('ch.staffTeam') : (last.name ?? t('ch.formerMember'));
      return t('ch.someone', { name: who, text: last.body });
    }
    return last.body;
  };

  const d = chats?.dietitian ?? null;
  const g = chats?.community ?? null;
  const dietitianName = d?.name ?? t('ch.dietitian');
  const dietitianSub = !chats ? (error ?? ' ') : d ? preview(d.last, t('ch.dietitianHello', { name: d.name })) : t('ch.dietitianNone');
  // The newest message across the member's communities (with where it was said), else invitations, else what to do.
  const groupSub = !g
    ? ' '
    : g.last
      ? g.lastIn
        ? t('ch.inGroup', { group: g.lastIn, text: preview(g.last, '') })
        : preview(g.last, '')
      : g.invitations
        ? t(g.invitations === 1 ? 'ch.invitationsOne' : 'ch.invitationsMany', { n: g.invitations })
        : g.count
          ? g.count === 1
            ? t('ch.communityHello')
            : t('ch.communitiesCount', { n: g.count })
          : t('ch.communityJoin');
  const groupTitle = t('ch.community');
  const groupBadge = (g?.unread ?? 0) + (g?.invitations ?? 0);
  const coachSub = coach ? (coach.mine ? t('ch.you', { text: coach.body }) : coach.body) : t('ch.aiSub');
  const isWeb = Platform.OS === 'web';

  return (
    <View className="flex-1" style={{ backgroundColor: tc('#000000') }}>
      <StatusBar style={STATUS_BAR} />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + (isWeb ? WEB_TOP_BAR : 16), paddingBottom: insets.bottom + BottomTabInset + 24, paddingHorizontal: 20, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
        <DisplayText {...COMPACT_TEXT} accessibilityRole="header" className="text-[34px] leading-10 tracking-tight text-white" style={indic ? { lineHeight: 48 } : undefined}>
          {t('ch.title')}
        </DisplayText>

        <View style={{ marginTop: 12 }}>
          <ChatRow
            first
            title={dietitianName}
            subtitle={dietitianSub}
            at={d?.last?.createdAt}
            unread={d?.unread ?? 0}
            label={`${t('ch.dietitian')}, ${dietitianName}. ${dietitianSub}${d?.unread ? `. ${t('ch.unread', { n: d.unread })}` : ''}`}
            onPress={() => router.push('/chat/dietitian')}
            picture={
              <View>
                <Avatar name={dietitianName} image={d?.image ?? null} size={PICTURE} />
                {d?.online ? <View style={{ position: 'absolute', right: 1, bottom: 1, width: 14, height: 14, borderRadius: 7, backgroundColor: BRAND, borderWidth: 2, borderColor: tc('#000000') }} /> : null}
              </View>
            }
          />
          <ChatRow
            title={groupTitle}
            subtitle={groupSub}
            at={g?.last?.createdAt}
            unread={groupBadge}
            label={`${groupTitle}. ${groupSub}${groupBadge ? `. ${t('ch.unread', { n: groupBadge })}` : ''}`}
            // Always the Community screen: the member's communities (each holds its groups), invitations, and others to join.
            onPress={() => router.push('/community')}
            picture={<SymbolPicture name={{ ios: 'person.3.fill', android: 'groups', web: 'groups' }} size={PICTURE} />}
          />
          <ChatRow
            title={t('ch.ai')}
            subtitle={coachSub}
            label={`${t('ch.ai')}. ${coachSub}`}
            onPress={() => router.push('/ai')}
            picture={
              <View className="items-center justify-center" style={{ width: PICTURE, height: PICTURE, borderRadius: PICTURE / 2, backgroundColor: tc('rgba(255,255,255,0.08)') }}>
                <CoachLogo size={30} />
              </View>
            }
          />
        </View>

        {error && chats ? (
          <Text {...COMPACT_TEXT} className="mt-3 text-center text-xs text-muted">
            {error}
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}
