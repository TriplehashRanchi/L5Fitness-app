import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DisplayText } from '@/components/display-text';
import { ScaleRow } from '@/components/scale-row';
import { KeyboardScroll } from '@/components/keyboard-scroll';
import { useDeviceClock } from '@/hooks/use-device-clock';
import { getZonedParts, toDayKey } from '@/lib/datetime';
import { messageFrom } from '@/lib/http';
import { checkinTips, drinksFrom } from '@/lib/checkin-tips';
import { getCheckins, saveCheckin, type AlcoholType, type CheckinInput } from '@/lib/progress-api';
import { useT } from '@/providers/language-provider';
import { goBack } from '@/lib/navigation';
import { tc, STATUS_BAR } from '@/lib/theme';

const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
/** The amounts offered; "Other" lets them type their own. */
const AMOUNTS = [100, 200, 500];
const TYPES: { type: AlcoholType; label: 'wb.beer' | 'wb.wine' | 'wb.spirits' }[] = [
  { type: 'beer', label: 'wb.beer' },
  { type: 'wine', label: 'wb.wine' },
  { type: 'spirits', label: 'wb.spirits' },
];

/**
 * The optional daily check-in: how long they slept, how sleep, energy, hunger and stress felt, and any
 * alcohol in the last 24 hours. Every question can be left blank; a blank day is unknown, never a bad day.
 * Once saved, the screen gives tips for today from the answers (no AI) and the way to "How you've been".
 */
export default function CheckInScreen() {
  const router = useRouter();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { format } = useDeviceClock();
  const today = toDayKey(getZonedParts(new Date(), format.timeZone));

  const [sleep, setSleep] = useState<number | null>(null);
  const [quality, setQuality] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [hunger, setHunger] = useState<number | null>(null);
  const [stress, setStress] = useState<number | null>(null);
  /** Alcohol in the last 24 hours: null = not answered, false = none, true = some (then kind and ml). */
  const [drank, setDrank] = useState<boolean | null>(null);
  const [kind, setKind] = useState<AlcoholType>('beer');
  const [ml, setMl] = useState<number | null>(null);
  /** Typing their own amount ("Other"). */
  const [custom, setCustom] = useState(false);
  const [saved, setSaved] = useState<CheckinInput | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Today's earlier answers, if any.
  useEffect(() => {
    let live = true;
    getCheckins(today, 1)
      .then(({ checkins }) => {
        const c = checkins.find((x) => x.day === today);
        if (!live || !c) return;
        setSleep(c.sleepHours);
        setQuality(c.sleepQuality);
        setEnergy(c.energy);
        setHunger(c.hunger);
        setStress(c.stress);
        if (c.alcoholMl != null || c.alcoholDrinks != null) setDrank((c.alcoholMl ?? c.alcoholDrinks ?? 0) > 0);
        if (c.alcoholType) setKind(c.alcoholType);
        if (c.alcoholMl) {
          setMl(c.alcoholMl);
          setCustom(!AMOUNTS.includes(c.alcoholMl));
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [today]);

  const step = (delta: number) => setSleep((s) => Math.max(0, Math.min(24, Math.round(((s ?? 7) + delta) * 2) / 2)));
  // "Yes" needs an amount before it counts as an answer.
  const alcohol = drank === false ? 0 : drank && ml ? ml : null;
  const answered = sleep != null || quality != null || energy != null || hunger != null || stress != null || alcohol != null;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const answers: CheckinInput = {
        sleepHours: sleep,
        sleepQuality: quality,
        energy,
        hunger,
        stress,
        alcoholMl: alcohol,
        alcoholType: alcohol ? kind : null,
        alcoholDrinks: alcohol == null ? null : drinksFrom(alcohol, kind),
      };
      // The server works the drinks out itself.
      const { alcoholDrinks: _drinks, ...sent } = answers;
      await saveCheckin(today, sent);
      setSaved(answers);
      setBusy(false);
    } catch (e) {
      setError(messageFrom(e));
      setBusy(false);
    }
  };

  if (saved) return <Saved answers={saved} onDone={() => goBack(router)} onSeeHow={() => router.replace('/wellbeing' as never)} />;

  return (
    <View className="flex-1" style={{ backgroundColor: tc('#000000') }}>
      <StatusBar style={STATUS_BAR} />
      <KeyboardScroll
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 110, width: '100%', maxWidth: 840, alignSelf: 'center' }}>
        <View className="flex-row items-center gap-3 px-5 pb-2">
          <Pressable onPress={() => goBack(router)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.back')} className="h-11 w-11 items-center justify-center rounded-full border border-white-a10 active:opacity-70">
            <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} tintColor={tc('white')} size={16} />
          </Pressable>
          <DisplayText className="flex-1 text-[30px] font-bold tracking-tight text-white">{t('checkin.title')}</DisplayText>
        </View>
        <Text {...COMPACT_TEXT} className="px-5 text-sm leading-5 text-muted">
          {t('checkin.intro')}
        </Text>

        <View className="gap-8 px-5 pt-8">
          <View>
            <Text {...COMPACT_TEXT} className="text-base font-semibold text-white">
              {t('checkin.sleepHours')}
            </Text>
            <View className="mt-3 flex-row items-center justify-between">
              <Pressable onPress={() => step(-0.5)} accessibilityRole="button" accessibilityLabel={t('acc.halfLess')} className="items-center justify-center rounded-full bg-card-2 active:opacity-70" style={{ width: 56, height: 56 }}>
                <SymbolView name={{ ios: 'minus', android: 'remove', web: 'remove' }} tintColor={tc('white')} size={18} />
              </Pressable>
              <View className="items-center">
                <Text {...COMPACT_TEXT} className="font-black text-white" style={{ fontSize: 44 }}>
                  {sleep == null ? '–' : sleep}
                </Text>
                <Text {...COMPACT_TEXT} className="text-xs text-muted">
                  {sleep == null ? t('checkin.tapToAnswer') : t('checkin.hours')}
                </Text>
              </View>
              <Pressable onPress={() => step(0.5)} accessibilityRole="button" accessibilityLabel={t('acc.halfMore')} className="items-center justify-center rounded-full bg-card-2 active:opacity-70" style={{ width: 56, height: 56 }}>
                <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor={tc('white')} size={18} />
              </Pressable>
            </View>
          </View>

          <ScaleRow question={t('checkin.sleepQuality')} low={t('checkin.badly')} high={t('checkin.veryWell')} value={quality} onChange={setQuality} />
          <ScaleRow question={t('checkin.energy')} low={t('checkin.drained')} high={t('checkin.fullEnergy')} value={energy} onChange={setEnergy} />
          <ScaleRow question={t('checkin.hunger')} low={t('checkin.notHungry')} high={t('checkin.alwaysHungry')} value={hunger} onChange={setHunger} />
          <ScaleRow question={t('checkin.stress')} low={t('checkin.calm')} high={t('checkin.veryStressed')} value={stress} onChange={setStress} />

          <View>
            <Text {...COMPACT_TEXT} className="text-base font-semibold text-white">
              {t('wb.alcoholQ')}
            </Text>
            <View className="mt-3 flex-row gap-3">
              {[
                { on: drank === false, label: t('wb.alcoholNone'), press: () => setDrank(drank === false ? null : false) },
                { on: drank === true, label: t('wb.alcoholSome'), press: () => setDrank(drank === true ? null : true) },
              ].map((o) => (
                <Chip key={o.label} on={o.on} label={o.label} a11y={`${t('wb.alcoholQ')} ${o.label}`} onPress={o.press} big />
              ))}
            </View>
            {drank ? (
              <View className="mt-5">
                <Text {...COMPACT_TEXT} className="text-sm font-semibold text-white">
                  {t('wb.alcoholWhat')}
                </Text>
                <View className="mt-2 flex-row flex-wrap gap-2">
                  {TYPES.map((o) => (
                    <Chip key={o.type} on={kind === o.type} label={t(o.label)} a11y={`${t('wb.alcoholWhat')} ${t(o.label)}`} onPress={() => setKind(o.type)} />
                  ))}
                </View>
                <Text {...COMPACT_TEXT} className="mt-5 text-sm font-semibold text-white">
                  {t('wb.alcoholHowMuch')}
                </Text>
                <View className="mt-2 flex-row flex-wrap gap-2">
                  {AMOUNTS.map((n) => (
                    <Chip
                      key={n}
                      on={!custom && ml === n}
                      label={t('wb.mlN', { n })}
                      a11y={`${t('wb.alcoholHowMuch')} ${t('wb.mlN', { n })}`}
                      onPress={() => {
                        setCustom(false);
                        setMl(n);
                      }}
                    />
                  ))}
                  <Chip
                    on={custom}
                    label={t('wb.alcoholOther')}
                    a11y={`${t('wb.alcoholHowMuch')} ${t('wb.alcoholOther')}`}
                    onPress={() => {
                      setCustom(true);
                      setMl(null);
                    }}
                  />
                </View>
                {custom ? (
                  <View className="mt-3 flex-row items-center rounded-2xl px-4" style={{ backgroundColor: tc('rgba(255,255,255,0.08)'), height: 52 }}>
                    <TextInput
                      autoFocus
                      value={ml ? String(ml) : ''}
                      onChangeText={(v) => {
                        const n = Number.parseInt(v.replace(/[^0-9]/g, ''), 10);
                        setMl(Number.isFinite(n) && n > 0 ? Math.min(5000, n) : null);
                      }}
                      keyboardType="number-pad"
                      maxLength={4}
                      placeholder={t('wb.alcoholCustom')}
                      placeholderTextColor={tc('#6f8577')}
                      accessibilityLabel={t('wb.alcoholCustom')}
                      className="flex-1 text-lg font-bold text-white"
                    />
                    <Text {...COMPACT_TEXT} className="text-base font-semibold text-muted">
                      ml {/* i18n-ignore: a unit */}
                    </Text>
                  </View>
                ) : null}
                {ml ? (
                  <Text {...COMPACT_TEXT} accessibilityLiveRegion="polite" className="mt-2 text-xs leading-5 text-muted">
                    {t('wb.aboutDrinks', { n: drinksFrom(ml, kind) })}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>

        {error ? (
          <View accessibilityRole="alert" className="mx-5 mt-6 rounded-2xl border border-accent-a40 bg-accent-a10 px-4 py-3">
            <Text className="text-sm text-white">{error}</Text>
          </View>
        ) : null}
      </KeyboardScroll>

      <View className="absolute bottom-0 left-0 right-0 flex-row gap-3 px-5" style={{ paddingBottom: insets.bottom + 16, paddingTop: 12, backgroundColor: tc('rgba(0,0,0,0.92)') }}>
        <Pressable onPress={() => goBack(router)} accessibilityRole="button" className="h-14 items-center justify-center rounded-full border border-white-a15 px-7 active:opacity-70">
          <Text {...COMPACT_TEXT} className="text-base font-bold text-white">
            {t('common.skip')}
          </Text>
        </Pressable>
        <Pressable
          onPress={save}
          disabled={busy || !answered}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy || !answered }}
          className="h-14 flex-1 items-center justify-center rounded-full active:opacity-80"
          style={{ backgroundColor: answered ? BRAND : tc('rgba(255,255,255,0.1)') }}>
          {busy ? <ActivityIndicator color={INK} /> : <Text {...COMPACT_TEXT} className="text-base font-black" style={{ color: answered ? INK : tc('#6f8577') }}>{t('common.save')}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

/** After saving: what to do today, from the answers, and the way to the longer view. */
function Saved({ answers, onDone, onSeeHow }: { answers: CheckinInput; onDone: () => void; onSeeHow: () => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const tips = checkinTips(answers);
  return (
    <View className="flex-1" style={{ backgroundColor: tc('#000000') }}>
      <StatusBar style={STATUS_BAR} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 150, width: '100%', maxWidth: 840, alignSelf: 'center' }}>
        <View className="items-center px-5">
          <View className="items-center justify-center rounded-full" style={{ width: 64, height: 64, backgroundColor: BRAND }}>
            <SymbolView name={{ ios: 'checkmark', android: 'check', web: 'check' }} tintColor={INK} size={28} />
          </View>
          <DisplayText accessibilityRole="header" className="mt-4 text-center text-[26px] font-bold tracking-tight text-white">
            {t('wb.savedTitle')}
          </DisplayText>
        </View>
        <Text {...COMPACT_TEXT} className="mt-8 px-5 text-xs font-bold uppercase tracking-widest text-muted">
          {t('wb.forToday')}
        </Text>
        <View className="mt-3 gap-3 px-5">
          {tips.map((key) => (
            <View key={key} className="flex-row gap-3 rounded-2xl px-4 py-4" style={{ backgroundColor: key === 'wb.tipAlcoholHeavy' ? tc('rgba(251,191,36,0.12)') : tc('rgba(255,255,255,0.06)') }}>
              <View style={{ width: 6, borderRadius: 3, backgroundColor: key === 'wb.tipGood' ? BRAND : tc('#fbbf24') }} />
              <Text {...COMPACT_TEXT} className="flex-1 text-[15px] leading-6 text-white">
                {t(key)}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
      <View className="absolute bottom-0 left-0 right-0 gap-3 px-5" style={{ paddingBottom: insets.bottom + 16, paddingTop: 12, backgroundColor: tc('rgba(0,0,0,0.92)') }}>
        <Pressable onPress={onSeeHow} accessibilityRole="button" className="h-14 items-center justify-center rounded-full active:opacity-80" style={{ backgroundColor: BRAND }}>
          <Text {...COMPACT_TEXT} className="text-base font-black" style={{ color: INK }}>
            {t('wb.seeHow')}
          </Text>
        </Pressable>
        <Pressable onPress={onDone} accessibilityRole="button" className="h-12 items-center justify-center rounded-full border border-white-a15 active:opacity-70">
          <Text {...COMPACT_TEXT} className="text-base font-bold text-white">
            {t('wb.done')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/** A choice that is on or off: the alcohol answers. */
function Chip({ on, label, a11y, onPress, big }: { on: boolean; label: string; a11y: string; onPress: () => void; big?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={a11y}
      className={`items-center justify-center rounded-full active:opacity-80 ${big ? 'h-12 flex-1' : 'h-10 px-4'}`}
      style={{ backgroundColor: on ? BRAND : tc('rgba(255,255,255,0.08)') }}>
      <Text {...COMPACT_TEXT} className={`${big ? 'text-base' : 'text-sm'} font-bold`} style={{ color: on ? INK : tc('white') }}>
        {label}
      </Text>
    </Pressable>
  );
}
