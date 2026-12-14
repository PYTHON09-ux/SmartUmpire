import test from 'node:test';
import assert from 'node:assert';
import { CoordinateMapper } from '../ground/CoordinateMapper.js';
import { analyseRunOut } from './RunOutEngine.js';
import { analyseStumping } from './StumpingEngine.js';
import { analyseNoBall } from './NoBallEngine.js';
import { analyseWide } from './WideEngine.js';
import { locate } from '../replay/ReplayEngine.js';
import { sampleAt, TrackLog } from '../replay/EventTimeline.js';
import { PerfGovernor } from '../perf/PerfGovernor.js';

// Side-on synthetic camera: pitch runs along image x (striker right). Affine, so exact numbers are easy.
const ground = { unit: 'feet', pitchLength: 40, pitchWidth: 8, strikerCrease: 4, bowlerCrease: 4, wideLeft: 3, wideRight: 3, stumpSpacing: .5,
  calibration: { imagePoints: [{ x: .8, y: .6 }, { x: .8, y: .5 }, { x: .2, y: .5 }, { x: .2, y: .6 }] } };
const mapper = new CoordinateMapper(ground);
const ball = (fn, n = 30) => Array.from({ length: n }, (_, i) => ({ t: i / 30, measured: true, conf: .9, ...fn(i) }));
const gi = (x, y) => mapper.groundToImage({ x, y });

function bodyEntries(footY, { moving = false, bat = true, ankleOnly = false } = {}) {
  return Array.from({ length: 8 }, (_, i) => { const t = .9 + i * .03, y = footY + (moving ? i * .5 : 0), f = (dx) => ({ g: { x: dx, y }, vis: .9, x: .7, y: .6 });
    return { t, body: { t, feet: { lAnkle: f(-.3), lHeel: f(-.3), lToe: f(-.3), rAnkle: f(.3), rHeel: f(.3), rToe: f(.3) } }, bat: bat ? { x: .7, y: .6, tip: { x: .7, y: .6 } } : null }; });
}
const ev = { t: 1, confidence: .8 };

test('run-out: grounded feet beyond crease + grounded bat tip -> possible', () => {
  const r = analyseRunOut({ entries: bodyEntries(6), wicketEvent: ev, ground }); assert.equal(r.suggestion, 'possible-run-out'); assert.ok(r.confidence > 0);
});
test('run-out: a foot behind the crease -> likely not out', () => {
  const e = bodyEntries(6); e.forEach(x => { for (const k of ['rAnkle', 'rHeel', 'rToe']) x.body.feet[k].g.y = 2; });
  assert.equal(analyseRunOut({ entries: e, wicketEvent: ev, ground }).suggestion, 'likely-not-out');
});
test('run-out: no bat evidence or moving feet -> inconclusive, never out', () => {
  assert.equal(analyseRunOut({ entries: bodyEntries(6, { bat: false }), wicketEvent: ev, ground }).suggestion, 'inconclusive');
  assert.equal(analyseRunOut({ entries: bodyEntries(6, { moving: true }), wicketEvent: ev, ground }).suggestion, 'inconclusive');
  assert.equal(analyseRunOut({ entries: [], wicketEvent: ev, ground }).suggestion, 'inconclusive');
});
test('run-out: foot on the line is uncertain, not out', () => {
  assert.notEqual(analyseRunOut({ entries: bodyEntries(4.1), wicketEvent: ev, ground }).suggestion, 'possible-run-out');
});
test('stumping needs ball past striker and keeper at the wicket', () => {
  const w = gi(0, 0), e = bodyEntries(6).map(x => ({ ...x, ball: { x: w.x - .02, y: w.y }, keeper: { x: w.x + .02, y: w.y, w: .05, h: .1, conf: .9 } }));
  assert.equal(analyseStumping({ entries: e, wicketEvent: ev, ground, mapper }).suggestion, 'possible-stumping');
  assert.equal(analyseStumping({ entries: bodyEntries(6), wicketEvent: ev, ground, mapper }).suggestion, 'inconclusive');
});
const opts = { aspect: 1, depthTolUnits: .3 }, up = { waistUnits: 3 };
test('no-ball: whole height interval above waist -> possible', () => {
  const r = analyseNoBall({ ballHistory: ball(i => ({ x: .3 + i * .02, y: .49 })), entries: [], ground, mapper, upright: up, opts });
  assert.equal(r.result, 'possible-no-ball'); assert.ok(Math.abs(r.heightUnits.mid - 4) < .1);
});
test('no-ball: clearly below waist -> legal; overlapping -> inconclusive', () => {
  assert.equal(analyseNoBall({ ballHistory: ball(i => ({ x: .3 + i * .02, y: .52 })), entries: [], ground, mapper, upright: up, opts }).result, 'legal');
  assert.equal(analyseNoBall({ ballHistory: ball(i => ({ x: .3 + i * .02, y: .505 })), entries: [], ground, mapper, upright: up, opts }).result, 'inconclusive');
});
test('no-ball: bounced ball is not a full toss; missing reference or end-on camera is inconclusive', () => {
  const b = ball(i => ({ x: .3 + i * .02, y: .4 + .2 * (1 - Math.abs((i - 15) / 15)) }));
  assert.equal(analyseNoBall({ ballHistory: b, entries: [], ground, mapper, upright: up, opts }).result, 'not-full-toss');
  assert.equal(analyseNoBall({ ballHistory: b, entries: [], ground, mapper, upright: null, opts }).result, 'inconclusive');
  const end = { ...ground, calibration: { imagePoints: [{ x: .4, y: .9 }, { x: .6, y: .9 }, { x: .55, y: .3 }, { x: .45, y: .3 }] } };
  assert.equal(analyseNoBall({ ballHistory: b, entries: [], ground: end, mapper: new CoordinateMapper(end), upright: up, opts }).result, 'inconclusive');
});
const flight = lat => ball(i => { const gy = 30 - i, h = i < 10 ? (10 - i) * .4 : (i - 10) * .2; return { x: gi(lat, gy).x, y: gi(lat, gy).y - h * .015 }; }, 25);
test('wide: clearly outside the configured line -> possible; central ball never flagged; no bounce -> inconclusive', () => {
  assert.equal(analyseWide({ ballHistory: flight(5), ground, mapper }).result, 'possible-wide');
  assert.notEqual(analyseWide({ ballHistory: flight(0), ground, mapper }).result, 'possible-wide');
  assert.equal(analyseWide({ ballHistory: ball(i => ({ x: .3 + i * .02, y: .5 })), ground, mapper }).result, 'inconclusive');
});
test('wide respects configurable lines', () => {
  assert.notEqual(analyseWide({ ballHistory: flight(5), ground: { ...ground, wideRight: 9, wideLeft: 9 }, mapper }).result, 'possible-wide');
});
test('replay locate picks the latest overlapping segment', () => {
  const s = [{ t0: 0, t1: 4.4 }, { t0: 4, t1: 8.4 }];
  assert.deepEqual(locate(s, 3.9), { idx: 0, offset: 3.9 }); assert.equal(locate(s, 4.2).idx, 1); assert.equal(locate(s, 9), null);
});
test('sampleAt interpolates only across small gaps; TrackLog trims', () => {
  const es = [{ t: 0, p: { x: 0, y: 0 } }, { t: .1, p: { x: 1, y: 1 } }, { t: 1, p: { x: 2, y: 2 } }];
  assert.equal(sampleAt(es, .05, e => e.p).x, .5); assert.equal(sampleAt(es, .5, e => e.p), null);
  const l = new TrackLog(.5); es.forEach(e => l.push(e)); assert.equal(l.entries.length, 1);
});
test('perf governor backs off when slow and recovers', () => {
  const g = new PerfGovernor({ budgetMs: 80 }); for (let i = 0; i < 15; i++) g.observe(200); assert.ok(g.decision().inferEvery > 0);
  for (let k = 0; k < 6; k++) for (let i = 0; i < 15; i++) g.observe(10); assert.equal(g.decision().inferEvery, 0);
});
