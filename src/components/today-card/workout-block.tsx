import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { CompleteProfileButton } from '@/components/complete-profile-button';
import { BRAND, CheckDot, COMPACT_TEXT, PillButton, Section, TextLink } from '@/components/today-card/ui';
import type { CoachingStatus, Workout } from '@/lib/fitness-api';
import { emptyPlanCopy } from '@/lib/plan-copy';
import { useT } from '@/providers/language-provider';

const DUMBBELL = { ios: 'dumbbell.fill', android: 'fitness_center', web: 'fitness_center' } as const;

/** Instruction lines; the ones that look like sets or reps are highlighted. */
function Lines({ text }: { text: string }) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return (
    <View className="mt-2 gap-1.5">
      {lines.map((line, i) => {
        const hot = /\d+\s*(x|×|sets?|reps?|rounds?|min|sec|s\b)/i.test(line);
        return (
          <View key={i} className="flex-row items-start gap-3 py-1">
            <View style={{ width: 5, height: 5, borderRadius: 3, marginTop: 8, backgroundColor: hot ? BRAND : '#8fa396' }} />
            <Text selectable {...COMPACT_TEXT} className={`flex-1 text-sm leading-6 ${hot ? 'font-semibold text-brand' : 'text-white'}`}>
              {line.replace(/^[-•*]\s*/, '')}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** The workout's tick: "Mark as done", or "Done" (tap again to take it back). */
export function WorkoutTick({ done, busy, title, onPress }: { done: boolean; busy?: boolean; title: string; onPress: () => void }) {
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, busy }}
      accessibilityLabel={t(done ? 'hm.itemDone' : 'hm.itemNotDone', { slot: t('hm.workout'), title })}
      accessibilityHint={done ? t('hm.tapNotDone') : t('hm.tapDone')}
      className="mt-3 flex-row items-center gap-3 rounded-2xl active:opacity-70"
      style={{ minHeight: 50, paddingHorizontal: 12, backgroundColor: done ? 'rgba(61,220,104,0.12)' : 'rgba(255,255,255,0.06)', opacity: busy ? 0.6 : 1 }}>
      <CheckDot done={done} />
      <Text {...COMPACT_TEXT} className={`flex-1 text-base font-bold ${done ? 'text-brand' : 'text-white'}`} numberOfLines={1}>
        {done ? t('hm.done') : t('hm.markWorkoutDone')}
      </Text>
    </Pressable>
  );
}

export function WorkoutBlock({
  plan,
  done,
  active,
  dateLabel,
  coaching,
  onStart,
  onOpen,
  onToggle,
  busy,
}: {
  plan: Workout | null;
  done: boolean;
  /** A workout is running right now (its card is at the top of Home). */
  active: boolean;
  dateLabel: string;
  coaching: CoachingStatus | undefined;
  /** Starts the live workout; left out while the live workout is switched off (SHOW_WORKOUT). */
  onStart?: () => void;
  /** Opens the full plan, where the workout is laid out in full. */
  onOpen: () => void;
  /** Ticks the workout as done (or takes it back). */
  onToggle?: () => void;
  busy?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!plan) {
    const line = coaching?.status === 'accepted' || coaching?.aiPlans || !coaching ? null : emptyPlanCopy(coaching, false, t).line;
    return (
      <Section first icon={DUMBBELL} title={t('hm.workout')}>
        <Text {...COMPACT_TEXT} className="text-sm leading-5 text-muted">
          {line ?? t('hm.noWorkoutToday')}
        </Text>
        <CompleteProfileButton coaching={coaching} />
      </Section>
    );
  }
  const status = done ? t('hm.done') : active ? t('hm.inProgress') : undefined;
  const spoken = t('hm.workoutA11y', { date: dateLabel, title: plan.title, min: plan.durationMin, kcal: plan.kcal });
  return (
    <Section first icon={DUMBBELL} title={t('hm.workout')} status={status} done={done}>
      <View className="flex-row items-center gap-3">
        <View className="flex-1" accessible accessibilityLabel={status ? `${spoken}, ${status}` : spoken}>
          <Text {...COMPACT_TEXT} className={`text-lg font-bold leading-6 ${done ? 'text-muted' : 'text-white'}`} numberOfLines={2}>
            {plan.title}
          </Text>
          <Text {...COMPACT_TEXT} className="mt-0.5 text-sm text-muted">
            {t('hm.minKcal', { min: plan.durationMin, kcal: plan.kcal })}
          </Text>
        </View>
        {!done && !active && onStart ? (
          <PillButton primary label={t('home.start')} accessibilityLabel={t('hm.startWorkout')} onPress={onStart} icon={{ ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' }} />
        ) : null}
      </View>
      <View className="flex-row items-center justify-between">
        {plan.instructions?.trim() ? (
          <Pressable
            onPress={() => setOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={open ? t('hm.hideExercises') : t('hm.viewExercises')}
            className="min-h-11 flex-row items-center gap-1.5 active:opacity-60">
            <Text {...COMPACT_TEXT} className="text-sm font-bold text-brand">
              {open ? t('hm.hide') : t('hm.exercises')}
            </Text>
            <SymbolView
              name={open ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' } : { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }}
              tintColor={BRAND}
              size={12}
            />
          </Pressable>
        ) : (
          <View />
        )}
        {/* The way to the full workout, only while it is still to be done. */}
        {!done && !active && onStart ? <TextLink label={t('hm.goToWorkout')} accessibilityLabel={t('hm.goToWorkoutA11y')} onPress={onOpen} /> : null}
      </View>
      {open && plan.instructions?.trim() ? <Lines text={plan.instructions} /> : null}
      {onToggle && !active ? <WorkoutTick done={done} busy={busy} title={plan.title} onPress={onToggle} /> : null}
    </Section>
  );
}
