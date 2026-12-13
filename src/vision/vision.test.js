import test from 'node:test';
import assert from 'node:assert';
import { Kalman1D } from './kalman.js';
import { BallTracker } from './TrackingEngine.js';
import { letterbox, decodeYolo, nms } from './yolo.js';
import { assessTrack } from '../rules/EvidenceGate.js';

test('kalman learns constant velocity', () => {
  const k = new Kalman1D(); k.init(0);
  for (let i = 1; i <= 30; i++) { k.predict(1 / 30); k.update(i / 30 * 0.5); }
  assert.ok(Math.abs(k.x1 - 0.5) < 0.05, `vel ${k.x1}`);
});
test('tracker follows, coasts through gap flagged unmeasured, recovers', () => {
  const t = new BallTracker(); let s;
  for (let i = 0; i < 10; i++) s = t.update([{ x: 0.1 + i * 0.02, y: 0.5, w: .01, h: .01, conf: .8 }], i / 30);
  assert.equal(s.state, 'tracking');
  s = t.update([], 10 / 30); assert.equal(s.state, 'lost-temp'); assert.equal(s.history.at(-1).measured, false);
  s = t.update([{ x: 0.1 + 11 * 0.02, y: 0.5, w: .01, h: .01, conf: .8 }], 11 / 30);
  assert.equal(s.state, 'tracking'); assert.equal(s.id, 1);
});
test('tracker ignores far-away false positive', () => {
  const t = new BallTracker();
  for (let i = 0; i < 5; i++) t.update([{ x: .3 + i * .01, y: .5, w: .01, h: .01, conf: .9 }], i / 30);
  const s = t.update([{ x: .9, y: .1, w: .01, h: .01, conf: .9 }], 5 / 30);
  assert.equal(s.state, 'lost-temp');
});
test('yolo decode undoes letterbox and nms removes duplicates', () => {
  const lb = letterbox(1920, 1080, 640), n = 2, nc = 6, d = new Float32Array((4 + nc) * n);
  const put = (i, cx, cy, w, h, c, s) => { d[i] = cx; d[n + i] = cy; d[2 * n + i] = w; d[3 * n + i] = h; d[(4 + c) * n + i] = s; };
  put(0, 320, 320, 20, 20, 0, .9); put(1, 321, 320, 20, 20, 0, .8);
  const out = decodeYolo(d, [1, 4 + nc, n], lb);
  assert.equal(out.length, 1); assert.ok(Math.abs(out[0].x - .5) < 1e-6 && Math.abs(out[0].y - .5) < 1e-6);
  assert.equal(nms([{ cls: 0, conf: .9, x: .5, y: .5, w: .1, h: .1 }, { cls: 1, conf: .8, x: .5, y: .5, w: .1, h: .1 }], .45).length, 2);
});
test('evidence gate abstains on thin or gappy tracks', () => {
  const p = (m, c = .9) => ({ measured: m, conf: m ? c : null });
  assert.equal(assessTrack(Array(5).fill(p(true))).ok, false);
  assert.equal(assessTrack([...Array(10).fill(p(true)), ...Array(5).fill(p(false)), p(true)]).ok, false);
  assert.equal(assessTrack(Array(12).fill(p(true, .3))).ok, false);
  assert.equal(assessTrack(Array(12).fill(p(true))).ok, true);
});
