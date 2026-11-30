/**
 * Short sound effects. The audio player is native code: an app build made before it was added does not
 * contain it, and importing it directly would crash the whole app. So it is loaded here, when first
 * needed, and a build without it simply stays silent.
 */
import { requireOptionalNativeModule } from 'expo';

type AudioModule = typeof import('expo-audio');
type Player = ReturnType<AudioModule['createAudioPlayer']>;

/** The water set, made by scripts/sounds/make.py. */
const SOURCES = {
  /** a short pour into a glass */
  waterPour: require('@/assets/sounds/water-pour.wav'),
  /** a longer pour, for a bottle */
  waterPourLong: require('@/assets/sounds/water-pour-long.wav'),
  /** three clear drops going up: the day's goal is reached */
  waterGoal: require('@/assets/sounds/water-goal.wav'),
  /** one soft low drop: a drink taken back */
  waterUndo: require('@/assets/sounds/water-undo.wav'),
} as const;

export type SoundName = keyof typeof SOURCES;

/** A drink above this is a bottle, and pours for longer. */
const BOTTLE_FROM_ML = 400;

let audio: AudioModule | null | undefined;
/** Settles once the player knows to stay quiet on a muted phone. */
let ready: Promise<unknown> = Promise.resolve();
const players: Partial<Record<SoundName, Player>> = {};
let goalTimer: ReturnType<typeof setTimeout> | undefined;

function load(): AudioModule | null {
  if (audio !== undefined) return audio;
  // Ask first whether this build has the native player. Requiring the library without it throws, and the
  // bundler reports that error even when it is caught.
  if (!requireOptionalNativeModule('ExpoAudio')) {
    audio = null;
    return audio;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    audio = require('expo-audio') as AudioModule;
    // Effects sit on top of the member's own music and stay quiet when the phone is on silent.
    ready = audio.setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  } catch {
    audio = null;
  }
  return audio;
}

/** Plays a sound from its start. Never throws: a sound that cannot play is skipped. */
function playSound(name: SoundName, volume: number) {
  try {
    const mod = load();
    if (!mod) return;
    const player = (players[name] ??= mod.createAudioPlayer(SOURCES[name]));
    player.volume = volume;
    void player.seekTo(0).catch(() => {});
    // Waiting matters for the first sound: played too early, it would be heard on a muted phone.
    void ready.then(() => player.play()).catch(() => {});
  } catch {
    // no sound is better than a crash
  }
}

/**
 * The sound of adding a drink: water pouring, longer for a bottle. When this drink takes the day from under
 * its goal to the goal, the goal drops follow as the pour ends.
 */
export function playDrinkSound(ml: number, totalBeforeMl: number, goalMl: number) {
  const bottle = ml > BOTTLE_FROM_ML;
  playSound(bottle ? 'waterPourLong' : 'waterPour', 0.85);
  if (goalMl > 0 && totalBeforeMl < goalMl && totalBeforeMl + ml >= goalMl) {
    clearTimeout(goalTimer);
    goalTimer = setTimeout(() => playSound('waterGoal', 0.7), bottle ? 1600 : 850);
  }
}

/** The sound of taking the last drink back. */
export function playUndoSound() {
  clearTimeout(goalTimer);
  playSound('waterUndo', 0.7);
}
