import { Text, View } from 'react-native';

import { BRAND, COMPACT_TEXT } from '@/components/today-card/ui';

const BULLET = /^(?:[-•*]|\d+[.)])\s*/;

type Step = { kind: 'heading'; text: string } | { kind: 'note'; text: string } | { kind: 'move'; text: string; detail: string };

/**
 * A workout's instruction text as headings ("Warm-up"), moves ("Squats" with "3 x 12, rest 60 s") and notes.
 * Text with no bulleted line (written by hand) is all moves.
 */
export function parseSteps(instructions: string | null | undefined): Step[] {
  const lines = (instructions ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const bulleted = lines.some((l) => BULLET.test(l));
  return lines.map((line): Step => {
    if (bulleted && !BULLET.test(line)) {
      const text = line.replace(/:$/, '');
      return text.length <= 32 ? { kind: 'heading', text } : { kind: 'note', text };
    }
    const move = line.replace(BULLET, '');
    const at = move.indexOf(': ');
    return at > 0 && at <= 60 ? { kind: 'move', text: move.slice(0, at), detail: move.slice(at + 2) } : { kind: 'move', text: move, detail: '' };
  });
}

export function WorkoutSteps({ instructions }: { instructions: string }) {
  return (
    <View style={{ marginTop: 4 }}>
      {parseSteps(instructions).map((step, i) => {
        if (step.kind === 'heading') {
          return (
            <Text key={i} {...COMPACT_TEXT} accessibilityRole="header" className="font-bold uppercase text-muted" style={{ fontSize: 11, letterSpacing: 1, marginTop: i ? 14 : 4, marginBottom: 2 }}>
              {step.text}
            </Text>
          );
        }
        if (step.kind === 'note') {
          return (
            <Text key={i} selectable {...COMPACT_TEXT} className="text-muted" style={{ fontSize: 13, lineHeight: 20, marginTop: 12 }}>
              {step.text}
            </Text>
          );
        }
        return (
          <View key={i} className="flex-row" style={{ gap: 10, paddingVertical: 6 }}>
            <View style={{ width: 5, height: 5, borderRadius: 3, marginTop: 8, backgroundColor: BRAND }} />
            <View className="flex-1">
              <Text selectable {...COMPACT_TEXT} className="text-white" style={{ fontSize: 14, lineHeight: 21 }}>
                {step.text}
              </Text>
              {step.detail ? (
                <Text selectable {...COMPACT_TEXT} className="font-semibold text-white" style={{ fontSize: 13, lineHeight: 19 }}>
                  {step.detail}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
