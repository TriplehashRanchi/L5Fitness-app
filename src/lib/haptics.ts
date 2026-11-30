/**
 * Short vibrations. Both parts are native code: an app build made before they were added does not contain
 * them, and then nothing vibrates instead of crashing.
 *
 * Ring and vibrate modes vibrate; a phone on mute does nothing. On iPhone the app cannot read the silent
 * switch, so the phone's own "Sounds & Haptics" settings decide.
 */
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

type HapticsModule = typeof import('expo-haptics');

/** Our own small module (modules/ringer-mode), Android only. */
const ringer = requireOptionalNativeModule<{ isSilent: () => boolean }>('RingerMode');

let haptics: HapticsModule | null | undefined;

function load(): HapticsModule | null {
  if (haptics !== undefined) return haptics;
  if (!requireOptionalNativeModule('ExpoHaptics')) {
    haptics = null;
    return haptics;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    haptics = require('expo-haptics') as HapticsModule;
  } catch {
    haptics = null;
  }
  return haptics;
}

/** Runs a vibration unless the phone is on mute. Never throws. */
function vibrate(effect: (mod: HapticsModule) => Promise<void>) {
  try {
    if (ringer?.isSilent()) return;
    const mod = load();
    if (mod) void effect(mod).catch(() => {});
  } catch {
    // no vibration is better than a crash
  }
}

/** A light tick, for each step of a wheel or picker. */
export function tickHaptic() {
  vibrate((h) => (Platform.OS === 'android' ? h.performAndroidHapticsAsync(h.AndroidHaptics.Clock_Tick) : h.selectionAsync()));
}

/** A firmer tap that confirms something was added. */
export function confirmHaptic() {
  vibrate((h) => {
    if (Platform.OS !== 'android') return h.impactAsync(h.ImpactFeedbackStyle.Medium);
    // "Confirm" arrived in Android 11 (API 30).
    return h.performAndroidHapticsAsync(Number(Platform.Version) >= 30 ? h.AndroidHaptics.Confirm : h.AndroidHaptics.Long_Press);
  });
}
