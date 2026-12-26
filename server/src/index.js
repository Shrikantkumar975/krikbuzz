import express from 'express';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { balls, lastBall, ballsSince } from './db.js';
import { attachHub, broadcast } from './hub.js';
import { nextBall } from './sim.js';

const app = express();
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.get('/api/matches', async (_req, res, next) => {
  try {
    const b = await lastBall('demo');
    res.json({ matches: [{ id: 'demo', name: 'Demo match', status: 'live', lastSeq: b?.seq ?? 0 }] });
  } catch (e) { next(e); }
});

app.get('/api/matches/:id/balls', async (req, res, next) => {
  try {
    if (req.params.id !== 'demo') return res.status(404).json({ error: 'Match not found' });
    res.json({ balls: await ballsSince('demo', Number(req.query.since) || 0) });
  } catch (e) { next(e); }
});

app.use(express.static(fileURLToPath(new URL('../../client/dist', import.meta.url))));

const server = http.createServer(app);
attachHub(server);

let prev = await lastBall('demo');
async function tick() {
  try {
    const ball = nextBall(prev);
    await balls.insertOne({ ...ball, matchId: 'demo' });
    prev = ball;
    broadcast('demo', { ...ball, matchId: 'demo' });
  } catch (e) {
    console.error('tick failed', e.message);
  }
  setTimeout(tick, 2500);
}
tick();

server.listen(process.env.PORT || 4000, () => console.log('API on', server.address().port));
