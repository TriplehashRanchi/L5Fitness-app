import { useId } from 'react';
import Svg, { Circle, Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';

/**
 * Gold, silver and bronze for places 1 to 3 (the user picked the plain coin, 2026-12-10). Pictures of real
 * metal, so like the body picture they keep their own colours in every theme (no tc()). `mid` is the metal's
 * main colour (rings, bolts), `glow` tints the row behind a coin on Home.
 */
export const METAL = {
  1: { light: '#fff3b0', mid: '#ffcc33', dark: '#d99a00', edge: '#9c6a00', ink: '#5a3a00', glow: 'rgba(255,204,51,0.20)' },
  2: { light: '#ffffff', mid: '#dfe5ea', dark: '#a9b4be', edge: '#6f7a85', ink: '#2e3943', glow: 'rgba(223,229,234,0.14)' },
  3: { light: '#ffe0c8', mid: '#f0a26b', dark: '#c4672e', edge: '#86400f', ink: '#4a1d05', glow: 'rgba(240,162,107,0.18)' },
} as const;

export type Place = 1 | 2 | 3;

/**
 * A gold, silver or bronze coin with the place on it: a darker edge below, a shaded face, a light inner ring and
 * a bold number. `size` is its width and height.
 */
export function Medal({ place, size = 36 }: { place: Place; size?: number }) {
  const m = METAL[place];
  // Gradient ids must be unique on the screen: several coins are shown at once.
  const id = `coin${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" accessible={false}>
      <Defs>
        <LinearGradient id={id} x1="0.2" y1="0" x2="0.8" y2="1">
          <Stop offset="0" stopColor={m.light} />
          <Stop offset="0.5" stopColor={m.mid} />
          <Stop offset="1" stopColor={m.dark} />
        </LinearGradient>
      </Defs>
      {/* The edge shows a little below the face, so the coin looks thick. */}
      <Circle cx={20} cy={20} r={19} fill={m.edge} />
      <Circle cx={20} cy={19} r={18} fill={`url(#${id})`} />
      <Circle cx={20} cy={19} r={13.5} fill="none" stroke={m.light} strokeOpacity={0.8} strokeWidth={1.2} />
      <SvgText x={20} y={25.5} textAnchor="middle" fontSize={18} fontWeight="900" fill={m.ink}>
        {String(place)}
      </SvgText>
    </Svg>
  );
}

/** The same coin, under its podium name (the Leaderboard page). */
export const MedalDisc = Medal;
