import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { CommunityPicture } from '@/components/community/community-picture';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { GroupRow } from '@/components/community/group-row';
import { MissionBlock } from '@/components/community/mission-block';
import { Block, GhostButton, Screen } from '@/components/screen';
import { messageFrom } from '@/lib/http';
import { getCommunityDetail, joinMission, leaveMission, leaveOneCommunity, type CommunityDetail } from '@/lib/together-api';
import { useLanguage } from '@/providers/language-provider';
import { tc } from '@/lib/theme';

const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

/**
 * One community: its groups first (each opens its own chat), then what it is about, its house rules and
 * hosts, its missions, and leaving it. Someone invited sees the group names before accepting.
 */
export default function CommunityPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<CommunityDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await getCommunityDetail(id));
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const run = async (key: string, call: () => Promise<CommunityDetail>) => {
    setBusy(key);
    setError(null);
    try {
      setData(await call());
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setBusy(null);
    }
  };

  const leave = async () => {
    setBusy('leave');
    try {
      await leaveOneCommunity(id);
      setLeaving(false);
      // Back to the Community screen.
      router.dismissTo('/community');
    } catch (e) {
      setError(messageFrom(e));
      setLeaving(false);
    } finally {
      setBusy(null);
    }
  };

  const c = data?.community;
  const active = data?.status === 'active';
  const facts = c
    ? [t(c.members === 1 ? 'care.peopleOne' : 'care.peopleMany', { n: c.members }), c.groupCount ? t(c.groupCount === 1 ? 'ch.groupCountOne' : 'ch.groupCountMany', { n: c.groupCount }) : null]
        .filter(Boolean)
        .join(' · ')
    : '';
  const muted = active && !!data?.mutedUntil;

  return (
    <Screen title={c?.name ?? t('ch.community')} error={error}>
      {!data ? (
        error ? null : <ActivityIndicator color={tc('#3ddc68')} style={{ marginTop: 40 }} />
      ) : (
        <>
          <View className="flex-row items-center px-5" style={{ marginTop: 4, gap: 14 }}>
            <CommunityPicture image={c!.image} imageKey={c!.imageKey} size={72} />
            <View className="flex-1">
              <Text {...COMPACT_TEXT} className="text-sm text-muted">
                {facts}
              </Text>
              {c!.hosts.length ? (
                <Text {...COMPACT_TEXT} className="mt-1 text-sm text-muted">
                  {t('ch.hostedBy', { names: c!.hosts.map((h) => h.name).filter(Boolean).join(', ') })}
                </Text>
              ) : null}
            </View>
          </View>

          {data.chat ? (
            <View className="px-5" style={{ marginTop: 14 }}>
              <GroupRow g={data.chat} first onPress={() => router.push({ pathname: '/chat/community', params: { id: data.chat!.id } })} />
            </View>
          ) : null}

          {data.groups.length ? (
            <Block title={t('ch.groupsTitle')}>
              {active ? (
                <>
                  {muted ? (
                    <Text {...COMPACT_TEXT} className="mb-2 text-[13px] leading-5" style={{ color: tc('#ffc857') }}>
                      {t('ch.mutedNote')}
                    </Text>
                  ) : null}
                  {data.groups.map((g, i) => (
                    <GroupRow key={g.id} g={g} first={i === 0} onPress={() => router.push({ pathname: '/chat/community', params: { id: g.id } })} />
                  ))}
                </>
              ) : (
                // Not in yet: the names, so they know what is inside.
                <>
                  {data.groups.map((g) => (
                    <Text key={g.id} {...COMPACT_TEXT} className="py-1 text-[15px] font-semibold text-white">
                      {g.name}
                    </Text>
                  ))}
                  <Text {...COMPACT_TEXT} className="mt-2 text-[13px] leading-5 text-muted">
                    {t('ch.joinToOpen')}
                  </Text>
                </>
              )}
            </Block>
          ) : null}

          {c!.description ? (
            <Block title={t('ch.about')}>
              <Text {...COMPACT_TEXT} className="text-[15px] leading-6 text-white">
                {c!.description}
              </Text>
            </Block>
          ) : null}

          {c!.rules ? (
            <Block title={t('ch.houseRules')}>
              <Text {...COMPACT_TEXT} className="text-[15px] leading-6 text-white">
                {c!.rules}
              </Text>
            </Block>
          ) : null}

          {active ? (
            <>
              {data.missions.length === 0 ? (
                <Block title={t('care.missionsTitle')}>
                  <Text {...COMPACT_TEXT} className="text-sm leading-5 text-muted">
                    {t('care.missionsNone')}
                  </Text>
                </Block>
              ) : (
                data.missions.map((m) => (
                  <MissionBlock
                    key={m.id}
                    m={m}
                    busy={busy === m.id}
                    onJoin={() => void run(m.id, () => joinMission(m.id, 'community'))}
                    onLeave={() => void run(m.id, () => leaveMission(m.id, 'community'))}
                  />
                ))
              )}
              <View className="flex-row px-5" style={{ marginTop: 28 }}>
                <GhostButton label={t('ch.leaveCommunity')} danger onPress={() => setLeaving(true)} />
              </View>
            </>
          ) : null}
        </>
      )}

      <ConfirmSheet
        visible={leaving}
        title={t('ch.leaveQ', { name: c?.name ?? '' })}
        message={t('ch.leaveMsg')}
        confirmLabel={t('care.leave')}
        destructive
        busy={busy === 'leave'}
        onConfirm={() => void leave()}
        onCancel={() => setLeaving(false)}
      />
    </Screen>
  );
}
