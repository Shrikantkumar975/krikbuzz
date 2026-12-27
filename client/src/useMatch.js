import { useEffect, useState } from 'react';

export function useMatch(matchId) {
  const [feed, setFeed] = useState([]);
  const [chat, setChat] = useState([]);
  const [commentary, setCommentary] = useState({});
  const [status, setStatus] = useState('connecting');

  useEffect(() => {
    let ws, timer, last = null, tries = 0, stopped = false;
    const retry = () => {
      setStatus('reconnecting');
      timer = setTimeout(connect, Math.min(1000 * 2 ** tries++, 10000) + Math.random() * 500);
    };
    async function connect() {
      try {
        if (last === null) {
          const { matches } = await (await fetch('/api/matches')).json();
          last = Math.max(0, matches.find((m) => m.id === matchId).lastSeq - 30);
        }
      } catch { if (!stopped) retry(); return; }
      if (stopped) return;
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${scheme}://${location.host}/ws?matchId=${matchId}&since=${last}`);
      ws.onopen = () => { tries = 0; setStatus('live'); };
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.type === 'chat') {
          setChat((c) => [...c, m].slice(-50));
          return;
        }
        if (m.type === 'commentary') {
          setCommentary((prev) => ({ ...prev, [m.seq]: m.text }));
          return;
        }
        if (m.type !== 'ball' || m.seq <= last) return;
        if (m.seq !== last + 1) return ws.close(); // gap: reconnect from last
        last = m.seq;
        setFeed((f) => [m, ...f].slice(0, 300));
      };
      ws.onclose = () => { if (!stopped) retry(); };
    }
    connect();
    return () => { stopped = true; clearTimeout(timer); ws?.close(); };
  }, [matchId]);

  return { feed, chat, commentary, status };
}
