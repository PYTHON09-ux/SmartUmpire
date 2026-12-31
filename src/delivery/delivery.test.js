import test from 'node:test';
import assert from 'node:assert';
import { DeliveryDetector } from './DeliveryDetector.js';
import { initialOver, applyOutcome, undoLast } from './OverManager.js';
import { analyseSpeed, compareSpeeds } from '../rules/SpeedEngine.js';
import { CoordinateMapper } from '../ground/CoordinateMapper.js';
import { encodeSignal, decodeSignal, chunks, Reassembler } from '../link/codec.js';

const run = (det, pts, dir = 1) => pts.flatMap(p => det.update(p, dir));
const flight = (n, x0 = .3, dx = .02, t0 = 0) => Array.from({ length: n }, (_, i) => ({ t: t0 + i / 30, ball: { x: x0 + i * dx, y: .5 } }));
test('delivery: fast ball towards striker starts then ends', () => {
  const d = new DeliveryDetector(), ev = run(d, [...flight(20), ...Array.from({ length: 30 }, (_, i) => ({ t: 20 / 30 + i / 30, ball: null }))]);
  assert.deepEqual(ev.map(e => e.type), ['start', 'end']);
});
test('delivery: ignores a stationary ball and a ball going the wrong way', () => {
  assert.equal(run(new DeliveryDetector(), Array.from({ length: 30 }, (_, i) => ({ t: i / 30, ball: { x: .5, y: .5 } }))).length, 0);
  assert.equal(run(new DeliveryDetector(), flight(20, .8, -.02)).length, 0);
});
test('over: wides and no-balls do not count; six legal balls end the over; undo works', () => {
  let s = initialOver(); for (const o of ['legal', 'wide', 'legal', 'no-ball', 'legal', 'legal', 'legal']) s = applyOutcome(s, o);
  assert.equal(s.legal, 5); assert.equal(s.over, 1); assert.equal(s.deliveries, 7); s = applyOutcome(s, 'legal');
  assert.equal(s.over, 2); assert.equal(s.legal, 0); assert.ok(s.overJustCompleted); assert.equal(undoLast(s).legal, 5);
  assert.equal(applyOutcome(s, 'dead').deliveries, s.deliveries);
});
const g = { unit: 'metres', pitchLength: 20, pitchWidth: 3, strikerCrease: 1.2, calibration: { imagePoints: [{ x: .8, y: .6 }, { x: .8, y: .5 }, { x: .2, y: .5 }, { x: .2, y: .6 }] } };
const m = new CoordinateMapper(g), gi = (x, y) => m.groundToImage({ x, y });
const ballAt = (v, n = 20, noise = 0) => Array.from({ length: n }, (_, i) => { const t = i / 30, p = gi(0, 18 - v * t); return { t, measured: true, conf: .9, x: p.x + noise * Math.sin(i * 7), y: p.y }; });
test('speed: recovers 72 km/h, with noise stays close', () => {
  const a = analyseSpeed({ ballHistory: ballAt(20), ground: g, mapper: m }); assert.equal(a.result, 'ok'); assert.ok(Math.abs(a.kmh.mid - 72) < 0.5, a.kmh.mid);
  const b = analyseSpeed({ ballHistory: ballAt(20, 20, .0015), ground: g, mapper: m }); assert.ok(Math.abs(b.kmh.mid - 72) < 5, b.kmh.mid); assert.ok(b.kmh.min <= 72 && b.kmh.max >= 72);
});
test('speed: inconclusive when too few points, wrong direction, or too noisy', () => {
  assert.equal(analyseSpeed({ ballHistory: ballAt(20, 5), ground: g, mapper: m }).result, 'inconclusive');
  assert.equal(analyseSpeed({ ballHistory: ballAt(-20), ground: g, mapper: m }).result, 'inconclusive');
  assert.equal(analyseSpeed({ ballHistory: ballAt(20, 12, .03), ground: g, mapper: m }).result, 'inconclusive');
});
test('speed comparison reports error and bias', () => { const c = compareSpeeds([{ app: 72, ref: 70 }, { app: 66, ref: 70 }]); assert.equal(c.n, 2); assert.ok(Math.abs(c.meanAbsPct - 4.2857) < .01); assert.ok(c.biasPct < 0); });
test('connection code round-trips and is smaller than the JSON; chunking reassembles', async () => {
  const sdp = { type: 'offer', sdp: 'v=0\r\n' + 'a=candidate:1 1 udp 2113937151 192.168.1.5 5000 typ host\r\n'.repeat(20) }, code = await encodeSignal(sdp);
  assert.deepEqual(await decodeSignal(code), sdp); assert.ok(code.length < JSON.stringify(sdp).length);
  const src = Uint8Array.from({ length: 50000 }, (_, i) => i % 251), r = new Reassembler(src.length); for (const c of chunks(src.buffer)) r.push(c.buffer);
  assert.deepEqual([...r.bytes()], [...src]);
});
