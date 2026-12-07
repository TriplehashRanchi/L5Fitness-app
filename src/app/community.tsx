import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { ChatRow, SymbolPicture } from '@/components/chat/chat-row';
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
  setCommunityName,
  type CommunityHub,
  type CommunityLast,
  type MyCommunity,
} from '@/lib/together-api';
import { useLanguage } from '@/providers/language-provider';

const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const HAIRLINE = 'rgba(255,255,255,0.07)';
const GROUP_ICON = { ios: 'person.3.fill', android: 'groups', web: 'groups' } as const;

/** "General · You: …", "Recipes · Anu: …": the last thing said in a community, and in which of its groups. */
function lastLine(last: CommunityLast, t: Translate) {
  const who = last.mine ? null : last.from === 'admin' ? t('ch.staffTeam') : (last.name ?? t('ch.formerMember'));
  const line = who ? t('ch.someone', { name: who, text: last.body }) : t('ch.you', { text: last.body });
  return last.group ? t('ch.inGroup', { group: last.group, text: line }) : line;
}

/** One line of a list: name, a few words under it, and actions on the right. Plain, with a hairline above. */
function Line({ title, lines, children, first }: { title: string; lines: (string | null | undefined)[]; children?: React.ReactNode; first?: boolean }) {
  const { language } = useLanguage();
  const shown = lines.filter(Boolean) as string[];
  return (
    <View className="flex-row items-center" style={{ gap: 12, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: HAIRLINE }}>
      <SymbolPicture name={GROUP_ICON} size={44} />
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

type Pending = { kind: 'join' | 'accept'; id: string };

/**
 * Community: the communities this member is in (each opens its page with its groups), invitations, requests waiting for a host,
 * the communities they could join (the admin decides who sees which), their community name, and the
 * missions open to everyone. Only that name and counts of actions are ever shown to others.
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
  const [editingName, setEditingName] = useState(false);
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

  /** The name sheet: joining for the first time, or changing the name. */
  const submitName = async (name: string) => {
    setBusy('name');
    setSheetError(null);
    try {
      if (asking) {
        const as = { displayName: name, agree: true };
        setHub(await (asking.kind === 'join' ? joinCommunity(asking.id, as) : acceptCommunity(asking.id, as)));
        setAsking(null);
      } else {
        await setCommunityName(name, true);
        setEditingName(false);
        await load();
      }
    } catch (e) {
      setSheetError(messageFrom(e));
    } finally {
      setBusy(null);
    }
  };

  /** A community opens its page: its groups (each a chat), what it is about, its missions. */
  const openCommunity = (c: MyCommunity) => router.push({ pathname: '/community/[id]', params: { id: c.id } });

  const membersOf = (n: number) => t(n === 1 ? 'care.peopleOne' : 'care.peopleMany', { n });
  const groupsOf = (c: { groupCount: number }) => (c.groupCount ? t(c.groupCount === 1 ? 'ch.groupCountOne' : 'ch.groupCountMany', { n: c.groupCount }) : null);

  return (
    <Screen
      title={t('profile.community')}
      intro={t('ch.hubIntro')}
      error={error}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}>
      {!hub ? (
        error ? null : <ActivityIndicator color="#3ddc68" style={{ marginTop: 40 }} />
      ) : (
        <>
          {hub.invitations.length ? (
            <Block title={t('ch.invitations')}>
              {hub.invitations.map((c, i) => (
                <Line key={c.id} first={i === 0} title={c.name} lines={[c.invitedBy ? t('ch.invitedBy', { name: c.invitedBy }) : t('ch.invitedYou'), c.description, [membersOf(c.members), groupsOf(c)].filter(Boolean).join(' · ')]}>
                  <Pill label={t('ch.accept')} busy={busy === c.id} disabled={c.full} onPress={() => go({ kind: 'accept', id: c.id })} />
                  <Pill quiet label={t('ch.decline')} busy={busy === `d:${c.id}`} onPress={() => void run(`d:${c.id}`, () => declineCommunity(c.id))} />
                </Line>
              ))}
            </Block>
          ) : null}

          <Block title={t('ch.yours')}>
            {hub.communities.length === 0 ? (
              <Text {...COMPACT_TEXT} className="text-sm leading-5 text-muted">
                {t('ch.yoursNone')}
              </Text>
            ) : (
              hub.communities.map((c, i) => {
                const sub = c.last ? lastLine(c.last, t) : [membersOf(c.members), groupsOf(c)].filter(Boolean).join(' · ');
                return (
                  <ChatRow
                    key={c.id}
                    first={i === 0}
                    title={c.name}
                    subtitle={sub}
                    at={c.last?.createdAt}
                    unread={c.unread}
                    label={`${c.name}. ${sub}${c.unread ? `. ${t('ch.unread', { n: c.unread })}` : ''}`}
                    onPress={() => openCommunity(c)}
                    picture={<SymbolPicture name={GROUP_ICON} />}
                  />
                );
              })
            )}
          </Block>

          {hub.requested.length ? (
            <Block title={t('ch.waiting')}>
              {hub.requested.map((c, i) => (
                <Line key={c.id} first={i === 0} title={c.name} lines={[t('ch.waitingNote')]}>
                  <Pill quiet label={t('ch.cancelRequest')} busy={busy === `d:${c.id}`} onPress={() => void run(`d:${c.id}`, () => declineCommunity(c.id))} />
                </Line>
              ))}
            </Block>
          ) : null}

          <Block title={t('ch.find')}>
            {hub.discover.length === 0 ? (
              <Text {...COMPACT_TEXT} className="text-sm leading-5 text-muted">
                {t('ch.findNone')}
              </Text>
            ) : (
              hub.discover.map((c, i) => (
                <Line
                  key={c.id}
                  first={i === 0}
                  title={c.name}
                  lines={[c.description, [membersOf(c.members), groupsOf(c)].filter(Boolean).join(' · '), c.joinMode === 'request' ? t('ch.needsApproval') : null]}>
                  {c.full && c.joinMode === 'open' ? (
                    <Pill label={t('ch.full')} disabled onPress={() => {}} />
                  ) : (
                    <Pill label={c.joinMode === 'request' ? t('ch.askToJoin') : t('ch.join')} busy={busy === c.id} onPress={() => go({ kind: 'join', id: c.id })} />
                  )}
                </Line>
              ))
            )}
          </Block>

          {hub.profile ? (
            <Block title={t('ch.yourName')}>
              <View className="flex-row items-center" style={{ gap: 12 }}>
                <View className="flex-1">
                  <Text {...COMPACT_TEXT} className="text-lg font-bold text-white">
                    {hub.profile.displayName}
                  </Text>
                  <Text {...COMPACT_TEXT} className="mt-0.5 text-[13px] leading-5 text-muted">
                    {t('ch.yourNameNote')}
                  </Text>
                </View>
                <Pill
                  quiet
                  label={t('ch.edit')}
                  onPress={() => {
                    setSheetError(null);
                    setEditingName(true);
                  }}
                />
              </View>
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
        key={asking ? `${asking.kind}:${asking.id}` : editingName ? 'edit' : 'closed'}
        visible={!!asking || editingName}
        initial={hub?.profile?.displayName ?? hub?.suggestedName ?? ''}
        title={asking ? t('ch.nameTitle') : t('ch.yourName')}
        confirmLabel={asking ? t('care.communityAgree') : t('ch.save')}
        needAgree={!!asking && !hub?.consentGranted}
        busy={busy === 'name'}
        error={sheetError}
        onSubmit={(name) => void submitName(name)}
        onCancel={() => {
          setAsking(null);
          setEditingName(false);
        }}
      />
    </Screen>
  );
}
