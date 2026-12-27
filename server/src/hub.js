import { WebSocketServer } from 'ws';
import { ballsSince } from './db.js';

const rooms = new Map();
const room = (id) => rooms.get(id) ?? rooms.set(id, new Set()).get(id);

export function attachHub(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', async (ws, req) => {
    const q = new URL(req.url, 'http://x').searchParams;
    const matchId = q.get('matchId');
    if (matchId !== 'demo') return ws.close(1008, 'unknown match');
    let last = Number(q.get('since')) || 0;

    // Join first and buffer live balls, then replay, so nothing falls in between.
    ws.buffer = [];
    room(matchId).add(ws);
    ws.on('close', () => room(matchId).delete(ws));
    ws.on('error', () => ws.terminate());
    try {
      for (const b of await ballsSince(matchId, last)) { ws.send(JSON.stringify(b)); last = b.seq; }
      for (const b of ws.buffer) if (b.seq > last) ws.send(JSON.stringify(b));
      ws.buffer = null;
    } catch {
      ws.close(1011, 'replay failed');
    }
  });
}

export function hasWatchers(matchId) {
  return room(matchId).size > 0;
}

export function broadcast(matchId, ball) {
  const data = JSON.stringify(ball);
  for (const ws of room(matchId)) {
    if (ws.buffer) ws.buffer.push(ball);
    else if (ws.readyState === ws.OPEN) ws.send(data);
  }
}
