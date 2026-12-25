import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { ReportSheet } from '@/components/chat/report-sheet';
import { useDeviceClock } from '@/hooks/use-device-clock';
import { dayLabel, formatTime } from '@/lib/datetime';
import { blockEventMember, reportEventPhoto, shortDay, type EventPhoto } from '@/lib/events-api';
import { tc } from '@/lib/theme';
import { useLanguage } from '@/providers/language-provider';

const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
const WHITE = tc('#ffffff');
const MUTED = tc('#8fa396');
const THEIRS = tc('#1b1b1d');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const PICTURE = { width: '100%', aspectRatio: 1, borderRadius: 18, backgroundColor: tc('rgba(255,255,255,0.06)') } as const;

/** The member's own photo while it is being saved, or when it could not be. */
export function SendingPhoto({ uri, failed, onRetry }: { uri: string; failed: boolean; onRetry: () => void }) {
  const { t } = useLanguage();
  return (
    <View className="self-end" style={{ width: '78%', marginTop: 14, padding: 5, borderRadius: 23, backgroundColor: BRAND }}>
      <Image source={{ uri }} style={PICTURE} contentFit="cover" accessibilityLabel={t('acc.photoA11y')} accessibilityIgnoresInvertColors />
      <Pressable
        onPress={onRetry}
        disabled={!failed}
        accessibilityRole={failed ? 'button' : 'text'}
        accessibilityLiveRegion="polite"
        className="min-h-11 flex-row items-center justify-center active:opacity-70"
        style={{ gap: 8, paddingHorizontal: 10 }}>
        {failed ? null : <ActivityIndicator color={INK} />}
        <Text {...COMPACT_TEXT} className="text-[15px] font-bold" style={{ color: INK }}>{t(failed ? 'common.tryAgain' : 'ev.saving')}</Text>
      </Pressable>
    </View>
  );
}

/** One photo as a chat bubble: the member's own at the right, everyone else's at the left with their picture. */
function Bubble({ p, onOptions }: { p: EventPhoto; onOptions: () => void }) {
  const { t } = useLanguage();
  const { format } = useDeviceClock();
  const name = p.mine ? t('lb.you') : (p.name ?? t('lb.member'));
  const days = p.count === 1 ? t('ev.day1') : t('ev.days', { n: p.count });
  const time = formatTime(new Date(p.createdAt), format);
  const colour = p.mine ? INK : WHITE;
  return (
    <View className="flex-row items-end" style={{ gap: 8, marginTop: 14, justifyContent: p.mine ? 'flex-end' : 'flex-start' }}>
      {p.mine ? null : <Avatar name={name} image={p.image} size={34} />}
      <View style={{ width: '78%', padding: 5, borderRadius: 23, backgroundColor: p.mine ? BRAND : THEIRS }}>
        <Image
          source={{ uri: p.url, cacheKey: p.url.split('?')[0] }}
          style={PICTURE}
          contentFit="cover"
          cachePolicy="disk"
          recyclingKey={p.id}
          accessibilityLabel={`${name}. ${t('ev.photoOf', { date: shortDay(p.day, format.locale) })}`}
          accessibilityIgnoresInvertColors
        />
        <View className="flex-row items-center" style={{ gap: 8, minHeight: 44, paddingLeft: 10, paddingRight: p.mine ? 10 : 0 }}>
          <View className="flex-1" style={{ paddingVertical: 6 }}>
            <Text {...COMPACT_TEXT} numberOfLines={1} className="text-[15px] font-bold" style={{ color: colour }}>{name}</Text>
            <Text {...COMPACT_TEXT} numberOfLines={1} className="text-xs font-semibold" style={{ color: p.mine ? INK : MUTED }}>{`${days} · ${time}`}</Text>
          </View>
          {p.mine ? null : (
            <Pressable onPress={onOptions} accessibilityRole="button" accessibilityLabel={`${t('ev.photoMenu')}: ${name}`} className="h-11 w-11 items-center justify-center active:opacity-60">
              <SymbolView name={{ ios: 'ellipsis', android: 'more_vert', web: 'more_vert' }} tintColor={MUTED} size={18} />
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

/** Everyone's photos in an event, like a group chat of photos: newest first, under the day they were taken. */
export function EventFeed({ photos, today, onChanged }: { photos: EventPhoto[]; today: string; onChanged: () => void }) {
  const { t } = useLanguage();
  const { format } = useDeviceClock();
  const [acting, setActing] = useState<EventPhoto | null>(null);
  return (
    <>
      {photos.map((p, i) => (
        <View key={p.id}>
          {i && photos[i - 1].day === p.day ? null : (
            <Text {...COMPACT_TEXT} accessibilityRole="header" className="text-center text-xs font-bold" style={{ marginTop: i ? 26 : 8, color: MUTED }}>
              {dayLabel(p.day, today, format.locale)}
            </Text>
          )}
          <Bubble p={p} onOptions={() => setActing(p)} />
        </View>
      ))}
      <ReportSheet
        photo
        message={acting}
        name={acting?.name ?? t('ch.thisMember')}
        canBlock
        onReport={async (p, reason) => {
          await reportEventPhoto(p.id, reason);
          onChanged();
        }}
        onBlock={async (p) => {
          await blockEventMember(p.id);
          onChanged();
        }}
        onClose={() => setActing(null)}
      />
    </>
  );
}
