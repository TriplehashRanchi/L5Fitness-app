import { useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { DayGrid, GridArrow, type DayCell } from '@/components/day-grid';
import { DisplayText } from '@/components/display-text';
import { FlameArt } from '@/components/flame-art';
import { monthYear } from '@/components/home-header';
import { Block, Screen } from '@/components/screen';
import { useDeviceClock } from '@/hooks/use-device-clock';
import { useForegroundReload } from '@/hooks/use-foreground-reload';
import { addDays, formatWeekday, getWeekDays, toDayKey, weekdayOf, type CalendarDay } from '@/lib/datetime';
import { messageFrom } from '@/lib/http';
import { getStreak, type StreakDetail } from '@/lib/leaderboard-api';
import { tc } from '@/lib/theme';
import { useLanguage } from '@/providers/language-provider';

const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
/** Months the calendar goes back. */
const MONTHS = 12;

/** One month, the days that count filled and joined. */
function Month({ data, locale, firstWeekday }: { data: StreakDetail; locale: string; firstWeekday: number }) {
  const { t } = useLanguage();
  const [back, setBack] = useState(0);
  const [year, month, day] = data.today.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1 - back, 1));
  const first: CalendarDay = { year: start.getUTCFullYear(), month: start.getUTCMonth() + 1, day: 1 };
  const length = new Date(Date.UTC(first.year, first.month, 0)).getUTCDate();
  const done = new Set(data.days);
  const cells: (DayCell | null)[] = Array.from({ length: (weekdayOf(first) - firstWeekday + 7) % 7 }, () => null);
  for (let i = 0; i < length; i++) {
    const key = toDayKey(addDays(first, i));
    cells.push({ n: i + 1, done: done.has(key), today: key === data.today, later: key > data.today });
  }
  const title = monthYear(first, locale);
  return (
    <Block>
      <View className="flex-row items-center justify-between" style={{ marginBottom: 10 }}>
        <GridArrow back label={t('care.prevMonth')} off={back >= MONTHS} onPress={() => setBack(back + 1)} />
        <DisplayText {...COMPACT_TEXT} accessibilityRole="header" className="text-xl text-white">{title}</DisplayText>
        <GridArrow label={t('care.nextMonth')} off={!back} onPress={() => setBack(back - 1)} />
      </View>
      <View className="flex-row" style={{ marginBottom: 8 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {getWeekDays({ year, month, day }, firstWeekday).map((d) => (
          <Text key={d.day} maxFontSizeMultiplier={1.15} className="flex-1 text-center text-[13px] font-semibold text-muted">{formatWeekday(d, locale, 'narrow')}</Text>
        ))}
      </View>
      <DayGrid cells={cells} label={`${title}. ${t('act.streak')}: ${cells.filter((c) => c?.done).length}`} />
    </Block>
  );
}

/** The streak: how many days in a row, and the month's days. What makes a day count is behind the i. */
export default function StreakScreen() {
  const { t } = useLanguage();
  const { format, firstWeekday } = useDeviceClock();
  const [data, setData] = useState<StreakDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [rule, setRule] = useState(false);
  const load = useCallback(async () => {
    try {
      setData(await getStreak());
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  useForegroundReload(() => void load());
  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const info = (
    <Pressable onPress={() => setRule(true)} accessibilityRole="button" accessibilityLabel={t('care.streakHow')} className="h-11 w-11 items-center justify-center rounded-full border border-white-a10 active:opacity-70">
      <SymbolView name={{ ios: 'info', android: 'info', web: 'info' }} tintColor={tc('white')} size={18} />
    </Pressable>
  );
  return (
    <Screen title={t('act.streak')} action={info} error={error} refreshing={refreshing} onRefresh={() => void refresh()}>
      {!data && !error ? <ActivityIndicator color={tc('#3ddc68')} style={{ marginTop: 60 }} /> : null}
      {data ? (
        <>
          <View accessible className="items-center px-5" style={{ marginTop: 14 }}>
            <View style={{ opacity: data.streak ? 1 : 0.35 }}><FlameArt width={92} /></View>
            <DisplayText {...COMPACT_TEXT} className="text-center text-white" style={{ marginTop: 14, fontSize: 28, lineHeight: 36 }}>
              {t(data.streak === 1 ? 'care.streakOne' : 'care.streakMany', { n: data.streak })}
            </DisplayText>
            <Text {...COMPACT_TEXT} className="mt-1 text-sm font-semibold text-muted">{t('care.streakBest', { n: data.best })}</Text>
          </View>
          <Month data={data} locale={format.locale} firstWeekday={firstWeekday} />
        </>
      ) : null}
      <BottomSheet visible={rule} title={t('care.streakHow')} onClose={() => setRule(false)}>
        <Text {...COMPACT_TEXT} className="text-base leading-6 text-white">{t('care.milestonesDayCounts')}</Text>
      </BottomSheet>
    </Screen>
  );
}
