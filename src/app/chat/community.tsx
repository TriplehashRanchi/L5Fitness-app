import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatThread } from '@/components/chat/chat-thread';
import { CommunityPicture } from '@/components/community/community-picture';
import { DisplayText } from '@/components/display-text';
import { useDeviceClock } from '@/hooks/use-device-clock';
import {
  deleteGroupMessage,
  blockWriter,
  deleteMyGroupMessage,
  getGroupChat,
  getMyGroupChat,
  reportMessage,
  sendGroupMessage,
  sendMyGroupMessage,
  type CannotWrite,
  type ChatMessage,
  type ChatWindow,
  type GroupInfo,
  type ReportReason,
} from '@/lib/chat-api';
import { dayLabel, formatTime, getZonedParts, toDayKey } from '@/lib/datetime';
import { ApiError } from '@/lib/http';
import { goBack } from '@/lib/navigation';
import { useLanguage } from '@/providers/language-provider';
import { useProfile } from '@/providers/profile-provider';
import { tc, STATUS_BAR } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
/** A mute "until unmuted" is stored as a time this far away. */
const FOREVER_MS = 50 * 365 * 24 * 3_600_000;

/**
 * One group's chat, inside a community (`id` is the group). A member opens the groups of communities they are
 * in; a dietitian those of communities they host; the admin any. Staff write as staff and can remove any
 * message; a member can remove their own. Where the member may not write (a group only the team writes in, or
 * they are muted) the box gives way to a short note. The header leads to the community.
 */
export default function CommunityChatScreen() {
  const { t, language } = useLanguage();
  const indic = language !== 'en';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { role } = useProfile();
  const { now, format } = useDeviceClock();
  const { id } = useLocalSearchParams<{ id: string }>();
  const staff = role !== 'member';
  const [group, setGroup] = useState<GroupInfo | null>(null);
  const [cannotWrite, setCannotWrite] = useState<CannotWrite>(null);
  const [mutedUntil, setMutedUntil] = useState<string | null>(null);
  const [gone, setGone] = useState(false);

  const load = useCallback(
    async (window?: ChatWindow) => {
      try {
        const page = staff ? await getGroupChat(id, window) : await getMyGroupChat(id, window);
        if (page.group) setGroup(page.group);
        setCannotWrite(page.cannotWrite ?? null);
        setMutedUntil(page.mutedUntil ?? null);
        setGone(false);
        return page;
      } catch (e) {
        // Left (or taken out of) the community, or the group was removed, while the chat was open.
        if (e instanceof ApiError && e.status === 404) setGone(true);
        throw e;
      }
    },
    [staff, id]
  );
  const send = useCallback((body: string, clientId: string) => (staff ? sendGroupMessage(id, body, clientId) : sendMyGroupMessage(id, body, clientId)), [staff, id]);
  const canDelete = useCallback((m: ChatMessage) => staff || m.mine, [staff]);
  const onDelete = useCallback((m: ChatMessage) => (staff ? deleteGroupMessage(m.id) : deleteMyGroupMessage(m.id)), [staff]);
  const onReport = useCallback((m: ChatMessage, reason: ReportReason) => reportMessage(m.id, reason).then(() => undefined), []);
  const onBlock = useCallback((m: ChatMessage) => blockWriter(m.id).then(() => undefined), []);
  /** To the community this group is in: its page for a member, managing it for staff. */
  const openAbout = () => {
    if (!group) return;
    const params = { id: group.communityId };
    if (staff) router.push({ pathname: '/community/manage/[id]', params });
    else router.push({ pathname: '/community/[id]', params });
  };

  /** "until 18:30" today, otherwise the day and time. */
  const until = (iso: string) => {
    const at = new Date(iso);
    const today = toDayKey(getZonedParts(now, format.timeZone));
    const day = toDayKey(getZonedParts(at, format.timeZone));
    return day === today ? formatTime(at, format) : `${dayLabel(day, today, format.locale)} ${formatTime(at, format)}`;
  };
  const readOnlyNote =
    cannotWrite === 'staff'
      ? t('ch.readOnlyStaff')
      : cannotWrite === 'muted'
        ? mutedUntil && new Date(mutedUntil).getTime() - now.getTime() < FOREVER_MS
          ? t('ch.readOnlyMuted', { time: until(mutedUntil) })
          : t('ch.readOnlyMutedOpen')
        : null;

  const top = insets.top + 8;
  const back = (
    <Pressable onPress={() => goBack(router)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.back')} className="h-11 w-11 items-center justify-center active:opacity-60">
      <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} tintColor={tc('white')} size={18} />
    </Pressable>
  );

  return (
    <View className="flex-1" style={{ backgroundColor: tc('#000000') }}>
      <StatusBar style={STATUS_BAR} />
      {gone && !staff ? (
        <View className="flex-1 px-4" style={{ paddingTop: top, paddingBottom: insets.bottom }}>
          {back}
          <View className="flex-1 items-center justify-center px-6">
            <SymbolView name={{ ios: 'person.3.fill', android: 'groups', web: 'groups' }} tintColor={BRAND} size={44} />
            <DisplayText {...COMPACT_TEXT} className="mt-5 text-center text-[26px] leading-8 tracking-tight text-white" style={indic ? { lineHeight: 38 } : undefined}>
              {t('ch.notJoinedTitle')}
            </DisplayText>
            <Text {...COMPACT_TEXT} className="mt-2 text-center text-[15px] leading-6 text-muted">
              {t('ch.notJoinedText')}
            </Text>
            <Pressable onPress={() => router.replace('/community')} accessibilityRole="button" className="mt-6 min-h-12 justify-center rounded-full bg-white px-7 active:opacity-80">
              <Text {...COMPACT_TEXT} className="text-base font-bold text-ink">
                {t('ch.joinGroup')}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <ChatThread
          role={staff ? 'dietitian' : 'member'}
          group
          note={cannotWrite ? undefined : t('ch.groupNote')}
          load={load}
          send={send}
          canDelete={canDelete}
          onDelete={onDelete}
          onReport={staff ? undefined : onReport}
          onBlock={staff ? undefined : onBlock}
          readOnlyNote={readOnlyNote}
          bottomInset={insets.bottom}
          emptyTitle={t('ch.groupEmpty')}
          emptyText={cannotWrite === 'staff' ? t('ch.readOnlyStaff') : t('ch.groupEmptyText')}
          header={() => (
            <View className="flex-row items-center px-4" style={{ gap: 8, paddingTop: top, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: tc('rgba(255,255,255,0.07)') }}>
              {back}
              <Pressable
                onPress={openAbout}
                disabled={!group}
                accessibilityRole="button"
                accessibilityLabel={group ? (staff ? `${t('ch.manage')}: ${group.communityName}` : t('ch.aboutA11y', { name: group.communityName })) : undefined}
                className="flex-1 flex-row items-center active:opacity-70"
                style={{ gap: 10 }}>
                {group ? <CommunityPicture image={group.communityImage} imageKey={group.communityImageKey} size={40} /> : null}
                <View className="flex-1">
                  {group ? (
                    <>
                      <DisplayText {...COMPACT_TEXT} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit={indic} className="text-[22px] leading-7 tracking-tight text-white" style={indic ? { lineHeight: 32 } : undefined}>
                        {group.name}
                      </DisplayText>
                      <Text {...COMPACT_TEXT} numberOfLines={1} className="text-xs text-muted">
                        {[group.main ? null : group.communityName, t('ch.members', { n: group.members }), group.chatMode === 'staff' ? t('ch.teamPosts') : null].filter(Boolean).join(' · ')}
                      </Text>
                    </>
                  ) : (
                    <ActivityIndicator color={BRAND} style={{ alignSelf: 'flex-start' }} />
                  )}
                </View>
                {group ? (
                  staff ? (
                    <Text {...COMPACT_TEXT} className="text-sm font-bold text-white">
                      {t('ch.manage')}
                    </Text>
                  ) : (
                    <SymbolView name={{ ios: 'info.circle', android: 'info', web: 'info' }} tintColor={tc('#8fa396')} size={20} />
                  )
                ) : null}
              </Pressable>
            </View>
          )}
        />
      )}
    </View>
  );
}
