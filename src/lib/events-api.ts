import type { ReportReason } from '@/lib/chat-api';
import { api } from '@/lib/http';

// ── Events ───────────────────────────────────────────────────────────────────────────────────
// The admin starts one ("Eat a salad every day" for 3 months). Members join and add one photo a day; the results
// open when it is over. Which day it is comes from the server (the gym's day), never from the phone.

export type EventSummary = {
  id: string;
  title: string;
  description: string;
  image: string | null;
  startsOn: string;
  endsOn: string;
  status: 'upcoming' | 'live' | 'ended';
  /** Today's place in it: day 12 of 90. */
  day: number;
  totalDays: number;
  /** How many have joined. */
  people: number;
  joined: boolean;
  myDays: number;
  doneToday: boolean;
};
export type EventResult = { rank: number; name: string | null; image: string | null; days: number; streak: number; you: boolean };
/** One photo in the event's feed. `count` is how many days its member had done with it. */
export type EventPhoto = { id: string; day: string; createdAt: string; url: string; mine: boolean; name: string | null; image: string | null; count: number };
export type EventDetail = {
  /** `peopleToday`: how many have added today's photo. */
  event: EventSummary & { peopleToday: number };
  /** The member's own photos, newest first. */
  entries: { day: string; url: string }[];
  /** Null until the event is over. */
  results: EventResult[] | null;
};

export const getEvents = async () => (await api<{ events: EventSummary[] }>('/me/events')).events;
export const getEvent = (id: string) => api<EventDetail>(`/me/events/${id}`);
export const joinEvent = (id: string) => api<EventDetail>(`/me/events/${id}/join`, { method: 'POST' });
export const leaveEvent = (id: string) => api<EventDetail>(`/me/events/${id}/join`, { method: 'DELETE' });
export const addEventPhoto = (id: string, uploadId: string) => api<EventDetail>(`/me/events/${id}/entry`, { method: 'POST', body: { uploadId } });
/** Everyone's photos, newest first, for those who joined. `before` is the last photo already shown. */
export const getEventFeed = (id: string, before?: string) =>
  api<{ today: string; photos: EventPhoto[]; hasMore: boolean }>(`/me/events/${id}/feed${before ? `?before=${before}` : ''}`);
export const reportEventPhoto = (photoId: string, reason: ReportReason) => api<{ ok: true }>(`/me/events/photos/${photoId}/report`, { method: 'POST', body: { reason } });
export const blockEventMember = (photoId: string) => api<{ ok: true }>(`/me/events/photos/${photoId}/block`, { method: 'POST' });

/** "3 Jan" for a day written 2026-01-03, in the member's language. */
export function shortDay(day: string, locale: string) {
  try {
    return new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  } catch {
    return day;
  }
}
