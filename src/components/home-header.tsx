import { router, useFocusEffect } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { CoachLogo } from '@/components/coach-logo';
import { DisplayText } from '@/components/display-text';
import { FlameArt } from '@/components/flame-art';
import { blobPath } from '@/lib/blob-path';
import { addDays, formatWeekday, getWeekDays, isSameDay, type CalendarDay } from '@/lib/datetime';
import type { Key } from '@/lib/i18n';
import { getScore, type Score } from '@/lib/leaderboard-api';
import { useLanguage, useT } from '@/providers/language-provider';
import { tc, IS_LIGHT } from '@/lib/theme';

const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

const BRAND = tc('#3ddc68');

/**
 * The bell on Home. Quiet when there is nothing new; with unread notifications it turns green,
 * swings every few seconds and a soft ring pulses around it.
 */
function NotificationBell({ unread, onPress }: { unread: number; onPress: () => void }) {
  const t = useT();
  const reduced = useReducedMotion();
  const swing = useSharedValue(0);
  const pulse = useSharedValue(0);
  const has = unread > 0;

  useEffect(() => {
    if (!has || reduced) {
      swing.value = 0;
      pulse.value = 0;
      return;
    }
    const to = (value: number, ms: number) => withTiming(value, { duration: ms, easing: Easing.inOut(Easing.quad) });
    swing.value = withRepeat(withSequence(to(1, 90), to(-1, 160), to(0.6, 140), to(-0.4, 120), to(0, 100), withDelay(3200, to(0, 1))), -1);
    pulse.value = withRepeat(withSequence(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), withDelay(2200, withTiming(0, { duration: 1 }))), -1);
  }, [has, reduced, swing, pulse]);

  const bellStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${swing.value * 16}deg` }] }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: (1 - pulse.value) * 0.55, transform: [{ scale: 1 + pulse.value * 0.55 }] }));

  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={has ? t('hm.notificationsUnread', { n: unread }) : t('hm.notifications')}
      className="items-center justify-center active:opacity-80"
      style={{ width: 46, height: 46 }}>
      {has ? (
        <Animated.View
          pointerEvents="none"
          style={[{ position: 'absolute', width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: BRAND }, ringStyle]}
        />
      ) : null}
      <View
        className="items-center justify-center"
        style={{
          width: 46,
          height: 46,
          borderRadius: 23,
          borderWidth: 1,
          borderColor: has ? tc('rgba(61,220,104,0.55)') : tc('rgba(255,255,255,0.1)'),
          backgroundColor: has ? tc('rgba(61,220,104,0.16)') : tc('#0b1a11'),
        }}>
        <Animated.View style={bellStyle}>
          <SymbolView
            name={
              has
                ? { ios: 'bell.badge.fill', android: 'notifications_active', web: 'notifications_active' }
                : { ios: 'bell', android: 'notifications_none', web: 'notifications_none' }
            }
            tintColor={has ? BRAND : tc('white')}
            size={20}
          />
        </Animated.View>
      </View>
      {has ? (
        <View
          className="absolute items-center justify-center"
          style={{ right: -3, top: -3, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: BRAND, borderWidth: 2, borderColor: tc('#000000') }}>
          <Text {...COMPACT_TEXT} className="font-black text-ink" style={{ fontSize: 10, lineHeight: 13 }}>
            {unread > 9 ? '9+' : unread}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * The way into the AI coach, at the top right of Home: the coach's own mark (the dumbbell robot), on its own.
 */
function CoachButton({ onPress }: { onPress: () => void }) {
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('hm.askCoach')}
      className="items-center justify-center active:opacity-80"
      style={{ width: 46, height: 46 }}>
      <CoachLogo size={46} />
    </Pressable>
  );
}

/** 950, 4,820, then 12.4k: short enough for the pill. On a very narrow phone 4.8k already. */
function shortCount(n: number, locale: string, narrow: boolean) {
  if (n < (narrow ? 1000 : 10_000)) return n.toLocaleString(locale);
  return `${(Math.floor(n / 100) / 10).toLocaleString(locale)}k`;
}

/** One of the two round pills at the top left of Home: a picture and a number. */
function ScorePill({ icon, text, label, shrinks, onPress }: { icon: ReactNode; text: string; label: string; shrinks?: boolean; onPress: () => void }) {
  const { width } = useWindowDimensions();
  // Both pills, the bell and the coach have to fit in one row.
  const side = width < 350 ? 8 : 11;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`flex-row items-center justify-center rounded-full active:opacity-80 ${shrinks ? 'shrink' : ''}`}
      style={{ height: 34, gap: 5, paddingHorizontal: side, borderWidth: 1, borderColor: tc('rgba(255,255,255,0.1)'), backgroundColor: tc('#0b1a11') }}>
      {icon}
      <Text maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit={shrinks} className="shrink font-black text-white" style={{ fontSize: 14, fontVariant: ['tabular-nums'] }}>
        {text}
      </Text>
    </Pressable>
  );
}

/**
 * The top of Home, which stays in place while the page scrolls: the streak and the XP at the left, the bell and the
 * AI coach at the right. `refreshKey` changes when something was logged, so the numbers are asked for again.
 */
export function HomeTopBar({ unread, locale, refreshKey, onNotifications, onCoach }: {
  unread: number;
  locale: string;
  refreshKey: string;
  onNotifications: () => void;
  /** Opens the AI coach. (The member's own profile is the Profile tab.) */
  onCoach: () => void;
}) {
  const t = useT();
  const { width } = useWindowDimensions();
  /** Null until the first answer; a failed look keeps what is shown. */
  const [score, setScore] = useState<Score | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      // A moment later, so what was just logged is saved first, and quick taps ask once.
      const timer = setTimeout(() => {
        getScore()
          .then((next) => live && setScore(next))
          .catch(() => undefined);
      }, 600);
      return () => {
        live = false;
        clearTimeout(timer);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey])
  );
  const streak = score?.streak ?? 0;
  const xp = score ? t('hm.xp', { n: shortCount(score.xp, locale, width < 350) }) : '–';
  return (
    <View className="flex-row items-center justify-between px-5" style={{ gap: 12 }}>
      <View className="flex-1 flex-row items-center" style={{ gap: 8 }}>
        <ScorePill
          icon={<View style={{ opacity: streak ? 1 : 0.4 }}><FlameArt width={13} /></View>}
          text={score ? String(streak) : '–'}
          label={score ? `${t('act.streak')}: ${t(streak === 1 ? 'care.streakOne' : 'care.streakMany', { n: streak })}` : t('act.streak')}
          onPress={() => router.push('/streak' as never)}
        />
        <ScorePill
          icon={<SymbolView name={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }} tintColor={BRAND} size={15} />}
          text={xp}
          shrinks
          label={score ? xp : t('lb.title')}
          onPress={() => router.push('/leaderboard' as never)}
        />
      </View>
      <View className="flex-row items-center gap-2.5">
        <NotificationBell unread={unread} onPress={onNotifications} />
        <CoachButton onPress={onCoach} />
      </View>
    </View>
  );
}

export function monthYear(day: CalendarDay, locale: string) {
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(day.year, day.month - 1, day.day))
  );
}

/** One white peanut shape with two lobes: previous week on the left, next week on the right. */
export function WeekArrows({ onStep }: { onStep: (step: number) => void }) {
  const t = useT();
  const R = 22;
  const D = 46;
  const lobes: readonly { label: Key; step: number; icon: SymbolViewProps['name'] }[] = [
    { label: 'hm.prevWeek', step: -1, icon: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' } },
    { label: 'hm.nextWeek', step: 1, icon: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' } },
  ];
  return (
    <View style={{ width: R * 2 + D, height: R * 2 }}>
      <Svg width={R * 2 + D} height={R * 2} style={{ position: 'absolute' }} pointerEvents="none">
        {/* Light grey on black; on white a white pill with a hairline edge (not turned dark). */}
        <Path d={blobPath(2, R, D, 10)} fill={IS_LIGHT ? '#ffffff' : tc('#e9ebea')} stroke={IS_LIGHT ? 'rgba(0,0,0,0.1)' : undefined} strokeWidth={IS_LIGHT ? 1 : 0} />
      </Svg>
      {lobes.map((b, i) => (
        <Pressable
          key={b.label}
          onPress={() => onStep(b.step)}
          accessibilityRole="button"
          accessibilityLabel={t(b.label)}
          style={{ position: 'absolute', left: i * D + (i === 0 ? 0 : 0), top: 0, width: R * 2, height: R * 2, alignItems: 'center', justifyContent: 'center' }}
          className="active:opacity-60">
          <SymbolView name={b.icon} tintColor={IS_LIGHT ? '#2b2b2e' : tc('#1c241f')} size={22} weight="light" />
        </Pressable>
      ))}
    </View>
  );
}

/**
 * The body, then the month row with the joined previous/next pill, and the 7-day strip.
 * The arrows only move the week that is shown; the plan and numbers below are always today's.
 */
export function HomeHeader({
  today,
  firstWeekday,
  locale,
  offset,
  onOffsetChange,
  hero,
  afterHero,
}: {
  today: CalendarDay;
  firstWeekday: number;
  locale: string;
  offset: number;
  onOffsetChange: (offset: number) => void;
  /** Shown first, above the calendar. */
  hero?: ReactNode;
  /** Right under the hero, before the month row (the Add meal button). */
  afterHero?: ReactNode;
}) {
  const { t, language } = useLanguage();
  const indic = language !== 'en';
  const days = getWeekDays(addDays(today, offset * 7), firstWeekday);
  const shownMonth = monthYear(days[3], locale);

  return (
    <View className="px-5">
      {hero}
      {afterHero}

      <View className="mt-5 flex-row items-center justify-between">
        <DisplayText {...COMPACT_TEXT} className={`text-xl tracking-tight text-white ${indic ? 'mr-3 flex-1' : ''}`} numberOfLines={1} adjustsFontSizeToFit={indic}>
          {shownMonth}
        </DisplayText>
        <WeekArrows onStep={(s) => onOffsetChange(offset + s)} />
      </View>

      <View className="mt-5 flex-row">
        {days.map((d) => {
          const isToday = isSameDay(d, today);
          return (
            <View
              key={`${d.year}-${d.month}-${d.day}`}
              accessible
              accessibilityLabel={isToday ? t('hm.dayIsToday', { day: `${formatWeekday(d, locale, 'long')} ${d.day}` }) : `${formatWeekday(d, locale, 'long')} ${d.day}`}
              className="flex-1 items-center gap-2">
              <Text {...COMPACT_TEXT} className={`text-sm font-semibold ${isToday ? 'text-white' : 'text-muted'}`}>
                {formatWeekday(d, locale, 'narrow')}
              </Text>
              <View
                style={{ width: 42, height: 42, borderRadius: 21 }}
                className={`items-center justify-center ${isToday ? 'bg-brand' : ''}`}>
                <Text {...COMPACT_TEXT} className={`text-base font-bold ${isToday ? 'text-ink' : 'text-muted'}`}>
                  {d.day}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
