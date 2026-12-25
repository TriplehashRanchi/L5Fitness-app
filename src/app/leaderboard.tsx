import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Switch, Text, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { BottomSheet } from '@/components/bottom-sheet';
import { DisplayText } from '@/components/display-text';
import { Confetti, Podium } from '@/components/leaderboard-podium';
import { messageFrom } from '@/lib/http';
import type { Key } from '@/lib/i18n';
import { getLeaderboard, setLeaderboardHidden, type Leaderboard, type LeaderboardRow, type LeaderboardScope, type PointsDetail } from '@/lib/leaderboard-api';
import { goBack } from '@/lib/navigation';
import { IS_LIGHT, tc } from '@/lib/theme';
import { useT } from '@/providers/language-provider';

// Every colour goes through tc(), so the page follows the member's theme (background and colour).
const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
const PAGE = tc('#000000');
const ROW = tc('rgba(255,255,255,0.06)');
const ON_HERO = tc('rgba(5,10,7,0.14)');
// Up is always green, never the theme colour: next to red, orange would not read as "up".
const UP = IS_LIGHT ? '#15803d' : '#34d399';
const DOWN = tc('#f87171');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const LINE = tc('rgba(255,255,255,0.1)');
const MUTED = tc('#8fa396');

/** Places moved since yesterday: a small triangle and how many, or nothing when unknown or unchanged. */
function Move({ move, colour }: { move: number | null; colour?: string }) {
  const t = useT();
  if (!move) return null;
  const up = move > 0;
  const c = colour ?? (up ? UP : DOWN);
  return (
    <View className="flex-row items-center" style={{ gap: 4 }} accessible accessibilityLabel={up ? t('lb.moveUp', { n: move }) : t('lb.moveDown', { n: -move })}>
      <View
        style={{
          width: 0,
          height: 0,
          borderLeftWidth: 4,
          borderRightWidth: 4,
          borderLeftColor: 'transparent',
          borderRightColor: 'transparent',
          ...(up ? { borderBottomWidth: 6, borderBottomColor: c } : { borderTopWidth: 6, borderTopColor: c }),
        }}
      />
      <Text {...COMPACT_TEXT} className="font-bold" style={{ fontSize: 12, color: c, fontVariant: ['tabular-nums'] }}>
        {Math.abs(move)}
      </Text>
    </View>
  );
}

/**
 * One person in the list: plain rows with a thin line between them. The member's own row is the only filled one
 * (theme colour), so the eye finds it at once. People with no points yet have no place and are dimmed.
 */
function ListRow({ r, sub, line }: { r: LeaderboardRow; sub?: string | null; line?: boolean }) {
  const t = useT();
  const name = r.name ?? t('lb.member');
  const fg = r.you ? INK : tc('#ffffff');
  const none = r.points === 0;
  return (
    <View
      accessible
      accessibilityLabel={none ? `${r.you ? t('lb.you') : name}. ${t('lb.notYet')}` : `${t('lb.rowA11y', { rank: r.rank, name, n: r.points })}${r.you ? `. ${t('lb.you')}` : ''}`}
      className="flex-row items-center"
      style={{ gap: 12, minHeight: r.you ? 70 : 64, paddingHorizontal: 14, borderRadius: r.you ? 20 : 0, backgroundColor: r.you ? BRAND : 'transparent' }}>
      <DisplayText {...COMPACT_TEXT} numberOfLines={1} style={{ width: r.rank > 99 ? 36 : 28, fontSize: r.rank > 99 ? 14 : 18, color: none && !r.you ? MUTED : fg }}>
        {none ? '–' : String(r.rank)}
      </DisplayText>
      <View style={{ opacity: none && !r.you ? 0.5 : 1, borderRadius: 99, padding: r.you ? 2 : 0, backgroundColor: r.you ? INK : 'transparent' }}>
        <Avatar name={name} image={r.image} size={42} />
      </View>
      <View className="flex-1" style={{ paddingVertical: 8 }}>
        <View className="flex-row items-center" style={{ gap: 12 }}>
          <Text {...COMPACT_TEXT} numberOfLines={1} className="flex-1 font-bold" style={{ fontSize: 16, color: none && !r.you ? MUTED : fg }}>
            {r.you ? t('lb.you') : name}
          </Text>
          {none ? null : (
            <>
              <Move move={r.move} colour={r.you ? INK : undefined} />
              <Text {...COMPACT_TEXT} className="font-bold" style={{ fontSize: 15, color: fg, fontVariant: ['tabular-nums'] }}>
                {t('lb.pts', { n: r.points })}
              </Text>
            </>
          )}
        </View>
        {/* Under the name and the points, so longer languages have the whole width. */}
        {sub ? (
          <Text {...COMPACT_TEXT} numberOfLines={2} style={{ fontSize: 13, color: fg, fontWeight: '600' }}>
            {sub}
          </Text>
        ) : null}
      </View>
      {/* The line starts at the name, under the pictures' right edge. */}
      {line ? <View style={{ position: 'absolute', left: 96, right: 14, bottom: 0, height: 1, backgroundColor: LINE }} /> : null}
    </View>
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
 * The weekly leaderboard: a hero in the theme colour where the top three stand on pillars that rise out of the
 * page, then everyone else in plain rows. The member's own row is filled with the theme colour and stays at the
 * bottom of the screen while it is scrolled out of sight. Points, rules and the choice to be shown open from the
 * "i" button. Opens on the member's community (or the whole app when they are in none).
 */
export default function LeaderboardScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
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

  const status = !data ? '' : data.week === 'last' ? t('lb.finished') : data.daysLeft > 1 ? t('lb.daysLeft', { n: data.daysLeft }) : t('lb.lastDay');
  // The podium holds the first three who scored; then the others who scored; then those with no points yet.
  const scored = data?.top.filter((r) => r.points > 0) ?? [];
  const podium = scored.slice(0, 3);
  const rest = scored.slice(3);
  const near = data?.near.filter((r) => r.points > 0) ?? [];
  const idle = [...(data?.top ?? []), ...(data?.near ?? [])].filter((r) => r.points === 0);
  const me = data?.me ?? null;
  const onPodium = podium.some((r) => r.you);
  const isThisWeek = data?.week === 'this';
  const toPass = isThisWeek && data?.ahead && me && me.points > 0 ? t('lb.cardToPass', { n: data.ahead.by, name: data.ahead.name ?? t('lb.member') }) : null;
  // One sentence under the hero, only for what the rows below cannot say.
  const note = !data
    ? null
    : !me
      ? data.onBreak
        ? t('lb.breakNote')
        : t('lb.hiddenNote')
      : !isThisWeek
        ? null
        : !scored.length
          ? null
          : me.points === 0
            ? t('lb.noPoints')
            : !data.ahead
              ? t('lb.leading')
              : onPodium
                ? toPass
                : null;
  // Replay the podium when a different board loads.
  const playKey = data ? `${data.scope}:${data.community?.id ?? ''}:${data.week}` : '';

  // The member's own row, kept at the bottom of the screen while the real one is out of sight.
  const mine = [...rest, ...near, ...idle].find((r) => r.you) ?? null;
  const scroller = useRef<ScrollViewInstance>(null);
  const place = useRef({ section: 0, list: 0, row: 0, rowH: 0, view: 0, scroll: 0 });
  const [pinned, setPinned] = useState(false);
  const measure = (change: Partial<typeof place.current>) => {
    const p = Object.assign(place.current, change);
    if (!p.view || !p.rowH) return;
    const top = p.section + p.list + p.row - p.scroll;
    setPinned(top + p.rowH > p.view - insets.bottom || top + p.rowH < insets.top);
  };
  const row = (r: LeaderboardRow, i: number, all: LeaderboardRow[]) => (
    <View key={`${r.rank}:${r.name}:${i}`} onLayout={r.you ? (e: LayoutChangeEvent) => measure({ row: e.nativeEvent.layout.y, rowH: e.nativeEvent.layout.height }) : undefined}>
      <Animated.View entering={reduce ? undefined : FadeInDown.delay(350 + Math.min(i, 8) * 50).duration(300)}>
        {/* No line next to the member's filled row, or after the last one. */}
        <ListRow r={r} sub={r.you ? toPass : null} line={!r.you && i < all.length - 1 && !all[i + 1].you} />
      </Animated.View>
    </View>
  );

  // Every board in one row of chips: the member's communities, then the whole app.
  const boards = data?.communities.length
    ? [
        ...data.communities.map((c) => ({ key: c.id, label: c.name, on: data.scope === 'community' && c.id === data.community?.id, pick: () => { setScope('community'); setCommunity(c.id); } })),
        { key: 'app', label: t('lb.app'), on: data.scope === 'app', pick: () => setScope('app') },
      ]
    : [];

  return (
    <View className="flex-1" style={{ backgroundColor: PAGE }}>
      {/* The clock and battery match the words on the hero. */}
      <StatusBar style={IS_LIGHT ? 'light' : 'dark'} />
      <ScrollView
        ref={scroller}
        scrollEventThrottle={32}
        onScroll={(e) => measure({ scroll: e.nativeEvent.contentOffset.y })}
        onLayout={(e) => measure({ view: e.nativeEvent.layout.height })}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void pullToRefresh()} tintColor={INK} colors={[INK]} />}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + (mine ? 100 : 32) }}>
        {/* The hero's colour also shows when the page is pulled down. */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -600, height: 600, backgroundColor: BRAND }} />
        <View style={{ paddingTop: insets.top + 8, overflow: 'hidden', backgroundColor: BRAND }}>
          {data && onPodium ? <Confetti height={CONFETTI_H} playKey={playKey} /> : null}
          <View style={{ width: '100%', maxWidth: 840, alignSelf: 'center' }}>
            {/* Back, the title in the middle, and the "i" (points and rules). */}
            <View className="flex-row items-center px-4" style={{ gap: 10, height: 48 }}>
              <HeroButton icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} label={t('common.back')} onPress={() => goBack(router)} />
              <View className="flex-1 items-center">
                <DisplayText {...COMPACT_TEXT} accessibilityRole="header" numberOfLines={1} style={{ fontSize: 24, lineHeight: 30, color: INK }}>
                  {t('lb.title')}
                </DisplayText>
                <Text {...COMPACT_TEXT} numberOfLines={1} className="font-bold" style={{ fontSize: 13, color: INK }}>
                  {status}
                </Text>
              </View>
              <HeroButton icon={{ ios: 'info', android: 'info', web: 'info' }} label={t('lb.howTitle')} onPress={() => setInfoOpen(true)} />
            </View>

            <View className="px-5" style={{ marginTop: 14 }}>
              <Segment
                options={[
                  { value: 'this' as const, label: t('lb.thisWeek') },
                  { value: 'last' as const, label: t('lb.lastWeek') },
                ]}
                value={week}
                onChange={setWeek}
              />
            </View>
            {boards.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 22, paddingHorizontal: 20, flexGrow: 1, justifyContent: 'center' }}>
                {boards.map((b) => (
                  <Pressable key={b.key} onPress={b.pick} accessibilityRole="button" accessibilityState={{ selected: b.on }} className="justify-center active:opacity-60" style={{ height: 44 }}>
                    <Text {...COMPACT_TEXT} numberOfLines={1} className="font-bold" style={{ fontSize: 15, color: INK, opacity: b.on ? 1 : 0.65, maxWidth: 200 }}>
                      {b.label}
                    </Text>
                    <View style={{ height: 3, marginTop: 3, borderRadius: 2, backgroundColor: b.on ? INK : 'transparent' }} />
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}

            {/* The top three on pillars, or a call to be the first. */}
            <View className="px-5" style={{ marginTop: boards.length ? 14 : 26 }}>
              {data && !podium.length ? (
                <View className="items-center justify-center" style={{ minHeight: 220, paddingHorizontal: 12, paddingBottom: 20 }}>
                  <DisplayText {...COMPACT_TEXT} className="text-center" style={{ fontSize: 26, lineHeight: 34, color: INK }}>
                    {data.week === 'this' ? t('lb.cardFirst') : t('lb.notYet')}
                  </DisplayText>
                </View>
              ) : (
                <Podium rows={podium} playKey={playKey} />
              )}
            </View>
          </View>
        </View>

        {/* Everyone after the top three. */}
        <View onLayout={(e) => measure({ section: e.nativeEvent.layout.y })} className="px-4" style={{ marginTop: -1, backgroundColor: PAGE, paddingTop: 15, width: '100%', maxWidth: 840, alignSelf: 'center' }}>
          {error ? (
            <View accessibilityRole="alert" className="mb-3 rounded-2xl border border-accent-a40 bg-accent-a10 px-4 py-3">
              <Text className="text-sm text-white">{error}</Text>
            </View>
          ) : null}
          {note ? (
            <Text {...COMPACT_TEXT} className="text-center font-bold text-white" style={{ fontSize: 15, marginTop: 4, marginBottom: 14, paddingHorizontal: 8 }}>
              {note}
            </Text>
          ) : null}

          <View onLayout={(e) => measure({ list: e.nativeEvent.layout.y })}>
            {rest.map(row)}
            {near.length ? (
              <Text className="text-center text-muted" style={{ fontSize: 16, letterSpacing: 4, paddingVertical: 4 }} accessible={false}>
                {'···'}
              </Text>
            ) : null}
            {near.map(row)}
            {idle.length ? (
              <Text {...COMPACT_TEXT} accessibilityRole="header" className="font-bold text-muted" style={{ fontSize: 13, marginTop: rest.length || near.length ? 22 : 6, marginBottom: 4, paddingHorizontal: 14 }}>
                {t('lb.notYet')}
              </Text>
            ) : null}
            {idle.map(row)}
          </View>
        </View>
      </ScrollView>

      {/* The member's own row while the real one is out of sight; a tap goes to it. */}
      {mine && pinned ? (
        <Animated.View
          entering={reduce ? undefined : FadeIn.duration(180)}
          exiting={reduce ? undefined : FadeOut.duration(120)}
          className="px-4"
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 10, paddingBottom: insets.bottom + 10, backgroundColor: PAGE, borderTopWidth: 1, borderTopColor: LINE }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              const p = place.current;
              scroller.current?.scrollTo({ y: Math.max(0, p.section + p.list + p.row - p.view / 2), animated: !reduce });
            }}
            className="active:opacity-80"
            style={{ width: '100%', maxWidth: 808, alignSelf: 'center' }}>
            <ListRow r={mine} sub={toPass} />
          </Pressable>
        </Animated.View>
      ) : null}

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
