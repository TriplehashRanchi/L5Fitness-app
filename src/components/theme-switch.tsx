import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useSharedValue, useAnimatedStyle, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { tc } from '@/lib/theme';

/**
 * The "blip" when a new look is applied. The app has to restart for it (colours are worked out when it
 * starts), so it is hidden: before the restart the screen fades into the new page colour (ThemeFadeOut),
 * and after it the app fades in from that colour (ThemeFadeIn) instead of playing its intro.
 */

/** Covers the screen with `colour`, fading in quickly, then calls `onCovered` (which restarts the app). */
export function ThemeFadeOut({ colour, onCovered }: { colour: string; onCovered: () => void }) {
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) }, (finished) => {
      if (finished) scheduleOnRN(onCovered);
    });
    // Once, when it appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View pointerEvents="auto" style={[StyleSheet.absoluteFill, { backgroundColor: colour, zIndex: 100 }, style]} />;
}

/** After the restart: the screen starts in the page colour and fades into the app. */
export function ThemeFadeIn() {
  const [shown, setShown] = useState(true);
  const opacity = useSharedValue(1);
  useEffect(() => {
    void SplashScreen.hideAsync()
      .catch(() => {})
      .finally(() => {
        opacity.value = withDelay(120, withTiming(0, { duration: 360, easing: Easing.out(Easing.quad) }, (finished) => {
          if (finished) scheduleOnRN(setShown, false);
        }));
      });
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  if (!shown) return null;
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tc('#050a07'), zIndex: 100 }, style]} />;
}
