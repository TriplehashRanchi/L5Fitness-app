import { Image } from 'expo-image';
import { useState } from 'react';

import { SymbolPicture } from '@/components/chat/chat-row';
import { tc } from '@/lib/theme';

const GROUP_ICON = { ios: 'person.3.fill', android: 'groups', web: 'groups' } as const;

/**
 * A community's picture, set by the admin: a rounded square, as WhatsApp shows communities (people and groups
 * are round). The link changes on every load, so it is cached on the phone by the picture's key instead.
 * Without a picture (or when it cannot load) it shows the people symbol.
 */
export function CommunityPicture({ image, imageKey, size = 52 }: { image?: string | null; imageKey?: string | null; size?: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  const radius = Math.round(size * 0.28);
  if (!image || failed === image) {
    return (
      <SymbolPicture name={GROUP_ICON} size={size} radius={radius} />
    );
  }
  return (
    <Image
      source={{ uri: image, cacheKey: imageKey ?? undefined }}
      style={{ width: size, height: size, borderRadius: radius, backgroundColor: tc('rgba(255,255,255,0.08)') }}
      contentFit="cover"
      transition={150}
      cachePolicy="disk"
      onError={() => setFailed(image)}
      accessibilityIgnoresInvertColors
      accessible={false}
    />
  );
}
