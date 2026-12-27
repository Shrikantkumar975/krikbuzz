import test from 'node:test';
import assert from 'node:assert/strict';
import { templateCommentary, generateCommentary } from '../src/commentary.js';

test('templateCommentary formats wicket, boundary, extra, and runs accurately', () => {
  const wicketBall = { over: 2, ball: 3, batter: 'Batter 2', runs: 0, wicket: true, extra: null, total: 14, wickets: 1 };
  assert.match(templateCommentary(wicketBall), /1\.3 — OUT! Batter 2 departs\. Score moves to 14\/1\./);

  const sixBall = { over: 1, ball: 1, batter: 'Batter 1', runs: 6, wicket: false, extra: null, total: 6, wickets: 0 };
  assert.match(templateCommentary(sixBall), /0\.1 — MASSIVE SIX by Batter 1! 6\/0\./);

  const wideBall = { over: 1, ball: 2, batter: 'Batter 1', runs: 0, wicket: false, extra: 'wide', total: 7, wickets: 0 };
  assert.match(templateCommentary(wideBall), /0\.2 — Wide ball!/);
});

test('generateCommentary falls back to template when GEMINI_API_KEY is unset', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const ball = { over: 1, ball: 4, batter: 'Batter 1', runs: 4, wicket: false, extra: null, total: 11, wickets: 0 };
  const line = await generateCommentary(ball);
  assert.equal(line, templateCommentary(ball));
  if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
});
