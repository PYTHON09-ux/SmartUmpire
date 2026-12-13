import test from 'node:test';
import assert from 'node:assert';
import { computeHomography, applyHomography, invert3x3 } from './homography.js';
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
test('maps source corners to destination and inverts', () => {
  const src = [{ x: -4, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 40 }, { x: -4, y: 40 }];
  const dst = [{ x: .30, y: .90 }, { x: .70, y: .90 }, { x: .55, y: .30 }, { x: .45, y: .30 }];
  const H = computeHomography(src, dst);
  src.forEach((s, i) => { const r = applyHomography(H, s); near(r.x, dst[i].x); near(r.y, dst[i].y); });
  const back = applyHomography(invert3x3(H), dst[2]);
  near(back.x, 4); near(back.y, 40);
});
test('collinear points are rejected', () => {
  const p = [0, 1, 2, 3].map(i => ({ x: i, y: i }));
  assert.equal(computeHomography(p, p), null);
});
