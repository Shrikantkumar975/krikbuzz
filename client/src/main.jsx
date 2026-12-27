import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useMatch } from './useMatch.js';
import './style.css';

const AUTH_KEY = 'krikbuzz_auth';
const THEME_KEY = 'krikbuzz_theme';
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const mark = (b) => (b.wicket ? 'W' : b.extra === 'wide' ? 'Wd' : b.extra === 'noball' ? 'Nb' : b.runs);
const overs = (n) => `${Math.floor(n / 6)}.${n % 6}`;

function AuthPage({ onAuth, dark, onToggleTheme }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const url = mode === 'login' ? `${API_BASE}/api/auth/login` : `${API_BASE}/api/auth/signup`;
      const body = mode === 'login' ? { email, password } : { name, email, password };
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed');
        return;
      }
      localStorage.setItem(AUTH_KEY, JSON.stringify(data));
      onAuth(data);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <h1>Krikbuzz Live</h1>
            <span className="badge">Match Centre</span>
          </div>
          <button type="button" className="theme-btn" onClick={onToggleTheme} aria-label="Toggle dark mode">
            {dark ? '☀️ Light' : '🌙 Dark'}
          </button>
        </div>
      </header>
      <main className="auth-main">
        <section className="auth-card" aria-label={mode === 'login' ? 'Log in' : 'Sign up'}>
        <div className="tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={mode === 'login' ? 'active' : ''}
            onClick={() => { setMode('login'); setError(''); }}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={mode === 'signup' ? 'active' : ''}
            onClick={() => { setMode('signup'); setError(''); }}
          >
            Sign up
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <label>
              Name
              <input
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
              />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              required
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" disabled={loading}>
            {loading ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
          </button>
        </form>
      </section>
      </main>
    </div>
  );
}

function MatchView({ auth, onLogout, dark, onToggleTheme }) {
  const { feed, chat, commentary, status } = useMatch('demo');
  const s = feed[0];
  const [picked, setPicked] = useState({});
  const [predMsg, setPredMsg] = useState('');
  const [leaderboard, setLeaderboard] = useState([]);
  const [matchStarting, setMatchStarting] = useState(false);
  const [selectedInnings, setSelectedInnings] = useState(null);
  const [chatInput, setChatInput] = useState('');
  const [chatError, setChatError] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [askInput, setAskInput] = useState('');
  const [askAnswer, setAskAnswer] = useState('');
  const [askLoading, setAskLoading] = useState(false);

  async function startMatch() {
    setMatchStarting(true);
    try {
      const res = await fetch(`${API_BASE}/api/matches/demo/start`, {
        method: 'POST',
        headers: { authorization: `Bearer ${auth.token}` },
      });
      if (res.ok) window.location.reload();
    } finally {
      setMatchStarting(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/api/matches/demo/leaderboard`)
      .then((r) => (r.ok ? r.json() : { leaderboard: [] }))
      .then((d) => { if (active) setLeaderboard(d.leaderboard || []); })
      .catch(() => {});
    return () => { active = false; };
  }, [s?.innings, s?.over]);

  async function submitPrediction(bucket) {
    if (!s) return;
    const innings = s.innings;
    const over = s.over + 1;
    setPredMsg('');
    try {
      const res = await fetch(`${API_BASE}/api/matches/demo/predictions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${auth.token}`,
        },
        body: JSON.stringify({ innings, over, bucket }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPredMsg(data.error || 'Could not save prediction');
        return;
      }
      setPicked((p) => ({ ...p, [`${innings}-${over}`]: bucket }));
      setPredMsg(`Predicted ${bucket} runs for Over ${over}`);
    } catch {
      setPredMsg('Network error');
    }
  }

  async function sendChat(e) {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    setChatError('');
    setChatSending(true);
    try {
      const res = await fetch(`${API_BASE}/api/matches/demo/chat`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${auth.token}`,
        },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChatError(data.error || 'Could not send message');
        return;
      }
      setChatInput('');
    } catch {
      setChatError('Network error');
    } finally {
      setChatSending(false);
    }
  }

  async function submitAsk(e) {
    e.preventDefault();
    const question = askInput.trim();
    if (!question) return;
    setAskLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/matches/demo/ask`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      setAskAnswer(res.ok ? data.answer : (data.error || 'Could not answer question'));
    } catch {
      setAskAnswer('Network error');
    } finally {
      setAskLoading(false);
    }
  }

  const nextKey = s ? `${s.innings}-${s.over + 1}` : '';
  const currentPick = picked[nextKey];
  const activeInnings = selectedInnings ?? s?.innings ?? 1;
  const inningsFeed = feed.filter((b) => b.innings === activeInnings);
  const inningsScore = inningsFeed[0];

  const scorecardMap = new Map();
  for (let i = inningsFeed.length - 1; i >= 0; i--) {
    const b = inningsFeed[i];
    if (!b.batter) continue;
    const entry = scorecardMap.get(b.batter) || { batter: b.batter, runs: 0, balls: 0, fours: 0, sixes: 0, out: false };
    entry.runs += b.runs || 0;
    if (b.extra !== 'wide') entry.balls += 1;
    if (b.runs === 4) entry.fours += 1;
    if (b.runs === 6) entry.sixes += 1;
    if (b.wicket) entry.out = true;
    scorecardMap.set(b.batter, entry);
  }
  const scorecard = Array.from(scorecardMap.values());

  const overGroups = [];
  for (const b of inningsFeed) {
    let g = overGroups.find((x) => x.over === b.over);
    if (!g) {
      g = { over: b.over, balls: [], runs: 0, wickets: 0 };
      overGroups.push(g);
    }
    g.balls.push(b);
    g.runs += (b.runs || 0) + (b.extra ? 1 : 0);
    if (b.wicket) g.wickets += 1;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <h1>Krikbuzz Live</h1>
            <span className={`status-pill ${status}`} role="status">
              {status === 'live' ? '● Live' : status === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
            </span>
          </div>
          <div className="header-right">
            {auth.user.role === 'admin' && (
              <button type="button" className="start-btn" onClick={startMatch} disabled={matchStarting}>
                {matchStarting ? 'Starting…' : 'Start Match'}
              </button>
            )}
            <span className="user-meta">
              {auth.user.name}{auth.user.role === 'admin' ? ' (admin)' : ''}
            </span>
            <button type="button" className="theme-btn" onClick={onToggleTheme} aria-label="Toggle dark mode">
              {dark ? '☀️ Light' : '🌙 Dark'}
            </button>
            <button type="button" className="logout-btn" onClick={onLogout}>Log out</button>
          </div>
        </div>
      </header>

      <main className="dashboard">
        {!s ? (
          <section className="card empty-state">
            <p>Waiting for admin to start the match…</p>
          </section>
        ) : (
          <div className="grid-layout">
            <div className="col-main">
              <div className="team-tabs" role="tablist" aria-label="Teams">
                {[1, 2].map((inn) => (
                  <button
                    key={inn}
                    type="button"
                    role="tab"
                    aria-selected={activeInnings === inn}
                    className={activeInnings === inn ? 'active' : ''}
                    onClick={() => setSelectedInnings(inn)}
                  >
                    Team {inn} {s.innings === inn ? '• Live' : ''}
                  </button>
                ))}
              </div>

              <section className="board" aria-label="Scoreboard">
                {inningsScore ? (
                  <>
                    <strong>{inningsScore.total}/{inningsScore.wickets}</strong>
                    <span>{overs(inningsScore.legalBalls)} overs, run rate {inningsScore.legalBalls ? ((inningsScore.total * 6) / inningsScore.legalBalls).toFixed(2) : '0.00'}</span>
                    <span>
                      Team {activeInnings} (Innings {activeInnings})
                      {s.innings === 2 && (s.legalBalls >= 120 || s.wickets >= 10) ? ' • Match Complete' : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <strong>Yet to bat</strong>
                    <span>Team {activeInnings} (Innings {activeInnings})</span>
                  </>
                )}
              </section>

              <section className="card" aria-label="Batting scorecard">
                <h2>Scorecard — Team {activeInnings}</h2>
                {scorecard.length === 0 ? (
                  <p className="muted">Yet to bat.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="scorecard-table">
                      <thead>
                        <tr>
                          <th>Batter</th>
                          <th>R</th>
                          <th>B</th>
                          <th>4s</th>
                          <th>6s</th>
                          <th>SR</th>
                        </tr>
                      </thead>
                      <tbody>
                        {scorecard.map((row) => {
                          const onStrike = inningsScore?.striker === row.batter;
                          const notOut = !row.out && (onStrike || inningsScore?.nonStriker === row.batter);
                          return (
                            <tr key={row.batter}>
                              <td>
                                <strong>{row.batter}{onStrike ? ' *' : ''}</strong>
                                <span className={`sc-status ${row.out ? 'out' : notOut ? 'batting' : ''}`}>
                                  {row.out ? 'out' : notOut ? 'not out' : ''}
                                </span>
                              </td>
                              <td><strong>{row.runs}</strong></td>
                              <td>{row.balls}</td>
                              <td>{row.fours}</td>
                              <td>{row.sixes}</td>
                              <td>{row.balls ? ((row.runs * 100) / row.balls).toFixed(1) : '0.0'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="card" aria-label="Ball by ball">
                <h2>Overs — Team {activeInnings}</h2>
                <div className="overs-list">
                  {overGroups.map((g, idx) => (
                    <details key={`${activeInnings}-${g.over}`} className="over-group" open={idx === 0}>
                      <summary className="over-summary">
                        <span className="over-title">Over {g.over}</span>
                        <span className="over-meta">
                          {g.runs} run{g.runs === 1 ? '' : 's'}
                          {g.wickets > 0 ? ` • ${g.wickets}W` : ''}
                        </span>
                      </summary>
                      <ol className="ball-list">
                        {g.balls.map((b) => (
                          <li key={b.seq}>
                            <b className={b.wicket ? 'w' : b.runs >= 4 ? 'four' : ''}>{mark(b)}</b>
                            <div className="ball-info">
                              <span>{b.over - 1}.{b.ball} {b.batter}{b.wicket ? ', out' : b.extra ? `, ${b.extra}` : `, ${b.runs} run${b.runs === 1 ? '' : 's'}`}</span>
                              {commentary[b.seq] && <p className="ball-comm">{commentary[b.seq]}</p>}
                            </div>
                          </li>
                        ))}
                      </ol>
                    </details>
                  ))}
                </div>
              </section>
            </div>

            <aside className="col-side">
              <section className="card" aria-label="Predict next over">
                <h2>Predict Over {s.over + 1} (Innings {s.innings})</h2>
                <div className="bucket-row">
                  {['0-5', '6-10', '11+'].map((b) => (
                    <button
                      key={b}
                      type="button"
                      disabled={Boolean(currentPick)}
                      className={currentPick === b ? 'selected' : ''}
                      onClick={() => submitPrediction(b)}
                    >
                      {b} runs
                    </button>
                  ))}
                </div>
                {predMsg && <p className="pred-msg" role="status">{predMsg}</p>}
              </section>

              <section className="card" aria-label="Leaderboard">
                <h2>Leaderboard — Team {s.innings}</h2>
                {leaderboard.length === 0 ? <p className="muted">No scored predictions yet.</p> : (
                  <ol className="lb-list">
                    {leaderboard.map((row, idx) => (
                      <li key={row.userId}>
                        <span>#{idx + 1} {row.name}</span>
                        <strong>{row.points} pts</strong>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              <section className="card" aria-label="Ask Match AI">
                <h2>Ask Match AI</h2>
                <form className="chat-form" onSubmit={submitAsk}>
                  <input
                    type="text"
                    maxLength={300}
                    value={askInput}
                    onChange={(e) => setAskInput(e.target.value)}
                    placeholder="e.g. What is the score? or How many runs for Batter 1?"
                    aria-label="Ask a match question"
                  />
                  <button type="submit" disabled={askLoading || !askInput.trim()}>
                    {askLoading ? '…' : 'Ask'}
                  </button>
                </form>
                {askAnswer && <p className="ask-answer" role="status">{askAnswer}</p>}
              </section>

              <section className="card" aria-label="Live chat">
                <h2>Live Chat</h2>
                <div className="chat-box" aria-live="polite">
                  {chat.length === 0 ? (
                    <p className="muted">No messages yet. Say hello!</p>
                  ) : (
                    chat.map((m) => (
                      <div key={m.id} className={`chat-msg ${m.userId === auth.user.id ? 'mine' : ''}`}>
                        <span className="chat-author">{m.name}</span>
                        <span className="chat-text">{m.text}</span>
                      </div>
                    ))
                  )}
                </div>
                <form className="chat-form" onSubmit={sendChat}>
                  <input
                    type="text"
                    maxLength={300}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Cheer for your team…"
                    aria-label="Chat message"
                  />
                  <button type="submit" disabled={chatSending || !chatInput.trim()}>
                    {chatSending ? '…' : 'Send'}
                  </button>
                </form>
                {chatError && <p className="error" role="alert">{chatError}</p>}
              </section>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}

function App() {
  const [auth, setAuth] = useState(() => {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved) return saved === 'dark';
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
  }, [dark]);

  function handleLogout() {
    localStorage.removeItem(AUTH_KEY);
    setAuth(null);
  }

  const toggleTheme = () => setDark((d) => !d);

  return auth
    ? <MatchView auth={auth} onLogout={handleLogout} dark={dark} onToggleTheme={toggleTheme} />
    : <AuthPage onAuth={setAuth} dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById('root')).render(<App />);
