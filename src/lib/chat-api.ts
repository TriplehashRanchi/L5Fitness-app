/**
 * Chat (L5Fitness-api). Two kinds of conversation, each between two sides:
 *   a member and their dietitian   /chat  and  /dietitian/clients/:id/chat
 *   a dietitian and the admin      /dietitian/admin-chat
 * and the group chats inside communities (below).
 */
import type { CoachingStatus } from '@/lib/fitness-api';
import { api } from '@/lib/http';

export type ChatMessage = {
  id: string;
  body: string;
  /** Written by the person looking at the screen. */
  mine: boolean;
  createdAt: string;
  readAt: string | null;
  /** The id the sender's app gave it, so a message sent twice is stored once. */
  clientId?: string | null;
  /** In a community group: who wrote it (their group name, or a staff member's name; null for someone who left). */
  name?: string | null;
  /** In a community group: what kind of person wrote it. */
  from?: 'member' | 'dietitian' | 'admin';
  /** In a community group: a short one-way code of a member who wrote it, so a blocked member can be hidden (never their id). */
  senderKey?: string | null;
};

/**
 * One page of a conversation, oldest first.
 * `threadId` names the conversation for the live connection; `seenAt` is when the other side last read
 * one of my messages; `hasMore` says older messages exist (not given when asking for "after").
 */
export type ChatPage = { threadId: string | null; messages: ChatMessage[]; seenAt: string | null; hasMore?: boolean; /** Members this person blocked (their senderKey): a member's group chat sends it. */ blocked?: string[] };
export type MyChat = ChatPage & { coaching: CoachingStatus; dietitian: { name: string; image: string | null } | null };

/** Which part to load: the newest page (nothing), what came after a time, or the page before a time. */
export type ChatWindow = { after?: string; before?: string };
export type LoadChat = (window?: ChatWindow) => Promise<ChatPage>;
export type SendChat = (body: string, clientId: string) => Promise<{ message: ChatMessage }>;

const part = (w?: ChatWindow) => (w?.after ? `?after=${encodeURIComponent(w.after)}` : w?.before ? `?before=${encodeURIComponent(w.before)}` : '');
const post = (path: string, body: string, clientId: string) => api<{ message: ChatMessage }>(path, { method: 'POST', body: { body, clientId } });

// Member
export const getMyChat = (w?: ChatWindow) => api<MyChat>(`/chat${part(w)}`);
export const sendMyMessage: SendChat = (body, clientId) => post('/chat', body, clientId);

// Dietitian ↔ a client
const clientPath = (id: string) => `/dietitian/clients/${encodeURIComponent(id)}/chat`;
export const getClientChat = (id: string, w?: ChatWindow) => api<ChatPage>(`${clientPath(id)}${part(w)}`);
export const sendClientMessage = (id: string, body: string, clientId: string) => post(clientPath(id), body, clientId);

// Dietitian ↔ the admin
export const getAdminChat = (w?: ChatWindow) => api<ChatPage>(`/dietitian/admin-chat${part(w)}`);
export const sendAdminMessage: SendChat = (body, clientId) => post('/dietitian/admin-chat', body, clientId);

/** Unread messages: from each client, and from the admin. */
export const getUnreadChats = () => api<{ clients: { memberId: string; unread: number; lastAt: string }[]; admin: number }>('/dietitian/chat/unread');

// Community group chats. A community holds groups; each group has its own chat. A member opens the groups of
// the communities they are in; staff those of communities they host; the admin all.
/** Who may write in a group: everyone in the community, or only the team (announcements). */
export type GroupChatMode = 'everyone' | 'staff';
export type GroupInfo = {
  id: string;
  name: string;
  description?: string | null;
  chatMode: GroupChatMode;
  communityId: string;
  communityName: string;
  members: number;
  active?: boolean;
  communityImage?: string | null;
  communityImageKey?: string | null;
  /** The community's own chat, not one of its groups. */
  main?: boolean;
};
/** Why the person holding the phone may not write here now: announcements only, or muted. */
export type CannotWrite = 'staff' | 'muted' | null;
export type GroupPage = ChatPage & { joined: boolean; group?: GroupInfo; displayName?: string | null; cannotWrite?: CannotWrite; mutedUntil?: string | null };
const myGroupPath = (gid: string) => `/me/community-groups/${encodeURIComponent(gid)}/chat`;
export const getMyGroupChat = (gid: string, w?: ChatWindow) => api<GroupPage>(`${myGroupPath(gid)}${part(w)}`);
export const sendMyGroupMessage = (gid: string, body: string, clientId: string) => post(myGroupPath(gid), body, clientId);
export const deleteMyGroupMessage = (id: string) => api<void>(`/me/community/chat/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** Report and block in a community chat (App Store rule for user-written content). */
export type ReportReason = 'abuse' | 'spam' | 'sexual' | 'unsafe' | 'other';
export const reportMessage = (id: string, reason: ReportReason) => api<{ ok: true }>(`/me/community/chat/${encodeURIComponent(id)}/report`, { method: 'POST', body: { reason } });
export const blockWriter = (id: string) => api<{ blocked: { key: string; name: string | null } }>(`/me/community/chat/${encodeURIComponent(id)}/block`, { method: 'POST' });
export type BlockedPerson = { id: string; name: string | null; key: string; createdAt: string };
export const getMyBlocks = () => api<{ blocks: BlockedPerson[] }>('/me/community/blocks');
export const unblockPerson = (id: string) => api<void>(`/me/community/blocks/${encodeURIComponent(id)}`, { method: 'DELETE' });

const staffPath = (id: string) => `/dietitian/community/${encodeURIComponent(id)}`;
const staffGroupChatPath = (gid: string) => `/dietitian/community/groups/${encodeURIComponent(gid)}/chat`;
export const getGroupChat = (gid: string, w?: ChatWindow) => api<GroupPage>(`${staffGroupChatPath(gid)}${part(w)}`);
export const sendGroupMessage = (gid: string, body: string, clientId: string) => post(staffGroupChatPath(gid), body, clientId);
export const deleteGroupMessage = (id: string) => api<void>(`/dietitian/community/messages/${encodeURIComponent(id)}`, { method: 'DELETE' });

export type LastMessage = { body: string; createdAt: string; mine: boolean; name?: string | null; from?: ChatMessage['from']; /** The group it was written in. */ group?: string };
/** One group of a community in a list: its last message and (for a member) what is unread. */
export type CommunityGroup = { id: string; name: string; description: string | null; chatMode: GroupChatMode; unread: number; last: LastMessage | null; position?: number };
export type Host = { id: string; name: string | null; image: string | null };
/** A community as its hosts and the admin see it. */
export type StaffGroup = {
  id: string;
  name: string;
  members: number;
  active?: boolean;
  description: string | null;
  rules: string | null;
  joinMode: 'open' | 'request' | 'invite';
  capacity: number | null;
  groupCount: number;
  requests: number;
  invited: number;
  hosts: Host[];
  last: LastMessage | null;
};
export const getStaffGroups = () => api<{ groups: StaffGroup[]; canCreate: boolean }>('/dietitian/community');

/** Someone with a place in a community, as staff see them (their real name too, so a poor choice can be dealt with). */
export type GroupPerson = {
  memberId: string;
  status: 'active' | 'requested' | 'invited';
  name: string | null;
  email: string | null;
  image: string | null;
  displayName: string | null;
  mutedUntil: string | null;
  since: string;
  joinedAt: string | null;
  invitedBy: string | null;
  /** Whether the community's rules still fit them (a profile can change after joining). */
  fits: boolean;
};
export type StaffGroupDetail = { community: StaffGroup; chat?: CommunityGroup | null; groups: CommunityGroup[]; people: GroupPerson[]; canEdit: boolean };
export const getStaffGroup = (id: string) => api<StaffGroupDetail>(staffPath(id));
/** Groups inside a community: hosts and the admin add, change, move and remove them. */
export type GroupInput = { name: string; description?: string | null; chatMode: GroupChatMode };
export const createCommunityGroup = (id: string, g: GroupInput) => api<{ group: CommunityGroup }>(`${staffPath(id)}/groups`, { method: 'POST', body: g });
export const updateCommunityGroup = (id: string, gid: string, g: GroupInput) =>
  api<{ group: CommunityGroup }>(`${staffPath(id)}/groups/${encodeURIComponent(gid)}`, { method: 'PUT', body: g });
export const moveCommunityGroup = (id: string, gid: string, step: -1 | 1) =>
  api<{ groups: CommunityGroup[] }>(`${staffPath(id)}/groups/${encodeURIComponent(gid)}/move`, { method: 'POST', body: { step } });
export const deleteCommunityGroup = (id: string, gid: string) => api<void>(`${staffPath(id)}/groups/${encodeURIComponent(gid)}`, { method: 'DELETE' });
export const approvePerson = (id: string, memberId: string) => api<{ ok: true }>(`${staffPath(id)}/people/${encodeURIComponent(memberId)}/approve`, { method: 'POST' });
/** Declines a request, withdraws an invitation, or removes a member. */
export const removePerson = (id: string, memberId: string) => api<void>(`${staffPath(id)}/people/${encodeURIComponent(memberId)}`, { method: 'DELETE' });
/** hours: null = unmute, 0 = until unmuted. */
export const mutePerson = (id: string, memberId: string, hours: number | null) =>
  api<{ ok: true }>(`${staffPath(id)}/people/${encodeURIComponent(memberId)}/mute`, { method: 'PUT', body: { hours } });

/** What the member's Chat tab lists. Asking marks nothing read. */
export type MyChats = {
  coaching: CoachingStatus;
  dietitian: { name: string; image: string | null; online: boolean; last: LastMessage | null; unread: number } | null;
  /** `lastIn`: where the newest message was written ("Community · Group"). */
  community: { count: number; unread: number; invitations: number; last: LastMessage | null; lastIn: string | null };
};
export const getMyChats = () => api<MyChats>('/me/chats');

/** An id for a message made on this phone (the shape of a UUID; it only has to be unique for this sender). */
export function newMessageId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
