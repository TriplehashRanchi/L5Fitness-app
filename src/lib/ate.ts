import type { DayItem, Meal, MealType } from '@/lib/fitness-api';

/** Points for a planned meal that was swapped for something else and honestly logged (a tick as planned gives 10). */
export const POINTS_SWAP = 5;

/** What was eaten instead of this planned item, or null. Only while the item is ticked: unticking it breaks the link. */
export const swapFor = <M extends Pick<Meal, 'replacesItemId'>>(item: DayItem, meals: M[] | undefined): M | null =>
  (item.done && meals?.find((m) => m.replacesItemId === item.id)) || null;

/** Food eaten on top of the plan ("Ate something more?"), in the order it was added. */
export const extrasOf = <M extends Pick<Meal, 'isExtra'>>(meals: M[] | undefined): M[] => (meals ?? []).filter((m) => m.isExtra);

/** What the meals a member ticked lose in points because something else was eaten. */
export const swapPointsLost = (items: DayItem[], meals: Meal[] | undefined, each: number) =>
  items.filter((i) => swapFor(i, meals)).length * (each - POINTS_SWAP);

/** The middle of a meal's calorie range, for sums and bars; null when it has none. */
export const midKcal = (m: Pick<Meal, 'kcalMin' | 'kcalMax'>): number | null =>
  m.kcalMin == null || m.kcalMax == null ? null : Math.round((m.kcalMin + m.kcalMax) / 2);

/** What was eaten, as a title: "Samosa ×2, Tea" (the server's own note, without the ×1s). Empty for a photo alone. */
export const eatenTitle = (m: Pick<Meal, 'note'>) => (m.note ?? '').replace(/ ×1(?=,|$)/g, '');

/** Meals with one no longer tied to its planned item, as the server leaves them after an untick. */
export const unlinkMeal = <M extends { replacesItemId?: string | null }>(meals: M[], itemId: string): M[] =>
  meals.map((m) => (m.replacesItemId === itemId ? { ...m, replacesItemId: null } : m));

/** The meal for this time of day. */
export function mealNow(hour = new Date().getHours()): MealType {
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  if (hour < 19) return 'snack';
  return 'dinner';
}

let note: string | null = null;
/** A line for Today's plan to show once, when the member comes back from saving what they ate. */
export const leaveNote = (text: string) => {
  note = text;
};
export const takeNote = () => {
  const text = note;
  note = null;
  return text;
};
