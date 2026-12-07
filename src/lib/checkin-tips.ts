import type { Key } from '@/lib/i18n';
import type { AlcoholType, CheckinInput } from '@/lib/progress-api';

/** One standard drink in ml, by kind (the server counts the same way). */
const DRINK_ML: Record<AlcoholType, number> = { beer: 330, wine: 150, spirits: 30 };

/** Standard drinks in an amount: 0 for none, at least 1 for any. */
export const drinksFrom = (ml: number, type: AlcoholType) => (ml <= 0 ? 0 : Math.min(30, Math.max(1, Math.round(ml / DRINK_ML[type]))));

/**
 * What to tell the member for today, straight after their check-in: simple rules on their own answers, no AI.
 * Up to 3 tips, the most important first. When nothing stands out, one line of encouragement.
 */
export function checkinTips(a: CheckinInput): Key[] {
  const tips: Key[] = [];
  if ((a.alcoholDrinks ?? 0) >= 5) tips.push('wb.tipAlcoholHeavy');
  else if ((a.alcoholDrinks ?? 0) >= 1) tips.push('wb.tipAlcohol');
  if ((a.sleepHours != null && a.sleepHours < 6) || (a.sleepQuality != null && a.sleepQuality <= 2)) tips.push('wb.tipSleep');
  if (a.energy != null && a.energy <= 2) tips.push('wb.tipEnergy');
  if (a.stress != null && a.stress >= 4) tips.push('wb.tipStress');
  if (a.hunger != null && a.hunger >= 4) tips.push('wb.tipHunger');
  return tips.length ? tips.slice(0, 3) : ['wb.tipGood'];
}
