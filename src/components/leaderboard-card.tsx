import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Avatar } from '@/components/avatar';
import { Confetti, Podium } from '@/components/leaderboard-podium';
import { getLeaderboard, type Leaderboard } from '@/lib/leaderboard-api';
import { tc } from '@/lib/theme';
import { useT } from '@/providers/language-provider';

const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
const WHITE = tc('#ffffff');
const SOFT = tc('#c9cfcb');
const UP = tc('#34d399');
const DOWN = tc('#f87171');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const HERO = [tc('#78ffa0'), BRAND, tc('#24b24c')] as const;

/**
 * The weekly Leaderboard at the end of Home (the user's pick, 2026-12-10): a card in the theme colour with the
 * top three on a small podium (blocks rise, pictures pop, the crown floats, confetti falls), then a dark strip
 * with the member's place, how far to the next person and a bar that fills, and the button to the full board.
 */
export function LeaderboardCard({ refreshKey }: { refreshKey?: string }) {
  const t = useT();
  const reduce = useReducedMotion();
  const [data, setData] = useState<Leaderboard | null>(null);
  const bar = useSharedValue(reduce ? 1 : 0);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      getLeaderboard()
        .then((d) => live && setData(d))
        .catch(() => undefined); // Without the board the card still opens the page.
      return () => {
        live = false;
      };
      // refreshKey: load again after the member ticks or logs something on Home.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey])
  );

  const scored = (data?.top.filter((r) => r.points > 0) ?? []).slice(0, 3);
  const me = data?.me ?? null;
  // The bar: the member's points out of the next person's (full when they lead).
  const target = me && data?.ahead ? me.points + data.ahead.by : (me?.points ?? 0);
  const share = me && target > 0 ? Math.min(1, me.points / target) : 0;

  useEffect(() => {
    if (!data) return;
    if (reduce) {
      bar.value = share;
      return;
    }
    bar.value = 0;
    bar.value = withDelay(900, withTiming(share, { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [data, share, reduce, bar]);
  const fill = useAnimatedStyle(() => ({ width: `${bar.value * 100}%` }));

  const boardName = data?.scope === 'community' && data.community ? data.community.name : t('lb.app');
  const status = !data ? null : data.daysLeft > 1 ? t('lb.daysLeft', { n: data.daysLeft }) : t('lb.lastDay');
  const line = !data
    ? null
    : !me
      ? data.onBreak
        ? t('lb.breakNote')
        : t('lb.hiddenNote')
      : !scored.length
        ? t('lb.cardFirst')
        : me.points === 0
          ? t('lb.noPoints')
          : data.ahead
            ? t('lb.cardToPass', { n: data.ahead.by, name: data.ahead.name ?? t('lb.member') })
            : t('lb.cardDefend');
  const playKey = data ? `${data.weekStart}:${data.scope}` : '';
  const move = me?.move ?? null;

  return (
    <View className="mx-5 mb-8 overflow-hidden rounded-3xl">
      <LinearGradient colors={HERO} locations={[0, 0.5, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14 }}>
        {scored.length ? <Confetti height={300} count={10} rounds={2} playKey={playKey} /> : null}

        {/* Whose board, and how long is left. */}
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <View className="flex-1">
            <Text {...COMPACT_TEXT} numberOfLines={1} className="font-black uppercase" style={{ fontSize: 11, letterSpacing: 1.3, color: INK }}>
              {t('lb.boardKicker', { name: boardName })}
            </Text>
            <Text {...COMPACT_TEXT} accessibilityRole="header" numberOfLines={1} className="font-black" style={{ fontSize: 22, color: INK }}>
              {t('lb.title')}
            </Text>
          </View>
          {status ? (
            <View className="flex-row items-center rounded-full" style={{ gap: 4, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: INK }}>
              <SymbolView name={{ ios: 'clock', android: 'schedule', web: 'schedule' }} tintColor={WHITE} size={11} weight="bold" />
              <Text {...COMPACT_TEXT} className="font-bold" style={{ fontSize: 12, color: WHITE }}>
                {status}
              </Text>
            </View>
          ) : null}
        </View>

        {/* The top three. */}
        <View style={{ marginTop: 10 }}>
          <Podium rows={scored} size="small" playKey={playKey} />
        </View>

        {/* The member: place, how far to the next person, and a bar that fills towards them. */}
        <View style={{ padding: 12, gap: 8, backgroundColor: INK, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 }}>
          <View className="flex-row items-center" style={{ gap: 10 }}>
            {me ? (
              <View className="rounded-full" style={{ padding: 2, backgroundColor: BRAND }}>
                <Avatar name={me.name ?? t('lb.member')} image={me.image} size={36} />
              </View>
            ) : null}
            <View className="flex-1">
              {me ? (
                <Text {...COMPACT_TEXT} numberOfLines={1} className="font-black" style={{ fontSize: 14, color: WHITE }}>
                  {t('lb.youRank', { rank: me.rank, n: me.points })}
                </Text>
              ) : null}
              {line ? (
                <Text {...COMPACT_TEXT} style={{ fontSize: 12, color: SOFT }}>
                  {line}
                </Text>
              ) : null}
            </View>
            {move ? (
              <View className="flex-row items-center" style={{ gap: 2 }}>
                <SymbolView
                  name={{ ios: move > 0 ? 'arrowtriangle.up.fill' : 'arrowtriangle.down.fill', android: move > 0 ? 'arrow_drop_up' : 'arrow_drop_down', web: move > 0 ? 'arrow_drop_up' : 'arrow_drop_down' }}
                  tintColor={move > 0 ? UP : DOWN}
                  size={11}
                />
                <Text {...COMPACT_TEXT} className="font-black" style={{ fontSize: 12, color: move > 0 ? UP : DOWN }}>
                  {move > 0 ? t('lb.moveUp', { n: move }) : t('lb.moveDown', { n: -move })}
                </Text>
              </View>
            ) : null}
          </View>
          {me && me.points > 0 ? (
            <View style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: tc('rgba(255,255,255,0.12)') }}>
              <Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: BRAND }, fill]} />
            </View>
          ) : null}
        </View>

        <Pressable
          onPress={() => router.push('/leaderboard' as never)}
          accessibilityRole="button"
          accessibilityLabel={t('lb.cardCta')}
          className="flex-row items-center justify-center active:opacity-80"
          style={{ marginTop: 12, height: 48, gap: 8, borderRadius: 14, backgroundColor: tc('#f4fff7') }}>
          <Text {...COMPACT_TEXT} numberOfLines={1} className="font-black" style={{ fontSize: 15, color: INK }}>
            {t('lb.cardCta')}
          </Text>
          <SymbolView name={{ ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' }} tintColor={INK} size={15} weight="bold" />
        </Pressable>
      </LinearGradient>
    </View>
  );
}
