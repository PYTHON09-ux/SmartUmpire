/**
 * Where is the batsman relative to the striker's crease at time t? Uses only landmarks the pose
 * model was confident about, projected to the ground plane. Ground coords: crease is the line
 * y = strikerCrease; "inside" (safe side) means y < strikerCrease, i.e. between crease and stumps.
 * A foot only counts as GROUNDED if it is nearly stationary around t; otherwise it is 'air' or
 * 'unknown'. Points within `margin` of the line are 'uncertain', never inside/outside.
 */
const FOOT = { l: ['lAnkle', 'lHeel', 'lToe'], r: ['rAnkle', 'rHeel', 'rToe'] };
const nearest = (entries, t, maxDt) => entries.filter(e => e.body && Math.abs(e.body.t - t) <= maxDt).sort((a, b) => Math.abs(a.body.t - t) - Math.abs(b.body.t - t))[0];

export function classifyMargin(y, crease, margin) { const m = crease - y; return m > margin ? 'inside' : m < -margin ? 'outside' : 'uncertain'; }

export function analyseBatsmanAtCrease(entries, t, ground, o = {}) {
  const c = { maxDt: 0.2, win: 0.12, requireBat: true, marginUnits: ground.pitchWidth * 0.04, groundedSpeed: ground.pitchWidth * 0.5, ...o };
  const obs = [], e = nearest(entries, t, c.maxDt);
  if (!e) return { summary: 'inconclusive', reasons: ['Batsman not tracked near the event time'], feet: [], bat: null, confidence: 0, observations: obs };
  const crease = ground.strikerCrease, near = entries.filter(x => x.body && Math.abs(x.body.t - t) <= c.win);
  const feet = [];
  for (const [side, names] of Object.entries(FOOT)) {
    const pts = names.filter(n => e.body.feet[n]?.g).map(n => ({ n, g: e.body.feet[n].g, vis: e.body.feet[n].vis, st: classifyMargin(e.body.feet[n].g.y, crease, c.marginUnits), m: crease - e.body.feet[n].g.y }));
    if (!pts.length) { feet.push({ side, state: 'not-visible', grounded: null }); continue; }
    const ref = pts.find(p => p.n.endsWith('Ankle')) ?? pts[0];
    const trail = near.map(x => x.body.feet[ref.n]?.g).filter(Boolean); let speed = null;
    if (trail.length >= 2) { const dt = near.filter(x => x.body.feet[ref.n]?.g).at(-1).body.t - near.filter(x => x.body.feet[ref.n]?.g)[0].body.t; speed = dt > 0 ? Math.hypot(trail.at(-1).x - trail[0].x, trail.at(-1).y - trail[0].y) / dt : null; }
    const grounded = speed == null ? null : speed <= c.groundedSpeed;
    const state = pts.some(p => p.st === 'inside') ? 'inside' : pts.length >= 2 && pts.every(p => p.st === 'outside') ? 'outside' : 'uncertain';
    feet.push({ side, state, grounded, speed, margin: Math.max(...pts.map(p => p.m)), points: pts.length, vis: pts.reduce((s, p) => s + p.vis, 0) / pts.length });
    obs.push(`${side === 'l' ? 'Left' : 'Right'} foot: ${state}${grounded === true ? ', grounded' : grounded === false ? ', moving (in air or sliding)' : ', grounding unknown'} (observed, ${pts.length} landmark(s))`);
  }
  // Bat: tip position is an estimate and only meaningful when the tip is stationary (touching ground).
  const bats = entries.filter(x => x.bat?.tip && Math.abs(x.t - t) <= c.win); let bat = null;
  if (bats.length >= 2 && ground) {
    const f = bats[0].bat.tip, l = bats.at(-1).bat.tip, dt = bats.at(-1).t - bats[0].t, still = dt > 0 && Math.hypot(l.x - f.x, l.y - f.y) / dt < 0.1;
    bat = { grounded: still, tip: l, note: 'tip is an estimate from a bounding box' };
    obs.push(`Bat tip ${still ? 'stationary (possibly grounded)' : 'moving'} (estimated)`);
  }
  const grounded = feet.filter(f => f.grounded === true);
  let summary = 'inconclusive', reasons = [];
  if (grounded.some(f => f.state === 'inside')) { summary = 'safe-evidence'; reasons.push('A grounded foot is behind the crease'); }
  else if (grounded.length && grounded.every(f => f.state === 'outside') && !feet.some(f => f.state !== 'not-visible' && f.grounded !== true && f.state !== 'outside')) {
    if (c.requireBat && !(bat && bat.grounded)) reasons.push('Feet look outside, but bat position could not be determined');
    else { summary = 'out-evidence'; reasons.push('All grounded feet are beyond the crease'); }
  } else reasons.push(grounded.length ? 'Some foot positions are uncertain or ungrounded' : 'No foot could be confirmed grounded');
  const used = feet.filter(f => f.vis != null); const conf = used.length ? used.reduce((s, f) => s + f.vis, 0) / used.length * (summary === 'inconclusive' ? 0.5 : 1) : 0;
  return { summary, reasons, feet, bat, confidence: conf, observations: obs, tSample: e.body.t };
}
