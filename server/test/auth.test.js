import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { users, balls, client } from '../src/db.js';

const PORT = 4099;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = 'admin-test@krikbuzz.local';
const ADMIN_PASSWORD = 'admin-secret-password';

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

test('signup, login, role enforcement, and admin simulate', async (t) => {
  const fanEmail = `fan-${Date.now()}@krikbuzz.local`;
  const proc = spawn(process.execPath, ['src/index.js'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PORT: String(PORT), ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME: 'Test Admin' },
    stdio: 'ignore',
  });

  t.after(async () => {
    proc.kill();
    await users.deleteMany({ email: { $in: [fanEmail, ADMIN_EMAIL] } });
    await client.close();
  });

  await waitForHealth();

  const signupRes = await fetch(`${BASE}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: fanEmail, password: 'fan-password', name: 'Fan One', role: 'admin' }),
  });
  assert.equal(signupRes.status, 201);
  const signupData = await signupRes.json();
  assert.equal(signupData.user.role, 'fan');
  assert.ok(signupData.token);

  const fanLoginRes = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: fanEmail, password: 'fan-password' }),
  });
  assert.equal(fanLoginRes.status, 200);
  const fanLogin = await fanLoginRes.json();
  assert.equal(fanLogin.user.role, 'fan');

  const noAuthRes = await fetch(`${BASE}/api/matches/demo/simulate`, { method: 'POST' });
  assert.equal(noAuthRes.status, 401);

  const fanSimRes = await fetch(`${BASE}/api/matches/demo/simulate`, {
    method: 'POST',
    headers: { authorization: `Bearer ${fanLogin.token}` },
  });
  assert.equal(fanSimRes.status, 403);

  const adminLoginRes = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  assert.equal(adminLoginRes.status, 200);
  const adminLogin = await adminLoginRes.json();
  assert.equal(adminLogin.user.role, 'admin');

  const adminSimRes = await fetch(`${BASE}/api/matches/demo/simulate`, {
    method: 'POST',
    headers: { authorization: `Bearer ${adminLogin.token}` },
  });
  assert.equal(adminSimRes.status, 200);
  const simData = await adminSimRes.json();
  assert.ok(simData.ball && typeof simData.ball.seq === 'number');
  await balls.deleteOne({ matchId: 'demo', seq: simData.ball.seq });
});
