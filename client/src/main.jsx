import { createRoot } from 'react-dom/client';
import { useMatch } from './useMatch.js';
import './style.css';

const mark = (b) => (b.wicket ? 'W' : b.extra === 'wide' ? 'Wd' : b.extra === 'noball' ? 'Nb' : b.runs);
const overs = (n) => `${Math.floor(n / 6)}.${n % 6}`;

function App() {
  const { feed, status } = useMatch('demo');
  const s = feed[0];
  return (
    <main>
      <header>
        <h1>Krikbuzz Live</h1>
        <p role="status">{status === 'live' ? 'Live' : status === 'connecting' ? 'Connecting…' : 'Connection lost. Reconnecting…'}</p>
      </header>
      {!s ? <p>Waiting for the first ball…</p> : (
        <>
          <section className="board" aria-label="Scoreboard">
            <strong>{s.total}/{s.wickets}</strong>
            <span>{overs(s.legalBalls)} overs, run rate {s.legalBalls ? ((s.total * 6) / s.legalBalls).toFixed(2) : '0.00'}</span>
            <span>Innings {s.innings}</span>
          </section>
          <h2>Ball by ball</h2>
          <ol>
            {feed.map((b) => (
              <li key={b.seq}>
                <b className={b.wicket ? 'w' : b.runs >= 4 ? 'four' : ''}>{mark(b)}</b>
                <span>{b.over - 1}.{b.ball} {b.batter}{b.wicket ? ', out' : b.extra ? `, ${b.extra}` : `, ${b.runs} run${b.runs === 1 ? '' : 's'}`}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
