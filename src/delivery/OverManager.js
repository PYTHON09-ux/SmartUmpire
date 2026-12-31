/** Over counting driven by the umpire's confirmed outcome (not by detections).
 *  Wides and no-balls are deliveries that do not count towards the six legal balls. */
export const initialOver = (ballsPerOver = 6) => ({ ballsPerOver, over: 1, legal: 0, deliveries: 0, wides: 0, noBalls: 0, history: [], overJustCompleted: false });
export function applyOutcome(s, outcome) {
  if (outcome === 'dead') return { ...s, overJustCompleted: false };
  const n = { ...s, deliveries: s.deliveries + 1, overJustCompleted: false, history: [...s.history, { over: s.over, outcome, at: Date.now() }] };
  if (outcome === 'wide') n.wides++; else if (outcome === 'no-ball') n.noBalls++; else { n.legal++; if (n.legal >= n.ballsPerOver) { n.over++; n.legal = 0; n.overJustCompleted = true; } }
  return n;
}
export const undoLast = s => s.history.slice(0, -1).reduce((st, x) => applyOutcome(st, x.outcome), initialOver(s.ballsPerOver));
