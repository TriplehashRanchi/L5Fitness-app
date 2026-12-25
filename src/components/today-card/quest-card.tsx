import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming, FadeIn } from 'react-native-reanimated';

import { ConfirmSheet } from '@/components/confirm-sheet';
import { DisplayText } from '@/components/display-text';
import { BRAND, Bar, CheckDot, COMPACT_TEXT, ErrorLine, INK, MUTED } from '@/components/today-card/ui';
import { confirmHaptic } from '@/lib/haptics';
import { eatenTitle, extrasOf, swapFor, swapPointsLost, takeNote } from '@/lib/ate';
import type { DayItem, Meal, Workout } from '@/lib/fitness-api';
import { SLOT_KEY, SLOT_ORDER, type MealSlot } from '@/lib/wellness-api';
import { useLanguage } from '@/providers/language-provider';
import { tc } from '@/lib/theme';

/** Points for each thing ticked, and the bonus for finishing the whole day. */
export const POINTS_EACH = 10;
export const DAY_BONUS = 50;

const SLOT_ICON: Record<MealSlot, SymbolViewProps['name']> = {
  breakfast: { ios: 'sunrise.fill', android: 'wb_twilight', web: 'wb_twilight' },
  lunch: { ios: 'sun.max.fill', android: 'light_mode', web: 'light_mode' },
  snack: { ios: 'cup.and.saucer.fill', android: 'coffee', web: 'coffee' },
  dinner: { ios: 'moon.stars.fill', android: 'dark_mode', web: 'dark_mode' },
  supplement: { ios: 'pills.fill', android: 'medication', web: 'medication' },
};
const CAMERA: SymbolViewProps['name'] = { ios: 'camera', android: 'photo_camera', web: 'photo_camera' };
const PLUS: SymbolViewProps['name'] = { ios: 'plus', android: 'add', web: 'add' };
const SWAP: SymbolViewProps['name'] = { ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' };
/** How long the line about what was just saved stays. */
const NOTE_MS = 8000;
const DUMBBELL: SymbolViewProps['name'] = { ios: 'dumbbell.fill', android: 'fitness_center', web: 'fitness_center' };

/** "+10" that floats up and fades when a row is ticked. */
function PlusPoints({ show }: { show: number }) {
  const reduce = useReducedMotion();
  const lift = useSharedValue(0);
  const fade = useSharedValue(0);
  useEffect(() => {
    if (!show || reduce) return;
    lift.value = 0;
    lift.value = withTiming(-22, { duration: 700 });
    fade.value = withSequence(withTiming(1, { duration: 120 }), withTiming(1, { duration: 300 }), withTiming(0, { duration: 280 }));
  }, [show, reduce, lift, fade]);
  const style = useAnimatedStyle(() => ({ opacity: fade.value, transform: [{ translateY: lift.value }] }));
  return (
    <Animated.Text pointerEvents="none" maxFontSizeMultiplier={1.2} style={[{ position: 'absolute', right: 2, top: 4, fontSize: 13, fontWeight: '900', color: tc('#ffffff') }, style]}>
      +{POINTS_EACH}
    </Animated.Text>
  );
}

/** "Meal 1  Breakfast" with its rows right under it. */
function Group({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 5 }}>
      <Text {...COMPACT_TEXT} accessibilityRole="header" className="text-sm font-black text-white" style={{ paddingLeft: 2 }}>
        {title}
        {sub ? <Text className="font-normal" style={{ color: MUTED }}>{`  ${sub}`}</Text> : null}
      </Text>
      {children}
    </View>
  );
}

const ROW = { minHeight: 52, paddingVertical: 4, paddingLeft: 8, paddingRight: 10, gap: 10, borderWidth: 1 } as const;
const LIT = { backgroundColor: tc('rgba(61,220,104,0.09)'), borderColor: tc('rgba(61,220,104,0.22)') } as const;

/** Something really eaten: instead of the plan (a swap sign) or on top of it. Shows the member's photo in place of
 * the icon when there is one. Tapping offers to take it back. */
function EatenRow({ meal, icon, instead, onPress }: { meal: Meal; icon: SymbolViewProps['name']; instead?: string; onPress: () => void }) {
  const { t } = useLanguage();
  const title = eatenTitle(meal) || t('ate.else');
  const kcal = meal.kcalMin != null && meal.kcalMax != null ? t('ate.kcalRange', { min: meal.kcalMin, max: meal.kcalMax }) : null;
  const under = instead ? t('ate.insteadOf', { title: instead }) : null;
  // A photo that cannot load (no internet, an old link) leaves the icon; a fresh link is tried again.
  const [failed, setFailed] = useState<string | null>(null);
  const photo = meal.photoUrl && meal.photoUrl !== failed ? meal.photoUrl : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, kcal, under].filter(Boolean).join(', ')}
      accessibilityHint={t('ate.removeHint')}
      className="flex-row items-center rounded-2xl active:opacity-75"
      style={[ROW, LIT]}>
      {photo ? (
        // A little bigger than the icon, with the text still in line with the other rows.
        <Image
          source={{ uri: photo }}
          style={{ width: 42, height: 42, marginHorizontal: -2, borderRadius: 12, backgroundColor: tc('rgba(61,220,104,0.16)') }}
          contentFit="cover"
          transition={150}
          cachePolicy="memory-disk"
          recyclingKey={meal.id}
          onError={() => setFailed(photo)}
          accessible={false}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View className="items-center justify-center rounded-xl" style={{ width: 38, height: 38, backgroundColor: tc('rgba(61,220,104,0.16)') }}>
          <SymbolView name={icon} tintColor={BRAND} size={17} />
        </View>
      )}
      <View className="flex-1">
        <Text {...COMPACT_TEXT} numberOfLines={2} className="text-[15px] font-semibold text-white">
          {title}
        </Text>
        {kcal ? (
          <Text {...COMPACT_TEXT} numberOfLines={1} className="text-xs" style={{ color: MUTED }}>
            {kcal}
          </Text>
        ) : null}
        {under ? (
          <Text {...COMPACT_TEXT} numberOfLines={1} className="text-xs" style={{ color: MUTED }}>
            {under}
          </Text>
        ) : null}
      </View>
      {instead ? (
        <View className="items-center justify-center" style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: BRAND }}>
          <SymbolView name={SWAP} tintColor={BRAND} size={15} />
        </View>
      ) : (
        <Text {...COMPACT_TEXT} className="text-[13px] font-bold text-white">
          {t('ate.added')}
        </Text>
      )}
    </Pressable>
  );
}

/** One thing to do today: icon, name, a small line under it, and a big tick on the right. */
function QuestRow({
  icon,
  title,
  sub,
  done,
  busy,
  label,
  hint,
  onPress,
  camera,
}: {
  icon: SymbolViewProps['name'];
  title: string;
  sub: string;
  done: boolean;
  busy?: boolean;
  label: string;
  hint: string;
  onPress: () => void;
  /** The camera button beside the tick: "I ate something else". */
  camera?: { label: string; onPress: () => void };
}) {
  // Counts each tick made here, so the "+10" plays only when the member ticks it, not when the card loads.
  const [ticks, setTicks] = useState(0);
  const press = () => {
    if (!done) {
      confirmHaptic();
      setTicks((n) => n + 1);
    }
    onPress();
  };
  return (
    <View
      className="flex-row items-center rounded-2xl"
      style={[ROW, { opacity: busy ? 0.6 : 1 }, done ? LIT : { backgroundColor: tc('rgba(255,255,255,0.035)'), borderColor: 'transparent' }]}>
      <Pressable
        onPress={press}
        disabled={busy}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done, busy: !!busy }}
        accessibilityLabel={label}
        accessibilityHint={hint}
        className="flex-1 flex-row items-center active:opacity-75"
        style={{ gap: 10, minHeight: 44 }}>
        <View className="items-center justify-center rounded-xl" style={{ width: 38, height: 38, backgroundColor: done ? tc('rgba(61,220,104,0.16)') : tc('rgba(255,255,255,0.06)') }}>
          <SymbolView name={icon} tintColor={done ? BRAND : tc('rgba(255,255,255,0.8)')} size={17} />
        </View>
        <View className="flex-1">
          <Text {...COMPACT_TEXT} numberOfLines={2} className={`text-[15px] font-semibold ${done ? 'text-muted' : 'text-white'}`} style={done ? { textDecorationLine: 'line-through' } : undefined}>
            {title}
          </Text>
          {sub ? (
            <Text {...COMPACT_TEXT} numberOfLines={1} className="text-xs" style={{ color: MUTED }}>
              {sub}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {camera ? (
        <Pressable
          onPress={camera.onPress}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={camera.label}
          className="items-center justify-center rounded-full active:opacity-70"
          style={{ width: 44, height: 44, backgroundColor: tc('rgba(255,255,255,0.09)') }}>
          <SymbolView name={CAMERA} tintColor={tc('#ffffff')} size={19} />
        </Pressable>
      ) : null}
      {/* The tick itself; the row's text does the same, and is what a screen reader announces. */}
      <Pressable onPress={press} disabled={busy} hitSlop={8} accessible={false} importantForAccessibility="no" className="active:opacity-75">
        <CheckDot done={done} size={30} />
        <PlusPoints show={ticks} />
      </Pressable>
    </View>
  );
}

/**
 * Today's plan as a small daily quest: points and a progress bar on top, then "Meal 1", "Meal 2" and
 * so on with a row per dish (and the workout, when there is one to tick). Each tick gives points; ticking everything
 * finishes the day with a bonus. The camera beside a tick is for "I ate something else" (fewer points, but the day
 * still counts), and the + under the meals for food on top of the plan (no points).
 */
export function QuestCard({
  dateLabel,
  items,
  meals,
  removing,
  onRemoveEaten,
  workout,
  workoutDone,
  workoutBusy,
  onToggleWorkout,
  pending,
  error,
  onToggle,
}: {
  dateLabel: string;
  items: DayItem[];
  /** What was logged today: shows what was eaten instead of the plan, or on top of it. */
  meals: Meal[];
  removing: boolean;
  onRemoveEaten: (meal: Meal) => Promise<void>;
  /** The planned workout, shown as a row only when it can be ticked. */
  workout: Workout | null;
  workoutDone: boolean;
  workoutBusy?: boolean;
  onToggleWorkout?: () => void;
  pending: Set<string>;
  error: string | null;
  onToggle: (item: DayItem) => void;
}) {
  const { t, language } = useLanguage();
  const indic = language !== 'en';
  const sorted = useMemo(() => [...items].sort((a, b) => SLOT_ORDER.indexOf(a.mealSlot) - SLOT_ORDER.indexOf(b.mealSlot)), [items]);
  const hasWorkout = !!workout && !!onToggleWorkout;
  const total = sorted.length + (hasWorkout ? 1 : 0);
  const done = sorted.filter((i) => i.done).length + (hasWorkout && workoutDone ? 1 : 0);
  const complete = total > 0 && done >= total;
  const points = done * POINTS_EACH - swapPointsLost(items, meals, POINTS_EACH) + (complete ? DAY_BONUS : 0);
  const openPlan = () => router.push('/today-plan' as never);

  // Meals are numbered in the order of the day; supplements come after them, without a number or a camera.
  const slots = SLOT_ORDER.map((slot) => ({ slot, rows: sorted.filter((i) => i.mealSlot === slot) })).filter((s) => s.rows.length > 0);
  const mealSlots = slots.filter((s) => s.slot !== 'supplement');
  const supplements = slots.find((s) => s.slot === 'supplement')?.rows ?? [];
  const extras = extrasOf(meals);
  const plannedKcal = items.reduce((n, i) => n + (i.calories ?? 0), 0);

  const openInstead = (item: DayItem, n: number) =>
    router.push({ pathname: '/ate', params: { item: item.id, title: item.title, slot: item.mealSlot, kcal: String(item.calories ?? 0), n: String(n) } } as never);
  const openExtra = () => router.push({ pathname: '/ate', params: { kcal: String(plannedKcal), n: String(mealSlots.length + extras.length + 1) } } as never);

  // Taking back something eaten asks first: it also deletes its photo.
  const [toRemove, setToRemove] = useState<Meal | null>(null);

  // "Saved…", once, on coming back from the screen where it was added.
  const [note, setNote] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      const text = takeNote();
      if (text) setNote(text);
    }, [setNote])
  );
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);

  const itemRow = (item: DayItem, n: number | null) => {
    const slot = t(SLOT_KEY[item.mealSlot]);
    const icon = SLOT_ICON[item.mealSlot] ?? SLOT_ICON.snack;
    const swap = swapFor(item, meals);
    if (swap) return <EatenRow key={item.id} meal={swap} icon={icon} instead={item.title} onPress={() => setToRemove(swap)} />;
    return (
      <QuestRow
        key={item.id}
        icon={icon}
        title={item.title}
        sub={item.calories ? t('mo.kcal', { n: item.calories }) : ''}
        done={item.done}
        busy={pending.has(item.id)}
        label={t(item.done ? 'hm.itemDone' : 'hm.itemNotDone', { slot, title: item.title })}
        hint={item.done ? t('hm.tapNotDone') : t('hm.tapDone')}
        onPress={() => onToggle(item)}
        camera={n != null && !item.done ? { label: t('ate.insteadA11y', { title: item.title }), onPress: () => openInstead(item, n) } : undefined}
      />
    );
  };

  return (
    // No box around it: the rows run the full width of the page, like the rest of Home.
    <View>
      <View className="flex-row items-center gap-2">
        <DisplayText {...COMPACT_TEXT} numberOfLines={1} adjustsFontSizeToFit className="flex-1 text-[22px] leading-7 tracking-tight text-white" style={indic ? { fontSize: 19 } : undefined}>
          {t('hm.todayPlan')}
        </DisplayText>
        <Text {...COMPACT_TEXT} numberOfLines={1} className="text-[13px] text-muted">
          {dateLabel}
        </Text>
      </View>

      {/* Points, then a bar that fills as the day is ticked off. */}
      <View className="mt-3 flex-row items-center" style={{ gap: 10 }}>
        <View
          accessible
          accessibilityLabel={t('hm.ptsA11y', { n: points })}
          className="flex-row items-center rounded-full"
          style={{ gap: 4, paddingHorizontal: 9, height: 26, backgroundColor: tc('rgba(61,220,104,0.14)') }}>
          <SymbolView name={{ ios: 'star.fill', android: 'star', web: 'star' }} tintColor={BRAND} size={12} />
          <Text {...COMPACT_TEXT} className="text-[13px] font-black" style={{ color: tc('#ffffff') }}>
            {t('hm.pts', { n: points })}
          </Text>
        </View>
        <View className="flex-1">
          <Bar progress={total ? done / total : 0} height={7} label={t('hm.todayPlan')} valueText={t('hm.nOfM', { done, total })} />
        </View>
        <Text {...COMPACT_TEXT} className="text-[13px] font-bold" style={{ color: complete ? tc('#ffffff') : MUTED }}>
          {t('hm.nOfM', { done, total })}
        </Text>
      </View>

      {note ? (
        <Animated.View entering={FadeIn.duration(250)} accessibilityLiveRegion="polite" className="mt-3 rounded-2xl px-4 py-3" style={{ backgroundColor: tc('rgba(61,220,104,0.14)') }}>
          <Text {...COMPACT_TEXT} className="text-sm font-semibold text-white">
            {note}
          </Text>
        </Animated.View>
      ) : null}

      <View className="mt-3" style={{ gap: 12 }}>
        {mealSlots.map(({ slot, rows }, i) => (
          <Group key={slot} title={t('ate.mealN', { n: i + 1 })} sub={t(SLOT_KEY[slot])}>
            {rows.map((item) => itemRow(item, i + 1))}
          </Group>
        ))}
        {extras.map((meal, i) => (
          <Group key={meal.id} title={t('ate.mealN', { n: mealSlots.length + i + 1 })} sub={t('ate.extra')}>
            <EatenRow meal={meal} icon={PLUS} onPress={() => setToRemove(meal)} />
          </Group>
        ))}
        <Pressable
          onPress={openExtra}
          accessibilityRole="button"
          accessibilityLabel={`${t('ate.more')} ${t('ate.moreSub')}`}
          className="flex-row items-center rounded-2xl active:opacity-75"
          style={[ROW, { borderStyle: 'dashed', borderColor: tc('rgba(255,255,255,0.32)') }]}>
          <View className="items-center justify-center rounded-full" style={{ width: 38, height: 38, backgroundColor: BRAND }}>
            <SymbolView name={PLUS} tintColor={INK} size={18} />
          </View>
          <View className="flex-1">
            <Text {...COMPACT_TEXT} numberOfLines={indic ? 2 : 1} className="text-[15px] font-semibold text-white">
              {t('ate.more')}
            </Text>
            <Text {...COMPACT_TEXT} numberOfLines={indic ? 2 : 1} className="text-xs" style={{ color: MUTED }}>
              {t('ate.moreSub')}
            </Text>
          </View>
        </Pressable>
        {supplements.length ? <Group title={t(SLOT_KEY.supplement)}>{supplements.map((item) => itemRow(item, null))}</Group> : null}
        {hasWorkout ? (
          <Group title={t('hm.workout')}>
            <QuestRow
              icon={DUMBBELL}
              title={workout.title}
              sub={t('hm.minKcal', { min: workout.durationMin, kcal: workout.kcal })}
              done={workoutDone}
              busy={workoutBusy}
              label={t(workoutDone ? 'hm.itemDone' : 'hm.itemNotDone', { slot: t('hm.workout'), title: workout.title })}
              hint={workoutDone ? t('hm.tapNotDone') : t('hm.tapDone')}
              onPress={onToggleWorkout}
            />
          </Group>
        ) : null}
      </View>
      <ConfirmSheet
        visible={toRemove !== null}
        title={t('ate.removeTitle', { title: (toRemove && eatenTitle(toRemove)) || t('ate.else') })}
        message={t(toRemove?.replacesItemId ? 'ate.removeSwap' : 'ate.removeExtra')}
        confirmLabel={t('meal.remove')}
        destructive
        busy={removing}
        onConfirm={() => {
          if (toRemove) void onRemoveEaten(toRemove).then(() => {
            setToRemove(null);
            setNote(null);
          });
        }}
        onCancel={() => setToRemove(null)}
      />
      <ErrorLine message={error} />

      {complete ? (
        // Everything ticked: the day is won.
        <Animated.View
          entering={FadeIn.duration(350)}
          accessible
          accessibilityRole="text"
          accessibilityLabel={`${t('hm.dayComplete')} ${t('hm.bonusPts', { n: DAY_BONUS })}`}
          className="mt-3 flex-row items-center rounded-2xl"
          style={{ gap: 10, paddingHorizontal: 12, minHeight: 50, backgroundColor: BRAND }}>
          <SymbolView name={{ ios: 'trophy.fill', android: 'emoji_events', web: 'emoji_events' }} tintColor={INK} size={20} />
          <Text {...COMPACT_TEXT} numberOfLines={1} className="flex-1 text-[15px] font-black" style={{ color: INK }}>
            {t('hm.dayComplete')}
          </Text>
          <Text {...COMPACT_TEXT} numberOfLines={1} className="text-[13px] font-black" style={{ color: INK }}>
            {t('hm.bonusPts', { n: DAY_BONUS })}
          </Text>
        </Animated.View>
      ) : null}

      <Pressable
        onPress={openPlan}
        accessibilityRole="link"
        accessibilityLabel={t('hm.seeFullPlan')}
        className="mt-1 min-h-11 flex-row items-center justify-end gap-1 self-end active:opacity-60">
        <Text {...COMPACT_TEXT} className="text-sm font-bold text-white">
          {t('hm.fullPlan')}
        </Text>
        <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={BRAND} size={11} />
      </Pressable>
    </View>
  );
}
