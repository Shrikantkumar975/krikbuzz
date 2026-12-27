import { balls } from './db.js';

const REFUSAL =
  'I cannot answer that from the stored match data. I can only answer questions about the score, overs, run rate, last ball, batter runs (Batter 1–11), boundaries, and extras.';

export function keywordPickQuery(question) {
  const q = question.toLowerCase();
  // Explicitly refuse unsupported topics like bowlers, weather, toss, etc.
  if (/\b(bowl|bowler|bowling|weather|rain|pitch|toss|umpire|stadium|captain|win probability|who will win)\b/.test(q)) {
    return { intent: 'UNSUPPORTED' };
  }
  const batterMatch = q.match(/\bbatter\s*(\d{1,2})\b/i);
  if (batterMatch) {
    return { intent: 'BATTER_RUNS', batter: `Batter ${batterMatch[1]}` };
  }
  if (/\b(last ball|latest ball|previous ball|what happened)\b/.test(q)) {
    return { intent: 'LAST_BALL' };
  }
  if (/\b(four|fours|six|sixes|boundary|boundaries)\b/.test(q)) {
    return { intent: 'BOUNDARIES' };
  }
  if (/\b(extra|extras|wide|wides|no ball|noball)\b/.test(q)) {
    return { intent: 'EXTRAS' };
  }
  if (/\b(score|runs|wickets|overs|run rate|innings|summary|status)\b/.test(q)) {
    return { intent: 'SCORE' };
  }
  return { intent: 'UNSUPPORTED' };
}

export async function pickQuery(question) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return keywordPickQuery(question);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: AbortSignal.timeout(1500),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Pick ONE query key for this cricket question. Reply with ONLY the key:
- SCORE (score, wickets, overs, run rate, innings)
- LAST_BALL (what happened on the latest ball)
- BATTER_RUNS:Batter N (runs by Batter 1..11)
- BOUNDARIES (4s and 6s count)
- EXTRAS (wides and no-balls count)
- UNSUPPORTED (anything else: bowlers, weather, toss, predictions, outside facts)

Question: ${JSON.stringify(question)}`,
                },
              ],
            },
          ],
        }),
      }
    );
    if (!res.ok) return keywordPickQuery(question);
    const raw = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
    const batterM = raw.match(/^BATTER_RUNS:(Batter \d{1,2})$/i);
    if (batterM) return { intent: 'BATTER_RUNS', batter: batterM[1] };
    if (['SCORE', 'LAST_BALL', 'BOUNDARIES', 'EXTRAS', 'UNSUPPORTED'].includes(raw)) {
      return { intent: raw };
    }
    return keywordPickQuery(question);
  } catch {
    return keywordPickQuery(question);
  }
}

export async function answerQuestion(matchId, question) {
  const { intent, batter } = await pickQuery(question);
  if (intent === 'UNSUPPORTED') return REFUSAL;

  const all = await balls.find({ matchId }, { projection: { _id: 0 } }).sort({ seq: 1 }).toArray();
  if (all.length === 0) return 'No balls have been bowled in this match yet.';

  const latest = all[all.length - 1];
  const currentInningsBalls = all.filter((b) => b.innings === latest.innings);

  if (intent === 'SCORE') {
    const overs = `${Math.floor(latest.legalBalls / 6)}.${latest.legalBalls % 6}`;
    const rr = latest.legalBalls ? ((latest.total * 6) / latest.legalBalls).toFixed(2) : '0.00';
    return `Team ${latest.innings} (Innings ${latest.innings}) is ${latest.total}/${latest.wickets} in ${overs} overs (run rate ${rr}).`;
  }

  if (intent === 'LAST_BALL') {
    const outcome = latest.wicket
      ? 'OUT'
      : latest.extra
      ? latest.extra
      : `${latest.runs} run${latest.runs === 1 ? '' : 's'}`;
    return `Last ball (${latest.over - 1}.${latest.ball}): ${latest.batter} — ${outcome}. Score is ${latest.total}/${latest.wickets}.`;
  }

  if (intent === 'BATTER_RUNS') {
    const batterBalls = currentInningsBalls.filter((b) => b.batter === batter);
    if (batterBalls.length === 0) {
      return `No balls recorded for ${batter} in Innings ${latest.innings}.`;
    }
    const runs = batterBalls.reduce((s, b) => s + (b.runs || 0), 0);
    const faced = batterBalls.filter((b) => b.extra !== 'wide').length;
    return `${batter} has scored ${runs} run${runs === 1 ? '' : 's'} off ${faced} ball${faced === 1 ? '' : 's'} in Innings ${latest.innings}.`;
  }

  if (intent === 'BOUNDARIES') {
    const fours = currentInningsBalls.filter((b) => b.runs === 4).length;
    const sixes = currentInningsBalls.filter((b) => b.runs === 6).length;
    return `In Innings ${latest.innings}, there have been ${fours} four${fours === 1 ? '' : 's'} and ${sixes} six${sixes === 1 ? '' : 'es'}.`;
  }

  if (intent === 'EXTRAS') {
    const wides = currentInningsBalls.filter((b) => b.extra === 'wide').length;
    const noballs = currentInningsBalls.filter((b) => b.extra === 'noball').length;
    return `In Innings ${latest.innings}, there have been ${wides} wide${wides === 1 ? '' : 's'} and ${noballs} no-ball${noballs === 1 ? '' : 's'}.`;
  }

  return REFUSAL;
}
