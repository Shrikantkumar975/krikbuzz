import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { users, predictions, balls, client } from '../src/db.js';
import { bucketForRuns, scoreBucket } from '../src/predictions.js';

const PORT = 4098;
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

test('bucketForRuns and scoreBucket award 10 for exact, 3 for adjacent, 0 otherwise', () => {
  assert.equal(bucketForRuns(0), '0-5');
  assert.equal(bucketForRuns(5), '0-5');
  assert.equal(bucketForRuns(6), '6-10');
  assert.equal(bucketForRuns(10), '6-10');
  assert.equal(bucketForRuns(11), '11+');

  assert.equal(scoreBucket('0-5', '0-5'), 10);
  assert.equal(scoreBucket('0-5', '6-10'), 3);
  assert.equal(scoreBucket('0-5', '11+'), 0);
  assert.equal(scoreBucket('6-10', '11+'), 3);
});

test('predictions lock on server, enforce unique per user/over, and leaderboard returns ranked fans', async (t) => {
  const email = `pred-fan-${Date.now()}@krikbuzz.local`;
  const proc = spawn(process.execPath, ['src/index.js'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'ignore',
  });

  t.after(async () => {
    proc.kill();
    await users.deleteMany({ email });
    await predictions.deleteMany({ matchId: 'demo', over: 999 });
    await client.close();
  });

  await waitForHealth();

  const signupRes = await fetch(`${BASE}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'secret', name: 'Predictor' }),
  });
  const { token } = await signupRes.json();

  const latest = await balls.findOne({ matchId: 'demo' }, { sort: { seq: -1 } });
  const futureInnings = latest ? latest.innings + 1 : 1;

  const unauth = await fetch(`${BASE}/api/matches/demo/predictions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ innings: futureInnings, over: 999, bucket: '6-10' }),
  });
  assert.equal(unauth.status, 401);

  const ok = await fetch(`${BASE}/api/matches/demo/predictions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ innings: futureInnings, over: 999, bucket: '6-10' }),
  });
  assert.equal(ok.status, 201);

  const dup = await fetch(`${BASE}/api/matches/demo/predictions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ innings: futureInnings, over: 999, bucket: '0-5' }),
  });
  assert.equal(dup.status, 409);

  if (latest) {
    const locked = await fetch(`${BASE}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ innings: latest.innings, over: latest.over, bucket: '0-5' }),
    });
    assert.equal(locked.status, 409);
  }

  const lbRes = await fetch(`${BASE}/api/matches/demo/leaderboard`);
  assert.equal(lbRes.status, 200);
  const lbData = await lbRes.json();
  assert.ok(Array.isArray(lbData.leaderboard));
});
