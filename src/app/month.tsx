import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { type ComponentProps, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DisplayText } from '@/components/display-text';
import { useDeviceClock } from '@/hooks/use-device-clock';
import { getZonedParts, toDayKey } from '@/lib/datetime';
import type { Key } from '@/lib/i18n';
import { goBack } from '@/lib/navigation';
import { getMonthPlan, type MonthAdvice, type MonthDay, type MonthMeal, type MonthPlan, type MonthTargets } from '@/lib/progress-api';
import { useLanguage } from '@/providers/language-provider';
import { tc, STATUS_BAR } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
const MUTED = tc('#8fa396');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

type Icon = ComponentProps<typeof SymbolView>['name'];
const icon = (ios: string, android: string): Icon => ({ ios, android, web: android }) as Icon;

const TOPIC: Record<MonthAdvice['topic'], { icon: Icon; label: Key }> = {
  steps: { icon: icon('figure.walk', 'directions_walk'), label: 'mo.topic.steps' },
  water: { icon: icon('drop.fill', 'water_drop'), label: 'mo.topic.water' },
  food: { icon: icon('fork.knife', 'restaurant'), label: 'mo.topic.food' },
  training: { icon: icon('dumbbell.fill', 'fitness_center'), label: 'mo.topic.training' },
  sleep: { icon: icon('moon.fill', 'bedtime'), label: 'mo.topic.sleep' },
  health: { icon: icon('heart.fill', 'favorite'), label: 'mo.topic.health' },
};

const SLOT: Record<MonthMeal['mealSlot'], Key> = {
  breakfast: 'meal.breakfast',
  lunch: 'meal.lunch',
  snack: 'meal.snack',
  dinner: 'meal.dinner',
  supplement: 'mo.supplement',
};

/**
 * "Your month plan": the member's daily targets (steps, water, calories, protein, workouts a week, sleep),
 * L5 Coach's suggestions for the month, and every day of the month with its meals and workout. Reading only:
 * meals and the workout are ticked on today's plan.
 */
export default function MonthScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { format } = useDeviceClock();
  const today = toDayKey(getZonedParts(new Date(), format.timeZone));

  const [data, setData] = useState<MonthPlan | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<string | null>(today);

  useEffect(() => {
    let live = true;
    getMonthPlan(today)
      .then((next) => {
        if (live) setData(next);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [today]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setData(await getMonthPlan(today));
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setRefreshing(false);
  }, [today]);

  const dateText = (day: string, opts: Intl.DateTimeFormatOptions) => {
    try {
      return new Date(`${day}T12:00:00Z`).toLocaleDateString(format.locale, { ...opts, timeZone: 'UTC' });
    } catch {
      return day;
    }
  };

  const hasDays = !!data?.days.some((d) => d.meals.length || d.workout);
  const first = data?.month?.startsOn ?? data?.days[0]?.day;

  return (
    <View className="flex-1" style={{ backgroundColor: tc('#000000') }}>
      <StatusBar style={STATUS_BAR} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={BRAND} colors={[BRAND]} progressViewOffset={insets.top} />}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40, width: '100%', maxWidth: 840, alignSelf: 'center' }}>
        <View className="flex-row items-center gap-3 px-5 pb-2">
          <Pressable onPress={() => goBack(router)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.back')} className="h-11 w-11 items-center justify-center rounded-full border border-white-a10 active:opacity-70">
            <SymbolView name={icon('chevron.left', 'arrow_back')} tintColor={tc('white')} size={16} />
          </Pressable>
          <DisplayText accessibilityRole="header" className="flex-1 text-[28px] font-bold tracking-tight text-white">
            {t('mo.title')}
          </DisplayText>
        </View>

        {failed && !data ? (
          <Text {...COMPACT_TEXT} accessibilityRole="alert" className="px-5 pt-8 text-sm text-white">
            {t('mo.loadFailed')}
          </Text>
        ) : !data ? (
          <ActivityIndicator color={BRAND} style={{ marginTop: 48 }} />
        ) : (
          <>
            <Text {...COMPACT_TEXT} className="px-5 text-sm leading-5 text-muted">
              {t(data.month ? 'mo.intro' : 'mo.introOwn')}
            </Text>
            {data.month ? (
              <Text {...COMPACT_TEXT} className="mt-2 px-5 text-sm font-semibold text-white">
                {t('mo.dates', { from: dateText(data.month.startsOn, { day: 'numeric', month: 'short' }), to: dateText(data.month.endsOn, { day: 'numeric', month: 'short' }) })}
              </Text>
            ) : null}

            <TargetsGrid targets={data.targets} />

            {data.month?.advice.length ? (
              <View className="mx-5 mt-6 rounded-3xl px-5 py-5" style={{ backgroundColor: tc('rgba(61,220,104,0.08)'), borderWidth: 1, borderColor: tc('rgba(61,220,104,0.25)') }}>
                <View className="flex-row items-center gap-2">
                  <SymbolView name={icon('sparkles', 'auto_awesome')} tintColor={BRAND} size={16} />
                  <Text {...COMPACT_TEXT} className="text-sm font-bold uppercase tracking-widest text-white">
                    {t('mo.suggests')}
                  </Text>
                </View>
                {data.month.summary ? (
                  <Text {...COMPACT_TEXT} className="mt-3 text-base font-bold leading-6 text-white">
                    {data.month.summary}
                  </Text>
                ) : null}
                <View className="mt-4 gap-4">
                  {data.month.advice.map((a, i) => (
                    <View key={i} className="flex-row gap-3">
                      <View accessible accessibilityLabel={t(TOPIC[a.topic].label)} className="items-center justify-center rounded-full" style={{ width: 28, height: 28, marginTop: 1, backgroundColor: tc('rgba(61,220,104,0.15)') }}>
                        <SymbolView name={TOPIC[a.topic].icon} tintColor={BRAND} size={13} />
                      </View>
                      <Text {...COMPACT_TEXT} className="flex-1 text-sm leading-6 text-white">
                        {a.text}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            <Text {...COMPACT_TEXT} accessibilityRole="header" className="mt-8 px-5 text-lg font-bold text-white">
              {t('mo.days')}
            </Text>
            {!hasDays ? (
              <Text {...COMPACT_TEXT} className="mt-3 px-5 text-sm leading-5 text-muted">
                {data.coaching.aiPlans || data.coaching.status === 'accepted' ? t('mo.notReady') : t('mo.noAccess')}
              </Text>
            ) : (
              <View className="mt-3 px-5">
                {data.days.map((d) => (
                  <DayRow
                    key={d.day}
                    day={d}
                    index={first ? Math.round((Date.parse(d.day) - Date.parse(first)) / 86_400_000) + 1 : null}
                    isToday={d.day === today}
                    past={d.day < today}
                    open={open === d.day}
                    onToggle={() => setOpen((o) => (o === d.day ? null : d.day))}
                    onOpenToday={() => router.push('/today-plan' as never)}
                    dateText={dateText}
                  />
                ))}
              </View>
            )}
          </>
        )}
        <Text {...COMPACT_TEXT} className="mt-8 px-5 text-xs leading-5 text-muted">
          {t('care.planNote')}
        </Text>
      </ScrollView>
    </View>
  );
}

/** The six daily targets, two to a row, each saying who set it when that is the dietitian or L5 Coach. */
function TargetsGrid({ targets }: { targets: MonthTargets }) {
  const { t } = useLanguage();
  const who = (key: 'steps' | 'waterMl' | 'weeklyWorkouts') => (targets.prescribed[key] ? t('mo.byDietitian') : targets.byCoach[key] ? t('mo.byCoach') : null);
  type Tile = { icon: Icon; label: Key; value: string | null; by?: string | null };
  const all: Tile[] = [
    { icon: icon('figure.walk', 'directions_walk'), label: 'mo.steps', value: targets.steps?.toLocaleString() ?? null, by: who('steps') },
    { icon: icon('drop.fill', 'water_drop'), label: 'mo.water', value: targets.waterMl ? t('mo.litres', { n: Math.round(targets.waterMl / 100) / 10 }) : null, by: who('waterMl') },
    { icon: icon('flame.fill', 'local_fire_department'), label: 'mo.calories', value: targets.calories ? t('mo.kcal', { n: targets.calories.toLocaleString() }) : null },
    { icon: icon('bolt.fill', 'bolt'), label: 'mo.protein', value: targets.proteinG ? t('mo.grams', { n: targets.proteinG }) : null },
    { icon: icon('dumbbell.fill', 'fitness_center'), label: 'mo.workouts', value: targets.weeklyWorkouts ? t('mo.perWeek', { n: targets.weeklyWorkouts }) : null, by: who('weeklyWorkouts') },
    { icon: icon('moon.fill', 'bedtime'), label: 'mo.sleep', value: targets.sleepHours ? t('mo.hours', { n: targets.sleepHours }) : null },
  ];
  const tiles = all.filter((x) => x.value);
  if (!tiles.length) return null;
  return (
    <>
      <Text {...COMPACT_TEXT} accessibilityRole="header" className="mt-6 px-5 text-lg font-bold text-white">
        {t('mo.targets')}
      </Text>
      <View className="mt-3 flex-row flex-wrap px-4">
        {tiles.map((x) => (
          <View key={x.label} className="w-1/2 p-1">
            <View accessible accessibilityLabel={`${t(x.label)}: ${x.value}${x.by ? `, ${x.by}` : ''}`} className="rounded-2xl px-4 py-3" style={{ backgroundColor: tc('rgba(255,255,255,0.05)'), minHeight: 84 }}>
              <View className="flex-row items-center gap-2">
                <SymbolView name={x.icon} tintColor={BRAND} size={14} />
                <Text {...COMPACT_TEXT} numberOfLines={1} className="shrink text-xs font-semibold text-muted">
                  {t(x.label)}
                </Text>
              </View>
              <Text {...COMPACT_TEXT} numberOfLines={1} adjustsFontSizeToFit className="mt-1.5 text-xl font-black text-white">
                {x.value}
              </Text>
              {x.by ? (
                <Text {...COMPACT_TEXT} numberOfLines={1} className="mt-0.5 text-[11px] text-muted">
                  {x.by}
                </Text>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </>
  );
}

/** One day: the date, its workout (or rest) and calories; open, its meals and the workout in full. */
function DayRow({
  day,
  index,
  isToday,
  past,
  open,
  onToggle,
  onOpenToday,
  dateText,
}: {
  day: MonthDay;
  index: number | null;
  isToday: boolean;
  past: boolean;
  open: boolean;
  onToggle: () => void;
  onOpenToday: () => void;
  dateText: (day: string, opts: Intl.DateTimeFormatOptions) => string;
}) {
  const { t } = useLanguage();
  const planned = day.meals.length > 0 || !!day.workout;
  const done = day.meals.filter((m) => m.done).length;
  const headline = day.workout ? day.workout.title : planned ? t('mo.rest') : t('mo.nothing');
  return (
    <View
      className="mb-2 rounded-2xl"
      style={{
        backgroundColor: isToday ? tc('rgba(61,220,104,0.08)') : tc('rgba(255,255,255,0.04)'),
        borderWidth: 1,
        borderColor: isToday ? tc('rgba(61,220,104,0.35)') : tc('rgba(255,255,255,0.06)'),
        opacity: past && !isToday ? 0.7 : 1,
      }}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityHint={t(open ? 'mo.collapse' : 'mo.expand')}
        className="flex-row items-center gap-3 px-4 py-3 active:opacity-80">
        <View className="items-center" style={{ width: 44 }}>
          <Text {...COMPACT_TEXT} className="text-[11px] font-semibold uppercase text-muted">
            {dateText(day.day, { weekday: 'short' })}
          </Text>
          <Text {...COMPACT_TEXT} className="text-xl font-black" style={{ color: isToday ? tc('#ffffff') : tc('white') }}>
            {dateText(day.day, { day: 'numeric' })}
          </Text>
        </View>
        <View className="flex-1">
          <View className="flex-row items-center gap-2">
            <Text {...COMPACT_TEXT} className="text-[11px] font-bold uppercase tracking-wider" style={{ color: isToday ? tc('#ffffff') : MUTED }}>
              {isToday ? t('common.today') : index && index > 0 ? t('mo.dayN', { n: index }) : dateText(day.day, { month: 'short' })}
            </Text>
            {day.workout?.done ? <SymbolView name={icon('checkmark.circle.fill', 'check_circle')} tintColor={BRAND} size={12} /> : null}
          </View>
          <Text {...COMPACT_TEXT} numberOfLines={1} className="mt-0.5 text-[15px] font-bold text-white">
            {headline}
          </Text>
          {planned ? (
            <Text {...COMPACT_TEXT} numberOfLines={1} className="mt-0.5 text-xs text-muted">
              {[day.kcal ? t('mo.kcal', { n: day.kcal.toLocaleString() }) : null, day.meals.length && (past || isToday) ? t('mo.mealsDone', { done, n: day.meals.length }) : null, day.workout?.durationMin ? t('mo.minutes', { n: day.workout.durationMin }) : null]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          ) : null}
        </View>
        <SymbolView name={open ? icon('chevron.up', 'expand_less') : icon('chevron.down', 'expand_more')} tintColor={MUTED} size={13} />
      </Pressable>

      {open && planned ? (
        <View className="px-4 pb-4">
          {day.meals.map((m) => (
            <View key={m.id} className="flex-row gap-3 py-2" style={{ borderTopWidth: 1, borderTopColor: tc('rgba(255,255,255,0.06)') }}>
              <View className="items-center justify-center rounded-full" style={{ width: 20, height: 20, marginTop: 2, backgroundColor: m.done ? BRAND : tc('rgba(255,255,255,0.08)') }}>
                {m.done ? <SymbolView name={icon('checkmark', 'check')} tintColor={INK} size={10} /> : null}
              </View>
              <View className="flex-1">
                <Text {...COMPACT_TEXT} className="text-[11px] font-bold uppercase tracking-wider text-muted">
                  {t(SLOT[m.mealSlot])}
                  {m.calories ? ` · ${t('mo.kcal', { n: m.calories })}` : ''}
                </Text>
                <Text {...COMPACT_TEXT} className="mt-0.5 text-sm font-semibold text-white">
                  {m.title}
                </Text>
                {m.details ? (
                  <Text {...COMPACT_TEXT} className="mt-0.5 text-xs leading-5 text-white-a70">
                    {m.details}
                  </Text>
                ) : null}
              </View>
            </View>
          ))}
          {day.workout ? (
            <View className="flex-row gap-3 py-2" style={{ borderTopWidth: 1, borderTopColor: tc('rgba(255,255,255,0.06)') }}>
              <View className="items-center justify-center rounded-full" style={{ width: 20, height: 20, marginTop: 2, backgroundColor: day.workout.done ? BRAND : tc('rgba(255,255,255,0.08)') }}>
                {day.workout.done ? (
                  <SymbolView name={icon('checkmark', 'check')} tintColor={INK} size={10} accessibilityLabel={t('mo.workoutDone')} />
                ) : (
                  <SymbolView name={icon('dumbbell.fill', 'fitness_center')} tintColor={MUTED} size={10} />
                )}
              </View>
              <View className="flex-1">
                <Text {...COMPACT_TEXT} className="text-[11px] font-bold uppercase tracking-wider text-muted">
                  {[t('mo.workouts'), day.workout.durationMin ? t('mo.minutes', { n: day.workout.durationMin }) : null, day.workout.kcal ? t('mo.kcal', { n: day.workout.kcal }) : null].filter(Boolean).join(' · ')}
                </Text>
                <Text {...COMPACT_TEXT} className="mt-0.5 text-sm font-semibold text-white">
                  {day.workout.title}
                </Text>
                {day.workout.instructions ? (
                  <Text {...COMPACT_TEXT} className="mt-1 text-xs leading-5 text-white-a70">
                    {day.workout.instructions}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : null}
          {isToday ? (
            <Pressable onPress={onOpenToday} accessibilityRole="button" className="mt-3 h-11 flex-row items-center justify-center gap-2 rounded-full active:opacity-80" style={{ backgroundColor: BRAND }}>
              <Text {...COMPACT_TEXT} className="text-sm font-black" style={{ color: INK }}>
                {t('mo.openToday')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
