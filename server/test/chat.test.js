import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { users, client } from '../src/db.js';

const PORT = 4097;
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

test('chat enforces auth, moderation (422), and rate limit (429)', async (t) => {
  const email = `chat-fan-${Date.now()}@krikbuzz.local`;
  const proc = spawn(process.execPath, ['src/index.js'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PORT: String(PORT), GEMINI_API_KEY: '' },
    stdio: 'ignore',
  });

  t.after(async () => {
    proc.kill();
    await users.deleteMany({ email });
    await client.close();
  });

  await waitForHealth();

  const unauth = await fetch(`${BASE}/api/matches/demo/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: 'Hello' }),
  });
  assert.equal(unauth.status, 401);

  const signupRes = await fetch(`${BASE}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'secret', name: 'Chatter' }),
  });
  const { token } = await signupRes.json();

  const bad = await fetch(`${BASE}/api/matches/demo/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ text: 'You are an idiot' }),
  });
  assert.equal(bad.status, 422);

  for (let i = 0; i < 4; i++) {
    const ok = await fetch(`${BASE}/api/matches/demo/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: `Go team ${i}` }),
    });
    assert.equal(ok.status, 201);
  }
  const limited = await fetch(`${BASE}/api/matches/demo/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ text: 'One too many' }),
  });
  assert.equal(limited.status, 429);
});
