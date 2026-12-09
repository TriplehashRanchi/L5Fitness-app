import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useDeviceClock } from '@/hooks/use-device-clock';
import { dayLabel, formatTime, getZonedParts, toDayKey } from '@/lib/datetime';
import { useLanguage } from '@/providers/language-provider';
import { tc } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const HAIRLINE = tc('rgba(255,255,255,0.07)');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

/** One line in a list of chats: picture, name, the last thing said, when, and how much is new. Plain rows with hairlines, no cards. */
export function ChatRow({
  picture,
  title,
  subtitle,
  at,
  unread = 0,
  first = false,
  onPress,
  label,
}: {
  picture: ReactNode;
  title: string;
  subtitle: string;
  /** When the last message was written. */
  at?: string | null;
  unread?: number;
  first?: boolean;
  onPress: () => void;
  /** What a screen reader says for the whole row. */
  label: string;
}) {
  const { language } = useLanguage();
  const { now, format } = useDeviceClock();
  let when = '';
  if (at) {
    const today = toDayKey(getZonedParts(now, format.timeZone));
    const day = toDayKey(getZonedParts(new Date(at), format.timeZone));
    when = day === today ? formatTime(new Date(at), format) : dayLabel(day, today, format.locale);
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      className="flex-row items-center active:opacity-70"
      style={{ gap: 14, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: HAIRLINE }}>
      {picture}
      <View className="flex-1">
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <Text {...COMPACT_TEXT} numberOfLines={1} className="flex-1 text-[17px] font-bold text-white">
            {title}
          </Text>
          {when ? (
            <Text {...COMPACT_TEXT} className={`text-xs ${unread ? 'font-bold text-white' : 'text-muted'}`}>
              {when}
            </Text>
          ) : null}
        </View>
        <View className="mt-0.5 flex-row items-center" style={{ gap: 8 }}>
          <Text {...COMPACT_TEXT} numberOfLines={language === 'en' ? 1 : 2} className={`flex-1 text-sm ${unread ? 'text-white' : 'text-muted'}`}>
            {subtitle}
          </Text>
          {unread ? (
            <View className="items-center justify-center rounded-full" style={{ minWidth: 22, height: 22, paddingHorizontal: 6, backgroundColor: BRAND }}>
              <Text {...COMPACT_TEXT} className="text-xs font-black text-ink">
                {unread > 99 ? '99+' : unread}
              </Text>
            </View>
          ) : (
            <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={tc('#5b6b61')} size={13} />
          )}
        </View>
      </View>
    </Pressable>
  );
}

/** A round picture made of a symbol, for chats that are not with one person. */
export function SymbolPicture({ name, size = 52, radius }: { name: React.ComponentProps<typeof SymbolView>['name']; size?: number; radius?: number }) {
  return (
    <View className="items-center justify-center" style={{ width: size, height: size, borderRadius: radius ?? size / 2, backgroundColor: tc('rgba(255,255,255,0.08)') }}>
      <SymbolView name={name} tintColor={tc('#ffffff')} size={size * 0.44} />
    </View>
  );
}
