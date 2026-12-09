import { requireOptionalNativeModule } from 'expo';
import { SymbolView } from 'expo-symbols';
import { useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/providers/language-provider';
import { tc } from '@/lib/theme';

type CameraModule = typeof import('expo-camera');
type CameraRef = InstanceType<CameraModule['CameraView']>;

let camera: CameraModule | null | undefined;
/**
 * The in-app camera is native code. An app build made before it was added does not contain it, and importing it
 * directly would crash the app. So it is loaded here when needed; null means "use the phone's own camera instead".
 */
export function loadCamera(): CameraModule | null {
  if (camera !== undefined) return camera;
  // Ask first whether the native part is in this build: requiring expo-camera without it logs a red error even when caught.
  if (!requireOptionalNativeModule('ExpoCamera')) {
    camera = null;
    return camera;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    camera = require('expo-camera') as CameraModule;
  } catch {
    camera = null;
  }
  return camera;
}

const BRAND = tc('#3ddc68');

/**
 * Takes the meal photo inside the app. The phone's own camera app makes Android close this app behind it on many
 * phones (the member was thrown out and the photo lost); with the camera inside the app, the app never leaves.
 */
export function MealCamera({
  visible,
  onClose,
  onTaken,
}: {
  visible: boolean;
  onClose: () => void;
  onTaken: (photo: { uri: string; mimeType: string }) => void;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const mod = loadCamera();
  const ref = useRef<CameraRef | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [error, setError] = useState<string | null>(null);

  if (!mod) return null;
  const { CameraView } = mod;

  const close = () => {
    setReady(false);
    setError(null);
    onClose();
  };

  const shoot = async () => {
    if (!ref.current || busy || !ready) return;
    setBusy(true);
    setError(null);
    try {
      // 0.6 keeps a meal photo around 1 MB: sharp enough, and quick to upload.
      const pic = await ref.current.takePictureAsync({ quality: 0.6, exif: false });
      if (!pic?.uri) throw new Error('no picture');
      setReady(false);
      onTaken({ uri: pic.uri, mimeType: 'image/jpeg' });
    } catch {
      setError(t('acc.shotFailed'));
    } finally {
      setBusy(false);
    }
  };

  const round = { width: 52, height: 52, borderRadius: 26, backgroundColor: tc('rgba(0,0,0,0.55)') } as const;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close} statusBarTranslucent presentationStyle="fullScreen">
      <View className="flex-1" style={{ backgroundColor: tc('#000000') }}>
        {visible ? (
          <CameraView
            ref={ref}
            style={{ flex: 1 }}
            facing={facing}
            mode="picture"
            animateShutter
            onCameraReady={() => setReady(true)}
            onMountError={() => setError(t('acc.cameraFailed'))}
          />
        ) : null}

        <View className="absolute flex-row justify-between" style={{ top: insets.top + 12, left: 20, right: 20 }}>
          <Pressable onPress={close} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.close')} className="items-center justify-center active:opacity-70" style={round}>
            <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} tintColor={tc('#ffffff')} size={18} />
          </Pressable>
        </View>

        {error ? (
          <View accessibilityRole="alert" className="absolute rounded-2xl px-4 py-3" style={{ left: 20, right: 20, bottom: insets.bottom + 140, backgroundColor: tc('rgba(0,0,0,0.75)') }}>
            <Text maxFontSizeMultiplier={1.3} className="text-center text-sm font-semibold text-white">
              {error}
            </Text>
          </View>
        ) : null}

        <View className="absolute flex-row items-center justify-between" style={{ left: 32, right: 32, bottom: insets.bottom + 36 }}>
          <View style={{ width: 52 }} />
          <Pressable
            onPress={() => void shoot()}
            disabled={!ready || busy}
            accessibilityRole="button"
            accessibilityLabel={t('acc.shutterA11y')}
            accessibilityState={{ disabled: !ready || busy, busy }}
            className="items-center justify-center active:opacity-80"
            style={{ width: 80, height: 80, borderRadius: 40, borderWidth: 4, borderColor: tc('#ffffff'), opacity: ready ? 1 : 0.5 }}>
            <View className="items-center justify-center" style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: BRAND }}>
              {busy ? <ActivityIndicator color={tc('#050a07')} /> : null}
            </View>
          </Pressable>
          <Pressable
            onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
            disabled={busy}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('acc.flipA11y')}
            className="items-center justify-center active:opacity-70"
            style={round}>
            <SymbolView name={{ ios: 'arrow.triangle.2.circlepath.camera', android: 'flip_camera_android', web: 'flip_camera_android' }} tintColor={tc('#ffffff')} size={20} />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
