import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Dimensions, Pressable, Text, View, type ViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { initialsOf, largePhoto } from '@/components/avatar';
import { DisplayText } from '@/components/display-text';
import { Crown, useCountUp } from '@/components/leaderboard-podium';
import { METAL, type Place } from '@/components/medal';
import { getLeaderboard, type Leaderboard, type LeaderboardRow } from '@/lib/leaderboard-api';
import { IS_LIGHT, tc } from '@/lib/theme';
import { useLanguage, useT } from '@/providers/language-provider';

const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
const WHITE = tc('#ffffff');
const CREAM = tc('#fbf7f2');
const MUTED = tc('#8fa396');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.2 } as const;

/** People on the card, the member included. */
const PEOPLE = 3;
const PHOTO = 104;

type Person = Pick<LeaderboardRow, 'name' | 'image' | 'points' | 'you' | 'rank'>;

/**
 * Who stands on the card: first and second place, then the member. A member who is first or second stands in their
 * own place, with the next people after them. `gap`: there are others between second place and the member.
 */
function peopleOf(data: Leaderboard): { people: Person[]; gap: boolean } {
  const scored = data.top.filter((r) => r.points > 0);
  if (!data.me) return { people: scored.slice(0, PEOPLE), gap: false };
  const me: Person = { ...data.me, you: true };
  const at = scored.findIndex((r) => r.you);
  if (at >= 0 && at < PEOPLE) return { people: scored.slice(0, PEOPLE), gap: false };
  const first = scored.filter((r) => !r.you).slice(0, PEOPLE - 1);
  return { people: [...first, me], gap: first.length === PEOPLE - 1 && me.rank > PEOPLE };
}

/** The line on the member's card. `gap` counts up inside it. */
function storyOf(data: Leaderboard): { kind: 'pass' | 'ahead' | 'level' | 'alone' | 'join' | 'first' | 'off'; gap: number; name: string | null } {
  const scored = [...data.top, ...data.near].filter((r) => r.points > 0);
  if (!data.me) return { kind: 'off', gap: 0, name: null };
  if (!scored.length) return { kind: 'first', gap: 0, name: null };
  if (data.me.points === 0) return { kind: 'join', gap: 0, name: null };
  if (data.ahead) return { kind: 'pass', gap: data.ahead.by, name: data.ahead.name };
  const next = scored.find((r) => !r.you);
  if (!next) return { kind: 'alone', gap: 0, name: null };
  const gap = data.me.points - next.points;
  return { kind: gap ? 'ahead' : 'level', gap, name: next.name };
}

/** The account picture (from Google sign-in), filling its box; big initials when there is none or it cannot load. */
function Picture({ person, big }: { person: Person; big?: boolean }) {
  const t = useT();
  const [failed, setFailed] = useState<string | null>(null);
  const image = person.image && person.image !== failed ? person.image : null;
  return (
    <View
      className="items-center justify-center overflow-hidden"
      style={big ? { width: PHOTO, alignSelf: 'stretch', backgroundColor: CREAM } : { width: 48, height: 48, borderRadius: 14, backgroundColor: tc('#26302a') }}>
      {image ? (
        <Image
          source={{ uri: largePhoto(image) }}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
          contentFit="cover"
          transition={150}
          cachePolicy="disk"
          onError={() => setFailed(image)}
          accessible={false}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <DisplayText allowFontScaling={false} style={{ fontSize: big ? 42 : 18, lineHeight: big ? 52 : 24, color: big ? INK : WHITE }}>
          {initialsOf(person.name ?? t('lb.member'))}
        </DisplayText>
      )}
    </View>
  );
}

/** Someone else: picture, name, points, and the place in gold, silver or bronze. */
function OtherRow({ person }: { person: Person }) {
  const t = useT();
  const metal = METAL[Math.min(3, Math.max(1, person.rank)) as Place];
  return (
    <View className="flex-row items-center" style={{ gap: 16, minHeight: 66, paddingRight: 18 }}>
      <Picture person={person} />
      <View className="flex-1">
        <View className="flex-row items-center" style={{ gap: 7 }}>
          <Text {...COMPACT_TEXT} numberOfLines={1} className="shrink font-bold text-white" style={{ fontSize: 16 }}>
            {person.name ?? t('lb.member')}
          </Text>
          {person.rank === 1 ? <Crown size={17} gold /> : null}
        </View>
        <Text {...COMPACT_TEXT} numberOfLines={1} style={{ marginTop: 1, fontSize: 13, color: MUTED, fontVariant: ['tabular-nums'] }}>
          {t('lb.pts', { n: person.points })}
        </Text>
      </View>
      <DisplayText allowFontScaling={false} style={{ minWidth: 54, textAlign: 'center', fontSize: 32, lineHeight: 40, color: IS_LIGHT ? metal.dark : metal.mid }}>
        {String(person.rank)}
      </DisplayText>
    </View>
  );
}

/** The member, big and in the theme's colour. */
function YouCard({ person, line, play }: { person: Person; line: string | null; play: boolean }) {
  const t = useT();
  const reduce = useReducedMotion();
  const place = person.points > 0 ? String(person.rank) : '–';
  const size = place.length > 2 ? 44 : place.length > 1 ? 62 : 82;
  const enter = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) enter.value = 1;
    else if (play) enter.value = withTiming(1, { duration: 480, easing: Easing.out(Easing.back(1.6)) });
  }, [play, reduce, enter]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: 0.92 + enter.value * 0.08 }] }));
  return (
    <Animated.View className="flex-row items-center overflow-hidden" style={[{ gap: 16, minHeight: 108, marginVertical: 6, paddingRight: 18, borderRadius: 24, backgroundColor: BRAND }, pop]}>
      <Picture person={person} big />
      <View className="flex-1" style={{ paddingVertical: 10 }}>
        <DisplayText {...COMPACT_TEXT} numberOfLines={1} style={{ fontSize: 24, lineHeight: 30, color: INK }}>
          {t('lb.you')}
        </DisplayText>
        <Text {...COMPACT_TEXT} numberOfLines={1} className="font-bold" style={{ fontSize: 14, lineHeight: 19, color: INK, fontVariant: ['tabular-nums'] }}>
          {t('lb.pts', { n: person.points })}
        </Text>
        {line ? (
          <Text {...COMPACT_TEXT} style={{ fontSize: 14, lineHeight: 19, color: INK, fontVariant: ['tabular-nums'] }}>
            {line}
          </Text>
        ) : null}
      </View>
      <DisplayText allowFontScaling={false} style={{ fontSize: size, lineHeight: size * 1.1, color: INK }}>
        {place}
      </DisplayText>
    </Animated.View>
  );
}

/** True once the card has been scrolled into view, so its entrance is seen and not played far down the page. */
function useSeen(ready: boolean) {
  const ref = useRef<ViewInstance>(null);
  const [seen, setSeen] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!ready || seen) return;
      const timer = setInterval(() => {
        ref.current?.measureInWindow((_x, y, _w, h) => {
          if (h > 0 && y + h * 0.45 < Dimensions.get('window').height && y + h > 0) setSeen(true);
        });
      }, 250);
      return () => clearInterval(timer);
    }, [ready, seen])
  );
  return { ref, seen };
}

/**
 * The weekly Leaderboard at the end of Home, kept simple: first place, second place, then the member's own place, big
 * and in colour, with the points to the next person. Tapping it anywhere opens the full board.
 */
export function LeaderboardCard({ refreshKey }: { refreshKey?: string }) {
  const { t, language } = useLanguage();
  const indic = language !== 'en';
  const reduce = useReducedMotion();
  const [data, setData] = useState<Leaderboard | null>(null);
  const { ref, seen } = useSeen(!!data);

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

  const { people, gap } = data ? peopleOf(data) : { people: [], gap: false };
  const s = data ? storyOf(data) : null;
  const n = useCountUp(seen || reduce ? (s?.gap ?? 0) : 0, 350);
  const full = s?.name ?? t('lb.member');
  // The line is narrow: a long name shows its first word.
  const name = full.length > 10 ? full.split(' ')[0] : full;
  const say = (points: number) =>
    !s || !data
      ? null
      : {
          pass: t('lb.cardToPass', { n: points, name }),
          ahead: t('lb.cardAhead', { n: points, name }),
          level: t('lb.cardLevel', { name }),
          alone: t('lb.cardDefend'),
          join: t('lb.cardJoin'),
          first: t('lb.cardFirst'),
          off: data.onBreak ? t('lb.breakNote') : t('lb.hiddenNote'),
        }[s.kind];

  const status = !data ? null : data.daysLeft > 1 ? t('lb.daysLeft', { n: data.daysLeft }) : t('lb.lastDay');
  const rank = data?.me && data.me.points > 0 ? t('lb.youRank', { rank: data.me.rank, n: data.me.points }) : null;

  return (
    <View ref={ref} collapsable={false} className="mx-5 mb-8">
      <Pressable
        onPress={() => router.push('/leaderboard' as never)}
        accessibilityRole="button"
        accessibilityLabel={[t('lb.title'), rank, say(s?.gap ?? 0), status, t('lb.cardCta')].filter(Boolean).join('. ')}
        className="active:opacity-80">
        <View className="flex-row items-center gap-2">
          <DisplayText {...COMPACT_TEXT} numberOfLines={1} adjustsFontSizeToFit className="flex-1 text-[22px] leading-7 tracking-tight text-white" style={indic ? { fontSize: 19 } : undefined}>
            {t('lb.title')}
          </DisplayText>
          {status ? (
            <Text {...COMPACT_TEXT} numberOfLines={1} className="text-[13px] text-muted">
              {status}
            </Text>
          ) : null}
        </View>
        {s?.kind === 'off' ? (
          <Text {...COMPACT_TEXT} style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: MUTED }}>
            {say(0)}
          </Text>
        ) : null}

        <View style={{ marginTop: 10 }}>
          {people.map((p, i) => (
            <View key={p.you ? 'you' : `${p.rank}:${p.name}:${i}`}>
              {p.you && gap ? (
                <View className="items-center" style={{ width: 48, gap: 4, paddingTop: 3, paddingBottom: 6 }}>
                  {[0, 1, 2].map((d) => (
                    <View key={d} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: MUTED }} />
                  ))}
                </View>
              ) : null}
              {p.you ? <YouCard person={p} line={say(n)} play={seen} /> : <OtherRow person={p} />}
            </View>
          ))}
        </View>

        {/* Looks like the big button it was; the whole section opens the board. */}
        <View className="flex-row items-center justify-center rounded-full" style={{ height: 54, gap: 10, marginTop: 12, backgroundColor: tc('rgba(255,255,255,0.12)') }}>
          <Text {...COMPACT_TEXT} numberOfLines={1} className="font-bold text-white" style={{ fontSize: 16 }}>
            {t('lb.cardCta')}
          </Text>
          <SymbolView name={{ ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' }} tintColor={BRAND} size={16} weight="bold" />
        </View>
      </Pressable>
    </View>
  );
}
