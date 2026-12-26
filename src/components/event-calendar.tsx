import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

import { DayGrid, GridArrow } from '@/components/day-grid';
import { FlameArt } from '@/components/flame-art';
import type { EventDetail } from '@/lib/events-api';
import { tc } from '@/lib/theme';
import { useLanguage } from '@/providers/language-provider';

const BRAND = tc('#3ddc68');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const DAY_MS = 86_400_000;
/** Days on one page: a three-month event fits; a longer one gets arrows. */
const PAGE = 91;

type Event = EventDetail['event'];

/** Which days of the event (1 is its first) the given dates are. */
const placesOf = (days: string[], startsOn: string) => {
  const first = Date.parse(`${startsOn}T00:00:00Z`);
  return new Set(days.map((d) => Math.round((Date.parse(`${d}T00:00:00Z`) - first) / DAY_MS) + 1));
};

/** Every day of the event, numbered from 1: the days with a photo are filled, days in a row joined together. */
export function EventCalendar({ event, days }: { event: Event; days: string[] }) {
  const { t } = useLanguage();
  const today = event.status === 'live' ? event.day : 0;
  const [page, setPage] = useState(Math.floor(Math.max(0, event.day - 1) / PAGE));
  const done = placesOf(days, event.startsOn);
  const first = page * PAGE + 1;
  const last = Math.min(event.totalDays, first + PAGE - 1);
  return (
    <View>
      {event.totalDays > PAGE ? (
        <View className="flex-row items-center justify-between" style={{ marginBottom: 6 }}>
          <GridArrow back label={t('ev.earlier')} off={!page} onPress={() => setPage(page - 1)} />
          <Text {...COMPACT_TEXT} className="text-[15px] font-bold text-white">{`${first} – ${last}`}</Text>
          <GridArrow label={t('ev.later')} off={last >= event.totalDays} onPress={() => setPage(page + 1)} />
        </View>
      ) : null}
      <DayGrid
        cells={Array.from({ length: last - first + 1 }, (_, i) => first + i).map((n) => ({ n, done: done.has(n), today: n === today, later: !!today && n > today }))}
        label={`${t('ev.done', { n: days.length })}. ${t('ev.dayOf', { n: event.day, total: event.totalDays })}`}
      />
    </View>
  );
}

/** What the filled days and the ring mean. */
export function CalendarKey({ live }: { live: boolean }) {
  const { t } = useLanguage();
  return (
    <View className="flex-row flex-wrap items-center justify-center" style={{ columnGap: 28, rowGap: 8, marginTop: 20 }}>
      <View className="flex-row items-center" style={{ gap: 8 }}>
        <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: BRAND }} />
        <Text {...COMPACT_TEXT} className="text-sm text-muted">{t('ev.photoAdded')}</Text>
      </View>
      {live ? (
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: BRAND }} />
          <Text {...COMPACT_TEXT} className="text-sm text-muted">{t('common.today')}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** A flame over the calendar when today's photo is in: it grows, stays a moment and goes. Nothing with reduced motion. */
export function Flame({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(0);
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!reduce) {
      scale.value = withSequence(
        withTiming(1.08, { duration: 380, easing: Easing.out(Easing.cubic) }),
        withTiming(0.97, { duration: 200 }),
        withTiming(1.04, { duration: 240 }),
        withTiming(1, { duration: 200 })
      );
      opacity.value = withDelay(1250, withTiming(0, { duration: 350 }));
    }
    const timer = setTimeout(onDone, reduce ? 0 : 1650);
    return () => clearTimeout(timer);
  }, [reduce, scale, opacity, onDone]);
  const look = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  if (reduce) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="items-center" style={{ position: 'absolute', left: 0, right: 0, top: 30 }}>
      <Animated.View style={[{ transformOrigin: 'bottom' }, look]}>
        <FlameArt width={200} />
      </Animated.View>
    </View>
  );
}
