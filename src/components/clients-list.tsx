import { useFocusEffect, useRouter } from 'expo-router';
import { GreenBackground } from '@/components/green-background';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PageHeading } from '@/components/page-heading';
import { Avatar } from '@/components/avatar';
import { BottomTabInset } from '@/constants/theme';
import { fmtKg, GOAL_KEY } from '@/lib/body';
import { useLanguage } from '@/providers/language-provider';
import { messageFrom } from '@/lib/http';
import { getUnreadChats } from '@/lib/chat-api';
import { useNewChatMessages } from '@/lib/realtime';
import { listClients, type ClientSummary } from '@/lib/wellness-api';
import { useProfile } from '@/providers/profile-provider';
import { tc, STATUS_BAR } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const WEB_TOP_BAR = 72;
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

/** The Diet tab for a dietitian: every member who agreed to share, with a 7-day plan progress. */
export function ClientsList() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t, language } = useLanguage();
  // The admin sees this list too, but the line to the admin is for dietitians.
  const isDietitian = useProfile().role === 'dietitian';
  const [query, setQuery] = useState('');
  const [clients, setClients] = useState<ClientSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Unread chat messages from each client. */
  const [unread, setUnread] = useState<Record<string, number>>({});
  /** Unread messages from the admin. */
  const [adminUnread, setAdminUnread] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);

  const loadUnread = useCallback(() => {
    getUnreadChats()
      .then((u) => {
        setUnread(Object.fromEntries(u.clients.map((c) => [c.memberId, c.unread])));
        setAdminUnread(u.admin ?? 0);
      })
      .catch(() => {});
  }, []);

  const load = useCallback(async (q: string) => {
    const id = ++latest.current;
    try {
      const res = await listClients(q.trim());
      if (id !== latest.current) return;
      setClients(res.clients);
      setError(null);
      // The badges are a nicety: the list still shows if they cannot be loaded.
      loadUnread();
    } catch (e) {
      if (id === latest.current) setError(messageFrom(e));
    }
  }, [loadUnread]);

  // Search as they type, after a short pause.
  useEffect(() => {
    const timer = setTimeout(() => load(query), 300);
    return () => clearTimeout(timer);
  }, [query, load]);

  useFocusEffect(
    useCallback(() => {
      load(query);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load])
  );

  // A client (or the admin) wrote just now: bring the unread badges up to date.
  useNewChatMessages(loadUnread);

  const isWeb = Platform.OS === 'web';

  return (
    <View className="flex-1 bg-ink">
      <GreenBackground />
      <StatusBar style={STATUS_BAR} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load(query);
              setRefreshing(false);
            }}
            tintColor={BRAND}
            colors={[BRAND]}
          />
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + (isWeb ? WEB_TOP_BAR : 20),
          width: '100%', maxWidth: 840, alignSelf: 'center',
          paddingBottom: insets.bottom + (isWeb ? 0 : BottomTabInset) + 24,
        }}>
        <PageHeading title={t('care.clientsTitle')} subtitle={t('care.clientsSubtitle')} />
        <View className="px-5">
          <View className="mt-5 h-14 flex-row items-center gap-3 rounded-2xl border border-white-a10 bg-card px-5">
            <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} size={18} tintColor={tc('#8fa396')} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              accessibilityLabel={t('care.clientsSearch')}
              placeholder={t('care.clientsSearchHint')}
              placeholderTextColor={tc('#6f8577')}
              selectionColor={BRAND}
              cursorColor={BRAND}
              autoCapitalize="none"
              autoCorrect={false}
              maxFontSizeMultiplier={1.4}
              className="h-full flex-1 text-base text-white"
            />
          </View>
        </View>

        {error ? (
          <View accessibilityRole="alert" className="mx-5 mt-4 rounded-2xl border border-accent-a40 bg-accent-a10 px-4 py-3">
            <Text className="text-sm text-white">{error}</Text>
          </View>
        ) : null}

        <View className="mt-5 gap-3 px-5">
          {/* The dietitian's own line to the gym's admin. */}
          {isDietitian && !query ? (
            <Pressable
              onPress={() => router.push('/chat/admin')}
              accessibilityRole="button"
              accessibilityLabel={adminUnread ? t('care.clientsMessageAdminUnread', { n: adminUnread }) : t('care.clientsMessageAdmin')}
              className="flex-row items-center gap-4 rounded-3xl border border-white-a5 bg-card p-4 active:opacity-80">
              <View className="items-center justify-center" style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: tc('rgba(56,189,248,0.15)') }}>
                <SymbolView name={{ ios: 'checkmark.shield.fill', android: 'verified_user', web: 'verified_user' }} tintColor={tc('#38bdf8')} size={24} />
              </View>
              <View className="flex-1">
                <Text {...COMPACT_TEXT} numberOfLines={1} className="text-base font-bold text-white">
                  {t('care.admin')}
                </Text>
                <Text {...COMPACT_TEXT} numberOfLines={language === 'en' ? 1 : 2} className="text-xs text-muted">
                  {adminUnread ? t('care.clientsNewFromAdmin') : t('care.clientsMessageGymAdmin')}
                </Text>
              </View>
              {adminUnread ? (
                <View className="items-center justify-center rounded-full bg-brand" style={{ minWidth: 24, height: 24, paddingHorizontal: 7 }}>
                  <Text {...COMPACT_TEXT} className="text-xs font-black text-ink">
                    {adminUnread > 99 ? '99+' : adminUnread}
                  </Text>
                </View>
              ) : null}
              <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={tc('#8fa396')} size={14} />
            </Pressable>
          ) : null}
          {/* Every community group's chat: staff read along, cheer members on and remove what should not be there. */}
          {!query ? (
            <Pressable
              onPress={() => router.push('/chat/groups')}
              accessibilityRole="button"
              accessibilityLabel={t('ch.groups')}
              className="flex-row items-center gap-4 rounded-3xl border border-white-a5 bg-card p-4 active:opacity-80">
              <View className="items-center justify-center" style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: tc('rgba(61,220,104,0.15)') }}>
                <SymbolView name={{ ios: 'person.3.fill', android: 'groups', web: 'groups' }} tintColor={BRAND} size={24} />
              </View>
              <View className="flex-1">
                <Text {...COMPACT_TEXT} numberOfLines={1} className="text-base font-bold text-white">
                  {t('ch.groups')}
                </Text>
                <Text {...COMPACT_TEXT} numberOfLines={language === 'en' ? 1 : 2} className="text-xs text-muted">
                  {t('ch.groupsSub')}
                </Text>
              </View>
              <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={tc('#8fa396')} size={14} />
            </Pressable>
          ) : null}
          {clients === null && !error ? (
            <View className="items-center py-12">
              <ActivityIndicator color={BRAND} />
            </View>
          ) : null}
          {clients?.length === 0 ? (
            <View className="items-center rounded-3xl border border-white-a10 bg-card px-6 py-10">
              <Text className="text-base font-bold text-white">{query ? t('care.clientsNoMatch') : t('care.clientsNone')}</Text>
              <Text className="mt-1 text-center text-sm text-muted">
                {query ? t('care.clientsTryAnother') : t('care.clientsWillAssign')}
              </Text>
            </View>
          ) : null}
          {clients?.map((c) => {
            const percent = c.planned7 ? Math.round((c.done7 / c.planned7) * 100) : null;
            return (
              <Pressable
                key={c.id}
                onPress={() => router.push({ pathname: '/client/[id]', params: { id: c.id } })}
                accessibilityRole="button"
                accessibilityLabel={`${c.name}, ${t(GOAL_KEY[c.goal])}`}
                className="flex-row items-center gap-4 rounded-3xl border border-white-a5 bg-card p-4 active:opacity-80">
                <Avatar name={c.name || c.email} image={c.image} size={52} />
                <View className="flex-1">
                  <Text {...COMPACT_TEXT} numberOfLines={1} className="text-base font-bold text-white">
                    {c.name || c.email}
                  </Text>
                  <Text {...COMPACT_TEXT} numberOfLines={language === 'en' ? 1 : 2} className="text-xs text-muted">
                    {t(GOAL_KEY[c.goal])} · {fmtKg(c.weightKg)} → {fmtKg(c.targetWeightKg)}
                  </Text>
                  {c.pauseStatus || c.needsReview || c.lifecycle === 'at_risk' || c.openCases > 0 ? (
                    <View className="mt-1 flex-row flex-wrap gap-1.5">
                      {c.pauseStatus ? (
                        <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: tc('rgba(255,200,87,0.15)') }}>
                          <Text {...COMPACT_TEXT} className="text-[11px] font-bold" style={{ color: tc('#ffc857') }}>
                            {c.pauseStatus === 'restart_requested' ? t('care.clientReadyRestart') : t('care.clientsPaused')}
                          </Text>
                        </View>
                      ) : null}
                      {c.lifecycle === 'at_risk' || c.openCases > 0 ? (
                        <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: tc('rgba(255,90,95,0.15)') }}>
                          <Text {...COMPACT_TEXT} className="text-[11px] font-bold" style={{ color: tc('#ff5a5f') }}>
                            {c.openCases > 0 ? t(c.openCases === 1 ? 'care.clientsCaseOne' : 'care.clientsCaseMany', { n: c.openCases }) : t('care.clientsAtRisk')}
                          </Text>
                        </View>
                      ) : null}
                      {c.needsReview ? (
                        <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: tc('rgba(255,200,87,0.15)') }}>
                          <Text {...COMPACT_TEXT} className="text-[11px] font-bold" style={{ color: tc('#ffc857') }}>{t('care.clientsReviewHealth')}</Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </View>
                {unread[c.id] ? (
                  <View
                    accessible
                    accessibilityLabel={t(unread[c.id] === 1 ? 'care.clientsUnreadOne' : 'care.clientsUnreadMany', { n: unread[c.id] })}
                    className="items-center justify-center rounded-full bg-brand"
                    style={{ minWidth: 24, height: 24, paddingHorizontal: 7 }}>
                    <Text {...COMPACT_TEXT} className="text-xs font-black text-ink">
                      {unread[c.id] > 99 ? '99+' : unread[c.id]}
                    </Text>
                  </View>
                ) : null}
                <View className="items-end">
                  <Text {...COMPACT_TEXT} className={`text-base font-bold ${percent == null ? 'text-muted' : percent >= 70 ? 'text-brand' : 'text-white'}`}>
                    {percent == null ? '–' : `${percent}%`}
                  </Text>
                  <Text {...COMPACT_TEXT} className="text-[10px] text-muted">
                    {percent == null ? t('care.clientsNoPlanShort') : t('care.clientsPlanShort')}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
