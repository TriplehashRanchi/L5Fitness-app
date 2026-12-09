import { Text, View } from 'react-native';

import { Block, GhostButton, PrimaryButton } from '@/components/screen';
import { splitHighlight } from '@/lib/i18n';
import { missionWords, type Mission } from '@/lib/together-api';
import { useLanguage } from '@/providers/language-provider';
import { tc } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const HAIRLINE = tc('rgba(255,255,255,0.07)');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const fmt = (n: number) => n.toLocaleString();

/** One Fitathon mission: what it counts, how long is left, your progress, the group's, and the top of the list. */
export function MissionBlock({ m, onJoin, onLeave, busy }: { m: Mission; onJoin: () => void; onLeave: () => void; busy: boolean }) {
  const { t, language } = useLanguage();
  const words = missionWords(m, t);
  const mine = m.board?.mine;
  const percent = mine ? Math.min(100, Math.round((mine.value / m.goal) * 100)) : 0;
  return (
    <Block title={m.upcoming ? t('care.missionSoon') : m.ended ? t('care.missionFinished') : t(m.daysLeft === 1 ? 'care.missionDayLeft' : 'care.missionDaysLeft', { n: m.daysLeft })}>
      <Text {...COMPACT_TEXT} className="font-black text-white" style={{ fontSize: 20 }}>
        {m.title}
      </Text>
      <Text {...COMPACT_TEXT} className="text-muted" style={{ fontSize: 14, marginTop: 4 }}>
        {t('care.missionGoal', { label: words.label, goal: fmt(m.goal), unit: words.unit })}
      </Text>
      {m.description ? (
        <Text {...COMPACT_TEXT} className="text-muted" style={{ fontSize: 13, lineHeight: 19, marginTop: 6 }}>
          {m.description}
        </Text>
      ) : null}

      {m.joined && mine ? (
        <View style={{ marginTop: 14 }}>
          <View className="flex-row items-baseline justify-between">
            <Text {...COMPACT_TEXT} className="font-black text-white" style={{ fontSize: 26, flexShrink: 1, marginRight: 10 }}>
              {splitHighlight(t('care.bigOf', { done: fmt(mine.value), total: fmt(m.goal) })).map((part, i) =>
                part.highlight ? part.text : <Text key={i} className="text-muted" style={{ fontSize: 14 }}>{part.text}</Text>
              )}
            </Text>
            <Text {...COMPACT_TEXT} className="font-bold" style={{ color: BRAND, fontSize: 14 }}>
              {percent}%
            </Text>
          </View>
          <View className="overflow-hidden rounded-full bg-white-a10" style={{ height: 8, marginTop: 8 }}>
            <View className="rounded-full bg-brand" style={{ height: 8, width: `${percent}%` }} />
          </View>
          {mine.onBreak ? (
            <Text {...COMPACT_TEXT} className="text-muted" style={{ fontSize: 13, marginTop: 8 }}>
              {t('care.missionOnBreak')}
            </Text>
          ) : null}
        </View>
      ) : null}

      {m.board && m.joined ? (
        <View style={{ marginTop: 16 }}>
          <Text {...COMPACT_TEXT} className="text-muted" style={{ fontSize: 13, marginBottom: 6 }}>
            {t('care.missionTogether', { reached: m.board.reached, total: m.board.participants, sum: fmt(m.board.total), unit: words.unit })}
          </Text>
          {m.board.top.map((r) => (
            <View
              key={`${r.rank}-${r.name}`}
              className="flex-row items-center"
              style={{ gap: 12, minHeight: 46, borderTopWidth: 1, borderTopColor: HAIRLINE, backgroundColor: r.you ? tc('rgba(61,220,104,0.08)') : undefined, paddingHorizontal: r.you ? 8 : 0, borderRadius: r.you ? 10 : 0 }}>
              <Text {...COMPACT_TEXT} className="font-black text-muted" style={{ width: 26, fontSize: 15 }}>
                {r.rank}
              </Text>
              <Text {...COMPACT_TEXT} className="flex-1 font-semibold text-white" style={{ fontSize: 15 }} numberOfLines={language === 'en' ? 1 : 2}>
                {r.you ? t('care.nameYou', { name: r.name }) : r.name}
              </Text>
              <Text {...COMPACT_TEXT} className="font-bold text-white" style={{ fontSize: 15 }}>
                {fmt(r.value)}
              </Text>
            </View>
          ))}
          {m.board.onBreak ? (
            <Text {...COMPACT_TEXT} className="text-muted" style={{ fontSize: 12, marginTop: 8 }}>
              {t(m.board.onBreak === 1 ? 'care.missionBreakOne' : 'care.missionBreakMany', { n: m.board.onBreak })}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={{ marginTop: 16 }}>
        {m.ended ? null : m.joined ? <GhostButton label={t('care.missionLeave')} onPress={onLeave} busy={busy} /> : <PrimaryButton label={t('care.missionJoin')} onPress={onJoin} busy={busy} />}
      </View>
    </Block>
  );
}
