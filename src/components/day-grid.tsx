import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { tc } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
const WHITE = tc('#ffffff');
const MUTED = tc('#8fa396');
/** Numbers in a small box of a fixed height. */
const CELL_TEXT = { maxFontSizeMultiplier: 1.15 } as const;
const WEEK = 7;
const ROW = 40;

/** One day: its number, whether it counts, whether it is today, and whether it is still to come. */
export type DayCell = { n: number; done: boolean; today?: boolean; later?: boolean };

/** Days in a row in one line of seven, as one stretch each (`from` and `to` are places in the line). */
function runsOf(line: (DayCell | null)[]) {
  const runs: { from: number; to: number }[] = [];
  line.forEach((c, i) => {
    if (!c?.done) return;
    const last = runs.at(-1);
    if (last?.to === i - 1) last.to = i;
    else runs.push({ from: i, to: i });
  });
  return runs;
}

/** Days seven to a line, the ones that count filled and joined together. `null` leaves a place empty. */
export function DayGrid({ cells, label }: { cells: (DayCell | null)[]; label: string }) {
  const lines = Array.from({ length: Math.ceil(cells.length / WEEK) }, (_, i) => Array.from({ length: WEEK }, (_x, j) => cells[i * WEEK + j] ?? null));
  return (
    <View accessible accessibilityLabel={label} style={{ gap: 6 }}>
      {lines.map((line, i) => (
        <View key={i} className="flex-row" style={{ height: ROW }}>
          {runsOf(line).map((r) => (
            <View key={r.from} style={{ position: 'absolute', top: 0, bottom: 0, left: `${(r.from / WEEK) * 100}%`, width: `${((r.to - r.from + 1) / WEEK) * 100}%`, borderRadius: ROW / 2, backgroundColor: BRAND }} />
          ))}
          {line.map((c, j) => (
            <View key={j} className="flex-1 items-center justify-center">
              {c ? (
                <View className="items-center justify-center" style={{ width: 34, height: 34, borderRadius: 17, borderWidth: c.today ? 2 : 0, borderColor: c.done ? INK : BRAND }}>
                  <Text {...CELL_TEXT} className="text-[15px] font-bold" style={{ color: c.done ? INK : c.today ? WHITE : MUTED, opacity: c.later ? 0.6 : 1, fontVariant: ['tabular-nums'] }}>
                    {String(c.n)}
                  </Text>
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** The arrow at either side of a calendar's title. */
export function GridArrow({ back, off, label, onPress }: { back?: boolean; off: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} className="h-11 w-11 items-center justify-center active:opacity-60" style={{ opacity: off ? 0.3 : 1 }}>
      <SymbolView name={back ? { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' } : { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={WHITE} size={18} />
    </Pressable>
  );
}
