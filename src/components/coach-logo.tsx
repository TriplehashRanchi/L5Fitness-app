import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { tc } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
/** From this size up it blinks; beside an answer it is too small to see, and there are many of them. */
const BLINKS_FROM = 40;

/**
 * The mark of L5 Coach, the AI assistant: a robot whose head is a dumbbell, the ears being the weight plates.
 * Dark on a flat disc in the look's accent. Drawn in code on a 100 x 100 field, no picture.
 *
 * Sizes: 28 beside an answer, 46 on Home, 84 on the empty chat.
 */
export function CoachLogo({ size }: { size: number }) {
  const still = useReducedMotion() || size < BLINKS_FROM;
  const open = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    open.value = withRepeat(withDelay(3600, withSequence(withTiming(0.1, { duration: 80 }), withTiming(1, { duration: 120 }))), -1);
  }, [still, open]);
  const blink = useAnimatedStyle(() => ({ transform: [{ scaleY: open.value }] }));
  const at = (n: number) => (n / 100) * size;
  const eye = (x: number) => (
    <Animated.View style={[{ position: 'absolute', left: at(x), top: at(43), width: at(7), height: at(13), borderRadius: at(3.5), backgroundColor: BRAND }, blink]} />
  );
  return (
    <View style={{ width: size, height: size }} accessible={false} pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Circle cx={50} cy={50} r={50} fill={BRAND} />
        {/* the bar and its plates */}
        <Rect x={9} y={42} width={7} height={20} rx={3.5} fill={INK} />
        <Rect x={17} y={34} width={10} height={36} rx={4.5} fill={INK} />
        <Rect x={73} y={34} width={10} height={36} rx={4.5} fill={INK} />
        <Rect x={84} y={42} width={7} height={20} rx={3.5} fill={INK} />
        <Rect x={25} y={47} width={50} height={10} fill={INK} />
        {/* the head, its antenna and the smile */}
        <Rect x={48} y={20} width={4} height={12} fill={INK} />
        <Circle cx={50} cy={19} r={5} fill={INK} />
        <Rect x={29} y={30} width={42} height={44} rx={14} fill={INK} />
        <Path d="M42 63.5Q50 68.5 58 63.5" fill="none" stroke={BRAND} strokeWidth={3.6} strokeLinecap="round" />
      </Svg>
      {eye(38)}
      {eye(55)}
    </View>
  );
}
