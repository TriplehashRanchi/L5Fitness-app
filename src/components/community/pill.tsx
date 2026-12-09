import { ActivityIndicator, Pressable, Text } from 'react-native';
import { tc } from '@/lib/theme';

const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

/** A small pill button: white for the main action, outlined for the other. */
export function Pill({ label, onPress, quiet, disabled, busy, danger }: { label: string; onPress: () => void; quiet?: boolean; disabled?: boolean; busy?: boolean; danger?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || busy) }}
      className="items-center justify-center rounded-full active:opacity-70"
      style={{
        minHeight: 40,
        minWidth: 84,
        paddingHorizontal: 16,
        backgroundColor: quiet || disabled ? 'transparent' : tc('#ffffff'),
        borderWidth: quiet || disabled ? 1 : 0,
        borderColor: tc('rgba(255,255,255,0.18)'),
        opacity: disabled ? 0.5 : 1,
      }}>
      {busy ? (
        <ActivityIndicator color={quiet ? tc('#ffffff') : tc('#050a07')} />
      ) : (
        <Text {...COMPACT_TEXT} className="text-sm font-bold" style={{ color: danger ? tc('#ff7a7a') : quiet || disabled ? tc('#ffffff') : tc('#050a07') }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}
