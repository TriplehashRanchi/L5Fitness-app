import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { DisplayText } from '@/components/display-text';
import { Confetti, Podium } from '@/components/leaderboard-podium';
import { EventFeed, SendingPhoto } from '@/components/event-feed';
import { EventInfo, EventMenu } from '@/components/event-info';
import { MealCamera } from '@/components/meal-camera';
import { Block, GhostButton, PrimaryButton, Screen } from '@/components/screen';
import { CheckDot } from '@/components/today-card/ui';
import { useDeviceClock } from '@/hooks/use-device-clock';
import { useForegroundReload } from '@/hooks/use-foreground-reload';
import { useTakePhoto, type TakenPhoto } from '@/hooks/use-take-photo';
import { addEventPhoto, getEvent, getEventFeed, joinEvent, leaveEvent, shortDay, type EventDetail, type EventPhoto, type EventResult } from '@/lib/events-api';
import { uploadPhoto } from '@/lib/fitness-api';
import { confirmHaptic } from '@/lib/haptics';
import { ApiError, messageFrom, NetworkError } from '@/lib/http';
import { tc } from '@/lib/theme';
import { useLanguage } from '@/providers/language-provider';

const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
const MUTED = tc('#8fa396');
const LINE = tc('rgba(255,255,255,0.1)');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
/** People listed before the rest is left out (the member's own row always shows). */
const LISTED = 50;
/** How often new photos are looked for while the page is open. */
const FEED_EVERY_MS = 30_000;

/** Photo errors already carry a clear sentence; server and network errors go through messageFrom. */
const problemOf = (e: unknown) => (e instanceof ApiError || e instanceof NetworkError ? messageFrom(e) : e instanceof Error ? e.message : messageFrom(e));

/** One person below the top three. */
function ResultRow({ r }: { r: EventResult }) {
  const { t } = useLanguage();
  const name = r.you ? t('lb.you') : (r.name ?? t('lb.member'));
  const days = r.days === 1 ? t('ev.day1') : t('ev.days', { n: r.days });
  const colour = r.you ? INK : tc('#ffffff');
  return (
    <View
      accessible
      accessibilityLabel={`${r.rank}. ${name}, ${days}`}
      className="flex-row items-center"
      style={{ gap: 12, minHeight: 62, paddingHorizontal: 12, borderRadius: r.you ? 18 : 0, backgroundColor: r.you ? BRAND : 'transparent', borderBottomWidth: r.you ? 0 : 1, borderBottomColor: LINE }}>
      <DisplayText {...COMPACT_TEXT} numberOfLines={1} style={{ minWidth: 28, fontSize: 18, color: colour }}>
        {String(r.rank)}
      </DisplayText>
      <Avatar name={r.name ?? t('lb.member')} image={r.image} size={40} />
      <Text {...COMPACT_TEXT} numberOfLines={1} className="flex-1 font-bold" style={{ fontSize: 16, color: colour }}>
        {name}
      </Text>
      <Text {...COMPACT_TEXT} className="font-bold" style={{ fontSize: 15, color: colour, fontVariant: ['tabular-nums'] }}>
        {days}
      </Text>
    </View>
  );
}

/** Who did it on the most days: the first three on pillars, then everyone. */
function Results({ results, joined, myDays }: { results: EventResult[]; joined: boolean; myDays: number }) {
  const { t } = useLanguage();
  const me = results.find((r) => r.you);
  const rest = results.slice(3);
  const shown = rest.filter((r, i) => i < LISTED || r.you);
  if (!results.length)
    return (
      <Block title={t('ev.results')}>
        <Text {...COMPACT_TEXT} className="text-base text-muted">{t('ev.noResults')}</Text>
      </Block>
    );
  return (
    <View style={{ marginTop: 22 }}>
      <View className="mx-5 overflow-hidden" style={{ borderRadius: 24, backgroundColor: BRAND, paddingTop: 20, paddingHorizontal: 12 }}>
        <DisplayText {...COMPACT_TEXT} accessibilityRole="header" className="text-center" style={{ fontSize: 24, lineHeight: 32, color: INK, marginBottom: 14 }}>
          {me ? t('ev.mine', { rank: me.rank }) : t('ev.results')}
        </DisplayText>
        <Podium
          rows={results.slice(0, 3).map((r) => ({ ...r, points: r.days, move: null }))}
          label={(n) => (n === 1 ? t('ev.day1') : t('ev.days', { n }))}
        />
        {me && me.rank <= 3 ? <Confetti height={360} /> : null}
      </View>
      {!me && joined && myDays > 0 ? (
        <Text {...COMPACT_TEXT} className="px-5 pt-4 text-center text-sm text-muted">{t('lb.hiddenNote')}</Text>
      ) : null}
      <View className="px-4" style={{ marginTop: 10 }}>
        {shown.map((r, i) => (
          <ResultRow key={i} r={r} />
        ))}
      </View>
    </View>
  );
}

/**
 * One event. Before joining: what it is. After: everyone's photos day by day like a group chat, with one line at the
 * bottom for today's photo (taken now, never from the gallery), and the rest behind the three dots. Then the results.
 * `shoot=1` (the camera on Home) opens the camera straight away.
 */
export default function EventScreen() {
  const { t } = useLanguage();
  const { format } = useDeviceClock();
  const { id, shoot } = useLocalSearchParams<{ id: string; shoot?: string }>();
  const [data, setData] = useState<EventDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<'join' | 'leave' | 'photo' | null>(null);
  const [menu, setMenu] = useState(false);
  /** Just taken, to look at before it is posted: a posted photo stays. */
  const [draft, setDraft] = useState<TakenPhoto | null>(null);
  /** The photo being saved, or one that could not be saved and can be tried again. */
  const [photo, setPhoto] = useState<TakenPhoto | null>(null);
  const [feed, setFeed] = useState<{ today: string; photos: EventPhoto[]; hasMore: boolean } | null>(null);
  const [tab, setTab] = useState<'everyone' | 'mine'>('everyone');
  const [loadingMore, setLoadingMore] = useState(false);
  /** Already uploaded, so trying again does not upload it twice. */
  const uploaded = useRef<{ uri: string; id: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await getEvent(id));
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    }
  }, [id]);
  const joined = !!data?.event.joined;
  /** The newest photos; older ones already on the page stay below them. A failed look keeps what is shown. */
  const loadFeed = useCallback(
    async ({ fresh = false, quiet = false } = {}) => {
      try {
        const next = await getEventFeed(id);
        setFeed((now) => {
          const last = next.photos.at(-1);
          if (fresh || !now || !last || !next.hasMore) return next;
          const older = now.photos.filter((p) => p.createdAt < last.createdAt && !next.photos.some((n) => n.id === p.id));
          return older.length ? { ...next, photos: [...next.photos, ...older], hasMore: now.hasMore } : next;
        });
      } catch (e) {
        if (!quiet) setError(messageFrom(e));
      }
    },
    [id]
  );
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  useFocusEffect(
    useCallback(() => {
      if (!joined) return;
      void loadFeed();
      const timer = setInterval(() => void loadFeed({ quiet: true }), FEED_EVERY_MS);
      return () => clearInterval(timer);
    }, [joined, loadFeed])
  );
  useForegroundReload(() => {
    void load();
    if (joined) void loadFeed();
  });
  const more = async () => {
    const last = feed?.photos.at(-1);
    if (!last || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await getEventFeed(id, last.id);
      setFeed((now) => now && { ...now, photos: [...now.photos, ...next.photos.filter((p) => !now.photos.some((n) => n.id === p.id))], hasMore: next.hasMore });
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setLoadingMore(false);
    }
  };

  const act = async (what: 'join' | 'leave', run: () => Promise<EventDetail>) => {
    if (busy) return;
    setBusy(what);
    setError(null);
    try {
      setData(await run());
      if (what === 'join') confirmHaptic();
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setBusy(null);
      if (what === 'leave') setMenu(false);
    }
  };

  const save = async (shot: TakenPhoto) => {
    setDraft(null);
    setPhoto(shot);
    setTab('everyone');
    setBusy('photo');
    setError(null);
    try {
      if (uploaded.current?.uri !== shot.uri) uploaded.current = { uri: shot.uri, id: await uploadPhoto(shot.uri, shot.mimeType) };
      setData(await addEventPhoto(id, uploaded.current.id));
      await loadFeed();
      confirmHaptic();
      setPhoto(null);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'ALREADY_ADDED') {
        // From another phone, meanwhile: show that one.
        setPhoto(null);
        await Promise.all([load(), loadFeed()]);
      }
      setError(problemOf(e));
    } finally {
      setBusy(null);
    }
  };
  const { take, shooting, setShooting, problem } = useTakePhoto(setDraft);

  const event = data?.event;
  const open = event?.status === 'live' && event.joined;

  // From the camera on Home: once, and only when today's photo is still to come.
  const opened = useRef(false);
  useEffect(() => {
    if (shoot !== '1' || opened.current || !open || event?.doneToday) return;
    opened.current = true;
    queueMicrotask(() => void take());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shoot, open, event?.doneToday]);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([load(), joined ? loadFeed({ fresh: true }) : null]);
    setRefreshing(false);
  };

  /** The one thing to do now, always in reach at the bottom. */
  const footer = !event || event.status === 'ended' ? null : !event.joined ? (
    <PrimaryButton label={t('ev.joinBig')} busy={busy === 'join'} onPress={() => void act('join', () => joinEvent(id))} />
  ) : !open ? null : draft ? (
    <View className="flex-row items-center" style={{ gap: 12 }}>
      <View className="flex-1"><GhostButton label={t('ev.retake')} onPress={() => void take()} /></View>
      <View className="flex-1"><PrimaryButton label={t('ev.post')} onPress={() => void save(draft)} /></View>
    </View>
  ) : event.doneToday ? (
    <View accessible accessibilityLiveRegion="polite" className="flex-row items-center rounded-full" style={{ minHeight: 60, gap: 12, paddingHorizontal: 16, backgroundColor: tc('#1b1b1d') }}>
      <CheckDot done size={28} />
      <Text {...COMPACT_TEXT} className="flex-1 text-base font-bold text-white">{t('ev.todayDone')}</Text>
    </View>
  ) : (
    // One line, like the box to write in a chat: the words, and a round camera at the right.
    <Pressable
      onPress={() => void take()}
      disabled={!!photo}
      accessibilityRole="button"
      accessibilityLabel={t('ev.addToday')}
      accessibilityState={{ busy: busy === 'photo', disabled: !!photo }}
      className="flex-row items-center rounded-full active:opacity-80"
      style={{ minHeight: 68, gap: 12, paddingLeft: 24, paddingRight: 6, backgroundColor: tc('#1b1b1d'), opacity: photo ? 0.5 : 1 }}>
      <Text {...COMPACT_TEXT} numberOfLines={2} className="flex-1 text-base font-bold text-white">{t('ev.addToday')}</Text>
      <View className="items-center justify-center rounded-full" style={{ width: 56, height: 56, backgroundColor: BRAND }}>
        <SymbolView name={{ ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' }} tintColor={INK} size={24} />
      </View>
    </Pressable>
  );
  const menuButton = event?.joined ? (
    <Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel={t('ev.menu')} className="h-11 w-11 items-center justify-center rounded-full border border-white-a10 active:opacity-70">
      <SymbolView name={{ ios: 'ellipsis', android: 'more_vert', web: 'more_vert' }} tintColor={tc('white')} size={18} />
    </Pressable>
  ) : null;

  return (
    <>
      <Screen title={event?.title ?? t('ev.title')} longTitle={!!event} action={menuButton} footer={footer} error={error ?? (problem ? t(problem.key) : null)} refreshing={refreshing} onRefresh={() => void refresh()}>
        {problem?.settings ? (
          <Pressable onPress={() => void Linking.openSettings()} accessibilityRole="button" className="min-h-11 justify-center px-5 active:opacity-60">
            <Text {...COMPACT_TEXT} className="text-sm font-bold text-white">{t('acc.openSettings')}</Text>
          </Pressable>
        ) : null}
        {!data && !error ? <ActivityIndicator color={BRAND} style={{ marginTop: 60 }} /> : null}
        {draft && open ? (
          <View className="px-5" style={{ marginTop: 10, gap: 14 }}>
            <Image source={{ uri: draft.uri }} style={{ width: '100%', aspectRatio: 1, borderRadius: 24 }} contentFit="cover" accessibilityLabel={t('acc.photoA11y')} accessibilityIgnoresInvertColors />
            <Text {...COMPACT_TEXT} className="text-center text-[15px] leading-[22px] text-white">{t('ev.oneADay')}</Text>
          </View>
        ) : data && event ? (
          <>
            {event.image ? (
              <View className="px-5" style={{ marginTop: 10 }}>
                <Image source={{ uri: event.image }} style={{ width: '100%', height: 116, borderRadius: 22, backgroundColor: tc('rgba(255,255,255,0.06)') }} contentFit="cover" transition={150} accessible={false} accessibilityIgnoresInvertColors />
              </View>
            ) : null}

            {data.results ? <Results results={data.results} joined={event.joined} myDays={event.myDays} /> : null}

            {event.joined ? null : (
              <View className="px-5" style={{ marginTop: 18 }}>
                <EventInfo event={event} />
              </View>
            )}

            {event.status === 'upcoming' && event.joined ? (
              <Text {...COMPACT_TEXT} className="px-5 text-base font-bold text-white" style={{ marginTop: 22 }}>
                {t('ev.starts', { date: shortDay(event.startsOn, format.locale) })}
              </Text>
            ) : null}

            {event.joined && event.status !== 'upcoming' ? (
              <View className="px-5" style={{ marginTop: 10 }}>
                <View className="flex-row" accessibilityRole="tablist" style={{ gap: 22, marginBottom: 8, borderBottomWidth: 1, borderBottomColor: LINE }}>
                  {(['everyone', 'mine'] as const).map((k) => (
                    <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} className="min-h-11 justify-center active:opacity-60" style={{ borderBottomWidth: 2, borderBottomColor: tab === k ? BRAND : 'transparent' }}>
                      <Text {...COMPACT_TEXT} className="text-base font-bold" style={{ color: tab === k ? tc('#ffffff') : MUTED }}>{t(k === 'mine' ? 'ev.myPhotos' : 'ev.everyone')}</Text>
                    </Pressable>
                  ))}
                </View>
                {tab === 'everyone' && photo ? <SendingPhoto uri={photo.uri} failed={busy !== 'photo'} onRetry={() => void save(photo)} /> : null}
                {tab === 'everyone' && !feed ? <ActivityIndicator color={BRAND} style={{ marginTop: 24 }} /> : null}
                {(tab === 'mine' ? !data.entries.length : feed && !feed.photos.length && !photo) ? (
                  <Text {...COMPACT_TEXT} className="py-8 text-center text-base text-muted">{t('ev.feedEmpty')}</Text>
                ) : null}
                {tab === 'everyone' && feed ? <EventFeed photos={feed.photos} today={feed.today} onChanged={() => void loadFeed({ fresh: true })} /> : null}
                {tab === 'everyone' && feed?.hasMore ? (
                  <View style={{ marginTop: 20 }}>
                    <GhostButton label={t('act.showMore')} busy={loadingMore} onPress={() => void more()} />
                  </View>
                ) : null}
                {tab === 'mine' ? (
                    <View className="flex-row flex-wrap" style={{ marginHorizontal: -4, marginTop: 6 }}>
                      {data.entries.map((e) => (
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
                          <Text {...COMPACT_TEXT} numberOfLines={1} className="mt-1 text-center text-xs" style={{ color: MUTED }}>
                            {shortDay(e.day, format.locale)}
                          </Text>
                        </View>
                      ))}
                    </View>
                ) : null}
              </View>
            ) : null}
          </>
        ) : null}
      </Screen>
      {event ? (
        <EventMenu
          visible={menu}
          event={event}
          busy={busy === 'leave'}
          onMyPhotos={() => {
            setTab('mine');
            setMenu(false);
          }}
        onLeave={() => void act('leave', () => leaveEvent(id))}
          onClose={() => setMenu(false)}
        />
      ) : null}
      <MealCamera
        visible={shooting}
        onClose={() => setShooting(false)}
        onTaken={(shot) => {
          setShooting(false);
          setDraft(shot);
        }}
      />
    </>
  );
}
