import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Small values go to the Keychain / Keystore. Web has no secure store, so localStorage. */
const secure = {
  get: (key: string) =>
    Platform.OS === 'web'
      ? Promise.resolve(globalThis.localStorage?.getItem(key) ?? null)
      : SecureStore.getItemAsync(key),
  set: (key: string, value: string) =>
    Platform.OS === 'web'
      ? Promise.resolve(globalThis.localStorage?.setItem(key, value))
      : SecureStore.setItemAsync(key, value),
  remove: (key: string) =>
    Platform.OS === 'web'
      ? Promise.resolve(globalThis.localStorage?.removeItem(key))
      : SecureStore.deleteItemAsync(key),
};

// ── Workout in progress ──────────────────────────────────────────────────────────────────────
// Saved on the device so a workout keeps running if the app is closed or the phone restarts.

export type ActiveWorkout = { userId: string; workoutId: string; title: string; startedAt: string; instructions?: string };

const ACTIVE_WORKOUT_KEY = 'l5.activeWorkout';

export async function loadActiveWorkout(userId: string): Promise<ActiveWorkout | null> {
  try {
    const raw = await secure.get(ACTIVE_WORKOUT_KEY);
    const saved = raw ? (JSON.parse(raw) as ActiveWorkout) : null;
    // Never show one member's workout to another member on a shared phone.
    return saved?.userId === userId ? saved : null;
  } catch {
    return null;
  }
}

export function saveActiveWorkout(workout: ActiveWorkout) {
  return secure.set(ACTIVE_WORKOUT_KEY, JSON.stringify(workout));
}

export function clearActiveWorkout() {
  return secure.remove(ACTIVE_WORKOUT_KEY);
}

// ── "How you've been" ────────────────────────────────────────────────────────────────────────
// Once the member has opened it, its row leaves Home for a week.

const WELLBEING_SEEN_KEY = 'l5.wellbeingSeen';

/** The day (YYYY-MM-DD) this member last opened it, or null. */
export async function loadWellbeingSeen(userId: string): Promise<string | null> {
  try {
    const raw = await secure.get(WELLBEING_SEEN_KEY);
    const saved = raw ? (JSON.parse(raw) as { userId: string; day: string }) : null;
    return saved?.userId === userId ? saved.day : null;
  } catch {
    return null;
  }
}

export function saveWellbeingSeen(userId: string, day: string) {
  return secure.set(WELLBEING_SEEN_KEY, JSON.stringify({ userId, day }));
}
