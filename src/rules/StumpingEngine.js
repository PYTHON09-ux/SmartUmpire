import { analyseBatsmanAtCrease } from './CreaseAnalysis.js';
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** Stumping needs: wicket broken + ball got past the striker + keeper at the wicket + striker out of crease. */
export function analyseStumping({ entries, wicketEvent, ground, mapper, opts }) {
  const c = { ballRadius: 0.12, keeperRadius: 0.15, lookback: 1.5, ...opts }, tb = wicketEvent.t;
  const w = mapper?.ready ? mapper.groundToImage({ x: 0, y: 0 }) : null, observed = [], inferred = [];
  if (!w) return { type: 'stumping', suggestion: 'inconclusive', confidence: 0, wicketBreakT: tb, observed, inferred: ['Camera is not calibrated'], caveat: '' };
  const balls = entries.filter(e => e.ball && e.t >= tb - c.lookback && e.t <= tb);
  const nearStriker = balls.some(e => d(e.ball, w) < c.ballRadius), keeper = entries.find(e => e.keeper && Math.abs(e.t - tb) <= 0.3 && d(e.keeper, w) < c.keeperRadius);
  observed.push(nearStriker ? 'Ball seen near the striker\'s wicket before the break (detected)' : 'Ball not seen near the striker\'s wicket before the break');
  observed.push(keeper ? 'Wicketkeeper detected at the wicket (detected)' : 'Wicketkeeper not detected at the wicket');
  const a = analyseBatsmanAtCrease(entries, tb, ground, opts); observed.push(...a.observations); inferred.push(...a.reasons);
  let suggestion = 'inconclusive';
  if (!keeper || !nearStriker) inferred.push('Stumping conditions (ball past striker, keeper at wicket) not established');
  else suggestion = a.summary === 'out-evidence' ? 'possible-stumping' : a.summary === 'safe-evidence' ? 'likely-not-out' : 'inconclusive';
  return { type: 'stumping', suggestion, confidence: a.confidence * (wicketEvent.confidence ?? 0.5), wicketBreakT: tb, observed, inferred, detail: a, caveat: 'Observed items are detections; inferred items are conclusions drawn from them. Final law decision is the umpire\'s.' };
}
