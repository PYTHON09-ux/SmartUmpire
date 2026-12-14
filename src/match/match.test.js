import test from 'node:test';
import assert from 'node:assert';
import { computeAnalytics } from './analytics.js';
test('analytics counts decisions, overrides and agreement', () => {
  const a = computeAnalytics([
    { type: 'wide', suggestion: 'possible-wide', confidence: .8, decision: { value: 'wide' } },
    { type: 'wide', suggestion: 'possible-wide', confidence: .6, decision: { value: 'legal' } },
    { type: 'run-out', suggestion: 'inconclusive', confidence: 0, decision: { value: 'out' } },
    { type: 'run-out', suggestion: 'possible-run-out', confidence: .5, decision: null }]);
  assert.equal(a.total, 4); assert.equal(a.pending, 1); assert.equal(a.overrides, 1); assert.equal(a.agreementRate, .5); assert.equal(a.inconclusiveRate, .25);
});
