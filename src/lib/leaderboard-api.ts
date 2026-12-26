import { api } from '@/lib/http';

// ── Leaderboard ──────────────────────────────────────────────────────────────────────────────
// Points for doing the plan, worked out on the server (L5Fitness-api: services/points.js). The board is weekly
// (Monday to Sunday) and starts from zero each Monday. Everyone is on it unless they hide.

export type LeaderboardScope = 'community' | 'app';
/** `image` is the person's account picture (from Google sign-in), when they have one. */
/** `move`: places moved since yesterday (2 = up two, -1 = down one); null when there is nothing to compare with. */
export type LeaderboardRow = { rank: number; name: string | null; image: string | null; points: number; you: boolean; move: number | null };
export type PointsDetail = { plan: number; bonus: number; water: number; steps: number; checkin: number; streak: number };
export type PointsRule = { tick: number; planDone: number; water: number; steps: number; checkin: number; streakWeek: number; streakMonth: number; dayCap: number };

export type Leaderboard = {
  week: 'this' | 'last';
  weekStart: string;
  weekEnd: string;
  /** Days left this week, today included (0 for last week). */
  daysLeft: number;
  /** 'app' when the member is in no community. */
  scope: LeaderboardScope;
  community: { id: string; name: string } | null;
  communities: { id: string; name: string }[];
  hidden: boolean;
  onBreak: boolean;
  /** People on this board. */
  count: number;
  top: LeaderboardRow[];
  /** Two above and two below the member when they are past the top ten. */
  near: LeaderboardRow[];
  /** Null when the member is hidden or on a break. */
  me: { rank: number; points: number; name: string | null; image: string | null; move: number | null } | null;
  /** The nearest person with more points. */
  ahead: { name: string | null; by: number } | null;
  /** The member's own points this week, always. */
  myPoints: number;
  today: { points: number; detail: PointsDetail | null };
  rule: PointsRule;
};

export const getLeaderboard = (o: { scope?: LeaderboardScope; community?: string; week?: 'this' | 'last' } = {}) => {
  const q = new URLSearchParams();
  if (o.scope) q.set('scope', o.scope);
  if (o.community) q.set('community', o.community);
  if (o.week) q.set('week', o.week);
  const s = q.toString();
  return api<Leaderboard>(`/me/leaderboard${s ? `?${s}` : ''}`);
};

export const setLeaderboardHidden = (hidden: boolean) =>
  api<{ hidden: boolean }>('/me/leaderboard', { method: 'PUT', body: { hidden } });

/** The streak (days in a row with something finished), and every point ever earned. */
export type Score = { streak: number; xp: number };
export const getScore = () => api<Score>('/me/score');

/** The Streak page. `days`: every day that counts, newest first (services/streak.js has the rule). */
export type StreakDetail = { today: string; streak: number; best: number; days: string[] };
export const getStreak = () => api<StreakDetail>('/me/streak');
