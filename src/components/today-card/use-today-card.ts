import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';

import { unlinkMeal } from '@/lib/ate';
import { deleteMeal, putSteps, type DayItem, type Home, type Meal } from '@/lib/fitness-api';
import { messageFrom } from '@/lib/http';
import { tr } from '@/lib/i18n';
import { SLOT_ORDER, tickItem, tickTraining, untickItem, untickTraining } from '@/lib/wellness-api';

export const MAX_STEPS = 200_000;

/** The diet items with one changed, and the totals worked out again from the items themselves. */
function withItemDone(diet: NonNullable<Home['diet']>, id: string, done: boolean): NonNullable<Home['diet']> {
  const items = diet.items.map((i) => (i.id === id ? { ...i, done } : i));
  const next = [...items].sort((a, b) => SLOT_ORDER.indexOf(a.mealSlot) - SLOT_ORDER.indexOf(b.mealSlot)).find((i) => !i.done);
  return { ...diet, items, done: items.filter((i) => i.done).length, next: next ? { title: next.title, mealSlot: next.mealSlot } : null };
}

/** The card's own actions: tick a meal and type in steps. Changes show at once and are taken back if the server says no. */
export function useTodayCard(setData: Dispatch<SetStateAction<Home | null>>, todayKey: string) {
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [dietError, setDietError] = useState<string | null>(null);
  const [savingSteps, setSavingSteps] = useState(false);
  const [stepsError, setStepsError] = useState<string | null>(null);

  const setItem = useCallback(
    (id: string, done: boolean) => setData((prev) => (prev?.diet ? { ...prev, meals: done ? prev.meals : unlinkMeal(prev.meals, id), diet: withItemDone(prev.diet, id, done) } : prev)),
    [setData]
  );

  const toggleItem = useCallback(
    async (item: DayItem) => {
      const next = !item.done;
      setDietError(null);
      setPending((p) => new Set(p).add(item.id));
      setItem(item.id, next);
      try {
        await (next ? tickItem(item.id) : untickItem(item.id));
      } catch (e) {
        setItem(item.id, item.done);
        setDietError(tr('hm.saveItemFailed', { title: item.title, reason: messageFrom(e) }));
      } finally {
        setPending((p) => {
          const n = new Set(p);
          n.delete(item.id);
          return n;
        });
      }
    },
    [setItem]
  );

  /** Takes back something eaten instead of the plan (that planned meal is open again) or on top of it. True when removed. */
  const [removing, setRemoving] = useState(false);
  const removeEaten = useCallback(
    async (meal: Meal) => {
      setDietError(null);
      setRemoving(true);
      try {
        await deleteMeal(meal.id);
        setData((prev) => {
          if (!prev) return prev;
          const diet = prev.diet && meal.replacesItemId ? withItemDone(prev.diet, meal.replacesItemId, false) : prev.diet;
          return { ...prev, diet, meals: prev.meals.filter((m) => m.id !== meal.id) };
        });
      } catch (e) {
        setDietError(messageFrom(e));
      } finally {
        setRemoving(false);
      }
    },
    [setData]
  );

  /** Ticks today's planned workout as done (or takes the tick back). */
  const [workoutBusy, setWorkoutBusy] = useState(false);
  const toggleWorkout = useCallback(
    async (plan: NonNullable<Home['plan']>) => {
      const next = !plan.done;
      const setPlanDone = (done: boolean) => setData((prev) => (prev?.plan ? { ...prev, plan: { ...prev.plan, done } } : prev));
      setDietError(null);
      setWorkoutBusy(true);
      setPlanDone(next);
      try {
        await (next ? tickTraining(plan.id) : untickTraining(plan.id));
      } catch (e) {
        setPlanDone(!!plan.done);
        setDietError(tr('hm.saveItemFailed', { title: plan.title, reason: messageFrom(e) }));
      } finally {
        setWorkoutBusy(false);
      }
    },
    [setData]
  );

  /** Returns true when saved. `text` is what the member typed. */
  const saveSteps = useCallback(
    async (text: string) => {
      const n = Number(text.replace(/[\s,]/g, ''));
      if (!text.trim() || !Number.isInteger(n) || n < 0 || n > MAX_STEPS) {
        setStepsError(tr('hm.stepsRange', { max: MAX_STEPS.toLocaleString('en') }));
        return false;
      }
      setStepsError(null);
      setSavingSteps(true);
      try {
        await putSteps([{ day: todayKey, steps: n }]);
        setData((prev) => (prev ? { ...prev, steps: { value: n, goal: prev.steps?.goal ?? prev.settings.stepGoal } } : prev));
        return true;
      } catch (e) {
        setStepsError(messageFrom(e));
        return false;
      } finally {
        setSavingSteps(false);
      }
    },
    [setData, todayKey]
  );

  return { pending, dietError, toggleItem, removing, removeEaten, workoutBusy, toggleWorkout, savingSteps, stepsError, saveSteps, clearStepsError: () => setStepsError(null) };
}
