import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Linking, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DisplayText } from '@/components/display-text';
import { KeyboardScroll } from '@/components/keyboard-scroll';
import { loadCamera, MealCamera } from '@/components/meal-camera';
import { useDeviceClock } from '@/hooks/use-device-clock';
import { useFoods } from '@/hooks/use-foods';
import { leaveNote, mealNow, POINTS_SWAP } from '@/lib/ate';
import { getZonedParts, toDayKey } from '@/lib/datetime';
import { createMeal, uploadPhoto, type MealType } from '@/lib/fitness-api';
import { analyzeEaten, eatenKcal, nameOf, searchFoods, type EatenFood } from '@/lib/foods-api';
import { ApiError, messageFrom, NetworkError } from '@/lib/http';
import { en, type Key } from '@/lib/i18n';
import { STATUS_BAR, tc } from '@/lib/theme';
import { SLOT_KEY, type MealSlot } from '@/lib/wellness-api';
import { useLanguage } from '@/providers/language-provider';
import { useProfile } from '@/providers/profile-provider';

const BRAND = tc('#3ddc68');
const INK = tc('#050a07');
const MUTED = tc('#8fa396');
const SOFT = tc('rgba(255,255,255,0.08)');
const HAIRLINE = tc('rgba(255,255,255,0.1)');
const COMPACT_TEXT = { maxFontSizeMultiplier: 1.3 } as const;
const MAX_TEXT = 200;
const MAX_FOODS = 12;
/** Under this many calories over the plan, nothing is said about dinner. */
const WORTH_SAYING = 100;

const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'snack', 'dinner'];
type Photo = { uri: string; mimeType?: string | null };
type Step = 'photo' | 'write' | 'check';

/** Photo errors already carry a clear sentence; server and network errors go through messageFrom. */
const problemOf = (e: unknown) => (e instanceof ApiError || e instanceof NetworkError ? messageFrom(e) : e instanceof Error ? e.message : messageFrom(e));

/** One bar of the comparison; a range shows its top part paler. */
function CompareBar({ label, value, low, high, max, own }: { label: string; value: string; low: number; high: number; max: number; own?: boolean }) {
  const pct = (n: number) => `${max > 0 ? Math.min(100, (n / max) * 100) : 0}%` as const;
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ gap: 6 }}>
      <View className="flex-row justify-between" style={{ gap: 12 }}>
        <Text {...COMPACT_TEXT} numberOfLines={1} className="flex-1 text-sm text-white">
          {label}
        </Text>
        <Text {...COMPACT_TEXT} className="text-sm font-bold text-white">
          {value}
        </Text>
      </View>
      <View className="flex-row overflow-hidden rounded-full" style={{ height: 10, backgroundColor: SOFT }}>
        <View style={{ width: pct(low), backgroundColor: own ? BRAND : tc('rgba(255,255,255,0.8)') }} />
        {high > low ? <View style={{ width: pct(high - low), backgroundColor: BRAND, opacity: 0.45 }} /> : null}
      </View>
    </View>
  );
}

function BigButton({ label, onPress, disabled = false, waiting = false }: { label: string; onPress: () => void; disabled?: boolean; waiting?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || waiting}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || waiting, busy: waiting }}
      className="flex-row items-center justify-center rounded-full active:opacity-80"
      style={{ minHeight: 54, gap: 10, paddingHorizontal: 16, paddingVertical: 6, backgroundColor: disabled ? SOFT : BRAND }}>
      {waiting ? <ActivityIndicator color={INK} /> : null}
      <Text {...COMPACT_TEXT} className="text-center text-base font-bold" style={{ color: disabled ? MUTED : INK }}>
        {label}
      </Text>
    </Pressable>
  );
}

function OutlineButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="items-center justify-center rounded-full active:opacity-70"
      style={{ minHeight: 50, paddingHorizontal: 16, borderWidth: 1.5, borderColor: tc('rgba(255,255,255,0.32)') }}>
      <Text {...COMPACT_TEXT} className="text-center text-[15px] font-bold text-white">
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * "What did you eat?" opened from Today's plan. With `item` it stands in for that planned meal (which is then done,
 * for fewer points); without it, it is food on top of the plan. A photo first; writing it only for those without
 * one. L5 Coach works out the foods and calories, the member checks them, and only then is anything saved.
 */
export default function AteScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { language, t } = useLanguage();
  const { format } = useDeviceClock();
  const { profile } = useProfile();
  const { foods: library } = useFoods();
  const params = useLocalSearchParams<{ item?: string; title?: string; slot?: string; kcal?: string; n?: string }>();
  const swap = !!params.item;
  const planTitle = params.title ?? '';
  const planKcal = Number(params.kcal) || 0;

  const [step, setStep] = useState<Step>('photo');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [text, setText] = useState('');
  const [foods, setFoods] = useState<EatenFood[]>([]);
  const [busy, setBusy] = useState<'find' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsSettings, setNeedsSettings] = useState(false);
  /** The calories could not be worked out: it can still be saved without them. */
  const [stuck, setStuck] = useState(false);
  const [shooting, setShooting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchFoods(library, query, 6), [library, query]);
  /** The photo already uploaded, so a retry does not upload it again. */
  const uploaded = useRef<{ uri: string; id: string } | null>(null);

  const clearProblem = () => {
    setError(null);
    setNeedsSettings(false);
    setStuck(false);
  };

  const back = useCallback(() => {
    if (busy) return;
    setError(null);
    setNeedsSettings(false);
    setStuck(false);
    setAdding(false);
    setQuery('');
    if (step === 'check') {
      // A written meal goes back to its words; a photo makes room for another one.
      setStep(photo ? 'photo' : 'write');
      setPhoto(null);
    } else if (step === 'write') setStep('photo');
    else if (photo) setPhoto(null);
    else router.back();
  }, [busy, step, photo, router]);

  // Android's back button goes one step back too, not straight out.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);

  const uploadId = async (shot: Photo) => {
    if (uploaded.current?.uri !== shot.uri) uploaded.current = { uri: shot.uri, id: await uploadPhoto(shot.uri, shot.mimeType) };
    return uploaded.current.id;
  };

  const find = async (shot: Photo | null) => {
    if (busy) return;
    clearProblem();
    setBusy('find');
    try {
      const found = await analyzeEaten(shot ? { uploadId: await uploadId(shot) } : { text: text.trim() });
      if (found.length) {
        setFoods(found);
        setStep('check');
      } else {
        setError(t('ate.nothing'));
        setStuck(true);
      }
    } catch (e) {
      setError(problemOf(e));
      setStuck(true);
    } finally {
      setBusy(null);
    }
  };

  const gotPhoto = (shot: Photo) => {
    setPhoto(shot);
    void find(shot);
  };

  const pick = async (source: 'camera' | 'library') => {
    if (busy) return;
    clearProblem();
    const inApp = source === 'camera' ? loadCamera() : null;
    try {
      if (inApp) {
        // The camera inside the app: the app never leaves, so Android cannot close it and lose the photo.
        const permission = await inApp.Camera.requestCameraPermissionsAsync();
        if (permission.granted) setShooting(true);
        else {
          setError(t('acc.cameraOff'));
          setNeedsSettings(permission.canAskAgain === false);
        }
        return;
      }
      let ImagePicker: typeof import('expo-image-picker');
      try {
        // Native code an older build may not have: loaded only when needed, so it can never crash the app.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        ImagePicker = require('expo-image-picker');
      } catch {
        setError(t('acc.photoNewBuild'));
        return;
      }
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError(t('acc.cameraOff'));
          setNeedsSettings(permission.canAskAgain === false);
          return;
        }
      }
      // A camera photo is copied as taken (see add-meal: shrinking it made Android close the app).
      const options = { mediaTypes: ['images' as const], quality: source === 'camera' ? 1 : 0.7, exif: false };
      const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled) gotPhoto({ uri: result.assets[0].uri, mimeType: result.assets[0].mimeType });
    } catch {
      setError(t(source === 'camera' ? 'acc.cameraFailed' : 'acc.libraryFailed'));
    }
  };

  const total = eatenKcal(foods);
  const middle = (total.min + total.max) / 2;

  const save = async (withFoods: boolean) => {
    if (busy) return;
    setError(null);
    setBusy('save');
    try {
      const when = new Date();
      const own = text.trim();
      await createMeal({
        mealType: swap ? (MEAL_TYPES.find((m) => m === params.slot) ?? mealNow()) : mealNow(),
        // With foods the server writes the note itself ("Samosa ×2, Tea ×1"), which is what the plan shows.
        note: withFoods ? undefined : photo ? undefined : own || undefined,
        uploadId: photo ? await uploadId(photo) : undefined,
        items: withFoods
          ? foods.map((f) =>
              f.foodId && f.portionId
                ? { foodId: f.foodId, portionId: f.portionId, count: f.count }
                : { name: f.name, unit: f.unit, count: f.count, kcal: f.kcal, protein: f.protein }
            )
          : undefined,
        eatenAt: when.toISOString(),
        day: toDayKey(getZonedParts(when, format.timeZone)),
        ...(swap ? { replacesItemId: params.item } : { extra: true }),
      });
      // Advice about dinner only for someone losing weight, before dinner, and when it is worth a word.
      const over = withFoods && swap && planKcal > 0 ? Math.round((middle - planKcal) / 10) * 10 : 0;
      const advice = over >= WORTH_SAYING && profile?.goal === 'lose' && (params.slot === 'breakfast' || params.slot === 'lunch');
      leaveNote([swap ? t('ate.savedSwap', { n: POINTS_SWAP }) : t(withFoods ? 'ate.savedExtra' : 'ate.saved'), advice ? t('ate.lightDinner', { n: over }) : null].filter(Boolean).join(' '));
      router.back(); // Home reloads when it comes back into view
    } catch (e) {
      setError(problemOf(e));
      setBusy(null);
    }
  };

  const unitName = (unit: string) => (`unit.${unit}` in en ? t(`unit.${unit}` as Key) : unit);
  const setCount = (index: number, count: number) =>
    setFoods((now) => (count <= 0 ? now.filter((_, i) => i !== index) : now.map((f, i) => (i === index ? { ...f, count } : f))));

  const title = t(step === 'check' ? 'ate.check' : swap ? 'ate.what' : 'ate.whatMore');
  const n = params.n ?? '';
  const sub = swap ? t('ate.forSwap', { n, slot: t(SLOT_KEY[(params.slot as MealSlot) ?? 'snack'] ?? SLOT_KEY.snack), title: planTitle }) : t('ate.forExtra', { n });

  // Compared with the planned meal, or with the whole day's plan for something extra.
  const base = swap ? 0 : planKcal;
  const top = Math.max(planKcal, base + total.max) * 1.12;
  const kcalText = (min: number, max: number) => t('ate.kcalRange', { min: min.toLocaleString(format.locale), max: max.toLocaleString(format.locale) });

  const problem = error ? (
    <View accessibilityRole="alert" className="rounded-2xl border border-accent-a40 bg-accent-a10 px-4 py-3">
      <Text {...COMPACT_TEXT} className="text-sm text-white">
        {error}
      </Text>
      {needsSettings ? (
        <Pressable onPress={() => Linking.openSettings()} hitSlop={8} accessibilityRole="button">
          <Text {...COMPACT_TEXT} className="mt-1 text-sm font-bold text-white">
            {t('acc.openSettings')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  ) : null;

  return (
    <View className="flex-1" style={{ backgroundColor: tc('#000000') }}>
      <StatusBar style={STATUS_BAR} />
      <KeyboardAvoidingView className="flex-1" behavior="padding">
        <KeyboardScroll
          avoid={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 20, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          <View className="flex-row items-center" style={{ gap: 4, marginLeft: -12 }}>
            <Pressable onPress={back} disabled={!!busy} accessibilityRole="button" accessibilityLabel={t('common.back')} className="h-11 w-11 items-center justify-center active:opacity-60">
              <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} tintColor={tc('#ffffff')} size={18} />
            </Pressable>
            <DisplayText {...COMPACT_TEXT} accessibilityRole="header" numberOfLines={2} className="flex-1 text-[22px] tracking-tight text-white">
              {title}
            </DisplayText>
          </View>
          <Text {...COMPACT_TEXT} className="mt-1 text-sm text-muted">
            {sub}
          </Text>

          {step === 'photo' ? (
            photo ? (
              <View className="mt-5" style={{ gap: 16 }}>
                <Image source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: 1, borderRadius: 24 }} contentFit="cover" accessibilityLabel={t('acc.photoA11y')} accessibilityIgnoresInvertColors />
                {busy === 'find' ? (
                  <View className="flex-row items-center justify-center" style={{ gap: 10 }} accessibilityLiveRegion="polite">
                    <ActivityIndicator color={BRAND} />
                    <Text {...COMPACT_TEXT} className="text-base font-bold text-white">
                      {t('ate.finding')}
                    </Text>
                  </View>
                ) : null}
                {problem}
              </View>
            ) : (
              <View className="mt-5 flex-1" style={{ gap: 12 }}>
                {Platform.OS !== 'web' ? (
                  <Pressable
                    onPress={() => void pick('camera')}
                    accessibilityRole="button"
                    accessibilityLabel={t('acc.takeA11y')}
                    className="flex-1 items-center justify-center active:opacity-80"
                    style={{ minHeight: 260, gap: 16, borderRadius: 24, backgroundColor: SOFT }}>
                    <View className="items-center justify-center rounded-full" style={{ width: 88, height: 88, backgroundColor: BRAND }}>
                      <SymbolView name={{ ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' }} tintColor={INK} size={36} />
                    </View>
                    <Text {...COMPACT_TEXT} className="text-lg font-bold text-white">
                      {t('meal.takePhoto')}
                    </Text>
                  </Pressable>
                ) : null}
                {problem}
              </View>
            )
          ) : null}

          {step === 'write' ? (
            <View className="mt-6" style={{ gap: 10 }}>
              <Text {...COMPACT_TEXT} className="text-base font-bold text-white">
                {t('ate.write')}
              </Text>
              <TextInput
                value={text}
                onChangeText={(v) => {
                  setText(v);
                  if (error) clearProblem();
                }}
                autoFocus
                multiline
                maxLength={MAX_TEXT}
                editable={!busy}
                placeholder={t('ate.example')}
                placeholderTextColor={tc('#6f8577')}
                selectionColor={BRAND}
                cursorColor={BRAND}
                maxFontSizeMultiplier={1.4}
                accessibilityLabel={t('ate.write')}
                className="px-4 py-3.5 text-[17px] text-white"
                style={{ minHeight: 130, textAlignVertical: 'top', borderRadius: 18, borderWidth: 1.5, borderColor: BRAND, backgroundColor: tc('rgba(255,255,255,0.05)') }}
              />
              <Text {...COMPACT_TEXT} className="text-[13px] leading-[18px] text-muted">
                {t('ate.writeHint')}
              </Text>
              {problem}
            </View>
          ) : null}

          {step === 'check' ? (
            <View className="mt-5">
              {photo ? (
                <Image source={{ uri: photo.uri }} style={{ width: '100%', height: 160, borderRadius: 18 }} contentFit="cover" accessibilityLabel={t('acc.photoA11y')} accessibilityIgnoresInvertColors />
              ) : (
                <View>
                  <Text {...COMPACT_TEXT} className="text-sm text-muted">
                    {t('ate.wrote')}
                  </Text>
                  <Text {...COMPACT_TEXT} className="text-[17px] font-semibold text-white">
                    {text.trim()}
                  </Text>
                </View>
              )}

              <View className="mt-3">
                {foods.map((f, i) => (
                  <View key={`${f.foodId ?? f.name}-${i}`} className="flex-row items-center" style={{ minHeight: 64, gap: 8, borderBottomWidth: 1, borderBottomColor: HAIRLINE }}>
                    <View className="flex-1 py-2">
                      <Text {...COMPACT_TEXT} numberOfLines={2} className="text-[15px] font-semibold text-white">
                        {f.name}
                      </Text>
                      <Text {...COMPACT_TEXT} numberOfLines={2} className="text-xs text-muted">
                        {`${unitName(f.unit)} · ${kcalText(eatenKcal([f]).min, eatenKcal([f]).max)}`}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => setCount(i, f.count > 1 ? Math.max(1, f.count - 1) : f.count === 1 ? 0.5 : 0)}
                      disabled={!!busy}
                      accessibilityRole="button"
                      accessibilityLabel={f.count > 0.5 ? `${f.name}, ${t('meal.howMany')}: −` : t('acc.removeItem', { name: f.name })}
                      className="h-11 w-11 items-center justify-center rounded-full active:opacity-70"
                      style={{ backgroundColor: SOFT }}>
                      <SymbolView name={f.count > 0.5 ? { ios: 'minus', android: 'remove', web: 'remove' } : { ios: 'trash', android: 'delete', web: 'delete' }} tintColor={tc('#ffffff')} size={16} />
                    </Pressable>
                    <Text {...COMPACT_TEXT} accessibilityLabel={`${t('meal.howMany')}: ${f.count}`} className="text-center text-base font-bold text-white" style={{ minWidth: 32 }}>
                      {f.count}
                    </Text>
                    <Pressable
                      onPress={() => setCount(i, f.count < 1 ? 1 : Math.min(10, f.count + 1))}
                      disabled={!!busy || f.count >= 10}
                      accessibilityRole="button"
                      accessibilityLabel={`${f.name}, ${t('meal.howMany')}: +`}
                      className="h-11 w-11 items-center justify-center rounded-full active:opacity-70"
                      style={{ backgroundColor: SOFT }}>
                      <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor={tc('#ffffff')} size={16} />
                    </Pressable>
                  </View>
                ))}
              </View>

              {adding ? (
                <View className="mt-3">
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    autoFocus
                    autoCorrect={false}
                    placeholder={t('meal.search')}
                    placeholderTextColor={tc('#6f8577')}
                    selectionColor={BRAND}
                    cursorColor={BRAND}
                    maxFontSizeMultiplier={1.4}
                    accessibilityLabel={t('meal.search')}
                    className="px-4 text-base text-white"
                    style={{ minHeight: 50, borderRadius: 16, backgroundColor: SOFT }}
                  />
                  {query.trim() && !results.length ? (
                    <Text {...COMPACT_TEXT} className="px-1 py-3 text-sm text-muted">
                      {t('ate.noMatch')}
                    </Text>
                  ) : null}
                  {results.map((food) => (
                    <Pressable
                      key={food.id}
                      onPress={() => {
                        const p = food.portions[0];
                        setFoods((now) => [...now, { foodId: food.id, portionId: p.id, name: nameOf(food, language), unit: p.unit, count: 1, kcal: p.kcal, protein: p.protein }]);
                        setQuery('');
                        setAdding(false);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={t('acc.addItem', { name: nameOf(food, language) })}
                      className="flex-row items-center active:opacity-70"
                      style={{ minHeight: 48, gap: 10, borderBottomWidth: 1, borderBottomColor: HAIRLINE }}>
                      <Text {...COMPACT_TEXT} className="flex-1 text-[15px] font-semibold text-white">
                        {nameOf(food, language)}
                      </Text>
                      <SymbolView name={{ ios: 'plus.circle.fill', android: 'add_circle', web: 'add_circle' }} tintColor={BRAND} size={22} />
                    </Pressable>
                  ))}
                </View>
              ) : foods.length < MAX_FOODS ? (
                <Pressable onPress={() => setAdding(true)} disabled={!!busy} accessibilityRole="button" className="min-h-11 flex-row items-center self-start active:opacity-60" style={{ gap: 6 }}>
                  <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor={BRAND} size={14} />
                  <Text {...COMPACT_TEXT} className="text-sm font-bold text-white">
                    {t('ate.addFood')}
                  </Text>
                </Pressable>
              ) : null}

              {foods.length ? (
                <View className="mt-4" style={{ gap: 14 }}>
                  {planKcal > 0 ? (
                    <CompareBar label={swap ? t('ate.planned', { title: planTitle }) : t('ate.fullPlan')} value={t('mo.kcal', { n: planKcal.toLocaleString(format.locale) })} low={planKcal} high={planKcal} max={top} />
                  ) : null}
                  <CompareBar label={swap || !planKcal ? t('ate.you') : t('ate.withExtra')} value={kcalText(base + total.min, base + total.max)} low={base + total.min} high={base + total.max} max={top} own />
                  <Text {...COMPACT_TEXT} className="text-[13px] leading-[18px] text-muted">
                    {t('ate.estimate')}
                  </Text>
                </View>
              ) : null}
              {problem ? <View className="mt-4">{problem}</View> : null}
            </View>
          ) : null}
        </KeyboardScroll>

        {/* The buttons stay at the bottom, above the keyboard. */}
        <View style={{ gap: 10, paddingHorizontal: 20, paddingTop: 10, paddingBottom: insets.bottom + 14, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          {stuck && !busy ? <OutlineButton label={t('ate.saveNoKcal')} onPress={() => void save(false)} /> : null}
          {step === 'photo' && !photo ? (
            <>
              <Pressable
                onPress={() => void pick('library')}
                accessibilityRole="button"
                className="items-center justify-center rounded-full active:opacity-80"
                style={{ minHeight: 50, paddingHorizontal: 16, backgroundColor: tc('#ffffff') }}>
                <Text {...COMPACT_TEXT} className="text-center text-[15px] font-bold" style={{ color: INK }}>
                  {t('ate.gallery')}
                </Text>
              </Pressable>
              <OutlineButton
                label={t('ate.noPhoto')}
                onPress={() => {
                  clearProblem();
                  setStep('write');
                  }}
              />
            </>
          ) : null}
          {step === 'photo' && photo && stuck && !busy ? (
            <>
              <OutlineButton label={t('common.tryAgain')} onPress={() => void find(photo)} />
              <OutlineButton
                label={t('ate.write')}
                onPress={() => {
                  clearProblem();
                  setPhoto(null);
                  setStep('write');
                  }}
              />
            </>
          ) : null}
          {step === 'write' ? (
            <>
              <BigButton label={t(busy === 'find' ? 'ate.finding' : 'ate.find')} onPress={() => void find(null)} disabled={!text.trim()} waiting={busy === 'find'} />
              <Pressable
                onPress={() => {
                  clearProblem();
                  setStep('photo');
                }}
                disabled={!!busy}
                accessibilityRole="button"
                className="min-h-11 flex-row items-center justify-center active:opacity-60"
                style={{ gap: 8 }}>
                <SymbolView name={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }} tintColor={tc('#ffffff')} size={17} />
                <Text {...COMPACT_TEXT} className="text-sm font-bold text-white">
                  {t('ate.usePhoto')}
                </Text>
              </Pressable>
            </>
          ) : null}
          {step === 'check' ? (
            <BigButton
              label={busy === 'save' ? t('meal.saving') : swap ? t('ate.saveSwap', { n: POINTS_SWAP }) : t('ate.saveExtra')}
              onPress={() => void save(true)}
              disabled={!foods.length}
              waiting={busy === 'save'}
            />
          ) : null}
        </View>
      </KeyboardAvoidingView>
      <MealCamera
        visible={shooting}
        onClose={() => setShooting(false)}
        onTaken={(shot) => {
          setShooting(false);
          gotPhoto(shot);
        }}
      />
    </View>
  );
}
