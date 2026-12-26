import { useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { DisplayText } from '@/components/display-text';
import { Block, Screen } from '@/components/screen';
import { useDeviceClock } from '@/hooks/use-device-clock';
import { useForegroundReload } from '@/hooks/use-foreground-reload';
import { dayLabel, formatWeekday, getZonedParts, toDayKey, type CalendarDay } from '@/lib/datetime';
import { getCalories, type CalorieDay } from '@/lib/fitness-api';
import { messageFrom } from '@/lib/http';
import { tc } from '@/lib/theme';
import { useLanguage } from '@/providers/language-provider';

const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const BRAND = tc('#3ddc68');
const OVER = tc('#fbbf24');
const TRACK = tc('rgba(255,255,255,0.08)');
const BARS = 120;

const partsOf = (key: string): CalendarDay => {
  const [year, month, day] = key.split('-').map(Number);
  return { year, month, day };
};
const isOver = (d: CalorieDay) => d.target != null && d.eaten > d.target;

/** Eaten against the day's calories, big and plain. `before` is the day before it, for why this one is lighter. */
function DayTotal({ day, before, label, locale }: { day: CalorieDay; before?: CalorieDay; label: string; locale: string }) {
  const { t } = useLanguage();
  const n = (value: number) => Math.round(value).toLocaleString(locale);
  const over = isOver(day);
  const share = day.target ? Math.min(1, day.eaten / day.target) : 0;
  return (
    <View className="px-5" style={{ marginTop: 18 }}>
      <Text {...COMPACT_TEXT} className="text-sm font-semibold text-muted">{label}</Text>
      <View className="flex-row flex-wrap items-baseline" style={{ gap: 8, marginTop: 4 }}>
        <DisplayText {...COMPACT_TEXT} className="text-white" style={{ fontSize: 52, lineHeight: 60 }}>{n(day.eaten)}</DisplayText>
        <Text {...COMPACT_TEXT} className="text-base text-muted">{day.target == null ? 'kcal' : t('hm.ofKcal', { n: n(day.target) })}</Text>
      </View>
      {day.target != null ? (
        <>
          <View className="overflow-hidden rounded-full" style={{ height: 10, marginTop: 14, backgroundColor: TRACK }}>
            <View style={{ height: 10, borderRadius: 5, width: `${share * 100}%`, backgroundColor: over ? OVER : BRAND }} />
          </View>
          <Text {...COMPACT_TEXT} className="text-base font-bold text-white" style={{ marginTop: 12 }}>
            {over ? t('cal.over', { n: n(day.eaten - day.target) }) : t('cal.left', { n: n(day.target - day.eaten) })}
          </Text>
        </>
      ) : null}
      {day.lighter && before?.base != null && before.eaten > before.base ? (
        <Text {...COMPACT_TEXT} className="text-sm leading-5 text-muted" style={{ marginTop: 4 }}>{t('cal.lighter', { n: n(before.eaten - before.base) })}</Text>
      ) : null}
      {day.unknown > 0 ? <Text {...COMPACT_TEXT} className="text-sm leading-5 text-muted" style={{ marginTop: 4 }}>{t('cal.waiting', { n: day.unknown })}</Text> : null}
    </View>
  );
}

/** The last seven days as bars, each with a line at that day's calories. Tapping one shows it above. */
function Week({ days, chosen, today, locale, onChoose }: { days: CalorieDay[]; chosen: string; today: string; locale: string; onChoose: (day: string) => void }) {
  const { t } = useLanguage();
  const top = Math.max(1, ...days.map((d) => Math.max(d.eaten, d.target ?? 0))) * 1.05;
  return (
    <Block title={t('cal.week')}>
      <View className="flex-row" style={{ gap: 6 }}>
        {days.map((d) => {
          const on = d.day === chosen;
          return (
            <Pressable
              key={d.day}
              onPress={() => onChoose(d.day)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t('cal.dayA11y', { day: dayLabel(d.day, today, locale), eaten: d.eaten.toLocaleString(locale), target: d.target?.toLocaleString(locale) ?? '–' })}
              className="flex-1 items-center active:opacity-70">
              <View className="w-full items-center justify-end" style={{ height: BARS }}>
                <View style={{ width: 22, borderRadius: 7, height: Math.max(3, (d.eaten / top) * BARS), backgroundColor: !d.eaten ? TRACK : isOver(d) ? OVER : BRAND, opacity: on ? 1 : 0.45 }} />
                {d.target != null ? <View style={{ position: 'absolute', left: 2, right: 2, height: 2, borderRadius: 1, bottom: (d.target / top) * BARS, backgroundColor: tc('rgba(255,255,255,0.55)') }} /> : null}
              </View>
              <Text maxFontSizeMultiplier={1.15} numberOfLines={1} className={`text-center text-[13px] font-semibold ${on ? 'text-white' : 'text-muted'}`} style={{ marginTop: 8 }}>
                {formatWeekday(partsOf(d.day), locale, 'narrow')}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text {...COMPACT_TEXT} className="text-xs text-muted" style={{ marginTop: 12 }}>{t('cal.line')}</Text>
    </Block>
  );
}

/** Calories: what was eaten against what the day allows. How it is counted, and why a day is lighter, is behind the i. */
export default function CaloriesScreen() {
  const { t } = useLanguage();
  const { format } = useDeviceClock();
  const today = toDayKey(getZonedParts(new Date(), format.timeZone));
  const [days, setDays] = useState<CalorieDay[] | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [how, setHow] = useState(false);
  const load = useCallback(async () => {
    try {
      // One day more than is shown, to say why the first one was lighter.
      setDays((await getCalories(today, 8)).days);
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    }
  }, [today]);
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
    <Pressable onPress={() => setHow(true)} accessibilityRole="button" accessibilityLabel={t('cal.how')} className="h-11 w-11 items-center justify-center rounded-full border border-white-a10 active:opacity-70">
      <SymbolView name={{ ios: 'info', android: 'info', web: 'info' }} tintColor={tc('white')} size={18} />
    </Pressable>
  );
  const at = days?.findIndex((d) => d.day === chosen) ?? -1;
  const index = at >= 0 ? at : (days?.length ?? 0) - 1; // today until another day is tapped
  const day = days?.[index];
  return (
    <Screen title={t('cal.title')} action={info} error={error} refreshing={refreshing} onRefresh={() => void refresh()}>
      {!days && !error ? <ActivityIndicator color={BRAND} style={{ marginTop: 60 }} /> : null}
      {days && !day ? <Text {...COMPACT_TEXT} className="px-5 text-base text-muted" style={{ marginTop: 24 }}>{t('cal.soon')}</Text> : null}
      {days && day ? (
        <>
          <DayTotal day={day} before={days[index - 1]} label={dayLabel(day.day, today, format.locale)} locale={format.locale} />
          <Week days={days.slice(-7)} chosen={day.day} today={today} locale={format.locale} onChoose={setChosen} />
        </>
      ) : null}
      <BottomSheet visible={how} title={t('cal.how')} onClose={() => setHow(false)}>
        {(['cal.how1', 'cal.how2', 'cal.how3'] as const).map((key, i) => (
          <Text key={key} {...COMPACT_TEXT} className="text-base leading-6 text-white" style={{ marginTop: i ? 12 : 0 }}>{t(key)}</Text>
        ))}
      </BottomSheet>
    </Screen>
  );
}
