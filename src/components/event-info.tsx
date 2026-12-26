import { Image } from 'expo-image';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/bottom-sheet';
import { GhostButton } from '@/components/screen';
import { Bar } from '@/components/today-card/ui';
import { useDeviceClock } from '@/hooks/use-device-clock';
import { shortDay, type EventDetail } from '@/lib/events-api';
import { tc } from '@/lib/theme';
import { useLanguage } from '@/providers/language-provider';

const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const BAD = tc('#ff7a7a');
type Event = EventDetail['event'];

/** What the event is: its days, what to do, how many did it today, how it is won and who sees the photos. */
export function EventInfo({ event }: { event: Event }) {
  const { t } = useLanguage();
  const { format } = useDeviceClock();
  return (
    <View style={{ gap: 14 }}>
      <Text {...COMPACT_TEXT} className="text-sm text-muted">
        {`${shortDay(event.startsOn, format.locale)} – ${shortDay(event.endsOn, format.locale)} · ${t('ev.joined', { n: event.people })}`}
      </Text>
      {event.description ? <Text {...COMPACT_TEXT} className="text-[15px] leading-[22px] text-white">{event.description}</Text> : null}
      {event.joined && event.status !== 'upcoming' ? (
        <View style={{ gap: 10 }}>
          <View className="flex-row items-baseline justify-between" style={{ gap: 12 }}>
            <Text {...COMPACT_TEXT} className="flex-1 text-base font-bold text-white">{t('ev.done', { n: event.myDays })}</Text>
            <Text {...COMPACT_TEXT} className="text-sm text-muted">{t('ev.dayOf', { n: event.day, total: event.totalDays })}</Text>
          </View>
          <Bar progress={event.myDays / event.totalDays} height={8} label={event.title} valueText={t('ev.done', { n: event.myDays })} />
        </View>
      ) : null}
      {event.status === 'live' && event.peopleToday ? (
        <Text {...COMPACT_TEXT} className="text-base font-bold text-white">{t('ev.todayCount', { n: event.peopleToday, total: event.people })}</Text>
      ) : null}
      <Text {...COMPACT_TEXT} className="text-sm leading-5 text-muted">{`${t('ev.how')} ${t('ev.privacy')}`}</Text>
    </View>
  );
}

type MenuProps = { event: Event; busy: boolean; photos: EventDetail['entries']; onLeave: () => void; onClose: () => void };

/** What the three dots of an event the member is in open: about it, their own photos, and the way out (asked twice). */
export function EventMenu({ visible, ...props }: MenuProps & { visible: boolean }) {
  // Made anew each time it opens, so it always starts at the choices.
  return visible ? <Menu {...props} /> : null;
}

/** The member's own photos in the event, which nobody else in it sees. */
function MyPhotos({ photos }: { photos: EventDetail['entries'] }) {
  const { t } = useLanguage();
  const { format } = useDeviceClock();
  if (!photos.length) return <Text {...COMPACT_TEXT} className="py-8 text-center text-base text-muted">{t('ev.feedEmpty')}</Text>;
  return (
    <View className="flex-row flex-wrap" style={{ marginHorizontal: -4 }}>
      {photos.map((e) => (
        <View key={e.day} style={{ width: '33.333%', padding: 4 }}>
          <Image
            source={{ uri: e.url, cacheKey: e.url.split('?')[0] }}
            style={{ width: '100%', aspectRatio: 1, borderRadius: 14, backgroundColor: tc('rgba(255,255,255,0.06)') }}
            contentFit="cover"
            cachePolicy="disk"
            recyclingKey={e.day}
            accessibilityLabel={t('ev.photoOf', { date: shortDay(e.day, format.locale) })}
            accessibilityIgnoresInvertColors
          />
          <Text {...COMPACT_TEXT} numberOfLines={1} className="mt-1 text-center text-xs text-muted">{shortDay(e.day, format.locale)}</Text>
        </View>
      ))}
    </View>
  );
}

type Icon = SymbolViewProps['name'];

function Row({ icon, label, onPress, bad }: { icon: Icon; label: string; onPress: () => void; bad?: boolean }) {
  const colour = bad ? BAD : tc('#ffffff');
  return (
    <Pressable onPress={onPress} accessibilityRole="menuitem" className="flex-row items-center active:opacity-60" style={{ gap: 12, minHeight: 50, paddingHorizontal: 18 }}>
      <SymbolView name={icon} tintColor={colour} size={19} />
      <Text {...COMPACT_TEXT} className="shrink text-[15px] font-semibold" style={{ color: colour }}>{label}</Text>
    </Pressable>
  );
}

/**
 * The choices, right under the three dots. Part of the page and not a Modal: iOS does not show a sheet that opens
 * while another Modal is closing.
 */
function Dropdown({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // Android's back button closes the menu, not the page.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} style={StyleSheet.absoluteFill} />
      <Animated.View
        entering={FadeIn.duration(140)}
        accessibilityRole="menu"
        style={{
          position: 'absolute',
          // Under the header's 44-high buttons; the page is 840 wide at most (see Screen).
          top: insets.top + 12 + 44 + 8,
          right: Math.max(0, (width - 840) / 2) + 20,
          minWidth: 210,
          maxWidth: Math.min(300, width - 40),
          paddingVertical: 6,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: tc('rgba(255,255,255,0.1)'),
          backgroundColor: tc('#1b1b1d'),
          shadowColor: '#000000',
          shadowOpacity: 0.4,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: 12,
        }}>
        {children}
      </Animated.View>
    </View>
  );
}

function Menu({ event, busy, photos, onLeave, onClose }: MenuProps) {
  const { t } = useLanguage();
  const [step, setStep] = useState<'menu' | 'info' | 'photos' | 'leave'>('menu');
  if (step === 'menu')
    return (
      <Dropdown onClose={onClose}>
        <Row icon={{ ios: 'info.circle', android: 'info', web: 'info' }} label={t('ev.about')} onPress={() => setStep('info')} />
        {event.status === 'upcoming' ? null : <Row icon={{ ios: 'photo.on.rectangle', android: 'photo_library', web: 'photo_library' }} label={t('ev.myPhotos')} onPress={() => setStep('photos')} />}
        {event.status === 'ended' ? null : <Row bad icon={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' }} label={t('ev.leave')} onPress={() => setStep('leave')} />}
      </Dropdown>
    );
  return (
    <BottomSheet visible title={step === 'leave' ? t('ev.leaveQ') : step === 'photos' ? t('ev.myPhotos') : event.title} onClose={onClose}>
      {step === 'info' ? (
        <EventInfo event={event} />
      ) : step === 'photos' ? (
        <MyPhotos photos={photos} />
      ) : (
        <View style={{ gap: 18 }}>
          <Text {...COMPACT_TEXT} className="text-[15px] leading-[22px] text-white">{t('ev.leaveMsg')}</Text>
          <View className="flex-row" style={{ gap: 12 }}>
            <View className="flex-1"><GhostButton label={t('common.cancel')} busy={busy} onPress={onClose} /></View>
            <View className="flex-1"><GhostButton danger label={t('ev.leave')} busy={busy} onPress={onLeave} /></View>
          </View>
        </View>
      )}
    </BottomSheet>
  );
}
