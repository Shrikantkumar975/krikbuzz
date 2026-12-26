import test from 'node:test';
import assert from 'node:assert/strict';
import { nextBall } from '../src/sim.js';

test('seq increases and only legal balls count, across innings', () => {
  let prev = null;
  for (let i = 0; i < 1000; i++) {
    const b = nextBall(prev);
    assert.equal(b.seq, i + 1);
    const before = prev && b.innings === prev.innings ? prev : { legalBalls: 0, total: 0 };
    assert.equal(b.legalBalls, before.legalBalls + (b.extra ? 0 : 1));
    assert.equal(b.total, before.total + b.runs + (b.extra ? 1 : 0));
    assert.ok(b.legalBalls <= 120 && b.wickets <= 10);
    prev = b;
  }
});
