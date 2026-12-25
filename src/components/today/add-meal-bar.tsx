import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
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

import type { DietType } from '@/lib/body';
import type { Home } from '@/lib/fitness-api';
import type { Key } from '@/lib/i18n';
import { useT } from '@/providers/language-provider';
import { useProfile } from '@/providers/profile-provider';
import { IS_LIGHT, tc } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
// A light pill on the black and grey backgrounds; on white a white card with a soft shadow and dark text.
const CARD = IS_LIGHT ? '#ffffff' : tc('#f4f7f4');
export const SUB = IS_LIGHT ? '#77777c' : tc('#5d6d62');
export const TITLE = IS_LIGHT ? '#151517' : INK;
/** The light surface, shared with the event card that takes this place on Home. */
export const CARD_LOOK = {
  backgroundColor: CARD, elevation: 3,
  ...(IS_LIGHT
    ? { borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)', shadowColor: '#000000', shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }
    : { shadowColor: tc('#000'), shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }),
} as const;

const PILL = { ...CARD_LOOK, minHeight: 68, paddingLeft: 10, paddingRight: 8, gap: 12 } as const;

type Slot = 'breakfast' | 'lunch' | 'snack' | 'dinner';
const SLOT_KEY: Record<Slot, Key> = { breakfast: 'meal.breakfast', lunch: 'meal.lunch', snack: 'meal.snack', dinner: 'meal.dinner' };

/** One icon for the way the member eats, as they chose in setup (shown instead of the word). */
const DIET_ICON: Record<DietType, string> = { vegetarian: '🥦', non_vegetarian: '🍗', eggetarian: '🥚', vegan: '🌱' };

/**
 * The round green button: a + that turns into a camera and back, every couple of seconds, with a soft ring
 * pulsing out behind it. Stays a still + when the phone asks for reduced motion.
 */
export function PlusCameraButton() {
  const reduce = useReducedMotion();
  const flip = useSharedValue(0);
  const ring = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    const ease = Easing.out(Easing.back(1.6));
    flip.value = withRepeat(
      withSequence(withDelay(1800, withTiming(1, { duration: 420, easing: ease })), withDelay(1800, withTiming(0, { duration: 420, easing: ease }))),
      -1
    );
    ring.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1);
  }, [reduce, flip, ring]);
  const plus = useAnimatedStyle(() => ({
    opacity: 1 - flip.value,
    transform: [{ rotate: `${flip.value * 90}deg` }, { scale: 1 - flip.value * 0.5 }],
  }));
  const camera = useAnimatedStyle(() => ({
    opacity: flip.value,
    transform: [{ rotate: `${(1 - flip.value) * -90}deg` }, { scale: 0.5 + flip.value * 0.5 }],
  }));
  const pulse = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - ring.value), transform: [{ scale: 1 + ring.value * 0.45 }] }));
  const icon = { position: 'absolute' as const, alignItems: 'center' as const, justifyContent: 'center' as const, width: 52, height: 52 };
  return (
    <View style={{ width: 52, height: 52 }}>
      {reduce ? null : <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: 52, height: 52, borderRadius: 26, backgroundColor: BRAND }, pulse]} />}
      <View
        className="items-center justify-center rounded-full"
        style={{ width: 52, height: 52, backgroundColor: BRAND, shadowColor: BRAND, shadowOpacity: 0.5, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 4 }}>
        <Animated.View style={[icon, plus]}>
          <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor={INK} size={22} weight="bold" />
        </Animated.View>
        <Animated.View style={[icon, camera]}>
          <SymbolView name={{ ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' }} tintColor={INK} size={20} />
        </Animated.View>
      </View>
    </View>
  );
}

/** The meal for this time of day, when there is no plan to say. */
function slotNow(hour = new Date().getHours()): Slot {
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  if (hour < 19) return 'snack';
  return 'dinner';
}

/**
 * Home's meal bar, under the body: a dark pill with the member's food icon on the left, the meal up next in
 * today's plan (or the meal for this time of day) in the middle, and a round + on the right. Tapping
 * anywhere opens Add meal set to that meal.
 */
export function AddMealBar({ diet: day }: { diet?: Home['diet'] }) {
  const router = useRouter();
  const t = useT();
  const { profile } = useProfile();
  const dietType = profile?.dietType ?? null;

  const next = day?.next ?? null;
  const nextItem = next ? day?.items.find((i) => i.title === next.title && i.mealSlot === next.mealSlot) : null;
  const allDone = !!day && day.total > 0 && day.done >= day.total;
  const slot: Slot = next && next.mealSlot in SLOT_KEY ? (next.mealSlot as Slot) : slotNow();

  const top = allDone ? t('common.today') : [t(SLOT_KEY[slot]), next ? t('hm.upNext') : null, !allDone && nextItem?.calories ? t('mo.kcal', { n: nextItem.calories }) : null].filter(Boolean).join(' · ');
  const title = allDone ? t('hm.allMealsDone') : next ? next.title : t('hm.logWhatYouAte');

  const open = () => router.push({ pathname: '/add-meal', params: { type: slot } } as never);
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`${top}. ${title}. ${t('act.addMealA11y')}`}
      className="mt-4 flex-row items-center rounded-full active:opacity-85"
      style={PILL}>
      <View className="items-center justify-center rounded-full" style={{ width: 46, height: 46, backgroundColor: IS_LIGHT ? tc('rgba(61,220,104,0.12)') : tc('rgba(5,10,7,0.06)') }}>
        {dietType ? (
          <Text style={{ fontSize: 24 }} maxFontSizeMultiplier={1}>
            {DIET_ICON[dietType]}
          </Text>
        ) : (
          <SymbolView name={{ ios: 'fork.knife', android: 'restaurant', web: 'restaurant' }} tintColor={tc('#1f9c48')} size={20} />
        )}
      </View>
      <View className="flex-1">
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>
          {top}
        </Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.3} className="mt-0.5 text-[15px] font-bold" style={{ color: TITLE }}>
          {title}
        </Text>
      </View>
      <PlusCameraButton />
    </Pressable>
  );
}
