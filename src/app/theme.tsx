import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DisplayText } from '@/components/display-text';
import { ThemeFadeOut } from '@/components/theme-switch';
import type { Key } from '@/lib/i18n';
import {
  accentColour,
  LOOK,
  lookColours,
  setLook,
  STATUS_BAR,
  tc,
  THEME_ACCENTS,
  THEME_MODES,
  type Look,
  type ThemeAccent,
  type ThemeMode,
} from '@/lib/theme';
import { useLanguage, useT } from '@/providers/language-provider';

const MUTED = tc('#8fa396');
const HAIRLINE = tc('rgba(255,255,255,0.07)');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;

const MODE_KEY: Record<ThemeMode, Key> = { dark: 'th.mode.dark', grey: 'th.mode.grey', light: 'th.mode.light' };
const ACCENT_KEY: Record<ThemeAccent, Key> = {
  green: 'th.acc.green',
  orange: 'th.acc.orange',
  purple: 'th.acc.purple',
  indigo: 'th.acc.indigo',
  teal: 'th.acc.teal',
  rose: 'th.acc.rose',
  lime: 'th.acc.lime',
};

/** A small heading over a group, with a thin line above it (same as Settings). */
function Heading({ children }: { children: string }) {
  const { language } = useLanguage();
  return (
    <Text
      {...COMPACT_TEXT}
      accessibilityRole="header"
      className="font-bold uppercase text-muted"
      style={{ fontSize: 12, letterSpacing: language === 'en' ? 1.4 : 0, marginBottom: 10 }}>
      {children}
    </Text>
  );
}

/** The chosen look, drawn small: a bit of Today's plan with a tick, a bar, a button and the tab bar. */
function Preview({ look }: { look: Look }) {
  const t = useT();
  const c = lookColours(look);
  return (
    <View
      accessible
      accessibilityLabel={`${t('th.preview')}: ${t(MODE_KEY[look.mode])}, ${t(ACCENT_KEY[look.accent])}`}
      style={{ backgroundColor: c.page, borderRadius: 24, padding: 18, borderWidth: 1, borderColor: c.line }}>
      <Text {...COMPACT_TEXT} style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>
        {t('th.sampleTitle')}
      </Text>
      <Text {...COMPACT_TEXT} style={{ color: c.muted, fontSize: 13, marginTop: 2 }}>
        {t('th.sampleLine')}
      </Text>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.line, marginTop: 12, overflow: 'hidden' }}>
        <View style={{ width: '50%', height: 6, borderRadius: 3, backgroundColor: c.brand }} />
      </View>
      <View style={{ backgroundColor: c.card, borderRadius: 16, marginTop: 14, paddingHorizontal: 14 }}>
        {[true, false].map((done, i) => (
          <View
            key={i}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
            <View style={{ flex: 1, gap: 6 }}>
              <View style={{ width: i ? '55%' : '70%', height: 8, borderRadius: 4, backgroundColor: c.text, opacity: 0.85 }} />
              <View style={{ width: '35%', height: 6, borderRadius: 3, backgroundColor: c.muted, opacity: 0.6 }} />
            </View>
            <View
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: done ? c.brand : 'transparent',
                borderWidth: done ? 0 : 2,
                borderColor: c.muted,
              }}>
              {done ? <SymbolView name={{ ios: 'checkmark', android: 'check', web: 'check' }} tintColor={c.onBrand} size={14} /> : null}
            </View>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 }}>
        <View style={{ backgroundColor: c.brand, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10 }}>
          <Text {...COMPACT_TEXT} style={{ color: c.onBrand, fontWeight: '800', fontSize: 14 }}>
            {t('th.sampleButton')}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: i === 0 ? c.brand : c.line }} />
          ))}
        </View>
      </View>
    </View>
  );
}

export default function ThemeScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { language } = useLanguage();
  const english = language === 'en';
  const [draft, setDraft] = useState<Look>(LOOK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = draft.mode !== LOOK.mode || draft.accent !== LOOK.accent;

  // Apply: the screen fades into the new page colour first, then the look is saved and the app restarts
  // behind that colour (and comes back here), so it feels like a quick blip.
  const [covering, setCovering] = useState(false);
  const apply = () => {
    setBusy(true);
    setError(null);
    setCovering(true);
  };
  const save = async () => {
    try {
      await setLook(draft); // saves, then restarts the app
    } catch {
      setCovering(false);
      setError(t('th.saveFailed'));
      setBusy(false);
    }
  };

  return (
    <View className="flex-1" style={{ backgroundColor: tc('#000000') }}>
      <StatusBar style={STATUS_BAR} />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 120, width: '100%', maxWidth: 840, alignSelf: 'center' }}
        showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center gap-3 px-5 pb-2">
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            className="h-11 w-11 items-center justify-center rounded-full border border-white-a10 active:opacity-70">
            <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} tintColor={tc('white')} size={16} />
          </Pressable>
          <DisplayText className="flex-1 text-[30px] font-bold tracking-tight text-white">{t('th.title')}</DisplayText>
        </View>
        <Text {...COMPACT_TEXT} className={`px-5 text-sm text-muted ${english ? 'leading-5' : 'leading-6'}`}>
          {t('th.intro')}
        </Text>

        <View className="px-5" style={{ marginTop: 20 }}>
          <Preview look={draft} />
        </View>

        <View className="px-5" style={{ marginTop: 24, paddingTop: 22, borderTopWidth: 1, borderTopColor: HAIRLINE }}>
          <Heading>{t('th.background')}</Heading>
          <View accessibilityRole="radiogroup" className="flex-row gap-3">
            {THEME_MODES.map((mode) => {
              const on = draft.mode === mode;
              const c = lookColours({ mode, accent: draft.accent });
              return (
                <Pressable
                  key={mode}
                  onPress={() => setDraft((d) => ({ ...d, mode }))}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={t(MODE_KEY[mode])}
                  className={`flex-1 items-center gap-2 rounded-2xl border py-4 active:opacity-70 ${on ? 'border-brand' : 'border-white-a10'}`}
                  style={{ borderWidth: on ? 2 : 1 }}>
                  <View
                    style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.page, borderWidth: 1, borderColor: tc('rgba(255,255,255,0.2)'), alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c.brand }} />
                  </View>
                  <Text {...COMPACT_TEXT} className={`text-sm font-bold ${on ? 'text-white' : 'text-muted'}`} numberOfLines={1}>
                    {t(MODE_KEY[mode])}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="px-5" style={{ marginTop: 24, paddingTop: 22, borderTopWidth: 1, borderTopColor: HAIRLINE }}>
          <Heading>{t('th.colour')}</Heading>
          <View accessibilityRole="radiogroup">
            {THEME_ACCENTS.map((accent, i) => {
              const on = draft.accent === accent;
              const inUse = LOOK.accent === accent && LOOK.mode === draft.mode;
              return (
                <Pressable
                  key={accent}
                  onPress={() => setDraft((d) => ({ ...d, accent }))}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${t(ACCENT_KEY[accent])}${inUse ? `, ${t('th.inUse')}` : ''}`}
                  className={`flex-row items-center gap-4 active:opacity-70 ${i === THEME_ACCENTS.length - 1 ? '' : 'border-b border-white-a5'}`}
                  style={{ minHeight: 56, paddingVertical: 8 }}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: accentColour(accent, draft.mode) }} />
                  <Text {...COMPACT_TEXT} className="flex-1 text-base font-semibold text-white" numberOfLines={1}>
                    {t(ACCENT_KEY[accent])}
                  </Text>
                  {inUse ? (
                    <Text {...COMPACT_TEXT} className="text-xs font-semibold text-muted">
                      {t('th.inUse')}
                    </Text>
                  ) : null}
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      borderWidth: on ? 7 : 2,
                      borderColor: on ? tc('#ffffff') : MUTED,
                    }}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* Apply: fixed at the bottom, only when something changed */}
      <View className="absolute left-0 right-0 px-5" style={{ bottom: insets.bottom + 16 }}>
        {error ? (
          <Text accessibilityRole="alert" className="mb-2 text-center text-sm font-semibold text-accent">
            {error}
          </Text>
        ) : changed ? (
          <Text {...COMPACT_TEXT} className="mb-2 text-center text-xs text-muted">
            {t('th.restartNote')}
          </Text>
        ) : null}
        <Pressable
          onPress={apply}
          disabled={!changed || busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: !changed || busy, busy }}
          className={`h-14 items-center justify-center rounded-full bg-white active:opacity-80 ${changed ? '' : 'opacity-40'}`}>
          {busy ? (
            <ActivityIndicator color={tc('#050a07')} />
          ) : (
            <Text {...COMPACT_TEXT} className="text-base font-black text-ink">
              {t('th.apply')}
            </Text>
          )}
        </Pressable>
      </View>
      {covering ? <ThemeFadeOut colour={lookColours(draft).page} onCovered={() => void save()} /> : null}
    </View>
  );
}
