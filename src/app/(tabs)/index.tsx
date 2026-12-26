import { SymbolView } from 'expo-symbols';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BodyHero } from '@/components/body-hero';
import { HomeHeader, HomeTopBar } from '@/components/home-header';
import { planCopy } from '@/lib/plan-copy';
import { GoalsTile, StepsTile } from '@/components/home-summary-card';
import { LeaderboardCard } from '@/components/leaderboard-card';
import { OfferCard } from '@/components/offer-card';
import { OutboxBanner } from '@/components/outbox-banner';
import { PauseBanner } from '@/components/pause-banner';
import { PlanHeroCard } from '@/components/plan-hero-card';
import { StoryRow } from '@/components/story-row';
import { todayProgress } from '@/components/today-card/plan-progress';
import { ActiveWorkoutCard } from '@/components/active-workout/active-workout-card';
import { SHOW_WORKOUT, TodayCardSkeleton, TodayPlanCard } from '@/components/today-plan-card';
import { AddMealBar } from '@/components/today/add-meal-bar';
import { EventBar } from '@/components/today/event-bar';
import { BottomTabInset } from '@/constants/theme';
import { useDeviceClock } from '@/hooks/use-device-clock';
import { useHome } from '@/hooks/use-home';
import { useSteps } from '@/hooks/use-steps';
import { useNotifications } from '@/providers/notifications-provider';
import {
  formatTime,
  getWeekDays,
  getZonedParts,
  isSameDay,
  toDayKey,
  type CalendarDay,
} from '@/lib/datetime';
import {
  addWater,
  undoWater,
  logWorkout,
} from '@/lib/fitness-api';
import { messageFrom } from '@/lib/http';
import {
  clearActiveWorkout,
  loadActiveWorkout,
  loadWellbeingSeen,
  saveActiveWorkout,
  type ActiveWorkout,
} from '@/lib/storage';
import { useAuth } from '@/providers/auth-provider';
import { useT } from '@/providers/language-provider';
import { useProfile } from '@/providers/profile-provider';
import { DAILY_STEP_GOAL } from '@/lib/steps/summary';
import { tc, STATUS_BAR } from '@/lib/theme';

const BRAND = tc('#3ddc68');

/** On web the tab bar sits at the top of the page instead of the bottom. */
const WEB_TOP_BAR = 72;

/** Keeps compact labels from overflowing when the user has very large system text. */

/** If "Finish" is pressed much later (the member forgot), count at most this long. */
const MAX_WORKOUT_MIN = 240;

/** Whole minutes from `start` until this moment. */
const minutesSince = (start: Date) => Math.round((Date.now() - start.getTime()) / 60_000);

export default function HomeScreen() {
  const t = useT();
  const { role } = useProfile();
  const insets = useSafeAreaInsets();
  const { now, format, firstWeekday } = useDeviceClock();
  const [weekOffset, setWeekOffset] = useState(0);
  const router = useRouter();
  const { start } = useLocalSearchParams<{ start?: string }>();
  const { session } = useAuth();
  const userId = session?.user.id;
  // When they last opened "How you've been" (undefined until read, so its row does not flash).
  const [wellbeingSeen, setWellbeingSeen] = useState<string | null | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      if (userId) loadWellbeingSeen(userId).then(setWellbeingSeen);
    }, [userId])
  );
  const { unread, openInbox } = useNotifications();
  const openCoach = () => router.push('/ai' as never);

  // Everything "today" is computed in the phone's time zone.
  const nowParts = getZonedParts(now, format.timeZone);
  const today: CalendarDay = nowParts;
  const week = getWeekDays(today, firstWeekday);

  // Everything below comes from the API: the member's own numbers and the gym's catalog.
  const { data, error, loading, refreshing, refresh, reload, setData } = useHome(
    toDayKey(today),
    toDayKey(week[0])
  );
  const stepGoal = data?.settings.stepGoal ?? DAILY_STEP_GOAL;
  const steps = useSteps(now, week, today, stepGoal);
  const onRefresh = async () => {
    await Promise.all([refresh(), steps.reload()]);
  };
  const plan = data?.plan ?? null;
  const { title: heroTitle } = planCopy(data, loading, t);
  const planPercent = data ? todayProgress(data, steps.todaySteps).percent : null;
  const todayIndex = week.findIndex((d) => isSameDay(d, today));
  /** Which button is waiting on the server: 'workout' or a class id. */
  const [busy, setBusy] = useState<string | null>(null);
  /** A problem with the last action, shown at the top of the screen. */
  const [notice, setNotice] = useState<string | null>(null);

  // The workout in progress, if any. Kept on the device so it survives closing the app.
  const [active, setActive] = useState<ActiveWorkout | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    loadActiveWorkout(userId).then((saved) => {
      if (!cancelled) setActive(saved);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const activeStart = useMemo(
    () => (active?.startedAt ? new Date(active.startedAt) : null),
    [active]
  );

  const [nowTick, setNowTick] = useState(() => Date.now());

  // Live ticking clock for active workout
  useEffect(() => {
    if (!activeStart) return;
    const id = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [activeStart]);

  const activeSeconds = activeStart ? Math.max(0, Math.floor((nowTick - activeStart.getTime()) / 1000)) : 0;

  const elapsedMin = Math.floor(activeSeconds / 60);
  const elapsedSec = activeSeconds % 60;
  const activeTimeDisplay = `${String(elapsedMin).padStart(2, '0')}:${String(elapsedSec).padStart(2, '0')}`;
  // Live burn estimation: approx 7.5 to 9 kcal per minute while working out
  const liveBurnKcal = Math.round(activeSeconds * 0.14);

  const startWorkout = async () => {
    if (!plan || !userId) return;
    const next: ActiveWorkout = {
      userId,
      workoutId: plan.id,
      title: plan.title,
      instructions: plan.instructions,
      startedAt: new Date().toISOString(),
    };
    setNotice(null);
    setActive(next);
    await saveActiveWorkout(next);
  };

  // "Start workout" on the Today's plan screen comes back here with ?start=1: start once the plan is loaded.
  useEffect(() => {
    if (start !== '1') return;
    // The workout section is off Home for now, so there is nowhere to show a running workout.
    if (!SHOW_WORKOUT) {
      router.setParams({ start: undefined });
      return;
    }
    if (!plan || !userId) return;
    router.setParams({ start: undefined });
    if (!active) queueMicrotask(() => void startWorkout());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, plan, userId]);

  const finishWorkout = async () => {
    if (!active || !activeStart) return;
    setBusy('workout');
    setNotice(null);
    const minutes = minutesSince(activeStart);
    try {
      await logWorkout({
        workoutId: active.workoutId,
        startedAt: active.startedAt,
        durationMin: Math.min(MAX_WORKOUT_MIN, Math.max(1, minutes)),
        day: toDayKey(getZonedParts(activeStart, format.timeZone)),
      });
      setActive(null);
      await clearActiveWorkout();
      await reload();
    } catch (e) {
      setNotice(messageFrom(e));
    } finally {
      setBusy(null);
    }
  };

  const discardWorkout = async () => {
    setNotice(null);
    setActive(null);
    await clearActiveWorkout();
  };

  // Water: the total moves at once and is then confirmed by the server's own number.
  const today_key = toDayKey(today);
  /** Resolves to an error message, or null when saved. */
  const changeWater = async (run: () => Promise<NonNullable<typeof data>['water'] | null>, optimisticMl: number) => {
    setBusy('water');
    setData((prev) =>
      prev ? { ...prev, water: { ...prev.water, totalMl: Math.max(0, prev.water.totalMl + optimisticMl) } } : prev
    );
    try {
      const next = await run();
      // null: no signal, so it was kept on the phone to send later. What is on screen stays as it is.
      if (next) setData((prev) => (prev ? { ...prev, water: next } : prev));
      return null;
    } catch (e) {
      // Take back the amount that was shown but not saved.
      setData((prev) =>
        prev
          ? { ...prev, water: { ...prev.water, totalMl: Math.max(0, prev.water.totalMl - optimisticMl) } }
          : prev
      );
      return messageFrom(e);
    } finally {
      setBusy(null);
    }
  };
  const onAddWater = (ml: number) => changeWater(() => addWater(ml, today_key), ml);
  const onUndoWater = async () => {
    const last = data?.water.lastId;
    return last ? changeWater(() => undoWater(last, today_key), 0) : null;
  };

  const message = notice ?? error;

  const isWeb = Platform.OS === 'web';
  const topPadding = insets.top + (isWeb ? WEB_TOP_BAR : 8);
  const bottomPadding = insets.bottom + (isWeb ? 0 : BottomTabInset) + 28;

  return (
    <View className="flex-1" style={{ backgroundColor: tc('#000000') }}>
      <StatusBar style={STATUS_BAR} />

      {/* Outside the scrolling part, so it stays in place; it also covers the page behind the status bar. */}
      <View style={{ width: '100%', maxWidth: 840, alignSelf: 'center', paddingTop: topPadding, paddingBottom: 8, paddingLeft: insets.left, paddingRight: insets.right }}>
        <HomeTopBar
          unread={unread}
          locale={format.locale}
          refreshKey={`${refreshing}:${busy}:${data?.water.totalMl}:${data?.diet?.done}:${data?.checkedInToday}:${data?.plan?.done}:${data?.stats.workouts}`}
          onNotifications={() => openInbox(true)}
          onCoach={openCoach}
        />
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          width: '100%',
          maxWidth: 840,
          alignSelf: 'center',
          paddingBottom: bottomPadding,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
        scrollIndicatorInsets={{ bottom: bottomPadding - 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={BRAND}
            colors={[BRAND]}
          />
        }
        showsVerticalScrollIndicator={false}>
        <HomeHeader
          today={today}
          firstWeekday={firstWeekday}
          locale={format.locale}
          offset={weekOffset}
          onOffsetChange={setWeekOffset}
          // Under the body and before the month: the admin's event. With no event, the way to log a meal.
          afterHero={
            role === 'member' ? (
              <EventBar refreshKey={String(refreshing)} otherwise={<AddMealBar diet={data?.diet} />} />
            ) : (
              <AddMealBar diet={data?.diet} />
            )
          }
          hero={
            <BodyHero
              data={data}
              steps={steps.todaySteps}
              waterBusy={busy === 'water'}
              onAddWater={async (ml) => {
                const problem = await onAddWater(ml);
                if (problem) setNotice(problem);
              }}
              onUndoWater={async () => {
                const problem = await onUndoWater();
                if (problem) setNotice(problem);
              }}
            />
          }
        />

        {/* Global Error/Notice banner */}
        {message ? (
          <View
            accessibilityRole="alert"
            className="mx-5 mb-4 rounded-2xl border border-accent-a40 bg-accent-a10 px-4 py-3">
            <Text className="text-sm font-semibold text-white">{message}</Text>
            {error && !notice ? (
              <Text className="mt-0.5 text-xs text-muted">{t('hm.pullToRetry')}</Text>
            ) : null}
            {error && !data ? (
              <Pressable
                onPress={refresh}
                accessibilityRole="button"
                className="mt-3 self-start rounded-full bg-brand px-5 py-2 active:opacity-80">
                <Text className="text-sm font-bold text-ink">{t('hm.retry')}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* A paused plan (illness, injury, a doctor's advice) says so first. */}
        {data?.pause ? (
          <PauseBanner pause={data.pause} onChanged={(next) => setData((prev) => (prev ? { ...prev, pause: next } : prev))} />
        ) : null}

        {/* Anything logged without a signal that is still waiting to be sent. */}
        <OutboxBanner />

        {/* The optional daily check-in: sleep, energy, hunger, stress. Gone once answered today. */}
        {data && !data.checkedInToday && !data.pause ? (
          <Pressable
            onPress={() => router.push('/check-in' as never)}
            accessibilityRole="button"
            accessibilityLabel={`${t('home.checkinTitle')} ${t('home.checkinSub')}`}
            className="mx-5 mb-4 flex-row items-center rounded-2xl border border-white-a10 px-4 active:opacity-80"
            style={{ gap: 12, minHeight: 60, backgroundColor: tc('rgba(255,255,255,0.05)') }}>
            <View className="items-center justify-center rounded-full" style={{ width: 36, height: 36, backgroundColor: tc('rgba(61,220,104,0.15)') }}>
              <Text style={{ fontSize: 18 }}>🙂</Text>
            </View>
            <View className="flex-1">
              <Text className="font-bold text-white" style={{ fontSize: 15 }}>{t('home.checkinTitle')}</Text>
              <Text className="text-muted" style={{ fontSize: 12 }}>{t('home.checkinSub')}</Text>
            </View>
            <Text className="font-bold" style={{ color: tc('#ffffff'), fontSize: 14 }}>{t('home.start')}</Text>
          </Pressable>
        ) : null}

        {/* Checked in today: the way to their check-ins over time and L5 Coach's read of them. Gone for a week once opened. */}
        {data && data.checkedInToday && !data.pause && wellbeingSeen !== undefined && (!wellbeingSeen || Date.parse(toDayKey(today)) - Date.parse(wellbeingSeen) >= 7 * 86_400_000) ? (
          <Pressable
            onPress={() => router.push('/wellbeing' as never)}
            accessibilityRole="button"
            accessibilityLabel={`${t('wb.title')}. ${t('wb.homeSub')}`}
            className="mx-5 mb-4 flex-row items-center rounded-2xl border border-white-a10 px-4 active:opacity-80"
            style={{ gap: 12, minHeight: 60, backgroundColor: tc('rgba(255,255,255,0.05)') }}>
            <View className="items-center justify-center rounded-full" style={{ width: 36, height: 36, backgroundColor: tc('rgba(61,220,104,0.15)') }}>
              <SymbolView name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }} tintColor={BRAND} size={16} />
            </View>
            <View className="flex-1">
              <Text className="font-bold text-white" style={{ fontSize: 15 }}>{t('wb.title')}</Text>
              <Text className="text-muted" style={{ fontSize: 12 }}>{t('wb.homeSub')}</Text>
            </View>
            <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={BRAND} size={13} />
          </Pressable>
        ) : null}

        <View style={{ height: 10 }} />
        {/* Hero: today's workout plan. A running workout shows further down, in Today's plan, where it was started. */}
        <PlanHeroCard
          title={heroTitle}
          subtitle={
            plan
              ? plan.title
              : loading
                ? ' '
                : data?.coaching.status === 'not_shared'
                  ? t('hm.heroShare')
                  : data?.coaching.status === 'pending'
                    ? t('hm.heroOnWay')
                    : t('hm.heroNone')
          }
          notchX={weekOffset === 0 && todayIndex >= 0 ? (todayIndex + 0.5) / 7 : null}
          onPress={() => router.push('/today-plan' as never)}
        />

        {/* Steps + goals tiles */}
        <View className="mx-5 mb-5 flex-row gap-3">
          <StepsTile steps={steps.todaySteps} goal={stepGoal} locale={format.locale} onPress={() => router.push('/steps' as never)} />
          <GoalsTile percent={planPercent} />
        </View>

        {/* Members' stories, opened like a status, for everyone's motivation. */}
        <StoryRow viewerId={userId ?? ''} refreshKey={String(refreshing)} />

        {/* Today's plan: the one card on Home, each part with its own quick action. */}
        {data ? (
          <TodayPlanCard
            data={data}
            setData={setData}
            today={today}
            locale={format.locale}
            workoutActive={!!active}
            liveWorkout={
              active ? (
                <ActiveWorkoutCard
                  title={active.title}
                  instructions={active.instructions}
                  startedLabel={formatTime(activeStart ?? now, format)}
                  timeDisplay={activeTimeDisplay}
                  kcal={liveBurnKcal}
                  busy={busy === 'workout'}
                  onFinish={finishWorkout}
                  onCancel={discardWorkout}
                />
              ) : null
            }
            onStartWorkout={startWorkout}
          />
        ) : loading ? (
          <TodayCardSkeleton />
        ) : null}

        {/* The challenge offer closes the page. It is for members: it sends them to their dietitian. */}
        {role === 'member' ? <OfferCard refreshKey={busy ? 'saving' : `${data?.water.totalMl}:${data?.diet?.done}`} /> : null}

        {/* The way into the weekly Leaderboard closes Home, after the challenge card: its name and this week.s top three. */}
        {role === 'member' ? <LeaderboardCard refreshKey={`${data?.water.totalMl}:${data?.diet?.done}`} /> : null}

      </ScrollView>
    </View>
  );
}
