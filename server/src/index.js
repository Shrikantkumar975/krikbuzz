import express from 'express';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { balls, users, predictions, lastBall, ballsSince } from './db.js';
import { attachHub, broadcast, hasWatchers } from './hub.js';
import { nextBall } from './sim.js';
import { hashPassword, verifyPassword, signToken, sanitizeUser, requireAuth, requireAdmin, seedAdmin } from './auth.js';
import { BUCKETS, isOverLocked, scoreCompletedOver, getLeaderboard } from './predictions.js';
import { isRateLimited, isAbusive } from './chat.js';
import { generateCommentary } from './commentary.js';
import { answerQuestion } from './ask.js';

export const app = express();
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', process.env.CLIENT_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.post('/api/auth/signup', async (req, res, next) => {
  try {
    const email = req.body?.email?.trim().toLowerCase();
    const password = req.body?.password;
    const name = req.body?.name?.trim();
    if (!email || !password || !name) {
      return res.status(400).json({ error: 'email, password, and name are required' });
    }
    const doc = {
      email,
      name,
      role: 'fan',
      passwordHash: hashPassword(password),
      createdAt: new Date(),
    };
    const result = await users.insertOne(doc);
    const user = sanitizeUser({ ...doc, _id: result.insertedId });
    res.status(201).json({ token: signToken(user), user });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'Email already registered' });
    next(e);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const email = req.body?.email?.trim().toLowerCase();
    const password = req.body?.password;
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }
    const doc = await users.findOne({ email });
    if (!doc || !verifyPassword(password, doc.passwordHash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const user = sanitizeUser(doc);
    res.json({ token: signToken(user), user });
  } catch (e) {
    next(e);
  }
});

app.get('/api/matches', async (_req, res, next) => {
  try {
    const b = await lastBall('demo');
    res.json({ matches: [{ id: 'demo', name: 'Demo match', status: matchStarted ? 'live' : 'waiting', lastSeq: b?.seq ?? 0 }] });
  } catch (e) { next(e); }
});

app.get('/api/matches/:id/balls', async (req, res, next) => {
  try {
    if (req.params.id !== 'demo') return res.status(404).json({ error: 'Match not found' });
    res.json({ balls: await ballsSince('demo', Number(req.query.since) || 0) });
  } catch (e) { next(e); }
});

app.post('/api/matches/:id/predictions', requireAuth, async (req, res, next) => {
  try {
    if (req.params.id !== 'demo') return res.status(404).json({ error: 'Match not found' });
    const innings = Number(req.body?.innings);
    const over = Number(req.body?.over);
    const bucket = req.body?.bucket;
    if (!Number.isInteger(innings) || innings < 1 || !Number.isInteger(over) || over < 1 || !BUCKETS.includes(bucket)) {
      return res.status(400).json({ error: 'Valid innings, over, and bucket (0-5, 6-10, 11+) are required' });
    }
    if (isOverLocked(prev, innings, over)) {
      return res.status(409).json({ error: 'Over has already started; predictions are locked' });
    }
    const doc = {
      matchId: 'demo',
      userId: req.user.sub,
      userName: req.user.name,
      innings,
      over,
      bucket,
      scored: false,
      points: 0,
      createdAt: new Date(),
    };
    await predictions.insertOne(doc);
    res.status(201).json({ prediction: { innings, over, bucket } });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'Prediction already submitted for this over' });
    next(e);
  }
});

app.get('/api/matches/:id/leaderboard', async (req, res, next) => {
  try {
    if (req.params.id !== 'demo') return res.status(404).json({ error: 'Match not found' });
    const innings = Number(req.query.innings) || prev?.innings || 1;
    res.json({ leaderboard: await getLeaderboard('demo', innings), innings });
  } catch (e) { next(e); }
});

app.post('/api/matches/:id/chat', requireAuth, async (req, res, next) => {
  try {
    if (req.params.id !== 'demo') return res.status(404).json({ error: 'Match not found' });
    const text = req.body?.text?.trim();
    if (!text || text.length > 300) {
      return res.status(400).json({ error: 'Message must be 1-300 characters' });
    }
    if (isRateLimited(req.user.sub)) {
      return res.status(429).json({ error: 'Too many messages. Max 5 per 10 seconds.' });
    }
    if (await isAbusive(text)) {
      return res.status(422).json({ error: 'Message rejected by moderation.' });
    }
    const message = {
      type: 'chat',
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      matchId: 'demo',
      userId: req.user.sub,
      name: req.user.name,
      text,
      ts: Date.now(),
    };
    broadcast('demo', message);
    res.status(201).json({ message });
  } catch (e) { next(e); }
});

app.post('/api/matches/:id/ask', async (req, res, next) => {
  try {
    if (req.params.id !== 'demo') return res.status(404).json({ error: 'Match not found' });
    const question = req.body?.question?.trim();
    if (!question || question.length > 300) {
      return res.status(400).json({ error: 'Question must be 1-300 characters' });
    }
    const answer = await answerQuestion('demo', question);
    res.json({ answer });
  } catch (e) { next(e); }
});

app.post('/api/matches/:id/start', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    if (req.params.id !== 'demo') return res.status(404).json({ error: 'Match not found' });
    clearTimeout(tickTimer);
    await balls.deleteMany({ matchId: 'demo' });
    await predictions.deleteMany({ matchId: 'demo' });
    prev = null;
    matchStarted = true;
    tick();
    res.json({ status: 'live' });
  } catch (e) { next(e); }
});

app.post('/api/matches/:id/simulate', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    if (req.params.id !== 'demo') return res.status(404).json({ error: 'Match not found' });
    const ball = nextBall(prev);
    await balls.insertOne({ ...ball, matchId: 'demo' });
    if (prev && (ball.over !== prev.over || ball.innings !== prev.innings)) {
      await scoreCompletedOver('demo', prev.innings, prev.over);
    }
    prev = ball;
    broadcast('demo', { ...ball, matchId: 'demo' });
    emitCommentary(ball);
    res.json({ ball });
  } catch (e) { next(e); }
});

app.use(express.static(fileURLToPath(new URL('../../client/dist', import.meta.url))));

const server = http.createServer(app);
attachHub(server);

await seedAdmin();
let prev = await lastBall('demo');
let matchStarted = false;
let tickTimer = null;

function emitCommentary(ball) {
  if (!hasWatchers('demo')) return;
  generateCommentary(ball)
    .then((text) => {
      if (hasWatchers('demo')) {
        broadcast('demo', { type: 'commentary', matchId: 'demo', seq: ball.seq, text });
      }
    })
    .catch(() => {});
}

async function tick() {
  if (!matchStarted) return;
  try {
    const ball = nextBall(prev);
    if (ball.innings > 2) {
      matchStarted = false;
      return;
    }
    await balls.insertOne({ ...ball, matchId: 'demo' });
    if (prev && (ball.over !== prev.over || ball.innings !== prev.innings)) {
      await scoreCompletedOver('demo', prev.innings, prev.over);
    }
    prev = ball;
    broadcast('demo', { ...ball, matchId: 'demo' });
    emitCommentary(ball);
  } catch (e) {
    console.error('tick failed', e.message);
    if (e.code === 11000) prev = await lastBall('demo');
  }
  if (matchStarted) tickTimer = setTimeout(tick, 5000);
}

server.listen(process.env.PORT || 4000, () => console.log('API on', server.address().port));
