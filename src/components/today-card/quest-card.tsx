import { router } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming, FadeIn } from 'react-native-reanimated';

import { DisplayText } from '@/components/display-text';
import { BRAND, Bar, CheckDot, COMPACT_TEXT, ErrorLine, INK, MUTED } from '@/components/today-card/ui';
import { confirmHaptic } from '@/lib/haptics';
import type { DayItem, Workout } from '@/lib/fitness-api';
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
}: {
  icon: SymbolViewProps['name'];
  title: string;
  sub: string;
  done: boolean;
  busy?: boolean;
  label: string;
  hint: string;
  onPress: () => void;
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
    <Pressable
      onPress={press}
      disabled={busy}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, busy: !!busy }}
      accessibilityLabel={label}
      accessibilityHint={hint}
      className="flex-row items-center rounded-2xl active:opacity-75"
      style={{
        minHeight: 58,
        paddingLeft: 8,
        paddingRight: 10,
        gap: 12,
        opacity: busy ? 0.6 : 1,
        backgroundColor: done ? tc('rgba(61,220,104,0.09)') : tc('rgba(255,255,255,0.035)'),
        borderWidth: 1,
        borderColor: done ? tc('rgba(61,220,104,0.22)') : 'transparent',
      }}>
      <View className="items-center justify-center rounded-xl" style={{ width: 38, height: 38, backgroundColor: done ? tc('rgba(61,220,104,0.16)') : tc('rgba(255,255,255,0.06)') }}>
        <SymbolView name={icon} tintColor={done ? BRAND : tc('rgba(255,255,255,0.8)')} size={17} />
      </View>
      <View className="flex-1">
        <Text {...COMPACT_TEXT} numberOfLines={1} className={`text-[15px] font-semibold ${done ? 'text-muted' : 'text-white'}`} style={done ? { textDecorationLine: 'line-through' } : undefined}>
          {title}
        </Text>
        <Text {...COMPACT_TEXT} numberOfLines={1} className="mt-0.5 text-xs" style={{ color: MUTED }}>
          {sub}
        </Text>
      </View>
      <View>
        <CheckDot done={done} size={30} />
        <PlusPoints show={ticks} />
      </View>
    </Pressable>
  );
}

/**
 * Today's plan as a small daily quest: points and a progress bar on top, then one row per meal (and the
 * workout, when there is one to tick). Each tick gives points; ticking everything finishes the day with a bonus.
 */
export function QuestCard({
  dateLabel,
  items,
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
  const points = done * POINTS_EACH + (complete ? DAY_BONUS : 0);
  const openPlan = () => router.push('/today-plan' as never);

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

      <View className="mt-3" style={{ gap: 8 }}>
        {sorted.map((item) => {
          const slot = t(SLOT_KEY[item.mealSlot]);
          return (
            <QuestRow
              key={item.id}
              icon={SLOT_ICON[item.mealSlot] ?? SLOT_ICON.snack}
              title={item.title}
              sub={item.calories ? `${slot} · ${t('mo.kcal', { n: item.calories })}` : slot}
              done={item.done}
              busy={pending.has(item.id)}
              label={t(item.done ? 'hm.itemDone' : 'hm.itemNotDone', { slot, title: item.title })}
              hint={item.done ? t('hm.tapNotDone') : t('hm.tapDone')}
              onPress={() => onToggle(item)}
            />
          );
        })}
        {hasWorkout ? (
          <QuestRow
            icon={DUMBBELL}
            title={workout.title}
            sub={`${t('hm.workout')} · ${t('hm.minKcal', { min: workout.durationMin, kcal: workout.kcal })}`}
            done={workoutDone}
            busy={workoutBusy}
            label={t(workoutDone ? 'hm.itemDone' : 'hm.itemNotDone', { slot: t('hm.workout'), title: workout.title })}
            hint={workoutDone ? t('hm.tapNotDone') : t('hm.tapDone')}
            onPress={onToggleWorkout}
          />
        ) : null}
      </View>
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
