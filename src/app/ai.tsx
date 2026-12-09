import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Keyboard, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoachLogo } from '@/components/coach-logo';
import { DisplayText } from '@/components/display-text';
import { EmergencySheet } from '@/components/emergency-sheet';
import { useDeviceClock } from '@/hooks/use-device-clock';
import { askCoach, getAiStatus, undoAction, type AiTurn, type CoachAction } from '@/lib/ai-api';
import { newMessageId } from '@/lib/chat-api';
import { getZonedParts, toDayKey } from '@/lib/datetime';
import { MEAL_LABEL_KEY, uploadPhoto } from '@/lib/fitness-api';
import { urgencyOf, type Urgency } from '@/lib/emergency';
import { ApiError, messageFrom } from '@/lib/http';
import type { Key, Translate } from '@/lib/i18n';
import { acquireSocket, releaseSocket } from '@/lib/realtime';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage, useT } from '@/providers/language-provider';
import { tc, STATUS_BAR } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
const MUTED = tc('#8fa396');
const SOFT = tc('rgba(255,255,255,0.08)');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const MAX_LENGTH = 2000;
/** How much of the conversation is kept on the phone and sent along with a new question. */
const KEEP = 40;

/** Something the coach did, as shown under its answer; `undone` once the member took it back. */
type Done = CoachAction & { undone?: boolean };

/**
 * One message on screen. `state` is set on the coach's answer while it is on its way, or when it failed.
 * A question may carry a photo (shown from the phone, sent by its upload id); an answer, what the coach did.
 */
type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  state?: 'writing' | 'failed';
  photo?: { uri: string; uploadId: string };
  actions?: Done[];
};

type ImagePickerModule = typeof import('expo-image-picker');

let picker: ImagePickerModule | null | undefined;
/** The photo picker is native code: a build without it gets a message instead of a crash (as in add-meal). */
function loadPicker(): ImagePickerModule | null {
  if (picker !== undefined) return picker;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    picker = require('expo-image-picker') as ImagePickerModule;
  } catch {
    picker = null;
  }
  return picker;
}


/** One ripple: a thin ring in the accent that grows out from the orb and fades, starting `delay` ms in. */
function Ripple({ size, delay, ms, reach }: { size: number; delay: number; ms: number; reach: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = 0;
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: ms, easing: Easing.out(Easing.quad) }), -1));
  }, [delay, ms, p]);
  const style = useAnimatedStyle(() => ({ opacity: (1 - p.value) * 0.55, transform: [{ scale: 1 + p.value * reach }] }));
  const d = size * 0.92;
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left: (size - d) / 2, top: (size - d) / 2, width: d, height: d, borderRadius: d / 2, borderWidth: size >= 80 ? 1.5 : 1, borderColor: BRAND }, style]}
    />
  );
}

/**
 * The coach's mark (see CoachLogo) with ripples: thin rings that flow out from it and fade, like an
 * assistant listening. Big (the empty chat): three calm ripples and a faint halo, quicker while it thinks.
 * Small (the top bar): still, and two quick ripples only while it is thinking.
 */
function Orb({ size, busy = false }: { size: number; busy?: boolean }) {
  const reduced = useReducedMotion();
  const big = size >= 80;
  const ms = busy ? 1400 : 3200;
  const rings = reduced ? 0 : big ? 3 : busy ? 2 : 0;
  const d = size * 0.92;
  return (
    <View style={{ width: size, height: size }}>
      {big ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: (size - d) / 2, top: (size - d) / 2, width: d, height: d, borderRadius: d / 2, backgroundColor: BRAND, opacity: 0.14, transform: [{ scale: 1.18 }] }} />
      ) : null}
      {Array.from({ length: rings }, (_, i) => (
        <Ripple key={`${i}-${ms}`} size={size} delay={(i * ms) / rings} ms={ms} reach={big ? 0.75 : 0.45} />
      ))}
      <CoachLogo size={size} />
    </View>
  );
}

/** One of the three "thinking" dots: it brightens and dims, a little after the one before it. */
function Dot({ delay }: { delay: number }) {
  const reduced = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    v.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 380 }), withTiming(0, { duration: 380 }), withTiming(0, { duration: 440 })), -1));
  }, [reduced, delay, v]);
  const style = useAnimatedStyle(() => ({ opacity: 0.3 + v.value * 0.7, transform: [{ translateY: -3 * v.value }] }));
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: tc('#ffffff') }, style]} />;
}

/** Three dots, one after the other: the coach is thinking and has not written anything yet. */
function Thinking() {
  const t = useT();
  return (
    <View accessible accessibilityLabel={t('care.aiThinkingA11y')} accessibilityLiveRegion="polite" className="flex-row items-center" style={{ gap: 5, height: 24 }}>
      <Dot delay={0} />
      <Dot delay={160} />
      <Dot delay={320} />
    </View>
  );
}

/** **bold** and [a source](https://…) inside a line. A link opens in the browser. */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**') && p.endsWith('**') && p.length > 4) {
          return (
            <Text key={i} style={{ fontWeight: '700', color: tc('#ffffff') }}>
              {p.slice(2, -2)}
            </Text>
          );
        }
        const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(p);
        if (link) {
          return (
            <Text key={i} accessibilityRole="link" onPress={() => void Linking.openURL(link[2]).catch(() => {})} style={{ color: tc('#ffffff'), textDecorationLine: 'underline' }}>
              {link[1]}
            </Text>
          );
        }
        return p;
      })}
    </>
  );
}

const ACTION_ICON: Record<CoachAction['kind'], SymbolViewProps['name']> = {
  water: { ios: 'drop.fill', android: 'water_drop', web: 'water_drop' },
  weight: { ios: 'scalemass.fill', android: 'monitor_weight', web: 'monitor_weight' },
  meal: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' },
  plan: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  replan: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
};
const ACTION_COLOR: Record<CoachAction['kind'], string> = { water: tc('#38bdf8'), weight: tc('#a78bfa'), meal: tc('#fb923c'), plan: BRAND, replan: tc('#fbbf24') };

/** What the coach did, in words. */
function describeAction(a: CoachAction, t: Translate) {
  switch (a.kind) {
    case 'water':
      return t('care.aiDidWater', { ml: a.amountMl });
    case 'weight':
      return t('care.aiDidWeight', { kg: a.weightKg });
    case 'meal':
      return t('care.aiDidMeal', { meal: t(MEAL_LABEL_KEY[a.mealType]), name: a.name, kcal: a.kcal });
    case 'plan':
      return t(a.done ? 'care.aiDidTick' : 'care.aiDidUntick', { title: a.title });
    case 'replan':
      return t('care.aiDidReplan', { summary: a.summary });
  }
}

/** One thing the coach did, with an undo (a weigh-in or a new plan has none: a new one replaces it). */
function ActionCard({ action, onUndone }: { action: Done; onUndone: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const undo = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await undoAction(action);
      onUndone();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const canUndo = action.kind !== 'weight' && action.kind !== 'replan' && !action.undone;
  return (
    <View className="flex-row items-center" style={{ gap: 10, marginTop: 8, paddingLeft: 12, paddingRight: 6, minHeight: 44, borderRadius: 14, backgroundColor: tc('rgba(255,255,255,0.06)'), opacity: action.undone ? 0.55 : 1 }}>
      <SymbolView name={ACTION_ICON[action.kind]} tintColor={ACTION_COLOR[action.kind]} size={16} />
      <Text {...COMPACT_TEXT} className="flex-1 text-[14px] font-semibold" style={{ color: tc('#e9efea'), textDecorationLine: action.undone ? 'line-through' : 'none', paddingVertical: 8 }}>
        {failed ? t('care.aiUndoFailed') : describeAction(action, t)}
      </Text>
      {action.undone ? (
        <Text {...COMPACT_TEXT} className="text-[12px] font-semibold text-muted" style={{ paddingHorizontal: 10 }}>
          {t('care.aiUndone')}
        </Text>
      ) : canUndo ? (
        <Pressable onPress={undo} disabled={busy} accessibilityRole="button" accessibilityLabel={`${t('care.aiUndo')}: ${describeAction(action, t)}`} className="justify-center active:opacity-60" style={{ minHeight: 36, paddingHorizontal: 12 }}>
          {busy ? <ActivityIndicator size="small" color={BRAND} /> : <Text {...COMPACT_TEXT} className="text-[13px] font-bold" style={{ color: tc('#ffffff') }}>{t('care.aiUndo')}</Text>}
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * The coach's answer. It writes plain text with light marks: **bold**, "- " for a bullet, "1." for a step.
 * Those are drawn properly; anything else is shown as it is.
 */
function Answer({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <View style={{ gap: 6 }}>
      {lines.map((raw, i) => {
        const line = raw.trimEnd();
        if (!line.trim()) return <View key={i} style={{ height: 4 }} />;
        const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
        const step = /^\s*(\d+)[.)]\s+(.*)$/.exec(line);
        const heading = /^\s*#{1,4}\s+(.*)$/.exec(line);
        if (bullet || step) {
          return (
            <View key={i} className="flex-row" style={{ gap: 10 }}>
              <Text {...COMPACT_TEXT} style={{ width: step ? 22 : 12, fontSize: 16, lineHeight: 24, color: tc('#ffffff'), fontWeight: '700' }}>
                {step ? `${step[1]}.` : '•'}
              </Text>
              <Text {...COMPACT_TEXT} selectable className="flex-1" style={{ fontSize: 16, lineHeight: 24, color: tc('#e9efea') }}>
                <Inline text={(bullet ? bullet[1] : step![2]) ?? ''} />
              </Text>
            </View>
          );
        }
        return (
          <Text key={i} {...COMPACT_TEXT} selectable style={{ fontSize: 16, lineHeight: 24, color: tc('#e9efea'), fontWeight: heading ? '700' : '400' }}>
            <Inline text={heading ? heading[1] : line} />
          </Text>
        );
      })}
    </View>
  );
}

type Idea = { icon: SymbolViewProps['name']; color: string; title: string; ask: string };

/** Four things to ask, so the first tap is easy. The food one follows the time of day. */
function ideasFor(hour: number, t: Translate): Idea[] {
  const meal: { title: Key; ask: Key } =
    hour < 11
      ? { title: 'care.aiPlanBreakfast', ask: 'care.aiAskBreakfast' }
      : hour < 16
        ? { title: 'care.aiPlanLunch', ask: 'care.aiAskLunch' }
        : hour < 19
          ? { title: 'care.aiPlanSnack', ask: 'care.aiAskSnack' }
          : { title: 'care.aiPlanDinner', ask: 'care.aiAskDinner' };
  return [
    { icon: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' }, color: tc('#fb923c'), title: t(meal.title), ask: t(meal.ask) },
    { icon: { ios: 'dumbbell.fill', android: 'fitness_center', web: 'fitness_center' }, color: BRAND, title: t('care.aiWorkoutTitle'), ask: t('care.aiWorkoutAsk') },
    { icon: { ios: 'chart.line.uptrend.xyaxis', android: 'trending_up', web: 'trending_up' }, color: tc('#38bdf8'), title: t('care.aiDayTitle'), ask: t('care.aiDayAsk') },
    { icon: { ios: 'moon.zzz.fill', android: 'bedtime', web: 'bedtime' }, color: tc('#a78bfa'), title: t('care.aiMissedTitle'), ask: t('care.aiMissedAsk') },
  ];
}

/** Things the coach can do in the app, one tap each, on the empty screen. Without `ask` it opens the camera. */
const QUICK: { key: string; label: Key; ask?: Key; icon: SymbolViewProps['name']; color: string }[] = [
  { key: 'snap', label: 'care.aiSnapMeal', icon: { ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' }, color: tc('#fb923c') },
  { key: 'water', label: 'care.aiLogWater', ask: 'care.aiLogWaterAsk', icon: { ios: 'drop.fill', android: 'water_drop', web: 'water_drop' }, color: tc('#38bdf8') },
  { key: 'week', label: 'care.aiMyWeek', ask: 'care.aiMyWeekAsk', icon: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }, color: tc('#a78bfa') },
];

/** Short things to say next, offered under the coach's latest answer. */
const FOLLOW_UPS: Key[] = ['care.aiShorter', 'care.aiAnother', 'care.aiWhy'];

/** The greeting for the hour, with the person's name. */
function greetingKey(hour: number): Key {
  if (hour < 5) return 'care.aiHelloLate';
  if (hour < 12) return 'care.aiHelloMorning';
  if (hour < 17) return 'care.aiHelloAfternoon';
  return 'care.aiHelloEvening';
}

/**
 * L5 Coach: the AI assistant. Opened from the sparkle at the top of Home. One conversation, kept on this
 * phone; each question goes to our server (which holds the key and adds the member's plan), and the answer
 * is shown as it is written.
 */
export default function CoachScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { format } = useDeviceClock();
  const { t, language } = useLanguage();
  const userId = session?.user.id ?? 'nobody';
  const firstName = (session?.user.name ?? '').trim().split('@')[0].split(/\s+/)[0] || t('care.aiThere');
  const storeKey = `l5-coach-chat:${userId}`;

  /** null until the saved conversation has been read. */
  const [messages, setMessages] = useState<Message[] | null>(null);
  /** null = still asking the server; false = the coach is not switched on yet. */
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  /** Set when what they wrote sounds urgent: the emergency box opens at once, before any answer. */
  const [urgent, setUrgent] = useState<Urgency | null>(null);
  /** A photo chosen for the next question, shown above the box until it is sent. */
  const [photo, setPhoto] = useState<{ uri: string; mimeType?: string | null } | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  /** A short note above the box (the microphone is off, a photo could not be read…). */
  const [notice, setNotice] = useState<string | null>(null);
  const current = useRef<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // The conversation so far, from this phone.
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(storeKey)
      .then((raw) => {
        if (cancelled) return;
        const saved = raw ? (JSON.parse(raw) as Message[]) : [];
        // An answer that was still being written when the app closed never arrived: drop it.
        setMessages(Array.isArray(saved) ? saved.filter((m) => !m.state && typeof m.content === 'string') : []);
      })
      .catch(() => !cancelled && setMessages([]));
    return () => {
      cancelled = true;
    };
  }, [storeKey]);

  useEffect(() => {
    if (!messages) return;
    const keep = messages.filter((m) => !m.state).slice(-KEEP);
    AsyncStorage.setItem(storeKey, JSON.stringify(keep)).catch(() => {});
  }, [messages, storeKey]);

  const checkStatus = useCallback(() => {
    getAiStatus()
      .then((s) => mounted.current && setEnabled(s.enabled))
      // Could not ask (offline): let them try; a question will say what is wrong.
      .catch(() => mounted.current && setEnabled(true));
  }, []);
  useEffect(checkStatus, [checkStatus]);

  // The answer arrives in pieces over the live connection while the request is still open.
  useEffect(() => {
    const socket = acquireSocket();
    const onDelta = (p: { requestId?: string; text?: string }) => {
      if (!p?.requestId || p.requestId !== current.current || typeof p.text !== 'string') return;
      setMessages((list) => list?.map((m) => (m.id === p.requestId ? { ...m, content: m.content + p.text } : m)) ?? list);
    };
    socket.on('ai:delta', onDelta);
    return () => {
      socket.off('ai:delta', onDelta);
      releaseSocket();
    };
  }, []);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  /** Sends the conversation `history` (ending with a question) and shows the answer as it comes. */
  const ask = async (history: Message[]) => {
    const requestId = newMessageId();
    current.current = requestId;
    setBusy(true);
    setError(null);
    setMessages([...history, { id: requestId, role: 'assistant', content: '', state: 'writing' }]);
    const turns: AiTurn[] = history.slice(-KEEP).map((m) => ({ role: m.role, content: m.content, ...(m.photo ? { uploadId: m.photo.uploadId } : {}) }));
    try {
      const { reply, actions } = await askCoach(turns, requestId, toDayKey(getZonedParts(new Date(), format.timeZone)));
      if (!mounted.current) return;
      // The full answer replaces whatever pieces arrived (all of them, or none if the live connection was down).
      setMessages((list) => list?.map((m) => (m.id === requestId ? { id: requestId, role: 'assistant', content: reply, ...(actions?.length ? { actions } : {}) } : m)) ?? list);
    } catch (e) {
      if (!mounted.current) return;
      if (e instanceof ApiError && e.code === 'AI_NOT_CONFIGURED') setEnabled(false);
      setError(messageFrom(e));
      // The question stays; the empty answer becomes a "try again".
      setMessages((list) => list?.map((m) => (m.id === requestId ? { ...m, content: '', state: 'failed' } : m)) ?? list);
    } finally {
      if (current.current === requestId) current.current = null;
      if (mounted.current) setBusy(false);
    }
  };

  const submit = async (value?: string) => {
    const body = (value ?? text).trim();
    const withPhoto = value === undefined ? photo : null;
    if ((!body && !withPhoto) || busy || !messages) return;
    setNotice(null);
    setAttachOpen(false);
    setUrgent(urgencyOf(body));
    let sent: Message['photo'];
    if (withPhoto) {
      // The photo goes to storage first; the question then carries its id.
      setBusy(true);
      try {
        sent = { uri: withPhoto.uri, uploadId: await uploadPhoto(withPhoto.uri, withPhoto.mimeType) };
      } catch (e) {
        if (mounted.current) {
          setNotice(messageFrom(e));
          setBusy(false);
        }
        return;
      }
      if (!mounted.current) return;
      setPhoto(null);
    }
    setText('');
    const history = [...messages.filter((m) => !m.state), { id: newMessageId(), role: 'user' as const, content: body, ...(sent ? { photo: sent } : {}) }];
    void ask(history);
  };

  /** Opens the camera or the gallery; the chosen photo waits above the box. */
  const pickPhoto = async (source: 'camera' | 'library') => {
    setAttachOpen(false);
    setNotice(null);
    const ImagePicker = loadPicker();
    if (!ImagePicker) {
      setNotice(t('acc.photoNewBuild'));
      return;
    }
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setNotice(t('acc.cameraOff'));
          return;
        }
      }
      // The same settings as add-meal: a camera photo is copied as taken (shrinking it made Android close the app).
      const options: import('expo-image-picker').ImagePickerOptions = { mediaTypes: ['images'], quality: source === 'camera' ? 1 : 0.7, exif: false };
      const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !mounted.current) return;
      const asset = result.assets[0];
      setPhoto({ uri: asset.uri, mimeType: asset.mimeType });
    } catch {
      setNotice(t(source === 'camera' ? 'acc.cameraFailed' : 'acc.libraryFailed'));
    }
  };

  /** Marks one of the coach's actions as taken back. */
  const markUndone = (messageId: string, index: number) =>
    setMessages((list) => list?.map((m) => (m.id === messageId && m.actions ? { ...m, actions: m.actions.map((a, i) => (i === index ? { ...a, undone: true } : a)) } : m)) ?? list);

  const retry = () => {
    if (busy || !messages) return;
    void ask(messages.filter((m) => !m.state));
  };

  /** A different answer to the same question: the last answer is dropped and the question asked again. */
  const regenerate = () => {
    if (busy || !messages) return;
    const kept = messages.filter((m) => !m.state);
    while (kept.length && kept[kept.length - 1].role === 'assistant') kept.pop();
    if (kept.length) void ask(kept);
  };

  const share = (content: string) => {
    void Share.share({ message: content }).catch(() => {});
  };

  const startOver = () => {
    if (busy) return;
    setError(null);
    setNotice(null);
    setMessages([]);
  };

  // Newest first: the list is drawn upside down so it starts at the bottom.
  const rows = useMemo(() => [...(messages ?? [])].reverse(), [messages]);
  const hour = new Date().getHours();
  const ideas = useMemo(() => ideasFor(hour, t), [hour, t]);
  const canSend = (text.trim().length > 0 || !!photo) && !busy;
  const off = enabled === false;
  /** The newest message is a finished answer: offer what to do with it. */
  const answered = !busy && rows[0]?.role === 'assistant' && !rows[0].state;

  const roundButton = (label: string, icon: SymbolViewProps['name'], onPress: () => void, disabled = false) => (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={8} accessibilityRole="button" accessibilityLabel={label} className="h-11 w-11 items-center justify-center rounded-full active:opacity-60" style={{ backgroundColor: SOFT, opacity: disabled ? 0.4 : 1 }}>
      <SymbolView name={icon} tintColor={tc('white')} size={17} />
    </Pressable>
  );

  return (
    <View className="flex-1" style={{ backgroundColor: tc('#000000') }}>
      <StatusBar style={STATUS_BAR} />
      <KeyboardAvoidingView className="flex-1" behavior="padding">
        {/* Top bar: close on the left, who you are talking to in the middle, a new chat on the right. */}
        <View className="flex-row items-center px-4" style={{ paddingTop: insets.top + 8, paddingBottom: 10 }}>
          {roundButton(t('common.close'), { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' }, () => router.back())}
          <View className="flex-1 flex-row items-center justify-center" style={{ gap: 10 }}>
            <Orb size={34} busy={busy} />
            <View className="shrink">
              <Text {...COMPACT_TEXT} accessibilityRole="header" numberOfLines={1} className="text-[17px] font-bold text-white">
                L5 Coach
              </Text>
              <View className="flex-row items-center" style={{ gap: 5 }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: off ? MUTED : BRAND }} />
                <Text {...COMPACT_TEXT} numberOfLines={language === 'en' ? 1 : 2} accessibilityLiveRegion="polite" className="shrink text-[11px] font-semibold" style={{ color: busy ? tc('#ffffff') : MUTED }}>
                  {off ? t('care.aiSoon') : busy ? t('care.aiThinking') : t('care.aiKnowsPlan')}
                </Text>
              </View>
            </View>
          </View>
          {rows.length > 0 ? roundButton(t('care.aiNewChat'), { ios: 'square.and.pencil', android: 'edit_square', web: 'edit_square' }, startOver, busy) : <View style={{ width: 44 }} />}
        </View>

        {off ? (
          // No key on the server yet: say so kindly instead of failing on the first question.
          <View className="flex-1 items-center justify-center px-10">
            <Orb size={96} />
            <DisplayText {...COMPACT_TEXT} className={`mt-7 text-center text-[26px] tracking-tight text-white ${language === 'en' ? 'leading-8' : ''}`}>
              {t('care.aiAlmost')}
            </DisplayText>
            <Text {...COMPACT_TEXT} className="mt-2 text-center text-[15px] leading-6 text-muted">
              {t('care.aiAlmostText')}
            </Text>
            <Pressable onPress={checkStatus} accessibilityRole="button" className="mt-5 min-h-11 justify-center active:opacity-60">
              <Text {...COMPACT_TEXT} className="text-sm font-bold text-white">
                {t('care.aiCheckAgain')}
              </Text>
            </Pressable>
          </View>
        ) : rows.length === 0 ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 24, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
            <View className="items-center">
              <Orb size={104} />
              <Text {...COMPACT_TEXT} className="mt-7 text-center text-[15px] font-semibold text-muted">
                {t(greetingKey(hour), { name: firstName })}
              </Text>
              <DisplayText {...COMPACT_TEXT} className={`mt-1 text-center text-[30px] tracking-tight text-white ${language === 'en' ? 'leading-9' : ''}`}>
                {t('care.aiWhatHelp')}
              </DisplayText>
            </View>

            {/* Four ways to start, two by two. A tap asks it straight away. */}
            <View className="flex-row flex-wrap" style={{ marginTop: 30, gap: 10 }}>
              {ideas.map((idea) => (
                <Pressable
                  key={idea.title}
                  onPress={() => void submit(idea.ask)}
                  disabled={messages === null}
                  accessibilityRole="button"
                  accessibilityLabel={t('care.aiAskIdea', { text: idea.ask })}
                  className="active:opacity-70"
                  style={{ flexBasis: '47%', flexGrow: 1, minHeight: 104, borderRadius: 24, padding: 14, justifyContent: 'space-between', backgroundColor: tc('rgba(255,255,255,0.06)') }}>
                  <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: `${idea.color}26` }}>
                    <SymbolView name={idea.icon} tintColor={idea.color} size={18} />
                  </View>
                  <Text {...COMPACT_TEXT} numberOfLines={language === 'en' ? 2 : 3} className={`text-[15px] font-bold text-white ${language === 'en' ? 'leading-5' : 'leading-6'}`}>
                    {idea.title}
                  </Text>
                </Pressable>
              ))}
            </View>
            {/* What the coach can do in the app: one tap each. */}
            <View className="flex-row flex-wrap justify-center" style={{ marginTop: 14, gap: 8 }}>
              {QUICK.map((c) => (
                <Pressable key={c.key} onPress={() => (c.ask ? void submit(t(c.ask)) : void pickPhoto('camera'))} disabled={messages === null} accessibilityRole="button" className="flex-row items-center rounded-full active:opacity-60" style={{ minHeight: 38, gap: 7, paddingHorizontal: 13, borderWidth: 1, borderColor: tc('rgba(255,255,255,0.14)') }}>
                  <SymbolView name={c.icon} tintColor={c.color} size={14} />
                  <Text {...COMPACT_TEXT} className="text-[13px] font-semibold text-white">
                    {t(c.label)}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text {...COMPACT_TEXT} className="mt-5 text-center text-[13px] leading-5 text-muted">
              {t('care.aiCanDo')} {t('care.aiOrAsk')}
            </Text>
          </ScrollView>
        ) : (
          <FlatList
            data={rows}
            inverted
            keyExtractor={(m) => m.id}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 18, paddingVertical: 14, width: '100%', maxWidth: 720, alignSelf: 'center' }}
            // Upside down, so this sits under the newest answer: quick things to say next.
            ListHeaderComponent={
              answered ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginTop: 14, marginLeft: 38 }} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
                  {FOLLOW_UPS.map((key) => (
                    <Pressable key={key} onPress={() => void submit(t(key))} accessibilityRole="button" accessibilityLabel={t('care.aiSayIdea', { text: t(key) })} className="justify-center rounded-full active:opacity-60" style={{ minHeight: 36, paddingHorizontal: 14, borderWidth: 1, borderColor: tc('rgba(255,255,255,0.14)') }}>
                      <Text {...COMPACT_TEXT} className="text-[13px] font-semibold text-white">
                        {t(key)}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : undefined
            }
            renderItem={({ item, index }) =>
              item.role === 'user' ? (
                // What the member asked: a quiet grey bubble on the right.
                <View className="items-end" style={{ marginTop: 26, marginBottom: 18, gap: 6 }}>
                  {item.photo ? (
                    <Image source={{ uri: item.photo.uri }} accessibilityLabel={t('care.aiPhotoA11y')} resizeMode="cover" style={{ width: 200, height: 200, borderRadius: 20, backgroundColor: tc('rgba(255,255,255,0.08)') }} />
                  ) : null}
                  {item.content ? (
                    <View style={{ maxWidth: '86%', paddingHorizontal: 16, paddingVertical: 11, borderRadius: 22, borderBottomRightRadius: 7, backgroundColor: tc('rgba(255,255,255,0.11)') }}>
                      <Text {...COMPACT_TEXT} selectable style={{ fontSize: 16, lineHeight: 23, color: tc('#ffffff') }}>
                        {item.content}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : (
                // The coach's answer is not in a bubble: it reads like a page, under the coach's name.
                <View className="flex-row" style={{ gap: 10 }}>
                  <CoachLogo size={28} />
                  <View className="flex-1">
                    <Text {...COMPACT_TEXT} className="text-[12px] font-bold text-muted" style={{ marginBottom: 6, marginTop: 5 }}>
                      L5 Coach
                    </Text>
                    {item.state === 'failed' ? (
                      <Pressable onPress={retry} accessibilityRole="button" accessibilityLabel={t('care.aiFailedA11y')} className="min-h-9 justify-center active:opacity-60">
                        <Text {...COMPACT_TEXT} className="text-[15px] font-semibold leading-6" style={{ color: tc('#ff8a8a') }}>
                          {error ?? t('care.aiFailed')} <Text style={{ color: tc('#ffffff'), fontWeight: '700' }}>{t('common.tryAgain')}</Text>
                        </Text>
                      </Pressable>
                    ) : item.content ? (
                      <>
                        {/* A caret at the end while the answer is still being written. */}
                        <Answer text={item.state === 'writing' ? `${item.content} ▍` : item.content} />
                        {item.actions?.map((a, i) => <ActionCard key={`${a.kind}:${a.id}:${i}`} action={a} onUndone={() => markUndone(item.id, i)} />)}
                        {!item.state ? (
                          <View className="flex-row" style={{ gap: 4, marginTop: 8, marginLeft: -8 }}>
                            <Pressable onPress={() => share(item.content)} hitSlop={4} accessibilityRole="button" accessibilityLabel={t('care.aiShare')} className="h-9 w-9 items-center justify-center rounded-full active:opacity-50">
                              <SymbolView name={{ ios: 'square.and.arrow.up', android: 'ios_share', web: 'ios_share' }} tintColor={MUTED} size={15} />
                            </Pressable>
                            {index === 0 && !busy ? (
                              <Pressable onPress={regenerate} hitSlop={4} accessibilityRole="button" accessibilityLabel={t('care.aiAgain')} className="h-9 w-9 items-center justify-center rounded-full active:opacity-50">
                                <SymbolView name={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }} tintColor={MUTED} size={15} />
                              </Pressable>
                            ) : null}
                          </View>
                        ) : null}
                      </>
                    ) : (
                      <Thinking />
                    )}
                  </View>
                </View>
              )
            }
          />
        )}

        {off ? null : (
          <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: keyboardOpen ? 8 : insets.bottom + 8, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            {notice ? (
              <Text {...COMPACT_TEXT} accessibilityLiveRegion="polite" className="mb-2 px-2 text-[13px] leading-5" style={{ color: tc('#ff8a8a') }}>
                {notice}
              </Text>
            ) : null}
            {photo ? (
              // The chosen photo, waiting to go with the next question.
              <View className="mb-2 flex-row items-center" style={{ gap: 10, paddingLeft: 6 }}>
                <Image source={{ uri: photo.uri }} accessibilityLabel={t('care.aiPhotoA11y')} style={{ width: 56, height: 56, borderRadius: 14, backgroundColor: SOFT }} />
                <Pressable onPress={() => setPhoto(null)} disabled={busy} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('care.aiRemovePhoto')} className="h-9 w-9 items-center justify-center rounded-full active:opacity-60" style={{ backgroundColor: SOFT }}>
                  <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} tintColor={tc('white')} size={14} />
                </Pressable>
              </View>
            ) : null}
            {attachOpen ? (
              <View className="mb-2 flex-row" style={{ gap: 8, paddingLeft: 6 }}>
                {[
                  { key: 'camera' as const, label: t('care.aiTakePhoto'), icon: { ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' } as SymbolViewProps['name'] },
                  { key: 'library' as const, label: t('care.aiChoosePhoto'), icon: { ios: 'photo.on.rectangle', android: 'photo_library', web: 'photo_library' } as SymbolViewProps['name'] },
                ].map((o) => (
                  <Pressable key={o.key} onPress={() => void pickPhoto(o.key)} accessibilityRole="button" className="flex-row items-center rounded-full active:opacity-60" style={{ minHeight: 40, gap: 7, paddingHorizontal: 14, backgroundColor: SOFT }}>
                    <SymbolView name={o.icon} tintColor={BRAND} size={15} />
                    <Text {...COMPACT_TEXT} className="text-[14px] font-semibold text-white">
                      {o.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {/* One rounded box: add a photo on the left, the words, then send on the right. */}
            <View className="flex-row items-end" style={{ minHeight: 54, borderRadius: 27, paddingLeft: 7, paddingRight: 7, paddingVertical: 7, backgroundColor: tc('rgba(255,255,255,0.09)'), borderWidth: 1, borderColor: text || photo ? tc('rgba(61,220,104,0.35)') : tc('rgba(255,255,255,0.06)') }}>
              <Pressable
                onPress={() => setAttachOpen((o) => !o)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={t('care.aiAddPhoto')}
                accessibilityState={{ expanded: attachOpen }}
                className="items-center justify-center active:opacity-70"
                style={{ width: 40, height: 40, borderRadius: 20, marginRight: 6, backgroundColor: attachOpen ? tc('rgba(61,220,104,0.18)') : 'transparent', opacity: busy ? 0.4 : 1 }}>
                <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor={attachOpen ? BRAND : tc('white')} size={19} />
              </Pressable>
              <TextInput
                value={text}
                onChangeText={setText}
                multiline
                maxLength={MAX_LENGTH}
                accessibilityLabel={t('care.aiAskCoach')}
                placeholder={busy ? t('care.aiAnswering') : photo ? t('care.aiPhotoOptional') : t('care.aiAskAnything')}
                placeholderTextColor={MUTED}
                selectionColor={BRAND}
                cursorColor={BRAND}
                maxFontSizeMultiplier={1.3}
                className="flex-1"
                style={{ color: tc('#ffffff'), fontSize: 16, lineHeight: 22, maxHeight: 120, paddingTop: Platform.OS === 'ios' ? 9 : 6, paddingBottom: Platform.OS === 'ios' ? 9 : 6 }}
              />
                <Pressable
                  onPress={() => void submit()}
                  disabled={!canSend}
                  accessibilityRole="button"
                  accessibilityLabel={t('care.send')}
                  accessibilityState={{ disabled: !canSend }}
                  className="items-center justify-center active:opacity-80"
                  style={{ width: 40, height: 40, borderRadius: 20, marginLeft: 8, backgroundColor: canSend ? BRAND : tc('rgba(255,255,255,0.08)') }}>
                  {busy && photo ? <ActivityIndicator size="small" color={INK} /> : <SymbolView name={{ ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' }} tintColor={canSend ? INK : MUTED} size={18} />}
                </Pressable>
            </View>
            {keyboardOpen ? null : (
              <Text {...COMPACT_TEXT} className="mt-2 text-center text-[11px] text-muted">
                {t('care.aiDisclaimer')}
              </Text>
            )}
          </View>
        )}
      </KeyboardAvoidingView>
      <EmergencySheet kind={urgent} onClose={() => setUrgent(null)} />
    </View>
  );
}
