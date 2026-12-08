import { ChatRow, SymbolPicture } from '@/components/chat/chat-row';
import type { CommunityGroup } from '@/lib/chat-api';
import { useLanguage } from '@/providers/language-provider';

const ANNOUNCE_ICON = { ios: 'megaphone.fill', android: 'campaign', web: 'campaign' } as const;
const TALK_ICON = { ios: 'bubble.left.and.bubble.right.fill', android: 'forum', web: 'forum' } as const;

/**
 * One group inside a community, in a list: a megaphone for a group only the team writes in, speech bubbles
 * for the others; the last thing said (or what the group is for) and how much is new. Opens its chat.
 */
export function GroupRow({ g, first, size = 48, onPress }: { g: CommunityGroup; first?: boolean; size?: number; onPress: () => void }) {
  const { t } = useLanguage();
  const last = g.last;
  const who = !last || last.mine ? null : last.from === 'admin' ? t('ch.staffTeam') : (last.name ?? t('ch.formerMember'));
  const sub = last
    ? who
      ? t('ch.someone', { name: who, text: last.body })
      : t('ch.you', { text: last.body })
    : (g.description ?? (g.chatMode === 'staff' ? t('ch.teamPosts') : t('ch.groupEmpty')));
  return (
    <ChatRow
      first={first}
      title={g.name}
      subtitle={sub}
      at={last?.createdAt}
      unread={g.unread}
      label={`${g.name}. ${sub}${g.unread ? `. ${t('ch.unread', { n: g.unread })}` : ''}`}
      onPress={onPress}
      picture={<SymbolPicture name={g.chatMode === 'staff' ? ANNOUNCE_ICON : TALK_ICON} size={size} />}
    />
  );
}
