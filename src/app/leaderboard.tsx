import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Switch, Text, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { BottomSheet } from '@/components/bottom-sheet';
import { DisplayText } from '@/components/display-text';
import { Confetti, Podium } from '@/components/leaderboard-podium';
import { messageFrom } from '@/lib/http';
import type { Key } from '@/lib/i18n';
import { getLeaderboard, setLeaderboardHidden, type Leaderboard, type LeaderboardRow, type LeaderboardScope, type PointsDetail } from '@/lib/leaderboard-api';
import { goBack } from '@/lib/navigation';
import { tc } from '@/lib/theme';
import { useT } from '@/providers/language-provider';

// Every colour goes through tc(), so the page follows the member's theme (background and colour).
const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
const PAGE = tc('#000000');
const ROW = tc('rgba(255,255,255,0.06)');
const ON_HERO = tc('rgba(5,10,7,0.14)');
const UP = tc('#34d399');
const DOWN = tc('#f87171');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
/** The hero's colour: a lighter shade of the theme colour at the top, a deeper one at the bottom. */
const HERO = [tc('#78ffa0'), BRAND, tc('#24b24c')] as const;

/** Up or down since yesterday: a small green or red triangle, or nothing when unknown or unchanged. */
function Move({ move, colour }: { move: number | null; colour?: string }) {
  const t = useT();
  if (!move) return null;
  const up = move > 0;
  return (
    <View accessible accessibilityLabel={up ? t('lb.moveUp', { n: move }) : t('lb.moveDown', { n: -move })}>
      <SymbolView name={{ ios: up ? 'arrowtriangle.up.fill' : 'arrowtriangle.down.fill', android: up ? 'arrow_drop_up' : 'arrow_drop_down', web: up ? 'arrow_drop_up' : 'arrow_drop_down' }} tintColor={colour ?? (up ? UP : DOWN)} size={12} />
    </View>
  );
}

/** One person in the list under the podium. The member's own row is filled with the theme colour. */
function ListRow({ r, sub, index }: { r: LeaderboardRow; sub?: string | null; index: number }) {
  const t = useT();
  const reduce = useReducedMotion();
  const name = r.name ?? t('lb.member');
  const fg = r.you ? INK : tc('#ffffff');
  return (
    <Animated.View
      entering={reduce ? undefined : FadeInDown.delay(600 + index * 70).duration(400)}
      accessible
      accessibilityLabel={`${t('lb.rowA11y', { rank: r.rank, name, n: r.points })}${r.you ? `. ${t('lb.you')}` : ''}`}
      className="flex-row items-center"
      style={{ gap: 12, minHeight: r.you ? 64 : 58, paddingHorizontal: 14, borderRadius: 18, backgroundColor: r.you ? BRAND : ROW }}>
      <Text {...COMPACT_TEXT} className="font-bold" style={{ width: 26, fontSize: 15, color: fg, opacity: r.you ? 1 : 0.7 }}>
        {r.rank}
      </Text>
      <View className="rounded-full" style={{ padding: r.you ? 2 : 0, backgroundColor: r.you ? INK : 'transparent' }}>
        <Avatar name={name} image={r.image} size={40} />
      </View>
      <View className="flex-1">
        <Text {...COMPACT_TEXT} numberOfLines={1} className="font-bold" style={{ fontSize: r.you ? 16 : 15, color: fg }}>
          {r.you ? t('lb.you') : name}
        </Text>
        {sub ? (
          <Text {...COMPACT_TEXT} numberOfLines={1} style={{ fontSize: 12, color: fg, fontWeight: '600' }}>
            {sub}
          </Text>
        ) : null}
      </View>
      <Move move={r.move} colour={r.you ? INK : undefined} />
      <Text {...COMPACT_TEXT} style={{ fontSize: 15, color: fg, fontWeight: r.you ? '800' : '700' }}>
        {t('lb.pts', { n: r.points })}
      </Text>
    </Animated.View>
  );
}

/** A label and a value, for today's points and the rules. */
function Line({ label, value }: { label: string; value?: string }) {
  return (
    <View className="flex-row items-center" style={{ gap: 10, paddingVertical: 6 }}>
      <Text {...COMPACT_TEXT} className="flex-1 text-white" style={{ fontSize: 14 }}>
        {label}
      </Text>
      {value ? (
        <Text {...COMPACT_TEXT} className="font-bold text-white" style={{ fontSize: 14 }}>
          {value}
        </Text>
      ) : null}
    </View>
  );
}

/** A small heading inside the sheet. */
function Heading({ children, status, first }: { children: string; status?: string; first?: boolean }) {
  return (
    <View className="flex-row items-center" style={{ marginTop: first ? 4 : 26, marginBottom: 8 }}>
      <Text {...COMPACT_TEXT} accessibilityRole="header" className="flex-1 font-bold uppercase text-muted" style={{ fontSize: 12, letterSpacing: 1.2 }}>
        {children}
      </Text>
      {status ? (
        <Text {...COMPACT_TEXT} className="font-bold text-white" style={{ fontSize: 13 }}>
          {status}
        </Text>
      ) : null}
    </View>
  );
}

/** Two choices in one track on the hero; the chosen one is an ink pill with white words. */
function Segment<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View className="flex-row" style={{ padding: 4, borderRadius: 16, backgroundColor: ON_HERO }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            className="flex-1 items-center justify-center active:opacity-80"
            style={{ height: 38, borderRadius: 12, paddingHorizontal: 10, backgroundColor: on ? INK : 'transparent' }}>
            <Text {...COMPACT_TEXT} numberOfLines={1} className="font-bold" style={{ fontSize: 14, color: on ? tc('#ffffff') : INK }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A round button on the hero. */
function HeroButton({ icon, label, onPress }: { icon: { ios: string; android: string; web: string }; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={label} className="h-11 w-11 items-center justify-center rounded-full active:opacity-70" style={{ backgroundColor: ON_HERO }}>
      <SymbolView name={icon as never} tintColor={INK} size={18} weight="bold" />
    </Pressable>
  );
}

const TODAY_PARTS: { key: keyof PointsDetail; label: Key }[] = [
  { key: 'plan', label: 'lb.tPlan' },
  { key: 'bonus', label: 'lb.tBonus' },
  { key: 'water', label: 'lb.tWater' },
  { key: 'steps', label: 'lb.tSteps' },
  { key: 'checkin', label: 'lb.tCheckin' },
  { key: 'streak', label: 'lb.tStreak' },
];

/** Height of the confetti area: the whole hero. */
const CONFETTI_H = 520;

/**
 * The weekly leaderboard as an arena (the user's pick, 2026-12-10): a hero in the theme colour with the top three
 * on a podium (blocks rise, pictures pop, the crown floats, confetti falls), then everyone else in a list with
 * up and down arrows since yesterday. The member's own points, how points work and the choice to be shown open
 * from the "i" button. Opens on the member's community (or the whole app when they are in none).
 */
export default function LeaderboardScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Undefined until the member picks: the server then opens their community.
  const [scope, setScope] = useState<LeaderboardScope | undefined>(undefined);
  const [community, setCommunity] = useState<string | undefined>(undefined);
  const [week, setWeek] = useState<'this' | 'last'>('this');
  const [data, setData] = useState<Leaderboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  // Only the newest answer is shown when the member switches quickly.
  const asked = useRef(0);

  const load = useCallback(async () => {
    const n = ++asked.current;
    try {
      const d = await getLeaderboard({ scope, community, week });
      if (n !== asked.current) return;
      setData(d);
      setError(null);
    } catch (e) {
      if (n === asked.current) setError(messageFrom(e));
    }
  }, [scope, community, week]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  const pullToRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const toggleShown = async (show: boolean) => {
    if (!data) return;
    setSaving(true);
    setData({ ...data, hidden: !show });
    try {
      await setLeaderboardHidden(!show);
      await load();
    } catch {
      setData((d) => (d ? { ...d, hidden: show } : d));
      setError(t('lb.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const shownScope = data?.scope ?? scope ?? 'community';
  const boardName = data?.scope === 'community' && data.community ? data.community.name : t('lb.app');
  const status = !data ? '' : data.week === 'last' ? t('lb.finished') : data.daysLeft > 1 ? t('lb.daysLeft', { n: data.daysLeft }) : t('lb.lastDay');
  // The podium holds the first three who scored; everyone else is in the list.
  const scored = data?.top.filter((r) => r.points > 0) ?? [];
  const podium = scored.slice(0, 3);
  const rest = data?.top.filter((r) => !podium.includes(r)) ?? [];
  const me = data?.me ?? null;
  // Under "You" in the list: how far to the next person.
  const youSub = data?.ahead && me && me.points > 0 ? t('lb.cardToPass', { n: data.ahead.by, name: data.ahead.name ?? t('lb.member') }) : null;
  // Said above the list only when the member is not on it, or the board is empty.
  const note = !data
    ? null
    : !me
      ? data.onBreak
        ? t('lb.breakNote')
        : t('lb.hiddenNote')
      : !scored.length
        ? t('lb.cardFirst')
        : me.points === 0
          ? t('lb.noPoints')
          : !data.ahead
            ? t('lb.leading')
            : null;
  // Replay the podium when a different board loads.
  const playKey = data ? `${data.scope}:${data.community?.id ?? ''}:${data.week}` : '';

  return (
    <View className="flex-1" style={{ backgroundColor: PAGE }}>
      {/* Dark words over the bright hero. */}
      <StatusBar style="dark" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void pullToRefresh()} tintColor={INK} colors={[INK]} />}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 32 }}>
        <LinearGradient colors={HERO} locations={[0, 0.55, 1]} style={{ paddingTop: insets.top + 8, overflow: 'hidden' }}>
          {data && podium.length ? <Confetti height={CONFETTI_H} playKey={playKey} /> : null}
          <View style={{ width: '100%', maxWidth: 840, alignSelf: 'center' }}>
            {/* Back, the title in the middle, and the "i" (points and rules). */}
            <View className="flex-row items-center px-4" style={{ gap: 10, height: 48 }}>
              <HeroButton icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} label={t('common.back')} onPress={() => goBack(router)} />
              <DisplayText {...COMPACT_TEXT} accessibilityRole="header" numberOfLines={1} className="flex-1 text-center" style={{ fontSize: 22, lineHeight: 30, color: INK }}>
                {t('lb.title')}
              </DisplayText>
              <HeroButton icon={{ ios: 'info', android: 'info', web: 'info' }} label={t('lb.howTitle')} onPress={() => setInfoOpen(true)} />
            </View>

            {/* Which board: the member's community or the whole app (and which community, when in several). */}
            {data && data.communities.length > 0 ? (
              <View className="px-4" style={{ marginTop: 10, gap: 8 }}>
                <Segment
                  options={[
                    { value: 'community' as const, label: t('lb.community') },
                    { value: 'app' as const, label: t('lb.app') },
                  ]}
                  value={shownScope}
                  onChange={setScope}
                />
                {shownScope === 'community' && data.communities.length > 1 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {data.communities.map((c) => {
                      const on = c.id === data.community?.id;
                      return (
                        <Pressable
                          key={c.id}
                          onPress={() => setCommunity(c.id)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: on }}
                          className="justify-center rounded-full active:opacity-80"
                          style={{ height: 30, paddingHorizontal: 12, borderWidth: 1.5, borderColor: INK, backgroundColor: on ? INK : 'transparent' }}>
                          <Text {...COMPACT_TEXT} numberOfLines={1} className="font-bold" style={{ fontSize: 12, color: on ? tc('#ffffff') : INK }}>
                            {c.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}
              </View>
            ) : null}

            {/* Which week (tap to switch), the board's name and how long is left. */}
            <Pressable
              onPress={() => setWeek((w) => (w === 'this' ? 'last' : 'this'))}
              accessibilityRole="button"
              accessibilityLabel={week === 'this' ? t('lb.lastWeek') : t('lb.thisWeek')}
              className="flex-row items-center justify-center self-center active:opacity-70"
              style={{ gap: 6, marginTop: 12, minHeight: 32, paddingHorizontal: 12 }}>
              <SymbolView name={{ ios: 'clock', android: 'schedule', web: 'schedule' }} tintColor={INK} size={14} weight="bold" />
              <Text {...COMPACT_TEXT} numberOfLines={1} className="font-bold" style={{ fontSize: 13, color: INK }}>
                {[week === 'this' ? t('lb.thisWeek') : t('lb.lastWeek'), boardName, status].filter(Boolean).join(' · ')}
              </Text>
              <SymbolView name={{ ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' }} tintColor={INK} size={12} />
            </Pressable>

            {/* The podium: 2nd, 1st, 3rd, standing on blocks that rise from the bottom of the hero. */}
            <View className="px-4" style={{ marginTop: 10 }}>
              <Podium rows={podium} size="big" playKey={playKey} />
            </View>
          </View>
        </LinearGradient>

        {/* Everyone after the top three. */}
        <View className="px-4" style={{ paddingTop: 14, width: '100%', maxWidth: 840, alignSelf: 'center' }}>
          {error ? (
            <View accessibilityRole="alert" className="mb-3 rounded-2xl border border-accent-a40 bg-accent-a10 px-4 py-3">
              <Text className="text-sm text-white">{error}</Text>
            </View>
          ) : null}
          {note ? (
            <Text {...COMPACT_TEXT} className="text-center text-white" style={{ fontSize: 14, marginBottom: 12, paddingHorizontal: 8 }}>
              {note}
            </Text>
          ) : null}

          <View style={{ gap: 8 }}>
            {rest.map((r, i) => (
              <ListRow key={`t${r.rank}:${r.name}:${r.you}`} r={r} index={i} sub={r.you ? youSub : null} />
            ))}
            {data?.near.length ? (
              <>
                <Text className="text-center text-muted" style={{ fontSize: 16, letterSpacing: 4 }} accessible={false}>
                  {'···'}
                </Text>
                {data.near.map((r, i) => (
                  <ListRow key={`n${r.rank}:${r.name}:${r.you}`} r={r} index={rest.length + i} sub={r.you ? youSub : null} />
                ))}
              </>
            ) : null}
          </View>
        </View>
      </ScrollView>

      {/* The "i" sheet: the member's own points today, how points work, and the choice to be on the board. */}
      <BottomSheet visible={infoOpen && !!data} title={t('lb.howTitle')} onClose={() => setInfoOpen(false)}>
          {data && !me ? (
            <Text {...COMPACT_TEXT} className="text-center text-muted" style={{ fontSize: 13, marginTop: 10 }}>
              {t('lb.myPoints', { n: data.myPoints })}
            </Text>
          ) : null}

          {data && data.week === 'this' ? (
            <>
              <Heading first status={t('lb.pts', { n: data.today.points })}>{t('lb.today')}</Heading>
              <View style={{ borderRadius: 16, backgroundColor: ROW, paddingHorizontal: 14, paddingVertical: 8 }}>
                {data.today.detail && data.today.points > 0 ? (
                  TODAY_PARTS.filter((p) => (data.today.detail?.[p.key] ?? 0) > 0).map((p) => (
                    <Line key={p.key} label={t(p.label)} value={t('lb.pts', { n: data.today.detail?.[p.key] ?? 0 })} />
                  ))
                ) : (
                  <Line label={t('lb.todayNone')} />
                )}
              </View>
            </>
          ) : null}

          {data ? (
            <>
              <Heading>{t('lb.howTitle')}</Heading>
              <View style={{ borderRadius: 16, backgroundColor: ROW, paddingHorizontal: 14, paddingVertical: 8 }}>
                <Line label={t('lb.howTick', { n: data.rule.tick })} />
                <Line label={t('lb.howDone', { n: data.rule.planDone })} />
                <Line label={t('lb.howWater', { n: data.rule.water })} />
                <Line label={t('lb.howSteps', { n: data.rule.steps })} />
                <Line label={t('lb.howCheckin', { n: data.rule.checkin })} />
                <Line label={t('lb.howStreak', { n: data.rule.streakWeek, m: data.rule.streakMonth })} />
                <Text {...COMPACT_TEXT} className="text-muted" style={{ fontSize: 12, marginTop: 6, marginBottom: 4 }}>
                  {t('lb.howFair')}
                </Text>
              </View>

              <View className="flex-row items-center" style={{ gap: 12, marginTop: 16, borderRadius: 16, backgroundColor: ROW, paddingHorizontal: 14, paddingVertical: 12 }}>
                <View className="flex-1">
                  <Text {...COMPACT_TEXT} className="font-bold text-white" style={{ fontSize: 15 }}>
                    {t('lb.show')}
                  </Text>
                  <Text {...COMPACT_TEXT} className="text-muted" style={{ fontSize: 12, marginTop: 2 }}>
                    {t('lb.showSub')}
                  </Text>
                </View>
                <Switch
                  value={!data.hidden}
                  disabled={saving}
                  onValueChange={(v) => void toggleShown(v)}
                  trackColor={{ false: tc('rgba(255,255,255,0.15)'), true: BRAND }}
                  thumbColor={tc('#ffffff')}
                  accessibilityLabel={t('lb.show')}
                />
              </View>
            </>
          ) : null}
      </BottomSheet>
    </View>
  );
}
