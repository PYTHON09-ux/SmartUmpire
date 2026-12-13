import test from 'node:test';
import assert from 'node:assert';
import { WicketMonitor } from './StumpsDetector.js';
import { BatTracker } from './BatDetector.js';
import { BatsmanTracker, LM } from './BatsmanDetector.js';

const stumps = () => [.45, .5, .55].map(x => ({ x, y: .5, w: .01, h: .12, conf: .9 }));
const bails = (dy = 0, dx = 0) => [{ x: .475, y: .44, w: .04, h: .01, conf: .9 }, { x: .525 + dx, y: .44 + dy, w: .04, h: .01, conf: .9 }];
const run = (m, n, t0, s, b) => { for (let i = 0; i < n; i++) m.update(s(), b(), t0 + i / 30); };

test('jitter stays intact; large bail displacement breaks with onset time', () => {
  const m = new WicketMonitor(); run(m, 3, 0, stumps, () => bails()); assert.equal(m.captureBaseline(), true);
  run(m, 10, 0.1, stumps, () => bails(0.001)); assert.equal(m.state, 'intact');
  run(m, 4, 1, stumps, () => bails(-0.05));
  assert.equal(m.state, 'broken'); assert.equal(m.events.length, 1); assert.ok(Math.abs(m.events[0].t - 1) < 1e-9);
  run(m, 5, 2, stumps, () => bails()); assert.equal(m.state, 'broken', 'latched');
  m.resetLatch(); assert.equal(m.state, 'intact');
});
test('small movement is only "possible"', () => {
  const m = new WicketMonitor(); run(m, 2, 0, stumps, () => bails()); m.captureBaseline();
  run(m, 4, 1, stumps, () => bails(-0.012)); assert.equal(m.state, 'possible-bail-movement');
});
test('occlusion yields uncertain, never broken', () => {
  const m = new WicketMonitor(); run(m, 2, 0, stumps, () => bails()); m.captureBaseline();
  run(m, 8, 1, () => [], () => []); assert.equal(m.state, 'uncertain');
});
test('auto baseline needs stable full wicket', () => {
  const m = new WicketMonitor(); run(m, 14, 0, stumps, () => bails()); assert.equal(m.snapshot().hasBaseline, false);
  run(m, 2, 1, stumps, () => bails()); assert.equal(m.snapshot().hasBaseline, true);
});
test('low-confidence detections are ignored', () => {
  const m = new WicketMonitor(); run(m, 20, 0, () => stumps().map(s => ({ ...s, conf: .1 })), () => bails()); assert.equal(m.snapshot().hasBaseline, false);
});
test('bat tip is the box corner farthest from hands, null without hands', () => {
  const b = new BatTracker(), d = { x: .5, y: .5, w: .1, h: .3, conf: .9 };
  let s = b.update([d], 0, { x: .5, y: .35 }); assert.ok(s.tip.y > .6 && s.tip.estimated);
  s = b.update([d], 1 / 30, null); assert.equal(s.tip, null);
});
test('batsman tracker picks the pose nearest the striker crease and maps feet', () => {
  const mk = x => { const lm = Array.from({ length: 33 }, () => ({ x, y: .5, visibility: .9 })); lm[LM.nose] = { x, y: .2, visibility: .9 }; lm[LM.lAnkle] = lm[LM.rAnkle] = { x, y: .8, visibility: .9 }; return lm; };
  const t = new BatsmanTracker(), r = t.update([mk(.2), mk(.6)], 0, { x: .58, y: .8 }, { ready: true, imageToGround: p => ({ x: p.x * 10, y: p.y * 10 }) });
  assert.equal(r.landmarks[LM.nose].x, .6); assert.equal(r.feet.lAnkle.ground.x, 6);
});
