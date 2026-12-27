export function templateCommentary(b) {
  const overBall = `${b.over - 1}.${b.ball}`;
  if (b.wicket) {
    return `${overBall} — OUT! ${b.batter} departs. Score moves to ${b.total}/${b.wickets}.`;
  }
  if (b.extra === 'wide') {
    return `${overBall} — Wide ball! Extra run added, ${b.total}/${b.wickets}.`;
  }
  if (b.extra === 'noball') {
    return `${overBall} — No ball! ${b.runs} run${b.runs === 1 ? '' : 's'} plus extra, ${b.total}/${b.wickets}.`;
  }
  if (b.runs === 6) {
    return `${overBall} — MASSIVE SIX by ${b.batter}! ${b.total}/${b.wickets}.`;
  }
  if (b.runs === 4) {
    return `${overBall} — Cracked for FOUR by ${b.batter}! ${b.total}/${b.wickets}.`;
  }
  if (b.runs === 0) {
    return `${overBall} — Dot ball to ${b.batter}, ${b.total}/${b.wickets}.`;
  }
  return `${overBall} — ${b.batter} picks up ${b.runs} run${b.runs === 1 ? '' : 's'}, ${b.total}/${b.wickets}.`;
}

export async function generateCommentary(ball) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return templateCommentary(ball);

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
                  text: `Write ONE short, energetic cricket commentary sentence using ONLY the facts in this JSON. Do NOT invent bowler names, speeds, or stats not present.\nBall: ${JSON.stringify(ball)}`,
                },
              ],
            },
          ],
        }),
      }
    );
    if (!res.ok) return templateCommentary(ball);
    const data = await res.json();
    const line = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return line || templateCommentary(ball);
  } catch {
    return templateCommentary(ball);
  }
}
