import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { DisplayText } from '@/components/display-text';
import { METAL, type Place } from '@/components/medal';
import type { LeaderboardRow } from '@/lib/leaderboard-api';
import { IS_LIGHT, tc } from '@/lib/theme';
import { useT } from '@/providers/language-provider';

// The pillars are the page's own colour, so they look like the page itself rising into the coloured hero.
const PILLAR = tc('#000000');
const INK = tc('#050a07');
const WHITE = tc('#ffffff');
const MUTED = tc('#8fa396');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.2 } as const;

const HEIGHT = { 1: 284, 2: 240, 3: 212 } as const;
const NUMBER = { 1: 76, 2: 54, 3: 40 } as const;
/** Space between a pillar's edge and the picture in its round top. */
const RIM = 7;
const GAP = 10;
const CROWN = 30;
const RISE_MS = 520;

/** Gold, silver or bronze, deep enough to read on the pillar (white in the White look). */
const metalOf = (place: Place) => (IS_LIGHT ? METAL[place].dark : METAL[place].mid);

/** Dark on the coloured hero; `gold` for a dark page. */
export function Crown({ size, gold }: { size: number; gold?: boolean }) {
  const fill = gold ? metalOf(1) : INK;
  return (
    <Svg width={size} height={size * 0.8} viewBox="0 0 30 24" accessible={false}>
      <Path d="M3 19 L1.5 6.5 L9 12 L15 2.5 L21 12 L28.5 6.5 L27 19 Z" fill={fill} stroke={fill} strokeWidth={2} strokeLinejoin="round" />
      <Circle cx={15} cy={14.5} r={2} fill={gold ? INK : METAL[1].mid} />
    </Svg>
  );
}

/** Counts up to `to` after `delay`. */
export function useCountUp(to: number, delay: number, playKey?: string) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? to : 0);
  useEffect(() => {
    let frame = 0;
    const start = Date.now() + (reduce ? -10_000 : delay);
    const step = () => {
      const p = Math.min(1, Math.max(0, (Date.now() - start) / 600));
      setN(Math.round(to * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to, delay, playKey, reduce]);
  return n;
}

/** One person on a pillar: picture in the round top, name, points, and the place as a big metal number. */
function Pillar({ row, width, order, playKey, label }: { row: LeaderboardRow; width: number; order: number; playKey?: string; label?: (n: number) => string }) {
  const t = useT();
  const reduce = useReducedMotion();
  const place = Math.min(3, Math.max(1, row.rank)) as Place;
  const height = HEIGHT[place];
  const delay = 120 + order * 140;
  const name = row.you ? t('lb.you') : (row.name ?? t('lb.member'));
  // A pillar is narrow: a long name shows its first word there (the screen reader still says all of it).
  const short = name.length > 11 ? name.split(' ')[0] : name;
  const points = useCountUp(row.points, delay + 200, playKey);

  const up = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      up.value = 1;
      return;
    }
    up.value = 0;
    up.value = withDelay(delay, withTiming(1, { duration: RISE_MS, easing: Easing.out(Easing.cubic) }));
  }, [playKey, reduce, delay, up]);
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - up.value) * (height + CROWN) }] }));

  return (
    <Animated.View accessible accessibilityLabel={label ? `${row.rank}. ${name}, ${label(row.points)}` : t('lb.rowA11y', { rank: row.rank, name, n: row.points })} style={[{ width, alignItems: 'center' }, rise]}>
      {place === 1 ? (
        <View style={{ height: CROWN }}>
          <Crown size={32} />
        </View>
      ) : null}
      <View className="items-center" style={{ width, height, padding: RIM, borderTopLeftRadius: width / 2, borderTopRightRadius: width / 2, backgroundColor: PILLAR }}>
        <Avatar name={row.name ?? t('lb.member')} image={row.image} size={width - RIM * 2} letterSize={32} />
        <Text {...COMPACT_TEXT} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} className="font-bold" style={{ marginTop: 8, fontSize: short.length > 9 ? 14 : 15, color: WHITE, maxWidth: '100%' }}>
          {short}
        </Text>
        <Text {...COMPACT_TEXT} numberOfLines={1} style={{ marginTop: 1, fontSize: 13, color: MUTED, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
          {label ? label(points) : t('lb.pts', { n: points })}
        </Text>
        <View className="flex-1 justify-center">
          <DisplayText allowFontScaling={false} style={{ fontSize: NUMBER[place], lineHeight: NUMBER[place] * 1.1, color: metalOf(place) }}>
            {String(row.rank)}
          </DisplayText>
        </View>
      </View>
    </Animated.View>
  );
}

/**
 * The top three as pillars: 2nd, 1st, 3rd. The height follows the rank, so people level on points stand equally
 * high. Only people who scored get a pillar (no empty places). `playKey` plays the entrance again; `label` writes the
 * number when it is not points ("12 days" for an event).
 */
export function Podium({ rows, playKey, label }: { rows: LeaderboardRow[]; playKey?: string; label?: (n: number) => string }) {
  const [room, setRoom] = useState(0);
  const width = Math.min(124, Math.floor((room - GAP * 2) / 3));
  // Last place first, the winner at the end.
  const spots = [1, 0, 2].filter((i) => rows[i]).map((i) => ({ row: rows[i], order: rows.length - 1 - i }));
  return (
    <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)} className="flex-row items-end justify-center" style={{ gap: GAP, minHeight: HEIGHT[1] + CROWN, overflow: 'hidden' }}>
      {room > 0 ? spots.map(({ row, order }) => <Pillar key={`${playKey}:${order}`} row={row} width={width} order={order} playKey={playKey} label={label} />) : null}
    </View>
  );
}

// ── Confetti ───────────────────────────────────────────────────────────────────────────────────

function Bit({ i, height, rounds }: { i: number; height: number; rounds: number }) {
  const p = useSharedValue(0);
  const left = `${(i * 37 + 7) % 97}%` as const;
  const duration = 2600 + (i % 4) * 400;
  useEffect(() => {
    p.value = withSequence(withTiming(0, { duration: 0 }), withDelay(700 + ((i * 370) % 2000), withRepeat(withTiming(1, { duration, easing: Easing.linear }), rounds, false)));
  }, [p, i, duration, rounds]);
  const style = useAnimatedStyle(() => ({
    opacity: p.value > 0 && p.value < 1 ? (p.value < 0.1 ? p.value * 10 : 1 - p.value * 0.9) : 0,
    transform: [{ translateY: -20 + p.value * (height + 20) }, { rotate: `${p.value * 600}deg` }],
  }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left, width: 7, height: 11, borderRadius: 2, backgroundColor: [WHITE, METAL[1].light, INK][i % 3] }, style]} />;
}

/** Confetti for a member who is in the top three: a short fall, then it stops. Nothing with reduced motion. */
export function Confetti({ height, count = 16, rounds = 2, playKey }: { height: number; count?: number; rounds?: number; playKey?: string }) {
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
