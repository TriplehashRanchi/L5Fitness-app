import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { ChatRow } from '@/components/chat/chat-row';
import { CommunityPicture } from '@/components/community/community-picture';
import { GroupRow } from '@/components/community/group-row';
import { MissionBlock } from '@/components/community/mission-block';
import { Pill } from '@/components/community/pill';
import { NameSheet } from '@/components/community/name-sheet';
import { Block, Screen } from '@/components/screen';
import { messageFrom } from '@/lib/http';
import type { Translate } from '@/lib/i18n';
import {
  acceptCommunity,
  declineCommunity,
  getCommunity,
  joinCommunity,
  joinMission,
  leaveMission,
  type CommunityHub,
  type CommunityLast,
  type MyCommunity,
} from '@/lib/together-api';
import { useLanguage } from '@/providers/language-provider';
import { tc } from '@/lib/theme';

const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const HAIRLINE = tc('rgba(255,255,255,0.07)');
/** How many communities to join show before "See all". */
const FIND_SHOWN = 3;

/** "General · You: …", "Recipes · Anu: …": the last thing said in a community, and in which of its groups. */
function lastLine(last: CommunityLast, t: Translate) {
  const who = last.mine ? null : last.from === 'admin' ? t('ch.staffTeam') : (last.name ?? t('ch.formerMember'));
  const line = who ? t('ch.someone', { name: who, text: last.body }) : t('ch.you', { text: last.body });
  return last.group ? t('ch.inGroup', { group: last.group, text: line }) : line;
}

/** One line of a list: name, a few words under it, and actions on the right. Plain, with a hairline above. */
function Line({ title, lines, children, first, image, imageKey }: { title: string; lines: (string | null | undefined)[]; children?: React.ReactNode; first?: boolean; image?: string | null; imageKey?: string | null }) {
  const { language } = useLanguage();
  const shown = lines.filter(Boolean) as string[];
  return (
    <View className="flex-row items-center" style={{ gap: 12, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: HAIRLINE }}>
      <CommunityPicture image={image} imageKey={imageKey} size={44} />
      <View className="flex-1">
        <Text {...COMPACT_TEXT} numberOfLines={2} className="text-base font-bold text-white">
          {title}
        </Text>
        {shown.map((l, i) => (
          <Text key={i} {...COMPACT_TEXT} numberOfLines={language === 'en' ? 2 : 3} className="mt-0.5 text-[13px] leading-5 text-muted">
            {l}
          </Text>
        ))}
      </View>
      {children ? <View style={{ gap: 8 }}>{children}</View> : null}
    </View>
  );
}

/**
 * One community the member is in, as WhatsApp shows it: its picture and name with the last message of its own
 * chat (a tap opens that chat), then any groups added to it, each its own chat.
 */
function CommunityBlock({ c, first, facts, onOpen, onChat }: { c: MyCommunity; first: boolean; facts: string; onOpen: () => void; onChat: (gid: string) => void }) {
  const { t } = useLanguage();
  const last = c.chat?.last;
  const sub = last ? lastLine({ ...last, name: last.name ?? null }, t) : facts;
  const unread = c.chat?.unread ?? 0;
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: HAIRLINE }}>
      <ChatRow
        first
        title={c.name}
        subtitle={sub}
        at={last?.createdAt}
        unread={unread}
        label={`${c.name}. ${sub}${unread ? `. ${t('ch.unread', { n: unread })}` : ''}`}
        // Without its chat (an older server), the community's page.
        onPress={c.chat ? () => onChat(c.chat!.id) : onOpen}
        picture={<CommunityPicture image={c.image} imageKey={c.imageKey} size={52} />}
      />
      {c.groups?.length ? (
        <View style={{ paddingLeft: 24 }}>
          {c.groups.map((g) => (
            <GroupRow key={g.id} g={g} size={40} onPress={() => onChat(g.id)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

type Pending = { kind: 'join' | 'accept'; id: string };

/**
 * Community, kept spare: invitations, the communities this member is in (with their groups), requests waiting
 * for a host, a few they could join (the admin decides who sees which), and the missions open to everyone.
 * Their community name is changed from Profile.
 */
export default function CommunityScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const [hub, setHub] = useState<CommunityHub | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  /** Joining or accepting that first needs a name (and the agreement). */
  const [asking, setAsking] = useState<Pending | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setHub(await getCommunity());
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const run = async (key: string, call: () => Promise<CommunityHub | void>) => {
    setBusy(key);
    setError(null);
    try {
      const next = await call();
      if (next) setHub(next);
      else await load();
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setBusy(null);
    }
  };

  const needsName = !hub?.profile || !hub.consentGranted;
  const go = (p: Pending) => {
    if (needsName) {
      setSheetError(null);
      setAsking(p);
      return;
    }
    void run(p.id, () => (p.kind === 'join' ? joinCommunity(p.id) : acceptCommunity(p.id)));
  };

  /** The name sheet, when joining for the first time (changing it later is in Profile). */
  const submitName = async (name: string) => {
    if (!asking) return;
    setBusy('name');
    setSheetError(null);
    try {
      const as = { displayName: name, agree: true };
      setHub(await (asking.kind === 'join' ? joinCommunity(asking.id, as) : acceptCommunity(asking.id, as)));
      setAsking(null);
    } catch (e) {
      setSheetError(messageFrom(e));
    } finally {
      setBusy(null);
    }
  };

  /** A community opens its page: its groups (each a chat), what it is about, its missions. */
  const openCommunity = (c: MyCommunity) => router.push({ pathname: '/community/[id]', params: { id: c.id } });

  const membersOf = (n: number) => t(n === 1 ? 'care.peopleOne' : 'care.peopleMany', { n });

  return (
    <Screen
      title={t('profile.community')}
      error={error}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}>
      {!hub ? (
        error ? null : <ActivityIndicator color={tc('#3ddc68')} style={{ marginTop: 40 }} />
      ) : (
        <>
          {hub.invitations.length ? (
            <Block title={t('ch.invitations')}>
              {hub.invitations.map((c, i) => (
                <Line key={c.id} first={i === 0} image={c.image} imageKey={c.imageKey} title={c.name} lines={[c.invitedBy ? t('ch.invitedBy', { name: c.invitedBy }) : t('ch.invitedYou'), membersOf(c.members)]}>
                  <Pill label={t('ch.accept')} busy={busy === c.id} disabled={c.full} onPress={() => go({ kind: 'accept', id: c.id })} />
                  <Pill quiet label={t('ch.decline')} busy={busy === `d:${c.id}`} onPress={() => void run(`d:${c.id}`, () => declineCommunity(c.id))} />
                </Line>
              ))}
            </Block>
          ) : null}

          <Block>
            {hub.communities.length === 0 ? (
              <Text {...COMPACT_TEXT} className="text-sm leading-5 text-muted">
                {t('ch.yoursNone')}
              </Text>
            ) : (
              hub.communities.map((c, i) => (
                <CommunityBlock
                  key={c.id}
                  c={c}
                  first={i === 0}
                  facts={membersOf(c.members)}
                  onOpen={() => openCommunity(c)}
                  onChat={(gid) => router.push({ pathname: '/chat/community', params: { id: gid } })}
                />
              ))
            )}
          </Block>

          {hub.requested.length ? (
            <Block title={t('ch.waiting')}>
              {hub.requested.map((c, i) => (
                <Line key={c.id} first={i === 0} image={c.image} imageKey={c.imageKey} title={c.name} lines={[t('ch.waitingNote')]}>
                  <Pill quiet label={t('ch.cancelRequest')} busy={busy === `d:${c.id}`} onPress={() => void run(`d:${c.id}`, () => declineCommunity(c.id))} />
                </Line>
              ))}
            </Block>
          ) : null}

          {hub.discover.length ? (
            <Block title={t('ch.find')}>
              {(showAll ? hub.discover : hub.discover.slice(0, FIND_SHOWN)).map((c, i) => (
                <Line key={c.id} first={i === 0} image={c.image} imageKey={c.imageKey} title={c.name} lines={[membersOf(c.members)]}>
                  {c.full && c.joinMode === 'open' ? (
                    <Pill label={t('ch.full')} disabled onPress={() => {}} />
                  ) : (
                    <Pill label={c.joinMode === 'request' ? t('ch.askToJoin') : t('ch.join')} busy={busy === c.id} onPress={() => go({ kind: 'join', id: c.id })} />
                  )}
                </Line>
              ))}
              {!showAll && hub.discover.length > FIND_SHOWN ? (
                <Pressable onPress={() => setShowAll(true)} accessibilityRole="button" className="min-h-11 items-center justify-center active:opacity-70">
                  <Text {...COMPACT_TEXT} className="text-sm font-bold text-white">
                    {t('ch.showAll', { n: hub.discover.length })}
                  </Text>
                </Pressable>
              ) : null}
            </Block>
          ) : null}

          {hub.missions.length ? (
            <>
              <Text {...COMPACT_TEXT} accessibilityRole="header" className="px-5 pt-8 text-lg font-black text-white">
                {t('ch.everyoneMissions')}
              </Text>
              {hub.missions.map((m) => (
                <MissionBlock key={m.id} m={m} busy={busy === m.id} onJoin={() => void run(m.id, () => joinMission(m.id))} onLeave={() => void run(m.id, () => leaveMission(m.id))} />
              ))}
            </>
          ) : null}
        </>
      )}

      <NameSheet
        key={asking ? `${asking.kind}:${asking.id}` : 'closed'}
        visible={!!asking}
        initial={hub?.profile?.displayName ?? hub?.suggestedName ?? ''}
        title={t('ch.nameTitle')}
        confirmLabel={t('care.communityAgree')}
        needAgree={!!asking && !hub?.consentGranted}
        busy={busy === 'name'}
        error={sheetError}
        onSubmit={(name) => void submitName(name)}
        onCancel={() => setAsking(null)}
      />
    </Screen>
  );
}
