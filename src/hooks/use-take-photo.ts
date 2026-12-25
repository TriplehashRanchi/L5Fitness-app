import { useState } from 'react';

import { loadCamera } from '@/components/meal-camera';
import type { Key } from '@/lib/i18n';

export type TakenPhoto = { uri: string; mimeType?: string | null };

/**
 * A photo taken now, never one from the gallery. The camera inside the app is used when the build has it: show
 * `<MealCamera visible={shooting} />` and hand what it takes to `onPhoto`. `problem` is a key to show with t().
 */
export function useTakePhoto(onPhoto: (photo: TakenPhoto) => void) {
  const [shooting, setShooting] = useState(false);
  const [problem, setProblem] = useState<{ key: Key; settings?: boolean } | null>(null);

  const take = async () => {
    setProblem(null);
    const inApp = loadCamera();
    try {
      if (inApp) {
        const permission = await inApp.Camera.requestCameraPermissionsAsync();
        if (permission.granted) setShooting(true);
        else setProblem({ key: 'acc.cameraOff', settings: permission.canAskAgain === false });
        return;
      }
      let ImagePicker: typeof import('expo-image-picker');
      try {
        // Native code an older build may not have: loaded only when needed, so it can never crash the app.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        ImagePicker = require('expo-image-picker');
      } catch {
        setProblem({ key: 'acc.photoNewBuild' });
        return;
      }
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setProblem({ key: 'acc.cameraOff', settings: permission.canAskAgain === false });
        return;
      }
      // Copied as taken (see add-meal: shrinking it made Android close the app).
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, exif: false });
      if (!result.canceled) onPhoto({ uri: result.assets[0].uri, mimeType: result.assets[0].mimeType });
    } catch {
      setProblem({ key: 'acc.cameraFailed' });
    }
  };

  return { take, shooting, setShooting, problem };
}
