import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import { tc } from '@/lib/theme';

/** One soft colour light: the colour in the middle, fading to nothing at the edge. */
function Light({ id, colour, opacity = 1 }: { id: string; colour: string; opacity?: number }) {
  return (
    <RadialGradient id={id}>
      <Stop offset="0" stopColor={colour} stopOpacity={opacity} />
      <Stop offset="1" stopColor={colour} stopOpacity={0} />
    </RadialGradient>
  );
}

/**
 * The mark of L5 Coach, the AI assistant: an "AI pulse orb" in ONE colour, the look's accent in two shades
 * (bright at the top left, deep at the bottom right), with a soft light and a deeper glow slowly turning
 * inside it (it feels alive). On it one white mark: a heartbeat line that rises into the four-point AI spark
 * and carries on, so health and AI read as one. A small spark beside. Drawn in code, no picture.
 *
 * Sizes: 26 beside an answer, 46 on Home, 84 on the empty chat.
 */
export function CoachLogo({ size }: { size: number }) {
  const reduced = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    turn.value = withRepeat(withTiming(360, { duration: 9000, easing: Easing.linear }), -1);
  }, [reduced, turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));

  // The two shades of the one colour.
  const bright = tc('#3ddc68');
  const deep = tc('#24b24c');
  const orb = size * 0.92;
  const inset = (size - orb) / 2;
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      {/* the orb: a dark base, and the lights turning inside it (clipped to the circle) */}
      <View style={{ position: 'absolute', left: inset, top: inset, width: orb, height: orb, borderRadius: orb / 2, overflow: 'hidden', backgroundColor: deep }}>
        <Svg width={orb} height={orb} viewBox="4 4 92 92" style={{ position: 'absolute' }}>
          <Defs>
            <LinearGradient id="coachBase" x1="0.2" y1="0" x2="0.8" y2="1">
              <Stop offset="0" stopColor={bright} />
              <Stop offset="1" stopColor={deep} />
            </LinearGradient>
          </Defs>
          <Circle cx={50} cy={50} r={46} fill="url(#coachBase)" />
        </Svg>
        <Animated.View style={[{ position: 'absolute', left: -inset, top: -inset, width: size, height: size }, spin]}>
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <Defs>
              <Light id="coachShine" colour="#ffffff" opacity={0.38} />
              <Light id="coachDeep" colour={deep} opacity={0.9} />
            </Defs>
            <Circle cx={30} cy={30} r={34} fill="url(#coachShine)" />
            <Circle cx={72} cy={78} r={38} fill="url(#coachDeep)" />
          </Svg>
        </Animated.View>
      </View>

      {/* glass: light on the top, a fine edge, then the mark */}
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }} pointerEvents="none">
        <Defs>
          <RadialGradient id="coachGloss" cx="50%" cy="0%" r="70%">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={0.45} />
            <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={50} cy={16} rx={32} ry={13} fill="url(#coachGloss)" />

        {/* the heartbeat, rising into the AI spark and carrying on */}
        <Path d="M12 58 H28 L33 66 L40 50 M60 50 L66 62 L70 56 H88" fill="none" stroke="#ffffff" strokeWidth={3.8} strokeLinecap="round" strokeLinejoin="round" />
        <Circle cx={50} cy={47} r={14} fill="#ffffff" opacity={0.2} />
        <Path d="M50 25 C52 39 56 43 70 47 C56 51 52 55 50 69 C48 55 44 51 30 47 C44 43 48 39 50 25 Z" fill="#ffffff" />
        <Path d="M72 16 C72.6 19.6 74.4 21.4 78 22 C74.4 22.6 72.6 24.4 72 28 C71.4 24.4 69.6 22.6 66 22 C69.6 21.4 71.4 19.6 72 16 Z" fill="#ffffff" opacity={0.9} />
      </Svg>
    </View>
  );
}
