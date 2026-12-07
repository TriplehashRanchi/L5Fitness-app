/**
 * Workouts are switched off in the app's Home and Activity screens for now (asked for on 2026-11-20).
 * Set to true to bring them back: Home's workout block and running workout, and on Activity the workout
 * row, its meter, the month's "Workouts" chart, the all-time totals and the workout log.
 */
export const SHOW_WORKOUT = false;

/**
 * The day's planned workout (from L5 Coach or the dietitian) shows with a tick, like the meals, so the member
 * marks it done: on Home, the full plan and Activity. Works while SHOW_WORKOUT is off (asked for on 2026-12-04);
 * the live workout with its Start button still needs SHOW_WORKOUT.
 */
export const TICK_WORKOUT = true;
