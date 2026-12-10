import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Polygon } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { METAL, type Place } from '@/components/medal';
import type { LeaderboardRow } from '@/lib/leaderboard-api';
import { tc } from '@/lib/theme';
import { useT } from '@/providers/language-provider';

// The podium stands on the theme colour (the hero of the Leaderboard page and the Home card), so its words are
// in INK. Gold, silver and bronze keep their own colours in every theme.
const INK = tc('#050a07');
const WHITE = tc('#ffffff');
const BLOCK = { 1: tc('#050a07'), 2: tc('#0b1a11'), 3: tc('#0b1a11') } as const;
const BLOCK_TOP = { 1: tc('#12251a'), 2: tc('#12251a'), 3: tc('#12251a') } as const;
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

/** Sizes for the full page and for the smaller Home card. */
const SIZES = {
  big: { avatar: { 1: 84, 2: 64, 3: 64 }, block: { 1: 118, 2: 86, 3: 64 }, number: { 1: 58, 2: 44, 3: 38 }, crown: 30, name: 15, top: 12 },
  small: { avatar: { 1: 62, 2: 48, 3: 48 }, block: { 1: 70, 2: 50, 3: 36 }, number: { 1: 38, 2: 28, 3: 24 }, crown: 24, name: 13, top: 0 },
} as const;

/** The light top face of a block, seen a little from above: a wide trapezium. */
function BlockTop({ place, height }: { place: Place; height: number }) {
  return (
    <Svg width="100%" height={height} viewBox="0 0 100 10" preserveAspectRatio="none">
      <Polygon points={place === 1 ? '8,0 92,0 100,10 0,10' : '10,0 90,0 100,10 0,10'} fill={BLOCK_TOP[place]} />
    </Svg>
  );
}

/** One place: crown (only #1), picture, name, points, then the numbered block it stands on. */
function Spot({ place, row, size, go }: { place: Place; row: LeaderboardRow | null; size: 'big' | 'small'; go: SharedValue<number> }) {
  const t = useT();
  const s = SIZES[size];
  const first = place === 1;
  const a = s.avatar[place];
  const name = row ? (row.you ? t('lb.you') : (row.name ?? t('lb.member'))) : '—';
  // Blocks rise first (#1, #2, #3), then the pictures pop on top of them.
  const order = { 1: 0, 2: 1, 3: 2 }[place];
  const rise = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, go.value * 1.6 - order * 0.15));
    return { transform: [{ scaleY: p }], opacity: p > 0 ? 1 : 0 };
  });
  const pop = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, go.value * 2 - 0.8 - order * 0.2));
    // A small overshoot, so it lands with a bounce.
    const scale = p < 0.7 ? (p / 0.7) * 1.12 : 1.12 - ((p - 0.7) / 0.3) * 0.12;
    return { transform: [{ scale }], opacity: p > 0 ? 1 : 0 };
  });
  const crown = useCrownBob(first);

  return (
    <View
      className="items-center"
      style={{ flex: first ? 1.1 : 1 }}
      accessible
      accessibilityLabel={row ? t('lb.rowA11y', { rank: place, name, n: row.points }) : String(place)}>
      {first ? (
        <Animated.View style={crown}>
          <SymbolView name={{ ios: 'crown.fill', android: 'workspace_premium', web: 'workspace_premium' }} tintColor={METAL[1].mid} size={s.crown} />
        </Animated.View>
      ) : null}
      <Animated.View style={pop}>
        <View
          className="items-center justify-center rounded-full"
          style={{ width: a + 8, height: a + 8, borderWidth: first ? 4 : 3, borderColor: row ? (first ? METAL[1].mid : WHITE) : tc('rgba(5,10,7,0.25)'), backgroundColor: first ? INK : 'transparent' }}>
          {row ? (
            <Avatar name={row.name ?? t('lb.member')} image={row.image} size={a} />
          ) : (
            <View className="items-center justify-center rounded-full" style={{ width: a, height: a, backgroundColor: tc('rgba(5,10,7,0.18)') }}>
              <Text className="font-black" style={{ fontSize: a / 3, color: INK }}>
                ?
              </Text>
            </View>
          )}
        </View>
      </Animated.View>
      <Text {...COMPACT_TEXT} numberOfLines={1} className="font-black" style={{ marginTop: 6, fontSize: first ? s.name + 1 : s.name, color: INK, maxWidth: '94%' }}>
        {name}
      </Text>
      {row ? (
        size === 'big' ? (
          <View className="rounded-full" style={{ marginTop: 4, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: INK }}>
            <Text {...COMPACT_TEXT} className="font-bold" style={{ fontSize: 12, color: first ? METAL[1].mid : WHITE }}>
              {t('lb.pts', { n: row.points })}
            </Text>
          </View>
        ) : (
          <Text {...COMPACT_TEXT} className="font-bold" style={{ fontSize: 12, color: INK }}>
            {row.points}
          </Text>
        )
      ) : null}
      <Animated.View style={[{ width: '100%', marginTop: size === 'big' ? 10 : 6, transformOrigin: 'bottom' }, rise]}>
        {s.top ? <BlockTop place={place} height={s.top} /> : null}
        <View
          className="items-center"
          style={{
            height: s.block[place],
            paddingTop: size === 'big' ? 8 : 4,
            backgroundColor: BLOCK[place],
            borderTopLeftRadius: s.top ? 0 : 12,
            borderTopRightRadius: s.top ? 0 : 12,
          }}>
          <Text allowFontScaling={false} className="font-black" style={{ fontSize: s.number[place], lineHeight: s.number[place] * 1.05, color: METAL[place].mid }}>
            {place}
          </Text>
        </View>
      </Animated.View>
    </View>
  );
}

/** The crown floats up and down a little, for ever (still when the phone asks for less motion). */
function useCrownBob(on: boolean) {
  const reduce = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (!on || reduce) return;
    y.value = withRepeat(withSequence(withTiming(-4, { duration: 900, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 900, easing: Easing.inOut(Easing.quad) })), -1);
  }, [on, reduce, y]);
  return useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
}

/**
 * The top three on a podium: 2nd, 1st, 3rd, each standing on a numbered block. `playKey` replays the blocks
 * rising and the pictures popping (for example each time the board loads).
 */
export function Podium({ rows, size, playKey }: { rows: LeaderboardRow[]; size: 'big' | 'small'; playKey?: string }) {
  const reduce = useReducedMotion();
  const go = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      go.value = 1;
      return;
    }
    go.value = 0;
    go.value = withDelay(100, withTiming(1, { duration: 1400, easing: Easing.out(Easing.cubic) }));
  }, [playKey, reduce, go]);
  return (
    <View className="flex-row items-end">
      <Spot place={2} row={rows[1] ?? null} size={size} go={go} />
      <Spot place={1} row={rows[0] ?? null} size={size} go={go} />
      <Spot place={3} row={rows[2] ?? null} size={size} go={go} />
    </View>
  );
}

// ── Confetti ───────────────────────────────────────────────────────────────────────────────────

/** Confetti colours: a picture, so raw gold and white plus the ink. */
const BITS = ['#ffcc33', '#ffffff', '#050a07', '#fff3b0', '#ffcc33', '#ffffff'];

function Bit({ i, height, rounds }: { i: number; height: number; rounds: number }) {
  const p = useSharedValue(0);
  const left = `${(i * 37 + 7) % 97}%` as const;
  const duration = 2600 + (i % 4) * 400;
  useEffect(() => {
    p.value = withDelay((i * 370) % 2800, withRepeat(withTiming(1, { duration, easing: Easing.linear }), rounds, false));
  }, [p, i, duration, rounds]);
  const style = useAnimatedStyle(() => ({
    opacity: p.value > 0 && p.value < 1 ? (p.value < 0.1 ? p.value * 10 : 1 - p.value * 0.9) : 0,
    transform: [{ translateY: -20 + p.value * (height + 20) }, { rotate: `${p.value * 600}deg` }],
  }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left, width: 7, height: 11, borderRadius: 2, backgroundColor: i % 3 === 2 ? INK : BITS[i % BITS.length] }, style]} />;
}

/** Confetti falling over the hero for a few rounds, then it stops. Nothing when the phone asks for less motion. */
export function Confetti({ height, count = 14, rounds = 3, playKey }: { height: number; count?: number; rounds?: number; playKey?: string }) {
  const reduce = useReducedMotion();
  const bits = useMemo(() => Array.from({ length: count }, (_, i) => i), [count]);
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height, overflow: 'hidden' }}>
      {bits.map((i) => (
        <Bit key={`${playKey ?? ''}:${i}`} i={i} height={height} rounds={rounds} />
      ))}
    </View>
  );
}
