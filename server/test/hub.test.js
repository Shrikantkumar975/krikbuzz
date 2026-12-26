import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket } from 'ws';
import { attachHub, broadcast } from '../src/hub.js';
import { balls, lastBall, client } from '../src/db.js';

function connectClient(port, since) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${port}/ws?matchId=demo&since=${since}`);
    const received = [];
    ws.on('message', (data) => received.push(JSON.parse(data.toString())));
    ws.on('open', () => resolve({ ws, received }));
    ws.on('error', reject);
  });
}

test('50 clients receive live broadcast within 1s and reconnect replays missed balls in order', async (t) => {
  const server = http.createServer();
  attachHub(server);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  const latest = await lastBall('demo');
  const baseSeq = latest?.seq ?? 0;

  const clients = await Promise.all(
    Array.from({ length: 50 }, () => connectClient(port, baseSeq))
  );

  t.after(async () => {
    for (const c of clients) c.ws.close();
    await balls.deleteMany({ matchId: 'demo', seq: { $gt: baseSeq } });
    server.close();
    await client.close();
  });

  // 1. Live fan-out to 50 clients
  const liveBall = { type: 'ball', matchId: 'demo', seq: baseSeq + 1, runs: 4 };
  const start = Date.now();
  broadcast('demo', liveBall);

  await Promise.all(
    clients.map(
      ({ received }) =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Timed out waiting for broadcast')), 1000);
          const check = () => {
            if (received.some((b) => b.seq === liveBall.seq)) {
              clearTimeout(timer);
              resolve();
            } else {
              setTimeout(check, 10);
            }
          };
          check();
        })
    )
  );
  assert.ok(Date.now() - start < 1000, 'Fan-out took >= 1s');

  // 2. Reconnect replay: disconnect client 0, insert 3 missed balls, reconnect
  clients[0].ws.close();
  const missed = [
    { type: 'ball', matchId: 'demo', seq: baseSeq + 2, runs: 1 },
    { type: 'ball', matchId: 'demo', seq: baseSeq + 3, runs: 6 },
    { type: 'ball', matchId: 'demo', seq: baseSeq + 4, runs: 0 },
  ];
  await balls.insertMany(missed);

  const reconnected = await connectClient(port, baseSeq + 1);
  clients[0] = reconnected;

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for replay')), 1000);
    const check = () => {
      if (reconnected.received.length >= 3) {
        clearTimeout(timer);
        resolve();
      } else {
        setTimeout(check, 10);
      }
    };
    check();
  });

  assert.deepEqual(
    reconnected.received.map((b) => b.seq),
    [baseSeq + 2, baseSeq + 3, baseSeq + 4]
  );
});
