/** The AI coach (L5Fitness-api: /ai/status and /ai/chat). The key lives on the server, never in the app. */
import { deleteMeal, undoWater } from '@/lib/fitness-api';
import { api } from '@/lib/http';
import { untickItem, tickItem } from '@/lib/wellness-api';

/** One turn of the conversation, as the server wants it. A question may carry a photo (uploaded first). */
export type AiTurn = { role: 'user' | 'assistant'; content: string; uploadId?: string };

/** Something the coach did in the app while answering. The app shows it under the answer with an undo. */
export type CoachAction =
  | { kind: 'water'; id: string; day: string; amountMl: number }
  | { kind: 'weight'; id: string; day: string; weightKg: number }
  | { kind: 'meal'; id: string; day: string; mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack'; name: string; kcal: string }
  | { kind: 'plan'; id: string; day: string; title: string; done: boolean }
  | { kind: 'replan'; id: string; day: string; summary: string };

/** Whether the coach is switched on (the server has its key). */
export const getAiStatus = () => api<{ enabled: boolean; name: string }>('/ai/status');

/**
 * Asks the coach. The whole conversation so far is sent each time (the server keeps nothing), ending with
 * the new question. `requestId` names this question: while the answer is being written its pieces arrive
 * over the live connection as `ai:delta` events with the same id, and the full answer is what this returns.
 * `day` is the member's own calendar day (YYYY-MM-DD), so "today's plan" is the right day in any time zone.
 */
export const askCoach = (messages: AiTurn[], requestId: string, day: string) =>
  api<{ reply: string; actions?: CoachAction[] }>('/ai/chat', { method: 'POST', body: { messages, requestId, day }, timeoutMs: 120_000 });

/** Takes back what the coach did. A weigh-in is not undone here: a new one replaces it. */
export async function undoAction(action: CoachAction) {
  switch (action.kind) {
    case 'water':
      await undoWater(action.id, action.day);
      return;
    case 'meal':
      await deleteMeal(action.id);
      return;
    case 'plan':
      await (action.done ? untickItem(action.id) : tickItem(action.id));
      return;
    default:
      return;
  }
}
