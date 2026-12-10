import { tc, STATUS_BAR } from '@/lib/theme';
import { useRouter, type Href } from "expo-router";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DisplayText } from "@/components/display-text";
import { useDeviceClock } from "@/hooks/use-device-clock";
import { getZonedParts, toDayKey } from "@/lib/datetime";
import { dayCounts } from "@/lib/day-plan";
import { getMyDay } from "@/lib/fitness-api";
import { messageFrom } from "@/lib/http";
import type { Key, Translate } from "@/lib/i18n";
import { getInbox, markRead, type AppNotification, type NotificationKind, type Screen } from "@/lib/notifications-api";
import { useLanguage } from "@/providers/language-provider";
import { useNotifications } from "@/providers/notifications-provider";
import { useProfile } from "@/providers/profile-provider";

const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
const CARD2 = tc('#12251a');
const MUTED = tc('#8fa396');
/** The second line of a notification: lighter than the usual muted green-grey, so it is easy to read. */
const SUBTLE = tc('#c9d3cc');
const LINE = tc('rgba(255,255,255,0.08)');
/** An unread row is tinted, like the done rows on Activity. */
const UNREAD_ROW = tc('rgba(61,220,104,0.07)');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const PAGE = 30;

/** What it is about (the server's `kind`) decides the colour, the picture, the filter and the button. */
type Kind = NotificationKind;
type Sym = { ios: string; android: string; web: string };
const LOOK: Record<Kind, { colour: string; icon: Sym }> = {
  message: { colour: BRAND, icon: { ios: "bubble.left.fill", android: "chat", web: "chat" } },
  meals: { colour: tc('#fb923c'), icon: { ios: "fork.knife", android: "restaurant", web: "restaurant" } },
  workout: { colour: tc('#f87171'), icon: { ios: "dumbbell.fill", android: "fitness_center", web: "fitness_center" } },
  plan: { colour: tc('#a3e635'), icon: { ios: "calendar", android: "calendar_month", web: "calendar_month" } },
  session: { colour: tc('#38bdf8'), icon: { ios: "video.fill", android: "videocam", web: "videocam" } },
  checkin: { colour: tc('#c084fc'), icon: { ios: "heart.text.square.fill", android: "favorite", web: "favorite" } },
  care: { colour: tc('#fbbf24'), icon: { ios: "person.fill", android: "person", web: "person" } },
  leaderboard: { colour: BRAND, icon: { ios: "trophy.fill", android: "emoji_events", web: "emoji_events" } },
  general: { colour: MUTED, icon: { ios: "bell.fill", android: "notifications", web: "notifications" } },
};
/** The filter chips, in this order, each shown only when something of that kind is in the list. */
const CHIP_KINDS: { kind: Kind; label: Key }[] = [
  { kind: "meals", label: "care.notifKindMeals" },
  { kind: "workout", label: "care.notifKindWorkout" },
  { kind: "plan", label: "care.notifKindPlan" },
  { kind: "session", label: "care.notifKindSession" },
  { kind: "checkin", label: "care.notifKindCheckin" },
  { kind: "care", label: "care.notifKindCare" },
  { kind: "leaderboard", label: "lb.notifKind" },
];

/** A server from before `kind` leaves it out: a chat message is still known by its screen. */
const kindOf = (n: AppNotification): Kind => n.kind ?? (n.screen === "diet" ? "message" : "general");

/**
 * Where a message's button takes the person: a chat message opens the chat, a logs message opens the logs.
 * Inbox and Home messages have nowhere else to go, so they have no button and a tap opens them in place.
 */
const GO: Partial<Record<Screen, Href>> = {
  diet: "/diet" as Href,
  logs: "/logs" as Href,
};

/** "5m", "3h", "Yesterday", or the date. */
function ago(iso: string, t: Translate, locale: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return t("care.notifNow");
  if (minutes < 60) return t("care.notifMinutes", { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t("care.notifHours", { n: hours });
  const days = Math.round(hours / 24);
  if (days === 1) return t("common.yesterday");
  if (days < 7) return t("care.notifDays", { n: days });
  return new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });
}

/** Which heading a notification sits under, by the phone's calendar day. */
type Group = "today" | "yesterday" | "week" | "older";
function groupOf(iso: string, timeZone: string | undefined): Group {
  const key = (d: Date) => toDayKey(getZonedParts(d, timeZone));
  const day = key(new Date(iso));
  const now = new Date();
  if (day === key(now)) return "today";
  if (day === key(new Date(now.getTime() - 86_400_000))) return "yesterday";
  return now.getTime() - new Date(iso).getTime() < 7 * 86_400_000 ? "week" : "older";
}

/**
 * One notification:
 *   a small coloured label saying who it is from ("Priya", "L5 Fitness"), and the time at the right
 *   the title in bold while it is unread, then the start of the text (all of it once opened)
 *   a button when it leads somewhere (Reply for a chat message, Open for the logs)
 * An unread one is tinted and has a green dot.
 */
function Row({
  n,
  open,
  sender,
  locale,
  onPress,
  onAction,
}: {
  n: AppNotification;
  open: boolean;
  sender: string;
  locale: string;
  onPress: () => void;
  onAction?: { label: string; go: () => void };
}) {
  const { t, language } = useLanguage();
  const kind = kindOf(n);
  const { colour, icon } = LOOK[kind];
  // Something from the gym itself with no topic shows the gym's logo.
  const logo = kind === "general" && n.fromRole === "admin";
  const spoken = [n.read ? "" : t("care.notifUnread"), sender, n.title, n.body].filter(Boolean).join(" ");
  return (
    <Animated.View layout={LinearTransition.duration(180)} style={{ backgroundColor: n.read ? "transparent" : UNREAD_ROW, borderBottomWidth: 1, borderBottomColor: LINE }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={spoken}
        className="flex-row active:opacity-70"
        style={{ gap: 12, paddingHorizontal: 20, paddingTop: 14, paddingBottom: onAction ? 8 : 14 }}
      >
        {logo ? (
          <Image source={require("@/assets/images/icon.png")} style={{ width: 40, height: 40, borderRadius: 20 }} contentFit="cover" accessible={false} />
        ) : (
          <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: `${colour}26` }}>
            <SymbolView name={icon as never} tintColor={colour} size={17} />
          </View>
        )}
        <View className="flex-1">
          <View className="flex-row items-center" style={{ gap: 8 }}>
            <Text {...COMPACT_TEXT} numberOfLines={1} className="flex-1 font-bold" style={{ fontSize: 12, color: colour === BRAND ? tc('#ffffff') : colour }}>
              {sender}
            </Text>
            <Text {...COMPACT_TEXT} style={{ fontSize: 12, color: MUTED }}>
              {ago(n.createdAt, t, locale)}
            </Text>
          </View>
          <View className="flex-row items-start" style={{ gap: 8, marginTop: 2 }}>
            <Text
              {...COMPACT_TEXT}
              className={n.read ? "flex-1 font-semibold text-white" : "flex-1 font-bold text-white"}
              style={{ fontSize: 15, lineHeight: language === "en" ? 20 : 23 }}
              numberOfLines={open ? undefined : 2}
            >
              {n.title}
            </Text>
            {!n.read ? <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, backgroundColor: BRAND }} /> : null}
          </View>
          {n.body ? (
            <Text
              {...COMPACT_TEXT}
              selectable={open}
              ellipsizeMode="tail"
              style={{ fontSize: 13, lineHeight: language === "en" ? 18 : 20, marginTop: 3, color: SUBTLE }}
              numberOfLines={open ? undefined : 2}
            >
              {n.body}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {onAction ? (
        <View className="flex-row" style={{ paddingLeft: 72, paddingBottom: 14 }}>
          <Pressable
            onPress={onAction.go}
            accessibilityRole="button"
            className="items-center justify-center rounded-full active:opacity-80"
            style={{ height: 36, paddingHorizontal: 18, backgroundColor: kind === "message" ? BRAND : "transparent", borderWidth: kind === "message" ? 0 : 1, borderColor: tc('rgba(255,255,255,0.2)') }}
          >
            <Text {...COMPACT_TEXT} className="font-bold" style={{ fontSize: 13, color: kind === "message" ? INK : tc('#ffffff') }}>
              {onAction.label}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </Animated.View>
  );
}

/** One filter chip; the chosen one is outlined in green. */
function Chip({ label, count, on, onPress }: { label: string; count?: number; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      className="flex-row items-center rounded-full active:opacity-70"
      style={{ height: 36, paddingHorizontal: 14, gap: 6, backgroundColor: on ? tc('rgba(61,220,104,0.12)') : CARD2, borderWidth: 1, borderColor: on ? BRAND : "transparent" }}
    >
      <Text {...COMPACT_TEXT} className="font-semibold" style={{ fontSize: 13, color: on ? tc('#ffffff') : tc('#ffffff') }}>
        {label}
      </Text>
      {count ? (
        <View className="items-center justify-center rounded-full" style={{ minWidth: 20, height: 20, paddingHorizontal: 5, backgroundColor: on ? BRAND : tc('rgba(255,255,255,0.12)') }}>
          <Text {...COMPACT_TEXT} className="font-bold" style={{ fontSize: 11, color: on ? INK : tc('#ffffff') }}>
            {count > 99 ? "99+" : count}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Today's plan, for a member: how many of the things they tick are still open. Steps are left out (the phone counts those). */
function usePlanLeft(enabled: boolean, timeZone: string | undefined) {
  const [left, setLeft] = useState<{ left: number; done: number; total: number } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    getMyDay(toDayKey(getZonedParts(new Date(), timeZone)))
      .then((day) => {
        if (cancelled) return;
        const c = dayCounts(day);
        const total = c.total - 1;
        const done = c.done - (c.stepsDone ? 1 : 0);
        setLeft({ left: Math.max(0, total - done), done, total });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [enabled, timeZone]);
  return left;
}

type Tab = "alerts" | "messages";
type Filter = "all" | "unread" | Kind;

/** The page itself. Mounted only while it is open, so it loads fresh every time. */
function Inbox({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, language } = useLanguage();
  const indic = language !== "en";
  const { format } = useDeviceClock();
  const { role } = useProfile();
  const { refresh } = useNotifications();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("alerts");
  const [filter, setFilter] = useState<Filter>("all");
  const plan = usePlanLeft(role === "member", format.timeZone);

  useEffect(() => {
    let cancelled = false;
    getInbox()
      .then((inbox) => {
        if (cancelled) return;
        setItems(inbox.notifications);
        setMore(inbox.notifications.length === PAGE);
      })
      .catch((e) => !cancelled && setError(messageFrom(e)));
    return () => {
      cancelled = true;
    };
  }, []);

  const loadOlder = async () => {
    if (!items?.length || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await getInbox(items[items.length - 1].createdAt);
      setItems([...items, ...page.notifications]);
      setMore(page.notifications.length === PAGE);
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setLoadingMore(false);
    }
  };

  const go = (href: Href) => {
    onClose();
    router.navigate(href);
  };

  const seen = (n: AppNotification) => {
    if (n.read) return;
    setItems((list) => list?.map((x) => (x.id === n.id ? { ...x, read: true } : x)) ?? null);
    markRead([n.id])
      .then(refresh)
      .catch(() => {});
  };

  /** The button under a notification and where it goes; none when it leads nowhere. */
  const actionOf = (n: AppNotification): { label: string; href: Href } | null => {
    const kind = kindOf(n);
    // For a dietitian a message from the admin is in their own chat with the admin, not in the client list.
    if (kind === "message") return { label: t("care.notifReply"), href: n.fromRole === "admin" && role === "dietitian" ? ("/chat/admin" as Href) : ("/diet" as Href) };
    if (role === "member") {
      if (kind === "meals" || kind === "workout") return { label: t("care.notifSeePlan"), href: "/today-plan" as Href };
      if (kind === "plan") return { label: t("care.notifSeePlan"), href: "/month" as Href };
      if (kind === "session") return { label: t("care.notifSeeCalls"), href: "/calls" as Href };
      if (kind === "checkin") return { label: t("care.notifDoCheckIn"), href: "/check-in" as Href };
      if (kind === "leaderboard") return { label: t("lb.notifOpen"), href: "/leaderboard" as Href };
    }
    const href = GO[n.screen];
    return href ? { label: t("care.notifOpen"), href } : null;
  };

  // A tap marks it read and opens the whole text in place; the button goes where it points.
  const press = (n: AppNotification) => {
    setOpenId((id) => (id === n.id ? null : n.id));
    seen(n);
  };

  const readAll = async () => {
    setItems((list) => list?.map((x) => ({ ...x, read: true })) ?? null);
    try {
      await markRead();
      await refresh();
    } catch (e) {
      setError(messageFrom(e));
    }
  };

  // "Your dietitian" is what the server writes when the dietitian has no name.
  const senderOf = (n: AppNotification) =>
    n.fromRole === "admin" ? "L5 Fitness" : n.from === "Your dietitian" ? t("care.yourDietitian") : n.from; // i18n-ignore

  const all = items ?? [];
  const alerts = all.filter((n) => kindOf(n) !== "message");
  const messages = all.filter((n) => kindOf(n) === "message");
  const unreadIn = (list: AppNotification[]) => list.filter((n) => !n.read).length;
  const inTab = tab === "alerts" ? alerts : messages;
  const shown = inTab.filter((n) => (filter === "unread" ? !n.read : filter === "all" ? true : kindOf(n) === filter));
  const unreadHere = unreadIn(inTab);
  const unreadAll = unreadIn(all);
  const chips = CHIP_KINDS.filter((c) => alerts.some((n) => kindOf(n) === c.kind));

  const GROUPS: { key: Group; label: string }[] = [
    { key: "today", label: t("common.today") },
    { key: "yesterday", label: t("common.yesterday") },
    { key: "week", label: t("care.notifThisWeek") },
    { key: "older", label: t("care.notifOlderGroup") },
  ];
  const grouped = GROUPS.map((g) => ({ ...g, list: shown.filter((n) => groupOf(n.createdAt, format.timeZone) === g.key) })).filter((g) => g.list.length);

  const tabTitle = (key: Tab, label: string, count: number) => {
    const on = tab === key;
    return (
      <Pressable
        key={key}
        onPress={() => {
          setTab(key);
          setFilter("all");
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={count ? t("care.notifTabA11y", { name: label, n: count }) : label}
        className="flex-row items-center active:opacity-70"
        style={{ gap: 6, flexShrink: 1 }}
      >
        <DisplayText
          {...COMPACT_TEXT}
          numberOfLines={1}
          adjustsFontSizeToFit={indic}
          style={{ fontSize: 24, lineHeight: 30, flexShrink: 1, color: on ? tc('#ffffff') : tc('rgba(255,255,255,0.32)') }}
        >
          {label}
        </DisplayText>
        {count ? (
          <View className="items-center justify-center rounded-full" style={{ minWidth: 20, height: 20, paddingHorizontal: 5, backgroundColor: on ? BRAND : tc('rgba(61,220,104,0.35)') }}>
            <Text {...COMPACT_TEXT} className="font-black" style={{ fontSize: 11, color: INK }}>
              {count > 99 ? "99+" : count}
            </Text>
          </View>
        ) : null}
      </Pressable>
    );
  };

  return (
    <View className="flex-1" style={{ backgroundColor: tc('#000000'), paddingTop: insets.top + 8 }}>
      <View className="flex-row items-center" style={{ paddingHorizontal: 16, height: 48 }}>
        <Pressable
          onPress={onClose}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t("care.notifClose")}
          className="items-center justify-center rounded-full active:opacity-60"
          style={{ width: 40, height: 40, backgroundColor: CARD2 }}
        >
          <SymbolView name={{ ios: "xmark", android: "close", web: "close" }} tintColor={tc('white')} size={14} />
        </Pressable>
      </View>

      <View role="tablist" className="flex-row items-center" style={{ gap: 18, paddingHorizontal: 20, marginTop: 6 }}>
        {tabTitle("alerts", t("care.notifTitle"), unreadIn(alerts))}
        {tabTitle("messages", t("care.notifMessages"), unreadIn(messages))}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
        <Chip label={t("care.notifAll")} on={filter === "all"} onPress={() => setFilter("all")} />
        <Chip label={t("care.notifUnreadChip")} count={unreadHere} on={filter === "unread"} onPress={() => setFilter("unread")} />
        {tab === "alerts"
          ? chips.map((c) => (
              <Chip
                key={c.kind}
                label={t(c.label)}
                count={unreadIn(alerts.filter((n) => kindOf(n) === c.kind))}
                on={filter === c.kind}
                onPress={() => setFilter(c.kind)}
              />
            ))
          : null}
      </ScrollView>

      <View className="flex-row items-center" style={{ paddingHorizontal: 20, marginTop: 14, marginBottom: 10, minHeight: 28 }}>
        <Text {...COMPACT_TEXT} className="flex-1" style={{ fontSize: 13, color: MUTED }}>
          {items ? t("care.notifUnreadCount", { n: unreadHere }) : ""}
        </Text>
        {unreadAll > 0 ? (
          <Pressable onPress={readAll} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("care.notifMarkAllA11y")} className="flex-row items-center active:opacity-60" style={{ gap: 5 }}>
            <SymbolView name={{ ios: "checkmark", android: "check", web: "check" }} tintColor={BRAND} size={13} weight="bold" />
            <Text {...COMPACT_TEXT} className="font-bold text-white" style={{ fontSize: 13 }}>
              {t("care.notifMarkAll")}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <Text
          {...COMPACT_TEXT}
          accessibilityRole="alert"
          className="text-white"
          style={{ fontSize: 13, marginHorizontal: 20, marginBottom: 10, padding: 12, borderRadius: 14, backgroundColor: tc('rgba(255,107,53,0.14)') }}
        >
          {error}
        </Text>
      ) : null}

      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} showsVerticalScrollIndicator={false}>
        {tab === "alerts" && plan && plan.left > 0 ? (
          <Pressable
            onPress={() => go("/today-plan" as Href)}
            accessibilityRole="button"
            className="flex-row items-center active:opacity-80"
            style={{ marginHorizontal: 20, marginBottom: 12, gap: 12, padding: 14, borderRadius: 20, backgroundColor: tc('rgba(61,220,104,0.10)'), borderWidth: 1, borderColor: tc('rgba(61,220,104,0.25)') }}
          >
            <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: BRAND }}>
              <SymbolView name={{ ios: "checklist", android: "checklist", web: "checklist" }} tintColor={INK} size={18} />
            </View>
            <View className="flex-1">
              <Text {...COMPACT_TEXT} className="font-bold text-white" style={{ fontSize: 14 }}>
                {plan.left === 1 ? t("care.notifPlanLeftOne") : t("care.notifPlanLeft", { n: plan.left })}
              </Text>
              <Text {...COMPACT_TEXT} style={{ fontSize: 12, marginTop: 2, color: MUTED }}>
                {t("care.notifPlanDone", { done: plan.done, total: plan.total })}
              </Text>
            </View>
            <Text {...COMPACT_TEXT} className="font-bold text-white" style={{ fontSize: 14 }}>
              {t("care.notifOpen")}
            </Text>
          </Pressable>
        ) : null}

        {items === null && !error ? (
          <View style={{ paddingHorizontal: 20 }} accessibilityLabel={t("care.notifLoading")} accessibilityRole="progressbar">
            {[0, 1, 2, 3].map((i) => (
              <View key={i} className="flex-row" style={{ gap: 12, paddingVertical: 14 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: tc('rgba(255,255,255,0.06)') }} />
                <View className="flex-1" style={{ gap: 8 }}>
                  <View style={{ height: 10, width: "30%", borderRadius: 5, backgroundColor: tc('rgba(255,255,255,0.06)') }} />
                  <View style={{ height: 12, width: "65%", borderRadius: 6, backgroundColor: tc('rgba(255,255,255,0.08)') }} />
                  <View style={{ height: 10, width: "85%", borderRadius: 5, backgroundColor: tc('rgba(255,255,255,0.05)') }} />
                </View>
              </View>
            ))}
          </View>
        ) : items && shown.length === 0 ? (
          <View className="items-center" style={{ paddingHorizontal: 32, paddingTop: 48 }}>
            <View className="items-center justify-center" style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: tc('rgba(61,220,104,0.12)') }}>
              <SymbolView name={{ ios: "bell.slash", android: "notifications_off", web: "notifications_off" }} tintColor={BRAND} size={26} />
            </View>
            <Text {...COMPACT_TEXT} className="text-center font-bold text-white" style={{ fontSize: 16, marginTop: 14 }}>
              {all.length === 0 ? t("care.notifCaughtUp") : t("care.notifNoneHere")}
            </Text>
            {all.length === 0 ? (
              <Text {...COMPACT_TEXT} className="text-center" style={{ fontSize: 13, lineHeight: 19, marginTop: 4, color: MUTED }}>
                {t("care.notifEmpty")}
              </Text>
            ) : null}
          </View>
        ) : (
          <>
            {grouped.map((g) => (
              <View key={g.key}>
                <Text
                  {...COMPACT_TEXT}
                  accessibilityRole="header"
                  className="font-bold uppercase"
                  style={{ fontSize: 11, letterSpacing: indic ? 0 : 1.2, color: MUTED, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: LINE }}
                >
                  {g.label}
                </Text>
                {g.list.map((n) => {
                  const action = actionOf(n);
                  return (
                    <Row
                      key={n.id}
                      n={n}
                      open={openId === n.id}
                      sender={senderOf(n)}
                      locale={format.locale}
                      onPress={() => press(n)}
                      onAction={
                        action
                          ? {
                              label: action.label,
                              go: () => {
                                seen(n);
                                go(action.href);
                              },
                            }
                          : undefined
                      }
                    />
                  );
                })}
              </View>
            ))}
            {more ? (
              <Pressable onPress={loadOlder} disabled={loadingMore} accessibilityRole="button" className="items-center justify-center active:opacity-60" style={{ minHeight: 52 }}>
                {loadingMore ? (
                  <ActivityIndicator color={BRAND} />
                ) : (
                  <Text {...COMPACT_TEXT} className="font-bold text-white" style={{ fontSize: 13 }}>
                    {t("care.notifOlder")}
                  </Text>
                )}
              </Pressable>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

/**
 * The only place notifications are read: a full page over whatever screen is showing. Rendered once, in the
 * root layout, and opened from Home's bell, from Settings or from a push notification.
 */
export function NotificationsPanel() {
  const { inbox, closeInbox: onClose } = useNotifications();
  const visible = inbox.open;
  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent presentationStyle="fullScreen" onRequestClose={onClose}>
      <StatusBar style={STATUS_BAR} />
      {visible ? <Inbox onClose={onClose} /> : null}
    </Modal>
  );
}
