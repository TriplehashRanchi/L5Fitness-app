import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { DisplayText } from '@/components/display-text';
import { ErrorLine } from '@/components/today-card/ui';
import { CARD_LOOK, PlusCameraButton, SUB, TITLE } from '@/components/today/add-meal-bar';
import { useDeviceClock } from '@/hooks/use-device-clock';
import { useForegroundReload } from '@/hooks/use-foreground-reload';
import { getEvents, joinEvent, shortDay, type EventSummary } from '@/lib/events-api';
import { confirmHaptic } from '@/lib/haptics';
import { messageFrom } from '@/lib/http';
import { tc } from '@/lib/theme';
import { useT } from '@/providers/language-provider';

const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
const TROPHY: SymbolViewProps['name'] = { ios: 'trophy.fill', android: 'emoji_events', web: 'emoji_events' };
const CHECK: SymbolViewProps['name'] = { ios: 'checkmark', android: 'check', web: 'check' };

const open = (id: string, shoot = false) => router.push({ pathname: '/event/[id]', params: shoot ? { id, shoot: '1' } : { id } } as never);

/** How the card looks over a photo (the same in every theme: white words on a darkened picture). */
const ON_PHOTO = { small: 'rgba(255,255,255,0.82)', title: '#ffffff' } as const;
const SHADE = ['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0.85)'] as const;
const RADIUS = 28;

/**
 * One event as a big card under the body. With a picture the picture fills the card and the words stand on it;
 * without one it is a light card with the event's name in large letters. At the right, what to do now.
 */
function EventCard({ e, joining, onJoin }: { e: EventSummary; joining: boolean; onJoin: () => void }) {
  const t = useT();
  const { format } = useDeviceClock();
  // A picture that cannot load leaves the card with words only.
  const [failed, setFailed] = useState<string | null>(null);
  const picture = e.image && e.image !== failed ? e.image : null;
  const live = e.status === 'live';
  const ended = e.status === 'ended';
  const done = live && e.joined && e.doneToday;
  const now = ended ? t('ev.seeResults') : done ? t('ev.todayDone') : live ? t('ev.dayOf', { n: e.day, total: e.totalDays }) : t('ev.starts', { date: shortDay(e.startsOn, format.locale) });
  const top = `${t('ev.title')} · ${now}`;
  const under = e.joined && e.status !== 'upcoming' ? t('ev.done', { n: e.myDays }) : e.people ? t('ev.joined', { n: e.people }) : null;
  const small = picture ? ON_PHOTO.small : SUB;
  return (
    <View className="mt-4" style={[CARD_LOOK, { borderRadius: RADIUS, minHeight: picture ? 228 : 136 }, picture ? { backgroundColor: '#1a1a1a' } : null]}>
      {picture ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: RADIUS, overflow: 'hidden' }]}>
          <Image
            source={{ uri: picture, cacheKey: picture.split('?')[0] }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={150}
            onError={() => setFailed(picture)}
            accessible={false}
            accessibilityIgnoresInvertColors
          />
          <LinearGradient colors={SHADE} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
        </View>
      ) : null}
      {/* Behind the words and beside the button, not around them, so a screen reader finds both. */}
      <Pressable
        onPress={() => open(e.id)}
        accessibilityRole="button"
        accessibilityLabel={[top, e.title, under].filter(Boolean).join('. ')}
        className="active:bg-black/10"
        style={[StyleSheet.absoluteFill, { borderRadius: RADIUS }]}
      />
      <View pointerEvents="box-none" className={picture ? 'flex-1 flex-row items-end' : 'flex-1 flex-row items-center'} style={{ gap: 14, padding: 20 }}>
        <View pointerEvents="none" className="flex-1" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-[11px] font-bold uppercase tracking-wider" style={{ color: small }}>
            {top}
          </Text>
          <DisplayText numberOfLines={3} maxFontSizeMultiplier={1.2} style={{ marginTop: 5, fontSize: 25, lineHeight: 30, color: picture ? ON_PHOTO.title : TITLE }}>
            {e.title}
          </DisplayText>
          {under ? (
            <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-1.5 text-[13px] font-semibold" style={{ color: small }}>
              {under}
            </Text>
          ) : null}
        </View>
        {!e.joined && !ended ? (
          <Pressable
            onPress={onJoin}
            disabled={joining}
            accessibilityRole="button"
            accessibilityLabel={`${t('ev.join')}: ${e.title}`}
            accessibilityState={{ busy: joining }}
            className="items-center justify-center rounded-full active:opacity-80"
            style={{ minHeight: 52, minWidth: 80, paddingHorizontal: 20, backgroundColor: BRAND }}>
            {joining ? (
              <ActivityIndicator color={INK} />
            ) : (
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-[15px] font-black" style={{ color: INK }}>
                {t('ev.join')}
              </Text>
            )}
          </Pressable>
        ) : live && !done ? (
          <Pressable onPress={() => open(e.id, true)} accessibilityRole="button" accessibilityLabel={`${t('ev.addToday')}: ${e.title}`} className="active:opacity-80">
            <PlusCameraButton />
          </Pressable>
        ) : (
          // Today done, joined but not started, or over: the same round spot, which opens the event.
          <Pressable
            onPress={() => open(e.id)}
            accessibilityRole="button"
            accessibilityLabel={`${now}: ${e.title}`}
            className="items-center justify-center rounded-full active:opacity-80"
            style={{ width: 52, height: 52, backgroundColor: BRAND }}>
            <SymbolView name={ended ? TROPHY : CHECK} tintColor={INK} size={22} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

/**
 * The admin's events under the body on Home: join, then a photo a day, then the results. When there is no event
 * (or they cannot be loaded) `otherwise` stands there.
 */
export function EventBar({ refreshKey, otherwise }: { refreshKey: string; otherwise: ReactNode }) {
  /** Null until the first answer. */
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [joining, setJoining] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    // A failed reload keeps what is on screen.
    getEvents().then(setEvents).catch(() => setEvents((now) => now ?? []));
  }, []);
  // Coming back from an event's page, where a photo may have been added.
  useFocusEffect(load);
  useForegroundReload(load);
  useEffect(load, [load, refreshKey]);

  const join = async (id: string) => {
    if (joining) return;
    setJoining(id);
    setError(null);
    try {
      const { event } = await joinEvent(id);
      confirmHaptic();
      setEvents((now) => now?.map((e) => (e.id === id ? event : e)) ?? null);
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setJoining(null);
    }
  };

  // Room for the smallest of the things that can come here, so the page moves little when it arrives.
  if (!events) return <View className="mt-4" style={{ height: 68 }} />;
  if (!events.length) return otherwise;
  return (
    <View>
      {events.map((e) => (
        <EventCard key={e.id} e={e} joining={joining === e.id} onJoin={() => void join(e.id)} />
      ))}
      <ErrorLine message={error} />
    </View>
  );
}
