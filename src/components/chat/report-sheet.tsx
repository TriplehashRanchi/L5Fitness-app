import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import type { ChatMessage, ReportReason } from '@/lib/chat-api';
import { messageFrom } from '@/lib/http';
import type { Key } from '@/lib/i18n';
import { tc } from '@/lib/theme';
import { useT } from '@/providers/language-provider';

const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const MUTED = tc('#8fa396');
const BAD = tc('#ff7a7a');
const HAIRLINE = tc('rgba(255,255,255,0.07)');

const REASONS: { id: ReportReason; key: Key }[] = [
  { id: 'abuse', key: 'ch.reasonAbuse' },
  { id: 'sexual', key: 'ch.reasonSexual' },
  { id: 'unsafe', key: 'ch.reasonUnsafe' },
  { id: 'spam', key: 'ch.reasonSpam' },
  { id: 'other', key: 'ch.reasonOther' },
];

type Step = 'menu' | 'reason' | 'block' | 'done';

/**
 * What a member can do with someone else's message in a community chat: report it to the team, or block
 * the person who wrote it (staff cannot be blocked). Both hide things on this phone straight away.
 */
export function ReportSheet(props: SheetProps) {
  // A new message starts the sheet over: each one is its own copy of the sheet, with its own steps.
  return <Sheet key={props.message?.id ?? 'none'} {...props} />;
}

type SheetProps = {
  message: ChatMessage | null;
  /** Who wrote it, as the chat shows them. */
  name: string;
  canBlock: boolean;
  onReport: (m: ChatMessage, reason: ReportReason) => Promise<void>;
  onBlock: (m: ChatMessage) => Promise<void>;
  onClose: () => void;
};

function Sheet({ message, name, canBlock, onReport, onBlock, onClose }: SheetProps) {
  const t = useT();
  const [step, setStep] = useState<Step>('menu');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneText, setDoneText] = useState('');

  const run = async (job: () => Promise<void>, done: string) => {
    setBusy(true);
    setError(null);
    try {
      await job();
      setDoneText(done);
      setStep('done');
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setBusy(false);
    }
  };

  const row = (label: string, onPress: () => void, opts?: { icon?: { ios: string; android: string; web: string }; tone?: 'bad'; last?: boolean }) => (
    <Pressable
      key={label}
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      className="min-h-14 flex-row items-center active:opacity-60"
      style={{ gap: 12, borderBottomWidth: opts?.last ? 0 : 1, borderBottomColor: HAIRLINE }}>
      {opts?.icon ? <SymbolView name={opts.icon as never} tintColor={opts.tone === 'bad' ? BAD : tc('white')} size={18} /> : null}
      <Text {...COMPACT_TEXT} className="flex-1 text-base font-semibold" style={{ color: opts?.tone === 'bad' ? BAD : tc('#ffffff') }}>
        {label}
      </Text>
    </Pressable>
  );

  const quoted = message ? (message.body.length > 90 ? `${message.body.slice(0, 87)}…` : message.body) : '';
  const title = step === 'reason' ? t('ch.reportWhy') : step === 'block' ? t('ch.blockQ') : step === 'done' ? t('ch.thanks') : t('ch.reportMenuTitle');

  return (
    <BottomSheet visible={!!message} title={title} subtitle={step === 'menu' || step === 'reason' ? quoted : undefined} onClose={onClose}>
      {message ? (
        <View>
          {step === 'menu' ? (
            <>
              {row(t('ch.report'), () => setStep('reason'), { icon: { ios: 'flag', android: 'flag', web: 'flag' }, tone: 'bad', last: !canBlock })}
              {canBlock ? row(t('ch.block', { name }), () => setStep('block'), { icon: { ios: 'person.slash', android: 'block', web: 'block' }, tone: 'bad', last: true }) : null}
            </>
          ) : null}
          {step === 'reason'
            ? REASONS.map((r, i) =>
                row(t(r.key), () => void run(() => onReport(message, r.id), t('ch.reportDone')), { last: i === REASONS.length - 1 })
              )
            : null}
          {step === 'block' ? (
            <View>
              <Text {...COMPACT_TEXT} className="text-sm leading-5 text-muted">
                {t('ch.blockMsg', { name })}
              </Text>
              <Pressable
                onPress={() => void run(() => onBlock(message), t('ch.blockDone', { name }))}
                disabled={busy}
                accessibilityRole="button"
                className="mt-5 min-h-12 items-center justify-center rounded-full bg-accent active:opacity-80">
                {busy ? <ActivityIndicator color={tc('#ffffff')} /> : <Text {...COMPACT_TEXT} className="font-bold text-white">{t('ch.blockConfirm')}</Text>}
              </Pressable>
            </View>
          ) : null}
          {step === 'done' ? (
            <View>
              <Text {...COMPACT_TEXT} className="text-sm leading-5 text-muted">
                {doneText}
              </Text>
              <Pressable onPress={onClose} accessibilityRole="button" className="mt-5 min-h-12 items-center justify-center rounded-full bg-white active:opacity-80">
                <Text {...COMPACT_TEXT} className="font-bold text-ink">{t('common.close')}</Text>
              </Pressable>
            </View>
          ) : null}
          {error ? (
            <Text {...COMPACT_TEXT} accessibilityRole="alert" className="mt-3 text-center text-xs font-semibold" style={{ color: BAD }}>
              {error}
            </Text>
          ) : null}
          {busy && step === 'reason' ? <ActivityIndicator color={MUTED} style={{ marginTop: 12 }} /> : null}
        </View>
      ) : null}
    </BottomSheet>
  );
}
