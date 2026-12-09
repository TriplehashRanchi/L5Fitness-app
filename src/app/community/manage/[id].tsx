import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { GroupRow } from '@/components/community/group-row';
import { GroupSheet } from '@/components/community/group-sheet';
import { Pill } from '@/components/community/pill';
import { Block, Screen } from '@/components/screen';
import { useDeviceClock } from '@/hooks/use-device-clock';
import {
  approvePerson,
  createCommunityGroup,
  deleteCommunityGroup,
  getStaffGroup,
  moveCommunityGroup,
  mutePerson,
  removePerson,
  updateCommunityGroup,
  type CommunityGroup,
  type GroupInput,
  type GroupPerson,
  type StaffGroupDetail,
} from '@/lib/chat-api';
import { dayLabel, formatTime, getZonedParts, toDayKey } from '@/lib/datetime';
import { messageFrom } from '@/lib/http';
import { useLanguage } from '@/providers/language-provider';
import { tc } from '@/lib/theme';

const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const HAIRLINE = tc('rgba(255,255,255,0.07)');
const BAD = tc('#ff7a7a');
const WARN = tc('#ffc857');

/**
 * For a host dietitian (or the admin) in the app: the community's groups (open each chat; add, change, order
 * and delete groups), the requests to approve, the members (mute, unmute, remove) and the invitations still
 * open (withdraw). Inviting people and the community's settings are in the console.
 */
export default function ManageCommunityScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const { now, format } = useDeviceClock();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<StaffGroupDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [muting, setMuting] = useState<GroupPerson | null>(null);
  const [removing, setRemoving] = useState<GroupPerson | null>(null);
  /** Arranging groups: rows show move and edit buttons instead of opening the chat. */
  const [arranging, setArranging] = useState(false);
  /** The group sheet: 'new', a group being changed, or closed. */
  const [editing, setEditing] = useState<CommunityGroup | 'new' | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<CommunityGroup | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await getStaffGroup(id));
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

  const run = async (key: string, call: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await call();
      await load();
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setBusy(null);
    }
  };

  const saveGroup = async (g: GroupInput) => {
    setBusy('group');
    setSheetError(null);
    try {
      if (editing === 'new') await createCommunityGroup(id, g);
      else if (editing) await updateCommunityGroup(id, editing.id, g);
      setEditing(null);
      await load();
    } catch (e) {
      setSheetError(messageFrom(e));
    } finally {
      setBusy(null);
    }
  };
  const move = (g: CommunityGroup, step: -1 | 1) =>
    void run(`mv:${g.id}`, async () => {
      const out = await moveCommunityGroup(id, g.id, step);
      setData((d) => (d ? { ...d, groups: out.groups } : d));
    });

  const nameOf = (p: GroupPerson) => p.displayName || p.name || p.email || '—';
  const when = (iso: string) => {
    const at = new Date(iso);
    const today = toDayKey(getZonedParts(now, format.timeZone));
    const day = toDayKey(getZonedParts(at, format.timeZone));
    return day === today ? formatTime(at, format) : `${dayLabel(day, today, format.locale)} ${formatTime(at, format)}`;
  };
  /** A mute still running; one "until unmuted" is far in the future. */
  const mutedNote = (p: GroupPerson) => {
    if (!p.mutedUntil) return null;
    const at = new Date(p.mutedUntil).getTime();
    if (Number.isNaN(at) || at - now.getTime() > 10 * 365 * 24 * 3_600_000) return t('ch.mutedOpen');
    return at > now.getTime() ? t('ch.mutedUntil', { time: when(p.mutedUntil) }) : null;
  };

  const c = data?.community;
  const requests = data?.people.filter((p) => p.status === 'requested') ?? [];
  const active = data?.people.filter((p) => p.status === 'active') ?? [];
  const invited = data?.people.filter((p) => p.status === 'invited') ?? [];
  const mode = c ? (c.joinMode === 'open' ? t('ch.modeOpen') : c.joinMode === 'request' ? t('ch.modeRequest') : t('ch.modeInvite')) : '';

  const Person = ({ p, first, children, notes }: { p: GroupPerson; first: boolean; children: React.ReactNode; notes?: (string | null)[] }) => (
    <View className="flex-row items-center" style={{ gap: 12, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: HAIRLINE }}>
      <Avatar name={nameOf(p)} image={p.image} size={40} />
      <View className="flex-1">
        <Text {...COMPACT_TEXT} numberOfLines={1} className="text-base font-bold text-white">
          {nameOf(p)}
        </Text>
        {p.displayName && p.name && p.name !== p.displayName ? (
          <Text {...COMPACT_TEXT} numberOfLines={1} className="text-xs text-muted">
            {p.name}
          </Text>
        ) : null}
        {(notes ?? []).filter(Boolean).map((n, i) => (
          <Text key={i} {...COMPACT_TEXT} className="mt-0.5 text-xs font-semibold" style={{ color: WARN }}>
            {n}
          </Text>
        ))}
      </View>
      <View style={{ gap: 6 }}>{children}</View>
    </View>
  );

  return (
    <Screen title={c?.name ?? t('ch.manage')} error={error}>
      {!data ? (
        error ? null : <ActivityIndicator color={tc('#3ddc68')} style={{ marginTop: 40 }} />
      ) : (
        <>
          <View className="px-5" style={{ marginTop: 4 }}>
            <Text {...COMPACT_TEXT} className="text-sm text-muted">
              {[mode, t('ch.members', { n: c!.members })].join(' · ')}
            </Text>
          </View>

          {data.chat ? (
            <View className="px-5" style={{ marginTop: 14 }}>
              <GroupRow g={data.chat} first onPress={() => router.push({ pathname: '/chat/community', params: { id: data.chat!.id } })} />
            </View>
          ) : null}

          <Block title={t('ch.groupsTitle')} status={data.groups.length ? String(data.groups.length) : null}>
            {data.groups.length === 0 ? (
              <Text {...COMPACT_TEXT} className="text-sm text-muted">
                {t('ch.groupsEmpty')}
              </Text>
            ) : arranging ? (
              data.groups.map((g, i) => (
                <View key={g.id} className="flex-row items-center" style={{ gap: 8, paddingVertical: 10, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: HAIRLINE }}>
                  <View className="flex-1">
                    <Text {...COMPACT_TEXT} numberOfLines={1} className="text-base font-bold text-white">
                      {g.name}
                    </Text>
                    <Text {...COMPACT_TEXT} numberOfLines={1} className="text-xs text-muted">
                      {g.chatMode === 'staff' ? t('ch.writeTeam') : t('ch.writeEveryone')}
                    </Text>
                  </View>
                  {(
                    [
                      [-1, 'chevron.up', 'keyboard_arrow_up', t('ch.moveUp'), i === 0],
                      [1, 'chevron.down', 'keyboard_arrow_down', t('ch.moveDown'), i === data.groups.length - 1],
                    ] as const
                  ).map(([step, ios, android, label, off]) => (
                    <Pressable
                      key={step}
                      onPress={() => move(g, step)}
                      disabled={off || !!busy}
                      accessibilityRole="button"
                      accessibilityLabel={`${label}: ${g.name}`}
                      accessibilityState={{ disabled: off || !!busy }}
                      className="h-11 w-11 items-center justify-center rounded-full border border-white-a15 active:opacity-70"
                      style={{ opacity: off ? 0.35 : 1 }}>
                      <SymbolView name={{ ios, android, web: android }} tintColor={tc('#ffffff')} size={18} />
                    </Pressable>
                  ))}
                  <Pill
                    quiet
                    label={t('ch.edit')}
                    onPress={() => {
                      setSheetError(null);
                      setEditing(g);
                    }}
                  />
                </View>
              ))
            ) : (
              data.groups.map((g, i) => <GroupRow key={g.id} g={g} first={i === 0} onPress={() => router.push({ pathname: '/chat/community', params: { id: g.id } })} />)
            )}
            <View className="mt-4 flex-row flex-wrap" style={{ gap: 8 }}>
              <Pill
                label={t('ch.addGroup')}
                onPress={() => {
                  setSheetError(null);
                  setEditing('new');
                }}
              />
              {data.groups.length ? <Pill quiet label={arranging ? t('ch.done') : t('ch.edit')} onPress={() => setArranging((a) => !a)} /> : null}
            </View>
          </Block>

          <Block title={t('ch.requests')} status={requests.length ? String(requests.length) : null}>
            {requests.length === 0 ? (
              <Text {...COMPACT_TEXT} className="text-sm text-muted">
                {t('ch.requestsNone')}
              </Text>
            ) : (
              requests.map((p, i) => (
                <Person key={p.memberId} p={p} first={i === 0}>
                  <Pill label={t('ch.approve')} busy={busy === `a:${p.memberId}`} disabled={c!.capacity != null && c!.members >= c!.capacity} onPress={() => void run(`a:${p.memberId}`, () => approvePerson(id, p.memberId))} />
                  <Pill quiet label={t('ch.decline')} busy={busy === `r:${p.memberId}`} onPress={() => void run(`r:${p.memberId}`, () => removePerson(id, p.memberId))} />
                </Person>
              ))
            )}
          </Block>

          <Block title={t('ch.membersTitle')} status={active.length ? String(active.length) : null}>
            {active.length === 0 ? (
              <Text {...COMPACT_TEXT} className="text-sm text-muted">
                {t('ch.membersNone')}
              </Text>
            ) : (
              active.map((p, i) => {
                const muted = mutedNote(p);
                return (
                  <Person key={p.memberId} p={p} first={i === 0} notes={[muted, p.fits ? null : t('ch.notFit')]}>
                    {muted ? (
                      <Pill quiet label={t('ch.unmute')} busy={busy === `m:${p.memberId}`} onPress={() => void run(`m:${p.memberId}`, () => mutePerson(id, p.memberId, null))} />
                    ) : (
                      <Pill quiet label={t('ch.mute')} busy={busy === `m:${p.memberId}`} onPress={() => setMuting(p)} />
                    )}
                    <Pill quiet danger label={t('ch.remove')} onPress={() => setRemoving(p)} />
                  </Person>
                );
              })
            )}
          </Block>

          {invited.length ? (
            <Block title={t('ch.invitedTitle')} status={String(invited.length)}>
              {invited.map((p, i) => (
                <Person key={p.memberId} p={p} first={i === 0} notes={[p.invitedBy ? t('ch.invitedBy', { name: p.invitedBy }) : null]}>
                  <Pill quiet label={t('ch.withdraw')} busy={busy === `r:${p.memberId}`} onPress={() => void run(`r:${p.memberId}`, () => removePerson(id, p.memberId))} />
                </Person>
              ))}
            </Block>
          ) : null}

          <Text {...COMPACT_TEXT} className="px-5 pt-6 text-center text-xs text-muted">
            {t('ch.consoleNote')}
          </Text>
        </>
      )}

      {/* How long to mute for. */}
      <Modal visible={!!muting} transparent animationType="fade" onRequestClose={() => setMuting(null)}>
        <View className="flex-1 items-center justify-center bg-black-a70 px-6">
          <View accessibilityViewIsModal className="w-full max-w-[420px] rounded-3xl bg-card p-6">
            <Text {...COMPACT_TEXT} accessibilityRole="header" className="text-lg font-black text-white">
              {muting ? t('ch.muteQ', { name: nameOf(muting) }) : ''}
            </Text>
            <Text {...COMPACT_TEXT} className="mt-2 text-sm leading-5 text-muted">
              {t('ch.muteMsg')}
            </Text>
            <View className="mt-5" style={{ gap: 10 }}>
              {(
                [
                  [24, t('ch.mute24')],
                  [24 * 7, t('ch.mute7')],
                  [0, t('ch.muteForever')],
                ] as const
              ).map(([hours, label]) => (
                <Pressable
                  key={hours}
                  disabled={!!busy}
                  onPress={() => {
                    const p = muting!;
                    setMuting(null);
                    void run(`m:${p.memberId}`, () => mutePerson(id, p.memberId, hours));
                  }}
                  accessibilityRole="button"
                  className="min-h-12 items-center justify-center rounded-full border border-white-a15 active:opacity-70">
                  <Text {...COMPACT_TEXT} className="font-bold text-white">
                    {label}
                  </Text>
                </Pressable>
              ))}
              <Pressable onPress={() => setMuting(null)} accessibilityRole="button" className="min-h-12 items-center justify-center active:opacity-70">
                <Text {...COMPACT_TEXT} className="font-bold" style={{ color: BAD }}>
                  {t('common.cancel')}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <GroupSheet
        key={editing === 'new' ? 'new' : (editing?.id ?? 'closed')}
        visible={!!editing}
        initial={editing && editing !== 'new' ? { name: editing.name, description: editing.description, chatMode: editing.chatMode } : null}
        busy={busy === 'group'}
        error={sheetError}
        onSave={(g) => void saveGroup(g)}
        onDelete={
          editing && editing !== 'new'
            ? () => {
                setDeleting(editing);
                setEditing(null);
              }
            : undefined
        }
        onCancel={() => setEditing(null)}
      />

      <ConfirmSheet
        visible={!!deleting}
        title={deleting ? t('ch.deleteGroupQ', { name: deleting.name }) : ''}
        message={t('ch.deleteGroupMsg')}
        confirmLabel={t('ch.delete')}
        destructive
        busy={!!deleting && busy === `dg:${deleting.id}`}
        onConfirm={() => {
          const g = deleting!;
          void run(`dg:${g.id}`, () => deleteCommunityGroup(id, g.id)).then(() => setDeleting(null));
        }}
        onCancel={() => setDeleting(null)}
      />

      <ConfirmSheet
        visible={!!removing}
        title={removing ? t('ch.removeQ', { name: nameOf(removing) }) : ''}
        message={t('ch.removeMsg')}
        confirmLabel={t('ch.remove')}
        destructive
        busy={!!removing && busy === `r:${removing.memberId}`}
        onConfirm={() => {
          const p = removing!;
          void run(`r:${p.memberId}`, () => removePerson(id, p.memberId)).then(() => setRemoving(null));
        }}
        onCancel={() => setRemoving(null)}
      />
    </Screen>
  );
}
