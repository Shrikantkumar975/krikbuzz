import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { keywordPickQuery } from '../src/ask.js';
import { client } from '../src/db.js';

const PORT = 4096;
const BASE = `http://localhost:${PORT}`;

async function waitForHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Server did not become healthy in time');
}

test('keywordPickQuery maps allowed intents and refuses unsupported questions', () => {
  assert.deepEqual(keywordPickQuery('What is the score?'), { intent: 'SCORE' });
  assert.deepEqual(keywordPickQuery('How many runs has Batter 3 scored?'), { intent: 'BATTER_RUNS', batter: 'Batter 3' });
  assert.deepEqual(keywordPickQuery('What happened on the last ball?'), { intent: 'LAST_BALL' });
  assert.deepEqual(keywordPickQuery('How many fours and sixes?'), { intent: 'BOUNDARIES' });
  assert.deepEqual(keywordPickQuery('How many wides?'), { intent: 'EXTRAS' });
  assert.deepEqual(keywordPickQuery('Who is the best bowler?'), { intent: 'UNSUPPORTED' });
  assert.deepEqual(keywordPickQuery('What is the weather in Mumbai?'), { intent: 'UNSUPPORTED' });
});

test('POST /api/matches/demo/ask returns grounded answers and refuses unanswerable questions', async (t) => {
  const proc = spawn(process.execPath, ['src/index.js'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PORT: String(PORT), GEMINI_API_KEY: '' },
    stdio: 'ignore',
  });

  t.after(async () => {
    proc.kill();
    await client.close();
  });
  await waitForHealth();

  const scoreRes = await fetch(`${BASE}/api/matches/demo/ask`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question: 'What is the current score?' }),
  });
  assert.equal(scoreRes.status, 200);
  const scoreData = await scoreRes.json();
  assert.ok(typeof scoreData.answer === 'string' && scoreData.answer.length > 0);

  const refuseRes = await fetch(`${BASE}/api/matches/demo/ask`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question: 'Who is bowling right now?' }),
  });
  assert.equal(refuseRes.status, 200);
  const refuseData = await refuseRes.json();
  assert.match(refuseData.answer, /cannot answer/i);
});
