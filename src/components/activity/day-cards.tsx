import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { DIET_AFTER_PROFILE_KEY } from '@/components/complete-profile-button';
import { DisplayText } from '@/components/display-text';
import { DAY_BONUS, POINTS_EACH } from '@/components/today-card/quest-card';
import { dayCounts } from '@/lib/day-plan';
import { MEAL_LABEL_KEY, type DayItem, type Meal, type MealType, type MyDay } from '@/lib/fitness-api';
import { confirmHaptic } from '@/lib/haptics';
import { splitHighlight } from '@/lib/i18n';
import { emptyPlanCopy } from '@/lib/plan-copy';
import { eatenTitle, midKcal, swapFor, swapPointsLost } from '@/lib/ate';
import { calorieSummary, orderedItems, progressLineKey } from '@/lib/today-tasks';
import { formatWater } from '@/lib/water';
import { SLOT_KEY, type MealSlot } from '@/lib/wellness-api';
import { useLanguage, useT } from '@/providers/language-provider';
import { tc } from '@/lib/theme';

/** The Activity tab's colours: the app's own (black page, black cards with a thin line, brand green for meals too, the water and steps colours). */
export const THEME = {
  bg: tc('#000000'),
  card: tc('#000000'),
  card2: tc('#141a16'),
  line: tc('rgba(255,255,255,0.10)'),
  lime: tc('#3ddc68'),
  onBrand: tc('#050a07'),
  limeText: tc('#0f3b1c'),
  limeTint: tc('rgba(61,220,104,0.14)'),
  doneRow: tc('rgba(61,220,104,0.07)'),
  ink: tc('#FFFFFF'),
  muted: tc('#8fa396'),
  outline: tc('rgba(143,163,150,0.5)'),
  steps: tc('#fbbf24'),
  stepsTint: tc('rgba(251,191,36,0.15)'),
  stepsTrack: tc('rgba(255,255,255,0.08)'),
  blue: tc('#38bdf8'),
  blueTint: tc('rgba(56,189,248,0.15)'),
  blueText: tc('#8fa396'),
  blueEmpty: tc('rgba(56,189,248,0.22)'),
  green: tc('#3ddc68'),
} as const;

const C = THEME;
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const PHOTO_TYPES: MealType[] = ['breakfast', 'lunch', 'snack', 'dinner'];
const GLASSES = 8;
const CHECK = { ios: 'checkmark', android: 'check', web: 'check' } as const;

const SLOT_ICON: Record<MealSlot, SymbolViewProps['name']> = {
  breakfast: { ios: 'sunrise.fill', android: 'wb_twilight', web: 'wb_twilight' },
  lunch: { ios: 'sun.max.fill', android: 'light_mode', web: 'light_mode' },
  snack: { ios: 'cup.and.saucer.fill', android: 'coffee', web: 'coffee' },
  dinner: { ios: 'moon.stars.fill', android: 'dark_mode', web: 'dark_mode' },
  supplement: { ios: 'pills.fill', android: 'medication', web: 'medication' },
};

/** The size of one glass: the day's goal split into eight, rounded to 25 ml (250 ml when there is no goal). */
export function glassSize(goalMl: number) {
  return goalMl > 0 ? Math.max(100, Math.round(goalMl / GLASSES / 25) * 25) : 250;
}

/** A round tick: lime with a check when done, an empty ring when not. Pops a little when it gets ticked. */
function TickButton({ done, busy, disabled, label, onPress }: { done: boolean; busy?: boolean; disabled?: boolean; label: string; onPress: () => void }) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const was = useRef(done);
  useEffect(() => {
    if (done && !was.current && !reduced) scale.value = withSequence(withTiming(1.2, { duration: 110 }), withSpring(1, { damping: 9 }));
    was.current = done;
  }, [done, reduced, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      onPress={() => {
        if (!done) confirmHaptic();
        onPress();
      }}
      disabled={disabled || busy}
      hitSlop={6}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, busy: !!busy, disabled: !!disabled }}
      accessibilityLabel={label}>
      <Animated.View
        className="items-center justify-center"
        style={[
          {
            width: 40,
            height: 40,
            borderRadius: 20,
            opacity: busy ? 0.6 : 1,
            backgroundColor: done ? C.lime : 'transparent',
            borderWidth: done ? 0 : 2,
            borderColor: C.outline,
          },
          style,
        ]}>
        {done ? <SymbolView name={CHECK} tintColor={C.onBrand} size={16} weight="bold" /> : null}
      </Animated.View>
    </Pressable>
  );
}

/** The lime card at the top: a ring for how much of the day is done, the day's line, the count and the points. */
function Hero({ day, percent, title, action }: { day: MyDay; percent: number; title: string; action?: ReactNode }) {
  const { t, language } = useLanguage();
  const indic = language !== 'en';
  const counts = dayCounts(day);
  const complete = counts.total > 0 && counts.done >= counts.total;
  const points = counts.done * POINTS_EACH - swapPointsLost(day.diet.items, day.meals, POINTS_EACH) + (complete ? DAY_BONUS : 0);
  const size = 112;
  const stroke = 13;
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const shown = Math.min(1, Math.max(0, percent / 100));
  return (
    <View
      className="mx-5 mb-3 flex-row items-center"
      style={{ backgroundColor: C.lime, borderRadius: 30, padding: 20, gap: 18 }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${t('hm.summaryA11y', { done: counts.done, total: counts.total, percent })}. ${t('hm.ptsA11y', { n: points })}`}
      accessibilityValue={{ min: 0, max: 100, now: percent }}>
      <View style={{ width: size, height: size }} className="items-center justify-center">
        <Svg width={size} height={size} style={{ position: 'absolute' }}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={tc('rgba(5,10,7,0.16)')} strokeWidth={stroke} fill="none" />
          {shown > 0 ? (
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={C.onBrand}
              strokeWidth={stroke}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${len * shown} ${len}`}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          ) : null}
        </Svg>
        <DisplayText {...COMPACT_TEXT} style={{ fontSize: 26, lineHeight: 30, color: C.onBrand }}>
          {percent}%
        </DisplayText>
        <Text {...COMPACT_TEXT} style={{ fontSize: 11, color: C.limeText }}>
          {t('hm.ofToday')}
        </Text>
      </View>
      <View className="flex-1" style={{ gap: 4 }}>
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <Text {...COMPACT_TEXT} numberOfLines={1} className="flex-1 font-bold uppercase" style={{ fontSize: 12, letterSpacing: indic ? 0 : 0.6, color: C.limeText }}>
            {title}
          </Text>
          {action}
        </View>
        <DisplayText {...COMPACT_TEXT} accessibilityLiveRegion="polite" numberOfLines={indic ? 2 : 1} adjustsFontSizeToFit style={{ fontSize: indic ? 20 : 24, lineHeight: 30, color: C.onBrand }}>
          {t(progressLineKey(percent))}
        </DisplayText>
        <Text {...COMPACT_TEXT} style={{ fontSize: 14, color: C.limeText }}>
          {splitHighlight(t('hm.tasksDone', { done: counts.done, total: counts.total })).map((p, i) =>
            p.highlight ? (
              <Text key={i} className="font-bold" style={{ color: C.onBrand }}>
                {p.text}
              </Text>
            ) : (
              p.text
            )
          )}
        </Text>
        <View className="flex-row items-center self-start rounded-full" style={{ marginTop: 4, gap: 4, paddingHorizontal: 10, height: 26, backgroundColor: C.onBrand }}>
          <SymbolView name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }} tintColor={C.lime} size={12} />
          <Text {...COMPACT_TEXT} className="font-bold" style={{ fontSize: 13, color: C.lime }}>
            {t('hm.pts', { n: points })}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** The day's planned workout as one white row with a tick (and a Start button when live workouts are on). */
function WorkoutRow({ day, busy, onToggle, onStart }: { day: MyDay; busy?: boolean; onToggle?: () => void; onStart?: () => void }) {
  const t = useT();
  const training = day.training;
  if (!training) return null;
  return (
    <View className="mx-5 mb-3 flex-row items-center" style={{ backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 24, paddingVertical: 12, paddingLeft: 12, paddingRight: 14, gap: 12 }}>
      <View className="items-center justify-center" style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: C.limeTint }}>
        <SymbolView name={{ ios: 'dumbbell.fill', android: 'fitness_center', web: 'fitness_center' }} tintColor={C.green} size={22} />
      </View>
      <View className="flex-1">
        <Text {...COMPACT_TEXT} numberOfLines={1} style={{ fontSize: 12, color: C.muted }}>
          {t('hm.workoutMin', { min: training.durationMin })}
        </Text>
        <Text {...COMPACT_TEXT} numberOfLines={2} className="font-semibold" style={{ fontSize: 16, marginTop: 1, color: training.done ? C.muted : C.ink }}>
          {training.title}
        </Text>
      </View>
      {!training.done && onStart ? (
        <Pressable onPress={onStart} accessibilityRole="button" accessibilityLabel={t('hm.startWorkout')} className="flex-row items-center rounded-full active:opacity-80" style={{ gap: 6, minHeight: 40, paddingHorizontal: 14, backgroundColor: C.lime }}>
          <SymbolView name={{ ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' }} tintColor={C.onBrand} size={12} />
          <Text {...COMPACT_TEXT} className="font-bold" style={{ fontSize: 13, color: C.onBrand }}>
            {t('hm.startWorkout')}
          </Text>
        </Pressable>
      ) : null}
      {onToggle ? (
        <TickButton
          done={training.done}
          busy={busy}
          label={t(training.done ? 'hm.itemDone' : 'hm.itemNotDone', { slot: t('hm.workout'), title: training.title })}
          onPress={onToggle}
        />
      ) : null}
    </View>
  );
}

/** One planned meal: the member's own photo of that meal (or the meal's icon), its name, and a tick. */
function MealRow({ item, swap, photo, busy, canTick, onToggle }: { item: DayItem; /** what was eaten instead */ swap: Meal | null; photo: string | null; busy: boolean; canTick: boolean; onToggle: () => void }) {
  const { t, language } = useLanguage();
  const slot = t(SLOT_KEY[item.mealSlot]);
  const kcal = swap ? midKcal(swap) : item.calories;
  const title = swap ? eatenTitle(swap) || t('ate.else') : item.title;
  const detail = swap ? t('ate.insteadOf', { title: item.title }) : item.details;
  const head = kcal ? `${slot} · ${t('mo.kcal', { n: kcal })}` : slot;
  return (
    <View className="flex-row items-center" style={{ gap: 12, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 18, backgroundColor: item.done ? C.doneRow : 'transparent' }}>
      {photo ? (
        <Image source={{ uri: photo }} style={{ width: 48, height: 48, borderRadius: 24, opacity: item.done ? 0.8 : 1 }} contentFit="cover" transition={150} cachePolicy="memory-disk" accessibilityIgnoresInvertColors />
      ) : (
        <View className="items-center justify-center" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.limeTint }}>
          <SymbolView name={SLOT_ICON[item.mealSlot] ?? SLOT_ICON.snack} tintColor={C.green} size={20} />
        </View>
      )}
      <View className="flex-1">
        <Text {...COMPACT_TEXT} numberOfLines={1} className="font-semibold" style={{ fontSize: 11, color: C.muted, letterSpacing: language === 'en' ? 0.5 : 0, textTransform: language === 'en' ? 'uppercase' : 'none' }}>
          {head}
        </Text>
        <Text {...COMPACT_TEXT} numberOfLines={2} className="font-semibold" style={{ fontSize: 15, marginTop: 1, color: item.done ? C.muted : C.ink }}>
          {title}
        </Text>
        {detail ? (
          <Text {...COMPACT_TEXT} numberOfLines={1} style={{ fontSize: 12, marginTop: 1, color: C.muted }}>
            {detail}
          </Text>
        ) : null}
      </View>
      <TickButton
        done={item.done}
        busy={busy}
        disabled={!canTick}
        label={[`${slot} ${title}`, kcal ? t('hm.calories', { n: kcal }) : null, t(item.done ? 'hm.doneLower' : 'hm.notDone')].filter(Boolean).join(', ')}
        onPress={onToggle}
      />
    </View>
  );
}

/** All the day's meals, straight on the page (no box): how many are eaten, the calories eaten, and one row per meal. */
function MealsCard({ day, locale, pending, canTick, onToggle }: { day: MyDay; locale: string; pending: Set<string>; canTick: boolean; onToggle: (i: DayItem) => void }) {
  const t = useT();
  const router = useRouter();
  const items = orderedItems(day.diet.items);
  const { planned, ticked } = calorieSummary(day.diet.items, day.meals);
  // What the day allows (less after a day over), or the plan's own total from a server without the tracker.
  const goal = day.calories?.target ?? planned;
  const photoFor = (slot: MealSlot) => {
    const type: MealType = slot === 'supplement' ? 'snack' : slot;
    return day.meals.find((m) => m.mealType === type && m.photoUrl)?.photoUrl ?? null;
  };
  return (
    <View className="mb-3" style={{ marginHorizontal: 14, paddingTop: 8, paddingBottom: 4 }}>
      <View className="flex-row items-center justify-between" style={{ paddingHorizontal: 6 }}>
        <View className="flex-1">
          <Text {...COMPACT_TEXT} accessibilityRole="header" className="font-bold" style={{ fontSize: 18, color: C.ink }}>
            {t('hm.meals')}
          </Text>
          {items.length ? (
            <Text {...COMPACT_TEXT} style={{ fontSize: 13, marginTop: 1, color: C.muted }}>
              {t('hm.mealsEaten', { done: day.diet.done, total: day.diet.total })}
            </Text>
          ) : null}
        </View>
        {goal > 0 ? (
          <Pressable
            onPress={() => router.push('/calories')}
            disabled={!day.calories}
            hitSlop={8}
            accessibilityRole={day.calories ? 'button' : 'text'}
            accessibilityHint={day.calories ? t('cal.open') : undefined}
            className="flex-row items-center active:opacity-70"
            style={{ gap: 8 }}>
            <View className="items-end">
              <Text {...COMPACT_TEXT} className="font-bold" style={{ fontSize: 18, color: C.ink }}>
                {ticked.toLocaleString(locale)}
              </Text>
              <Text {...COMPACT_TEXT} style={{ fontSize: 12, color: C.muted }}>
                {t('hm.ofKcal', { n: goal.toLocaleString(locale) })}
              </Text>
            </View>
            {day.calories ? <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={C.muted} size={14} /> : null}
          </Pressable>
        ) : null}
      </View>

      {goal > 0 ? (
        <View
          className="overflow-hidden rounded-full"
          style={{ height: 8, marginTop: 12, marginHorizontal: 6, backgroundColor: C.limeTint }}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={t('hm.eatenOf', { eaten: ticked.toLocaleString(locale), planned: goal.toLocaleString(locale) }).replace(/\{\/?hl\}/g, '')}>
          <View style={{ height: 8, borderRadius: 4, width: `${Math.min(100, (ticked / goal) * 100)}%`, backgroundColor: C.lime }} />
        </View>
      ) : null}

      {items.length === 0 ? (
        <Text {...COMPACT_TEXT} style={{ fontSize: 14, lineHeight: 21, color: C.muted, paddingHorizontal: 6, paddingTop: 8, paddingBottom: 8 }}>
          {day.coaching.status === 'accepted'
            ? t('hm.noDietToday')
            : day.coaching.aiPlans
              ? t('hm.aiPlanSoon')
              : day.coaching.status === 'not_shared'
                ? t(DIET_AFTER_PROFILE_KEY)
                : emptyPlanCopy(day.coaching, false, t).line}
        </Text>
      ) : (
        <>
          <View style={{ marginTop: 10, gap: 2 }}>
            {items.map((item) => (
              <MealRow key={item.id} item={item} swap={swapFor(item, day.meals)} photo={swapFor(item, day.meals)?.photoUrl ?? photoFor(item.mealSlot)} busy={pending.has(item.id)} canTick={canTick} onToggle={() => onToggle(item)} />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

/** Water as glasses: the goal split into eight, + for a glass drunk, − to take back the last one. Top half of the shared card. */
function WaterPart({ day, busy, lastDrinkMl, onDrink, onUndo }: { day: MyDay; busy: boolean; lastDrinkMl: number | null; onDrink?: (ml: number) => void; onUndo?: () => void }) {
  const t = useT();
  const { totalMl, goalMl } = day.water;
  const glass = glassSize(goalMl);
  const filled = Math.min(GLASSES, Math.floor(totalMl / glass + 0.001));
  const reached = goalMl > 0 && totalMl >= goalMl;
  const amount = goalMl > 0 ? [formatWater(totalMl), t('hm.ofGoal', { goal: formatWater(goalMl) })].join(' ') : formatWater(totalMl);
  const where = reached ? t('hm.goalReached') : t('hm.glassesOf', { n: filled, total: GLASSES }).replace(/\{\/?hl\}/g, '');
  const spoken = [t('hm.water'), amount, where].join(', ');
  return (
    <View style={{ padding: 16, gap: 14 }}>
      <View className="flex-row items-center" style={{ gap: 12 }}>
        <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.blueTint }}>
          <SymbolView name={{ ios: 'drop.fill', android: 'water_drop', web: 'water_drop' }} tintColor={C.blue} size={18} />
        </View>
        <View className="flex-1" accessible accessibilityLabel={spoken}>
          <Text {...COMPACT_TEXT} numberOfLines={1} adjustsFontSizeToFit>
            <Text className="font-extrabold" style={{ fontSize: 22, color: C.ink }}>
              {formatWater(totalMl)}
            </Text>
            {goalMl > 0 ? <Text style={{ fontSize: 13, color: C.blueText }}>{` ${t('hm.ofGoal', { goal: formatWater(goalMl) })}`}</Text> : null}
          </Text>
          {reached ? (
            <View className="flex-row items-center self-start rounded-full" style={{ marginTop: 4, gap: 4, paddingHorizontal: 8, height: 22, backgroundColor: C.lime }}>
              <SymbolView name={CHECK} tintColor={C.onBrand} size={10} weight="bold" />
              <Text {...COMPACT_TEXT} className="font-bold" style={{ fontSize: 12, color: C.onBrand }}>
                {t('hm.goalReached')}
              </Text>
            </View>
          ) : (
            <Text {...COMPACT_TEXT} numberOfLines={1} style={{ fontSize: 13, marginTop: 2, color: C.blueText }}>
              {splitHighlight(t('hm.glassesOf', { n: filled, total: GLASSES })).map((p, i) =>
                p.highlight ? (
                  <Text key={i} className="font-bold" style={{ color: C.ink }}>
                    {p.text}
                  </Text>
                ) : (
                  p.text
                )
              )}
            </Text>
          )}
        </View>
        {onDrink ? (
          <View className="flex-row" style={{ gap: 6 }}>
            <Pressable
              onPress={onUndo}
              disabled={!onUndo || lastDrinkMl == null || busy}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={t('hm.undoGlassA11y')}
              className="items-center justify-center active:opacity-70"
              style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.blueTint, opacity: lastDrinkMl == null ? 0.45 : 1 }}>
              <SymbolView name={{ ios: 'minus', android: 'remove', web: 'remove' }} tintColor={C.blue} size={14} weight="bold" />
            </Pressable>
            <Pressable
              onPress={() => {
                confirmHaptic();
                onDrink(glass);
              }}
              disabled={busy}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={t('hm.addGlassA11y', { ml: glass })}
              className="items-center justify-center active:opacity-70"
              style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: reached ? tc('rgba(56,189,248,0.35)') : C.blue, opacity: busy ? 0.6 : 1 }}>
              <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor={C.onBrand} size={14} weight="bold" />
            </Pressable>
          </View>
        ) : null}
      </View>
      <View className="flex-row justify-between" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {Array.from({ length: GLASSES }, (_, i) => (
          <SymbolView key={i} name={{ ios: 'waterbottle.fill', android: 'local_drink', web: 'local_drink' }} tintColor={i < filled ? C.blue : C.blueEmpty} size={22} />
        ))}
      </View>
      <Text {...COMPACT_TEXT} style={{ fontSize: 12, color: C.blueText }}>
        {t('hm.glassIs', { ml: glass })}
      </Text>
    </View>
  );
}

/** Steps so far against the goal, with a bar; opens the Steps screen. Bottom half of the shared card. */
function StepsPart({ day, locale, onOpen }: { day: MyDay; locale: string; onOpen?: () => void }) {
  const t = useT();
  const { value, goal } = day.steps;
  const ratio = value != null && goal > 0 ? Math.min(1, value / goal) : 0;
  const count = value == null ? '–' : value.toLocaleString(locale);
  const said = goal > 0 ? t('hm.stepsA11yOf', { count: value == null ? t('hm.notCounted') : count, goal: goal.toLocaleString(locale) }) : t('hm.stepsA11y', { count });
  const spoken = onOpen ? [said, t('hm.opensSteps')].join('. ') : said;
  return (
    <Pressable
      onPress={onOpen}
      disabled={!onOpen}
      accessibilityRole={onOpen ? 'button' : 'text'}
      accessibilityLabel={spoken}
      className="active:opacity-80"
      style={{ padding: 16, gap: 12 }}>
      <View className="flex-row items-center" style={{ gap: 12 }}>
        <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.stepsTint }}>
          <SymbolView name={{ ios: 'figure.walk', android: 'directions_walk', web: 'directions_walk' }} tintColor={C.steps} size={18} />
        </View>
        <View className="flex-1">
          <Text {...COMPACT_TEXT} numberOfLines={1} adjustsFontSizeToFit className="font-extrabold" style={{ fontSize: 22, color: C.ink }}>
            {count}
          </Text>
          <Text {...COMPACT_TEXT} numberOfLines={1} style={{ fontSize: 13, marginTop: 2, color: C.muted }}>
            {value == null ? t('hm.notCountedYet') : goal > 0 ? t('hm.ofSteps', { goal: goal.toLocaleString(locale) }) : t('hm.steps')}
          </Text>
        </View>
        {onOpen ? (
          <View className="items-center justify-center" style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.card2 }}>
            <SymbolView name={{ ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' }} tintColor={C.ink} size={14} />
          </View>
        ) : null}
      </View>
      <View className="overflow-hidden rounded-full" style={{ height: 6, backgroundColor: C.stepsTrack }}>
        <View style={{ height: 6, borderRadius: 3, width: `${ratio * 100}%`, backgroundColor: C.steps }} />
      </View>
    </Pressable>
  );
}

/** Photos of the day's meals for the coach: one square per meal, a photo when there is one, else a dashed add. */
function PhotosCard({ day, onAdd }: { day: MyDay; onAdd?: (type: MealType) => void }) {
  const { t, language } = useLanguage();
  const indic = language !== 'en';
  return (
    <View className="mx-5 mb-3" style={{ backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 26, padding: 16, gap: 12 }}>
      <View className="flex-row items-center" style={{ gap: 10 }}>
        <SymbolView name={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }} tintColor={C.ink} size={18} />
        <Text {...COMPACT_TEXT} accessibilityRole="header" className="flex-1 font-semibold" style={{ fontSize: 16, color: C.ink }}>
          {t('hm.mealPhotos')}
        </Text>
        <Text {...COMPACT_TEXT} style={{ fontSize: 13, color: C.muted }}>
          {day.meals.length > 0 ? t('hm.photosAdded', { n: day.meals.length }) : onAdd ? t('hm.forCoach') : t('hm.none')}
        </Text>
      </View>
      <View className="flex-row" style={{ gap: 8 }}>
        {PHOTO_TYPES.map((type) => {
          const mine = day.meals.filter((m) => m.mealType === type);
          const shot = mine.find((m) => m.photoUrl) ?? mine[0];
          return (
            <Pressable
              key={type}
              onPress={() => onAdd?.(type)}
              disabled={!onAdd}
              accessibilityRole={onAdd ? 'button' : 'image'}
              accessibilityLabel={t(mine.length ? (onAdd ? 'hm.photoA11yMore' : 'hm.photoA11yAdded') : onAdd ? 'hm.photoA11yAdd' : 'hm.photoA11yNone', { meal: t(MEAL_LABEL_KEY[type]), n: mine.length })}
              className="flex-1 active:opacity-70">
              <View
                className="items-center justify-center overflow-hidden"
                style={{ aspectRatio: 1, borderRadius: 16, backgroundColor: shot ? C.limeTint : C.card, borderWidth: shot?.photoUrl ? 0 : 2, borderStyle: 'dashed', borderColor: shot ? 'transparent' : C.outline }}>
                {shot?.photoUrl ? (
                  <Image source={{ uri: shot.photoUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} cachePolicy="memory-disk" recyclingKey={shot.id} accessibilityIgnoresInvertColors />
                ) : shot ? (
                  <SymbolView name={CHECK} tintColor={C.green} size={18} />
                ) : (
                  <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor={onAdd ? C.muted : C.outline} size={18} />
                )}
              </View>
              <Text {...COMPACT_TEXT} className="text-center font-semibold" style={{ fontSize: indic ? 11 : 12, marginTop: 6, color: shot ? C.ink : C.muted }} numberOfLines={1} adjustsFontSizeToFit>
                {t(MEAL_LABEL_KEY[type])}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The dark card to the whole month plan. */
export function MonthPlanCard({ onPress }: { onPress: () => void }) {
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('mo.title')}. ${t('mo.homeSub')}`}
      className="mx-5 mb-4 flex-row items-center active:opacity-85"
      style={{ backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 26, paddingVertical: 16, paddingLeft: 18, paddingRight: 16, gap: 14 }}>
      <View className="items-center justify-center" style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: tc('rgba(198,244,50,0.16)') }}>
        <SymbolView name={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }} tintColor={C.lime} size={19} />
      </View>
      <View className="flex-1">
        <Text {...COMPACT_TEXT} numberOfLines={1} className="font-semibold" style={{ fontSize: 16, color: tc('#FFFFFF') }}>
          {t('mo.title')}
        </Text>
        <Text {...COMPACT_TEXT} numberOfLines={1} style={{ fontSize: 13, marginTop: 1, color: C.muted }}>
          {t('mo.homeSub')}
        </Text>
      </View>
      <View className="items-center justify-center" style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.lime }}>
        <SymbolView name={{ ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' }} tintColor={C.onBrand} size={16} />
      </View>
    </Pressable>
  );
}

export type ActivityDayProps = {
  day: MyDay;
  percent: number;
  locale: string;
  /** "Today", "Mon 17 Nov" */
  title: string;
  /** Something at the top right of the lime card, such as a "Today" button. */
  action?: ReactNode;
  pending: Set<string>;
  onToggle: (item: DayItem) => void;
  /** false = meals shown but not tickable (a day still to come). */
  canTick: boolean;
  /** Show the workout row (when there is a planned workout). */
  showWorkout: boolean;
  onToggleWorkout?: () => void;
  onStart?: () => void;
  onDrink?: (ml: number) => void;
  onUndoDrink?: () => void;
  waterBusy: boolean;
  lastDrinkMl: number | null;
  onOpenSteps?: () => void;
  onAddPhoto?: (type: MealType) => void;
};

/** The Activity tab's Day view in the light look: day card, workout, meals, water and steps, meal photos. */
export function ActivityDay(p: ActivityDayProps) {
  return (
    <View>
      <Hero day={p.day} percent={p.percent} title={p.title} action={p.action} />
      {p.showWorkout ? <WorkoutRow day={p.day} busy={p.pending.has('workout')} onToggle={p.canTick ? p.onToggleWorkout : undefined} onStart={p.onStart} /> : null}
      <MealsCard day={p.day} locale={p.locale} pending={p.pending} canTick={p.canTick} onToggle={p.onToggle} />
      {/* Water and steps share one card, split by a thin line. */}
      <View className="mx-5 mb-3 overflow-hidden" style={{ backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 26 }}>
        <WaterPart day={p.day} busy={p.waterBusy} lastDrinkMl={p.lastDrinkMl} onDrink={p.onDrink} onUndo={p.onUndoDrink} />
        <View style={{ height: 1, marginHorizontal: 16, backgroundColor: C.line }} />
        <StepsPart day={p.day} locale={p.locale} onOpen={p.onOpenSteps} />
      </View>
      <PhotosCard day={p.day} onAdd={p.onAddPhoto} />
    </View>
  );
}
