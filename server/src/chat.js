const WINDOW_MS = 10_000;
const MAX_MSGS = 5;
const buckets = new Map();

const BLOCKED_WORDS = [
  'idiot', 'stupid', 'dumb', 'moron', 'loser', 'hate', 'kill', 'die',
  'trash', 'garbage', 'shut up', 'fuck', 'shit', 'bitch', 'asshole',
];

export function isRateLimited(userId, now = Date.now()) {
  const list = (buckets.get(userId) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= MAX_MSGS) {
    buckets.set(userId, list);
    return true;
  }
  list.push(now);
  buckets.set(userId, list);
  return false;
}

export function wordListBlocked(text) {
  const lower = text.toLowerCase();
  return BLOCKED_WORDS.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(lower));
}

export async function isAbusive(text) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return wordListBlocked(text);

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
                  text: `Reply with only ALLOW or BLOCK. Is this live sports chat message abusive, hateful, or harassing?\nMessage: ${JSON.stringify(text)}`,
                },
              ],
            },
          ],
        }),
      }
    );
    if (!res.ok) return wordListBlocked(text);
    const data = await res.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim().toUpperCase() || '';
    if (reply.includes('BLOCK')) return true;
    if (reply.includes('ALLOW')) return false;
    return wordListBlocked(text);
  } catch {
    return wordListBlocked(text);
  }
}
