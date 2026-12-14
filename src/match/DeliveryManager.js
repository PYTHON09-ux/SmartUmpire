import { saveMatch } from './MatchManager.js';
/** Delivery lifecycle: each delivery gets a number, batter, bowler and start time (shared clock). */
export async function startDelivery(match, { batter = '', bowler = '' } = {}) {
  const d = { no: match.deliveries.length + 1, batter, bowler, t0: performance.now() / 1000, at: Date.now() };
  match.deliveries.push(d); await saveMatch(match); return d;
}
