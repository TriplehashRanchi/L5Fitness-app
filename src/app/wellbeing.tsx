import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DisplayText } from '@/components/display-text';
import { useDeviceClock } from '@/hooks/use-device-clock';
import { getZonedParts, toDayKey } from '@/lib/datetime';
import type { Key } from '@/lib/i18n';
import { goBack } from '@/lib/navigation';
import { getWellbeing, writeWellbeingRead, type Wellbeing, type WellbeingDay, type WellbeingLink, type WellbeingRead, type WellbeingSummary } from '@/lib/progress-api';
import { saveWellbeingSeen } from '@/lib/storage';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/providers/language-provider';
import { tc, STATUS_BAR } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const AMBER = tc('#fbbf24');
const INK = tc('#050a07');
const MUTED = tc('#8fa396');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

type Metric = {
  key: 'sleepHours' | 'sleepQuality' | 'energy' | 'hunger' | 'stress' | 'alcoholDrinks';
  label: Key;
  /** The top of the bars. */
  max: (days: WellbeingDay[]) => number;
  /** Higher is better (green) or something to keep low (amber). */
  goodHigh: boolean;
};

const METRICS: Metric[] = [
  { key: 'sleepHours', label: 'wb.sleep', max: () => 10, goodHigh: true },
  { key: 'sleepQuality', label: 'wb.sleepQuality', max: () => 5, goodHigh: true },
  { key: 'energy', label: 'wb.energy', max: () => 5, goodHigh: true },
  { key: 'hunger', label: 'wb.hunger', max: () => 5, goodHigh: false },
  { key: 'stress', label: 'wb.stress', max: () => 5, goodHigh: false },
  { key: 'alcoholDrinks', label: 'wb.alcohol', max: (days) => Math.max(6, ...days.map((d) => d.alcoholDrinks ?? 0)), goodHigh: false },
];

const LINK_KEY: Record<WellbeingLink['kind'], Key> = {
  alcoholEnergy: 'wb.linkAlcoholEnergy',
  sleepEnergy: 'wb.linkSleepEnergy',
  sleepHunger: 'wb.linkSleepHunger',
  stressPlan: 'wb.linkStressPlan',
};

/**
 * "How you've been": the member's own check-ins over the last 14 days, this week against last week, the
 * links the server found between them, and L5 Coach's read. The read is written by AI only when it is due
 * (the server decides); otherwise the kept one is shown, so opening this screen again costs nothing.
 */
export default function WellbeingScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { format } = useDeviceClock();
  const today = toDayKey(getZonedParts(new Date(), format.timeZone));

  const [data, setData] = useState<Wellbeing | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [reading, setReading] = useState(false);
  const [readFailed, setReadFailed] = useState(false);
  const asked = useRef(false);
  const userId = useAuth().session?.user.id;
  const loaded = !!data;

  // Seen, once it is really on screen: Home takes its row away for a week.
  useEffect(() => {
    if (userId && loaded) void saveWellbeingSeen(userId, today);
  }, [userId, loaded, today]);

  /** Shows what came back, then asks for a new read once per visit when one is due (the server only writes it then). */
  const accept = useCallback(
    async (next: Wellbeing) => {
      setData(next);
      setFailed(false);
      if (!next.readDue || asked.current) return;
      asked.current = true;
      setReading(true);
      setReadFailed(false);
      try {
        const { read } = await writeWellbeingRead(today);
        if (read) setData((prev) => (prev ? { ...prev, read, readDue: false } : prev));
      } catch {
        setReadFailed(true);
      } finally {
        setReading(false);
      }
    },
    [today]
  );

  const load = useCallback(async () => {
    try {
      await accept(await getWellbeing(today));
    } catch {
      setFailed(true);
    }
  }, [accept, today]);

  useEffect(() => {
    let live = true;
    getWellbeing(today)
      .then((next) => {
        if (live) void accept(next);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [accept, today]);

  const refresh = async () => {
    setRefreshing(true);
    asked.current = false;
    await load();
    setRefreshing(false);
  };

  const dateText = (day: string, opts: Intl.DateTimeFormatOptions) => {
    try {
      return new Date(`${day}T12:00:00Z`).toLocaleDateString(format.locale, { ...opts, timeZone: 'UTC' });
    } catch {
      return day;
    }
  };
  const checkedToday = !!data?.days.find((d) => d.day === today)?.checkedIn;
  const last14 = data?.days.slice(-14) ?? [];

  return (
    <View className="flex-1" style={{ backgroundColor: tc('#000000') }}>
      <StatusBar style={STATUS_BAR} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={BRAND} colors={[BRAND]} progressViewOffset={insets.top} />}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40, width: '100%', maxWidth: 840, alignSelf: 'center' }}>
        <View className="flex-row items-center gap-3 px-5 pb-2">
          <Pressable onPress={() => goBack(router)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.back')} className="h-11 w-11 items-center justify-center rounded-full border border-white-a10 active:opacity-70">
            <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} tintColor={tc('white')} size={16} />
          </Pressable>
          <DisplayText accessibilityRole="header" className="flex-1 text-[28px] font-bold tracking-tight text-white">
            {t('wb.title')}
          </DisplayText>
        </View>
        <Text {...COMPACT_TEXT} className="px-5 text-sm leading-5 text-muted">
          {t('wb.intro')}
        </Text>

        {failed && !data ? (
          <Text {...COMPACT_TEXT} accessibilityRole="alert" className="px-5 pt-8 text-sm text-white">
            {t('wb.loadFailed')}
          </Text>
        ) : !data ? (
          <ActivityIndicator color={BRAND} style={{ marginTop: 48 }} />
        ) : (
          <>
            {!checkedToday ? (
              <Pressable
                onPress={() => router.push('/check-in' as never)}
                accessibilityRole="button"
                className="mx-5 mt-5 h-12 flex-row items-center justify-center gap-2 rounded-full active:opacity-80"
                style={{ backgroundColor: BRAND }}>
                <Text {...COMPACT_TEXT} className="text-base font-black" style={{ color: INK }}>
                  {t('wb.checkInNow')}
                </Text>
              </Pressable>
            ) : null}

            <ReadCard
              read={data.read}
              reading={reading}
              failed={readFailed}
              needed={Math.max(0, data.minCheckins - data.recentCheckins)}
              upTo={data.read ? dateText(data.read.throughDay, { day: 'numeric', month: 'short' }) : ''}
            />

            <View className="mt-8 flex-row items-end justify-between px-5">
              <Text {...COMPACT_TEXT} className="text-lg font-bold text-white">
                {t('wb.last14')}
              </Text>
              <Text {...COMPACT_TEXT} className="text-xs text-muted">
                {t('wb.thisWeekAvg')}
              </Text>
            </View>
            <View className="px-5">
              {METRICS.map((m) => (
                <MetricRow key={m.key} metric={m} days={last14} thisWeek={data.thisWeek} lastWeek={data.lastWeek} dateText={(d) => dateText(d, { weekday: 'short', day: 'numeric' })} />
              ))}
            </View>

            <Text {...COMPACT_TEXT} className="mt-8 px-5 text-lg font-bold text-white">
              {t('wb.patterns')}
            </Text>
            <View className="mt-3 gap-2 px-5">
              {data.links.length ? (
                data.links.map((l) => (
                  <View key={l.kind} className="flex-row items-start gap-3 rounded-2xl px-4 py-3" style={{ backgroundColor: tc('rgba(255,255,255,0.05)') }}>
                    <SymbolView name={{ ios: 'link', android: 'link', web: 'link' }} tintColor={BRAND} size={14} style={{ marginTop: 4 }} />
                    <Text {...COMPACT_TEXT} className="flex-1 text-sm leading-6 text-white">
                      {t(LINK_KEY[l.kind], { a: l.a, b: l.b })}
                    </Text>
                  </View>
                ))
              ) : (
                <Text {...COMPACT_TEXT} className="text-sm leading-5 text-muted">
                  {t('wb.noPatterns')}
                </Text>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** L5 Coach's read: the headline, what is going well or worth watching, and things to try this week. */
function ReadCard({ read, reading, failed, needed, upTo }: { read: WellbeingRead | null; reading: boolean; failed: boolean; needed: number; upTo: string }) {
  const { t } = useLanguage();
  return (
    <View className="mx-5 mt-6 rounded-3xl px-5 py-5" style={{ backgroundColor: tc('rgba(61,220,104,0.08)'), borderWidth: 1, borderColor: tc('rgba(61,220,104,0.25)') }}>
      <View className="flex-row items-center gap-2">
        <SymbolView name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }} tintColor={BRAND} size={16} />
        <Text {...COMPACT_TEXT} className="text-sm font-bold uppercase tracking-widest text-brand">
          {t('wb.readTitle')}
        </Text>
      </View>
      {reading && !read ? (
        <View className="mt-4 flex-row items-center gap-3" accessibilityLiveRegion="polite">
          <ActivityIndicator color={BRAND} />
          <Text {...COMPACT_TEXT} className="flex-1 text-sm text-white">
            {t('wb.reading')}
          </Text>
        </View>
      ) : read ? (
        <>
          <Text {...COMPACT_TEXT} className="mt-3 text-xl font-bold leading-7 text-white">
            {read.headline}
          </Text>
          <View className="mt-4 gap-4">
            {read.points.map((p, i) => (
              <View key={i} className="flex-row gap-3">
                <View
                  accessible
                  accessibilityLabel={t(p.tone === 'good' ? 'wb.good' : 'wb.watch')}
                  className="items-center justify-center rounded-full"
                  style={{ width: 24, height: 24, marginTop: 2, backgroundColor: p.tone === 'good' ? BRAND : AMBER }}>
                  <SymbolView name={p.tone === 'good' ? { ios: 'checkmark', android: 'check', web: 'check' } : { ios: 'eye', android: 'visibility', web: 'visibility' }} tintColor={INK} size={12} />
                </View>
                <View className="flex-1">
                  <Text {...COMPACT_TEXT} className="text-[15px] font-bold text-white">
                    {p.title}
                  </Text>
                  <Text {...COMPACT_TEXT} className="mt-1 text-sm leading-6 text-white-a80">
                    {p.text}
                  </Text>
                </View>
              </View>
            ))}
          </View>
          {read.tryThis.length ? (
            <>
              <Text {...COMPACT_TEXT} className="mt-5 text-xs font-bold uppercase tracking-widest text-muted">
                {t('wb.tryThis')}
              </Text>
              <View className="mt-2 gap-2">
                {read.tryThis.map((line, i) => (
                  <View key={i} className="flex-row gap-3">
                    <Text {...COMPACT_TEXT} className="font-black text-brand" style={{ width: 16 }}>
                      {i + 1}
                    </Text>
                    <Text {...COMPACT_TEXT} className="flex-1 text-sm leading-6 text-white">
                      {line}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}
          <Text {...COMPACT_TEXT} className="mt-4 text-xs text-muted">
            {reading ? t('wb.reading') : t('wb.readUpTo', { date: upTo })}
          </Text>
        </>
      ) : (
        <Text {...COMPACT_TEXT} className="mt-3 text-sm leading-6 text-white">
          {failed ? t('wb.readFailed') : t('wb.needMore', { n: Math.max(1, needed) })}
        </Text>
      )}
    </View>
  );
}

/** One question over 14 days: this week's average (last week's under it) and a bar for each day. */
function MetricRow({ metric, days, thisWeek, lastWeek, dateText }: { metric: Metric; days: WellbeingDay[]; thisWeek: WellbeingSummary; lastWeek: WellbeingSummary; dateText: (day: string) => string }) {
  const { t } = useLanguage();
  const top = metric.max(days);
  const color = metric.goodHigh ? BRAND : AMBER;
  const shown = (s: WellbeingSummary) => {
    if (metric.key === 'alcoholDrinks') return s.alcoholDrinks == null ? null : t('wb.drinksOnDays', { n: s.alcoholDrinks, d: s.drinkDays });
    const v = s[metric.key];
    if (v == null) return null;
    return metric.key === 'sleepHours' ? t('wb.hours', { n: v }) : t('wb.outOf5', { n: v });
  };
  const now = shown(thisWeek);
  const before = shown(lastWeek);
  const spoken = days.map((d) => t('wb.dayValue', { date: dateText(d.day), value: d[metric.key] == null ? t('wb.noAnswer') : String(d[metric.key]) })).join(', ');
  return (
    <View className="py-4" style={{ borderBottomWidth: 1, borderBottomColor: tc('rgba(255,255,255,0.06)') }}>
      <View className="flex-row items-start justify-between gap-3">
        <Text {...COMPACT_TEXT} className="text-[15px] font-semibold text-white">
          {t(metric.label)}
        </Text>
        <View className="items-end">
          <Text {...COMPACT_TEXT} className="text-[15px] font-bold" style={{ color: now ? tc('white') : MUTED }}>
            {now ?? t('wb.noAnswers')}
          </Text>
          {before ? (
            <Text {...COMPACT_TEXT} className="text-xs text-muted">
              {t('wb.lastWeek', { value: before })}
            </Text>
          ) : null}
        </View>
      </View>
      <View accessible accessibilityLabel={`${t(metric.label)}. ${spoken}`} className="mt-3 flex-row items-end" style={{ height: 44, gap: 4 }}>
        {days.map((d) => {
          const v = d[metric.key];
          return (
            <View key={d.day} className="flex-1 items-center justify-end" style={{ height: 44 }}>
              {v == null ? (
                <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: tc('rgba(255,255,255,0.15)') }} />
              ) : (
                <View style={{ width: '100%', maxWidth: 14, borderRadius: 4, height: Math.max(4, (Math.min(v, top) / top) * 44), backgroundColor: v === 0 ? tc('rgba(255,255,255,0.2)') : color }} />
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}
