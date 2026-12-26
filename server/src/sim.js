// Pure function: previous ball in, next ball out. Each ball carries the score after it,
// so a restart or a late client needs only the latest ball.
export function nextBall(prev, rand = Math.random) {
  const newInnings = !prev || prev.legalBalls >= 120 || prev.wickets >= 10;
  const s = newInnings
    ? { innings: (prev?.innings ?? 0) + 1, total: 0, wickets: 0, legalBalls: 0, striker: 1, nonStriker: 2 }
    : { ...prev };

  const r = rand();
  const extra = r < 0.04 ? 'wide' : r < 0.06 ? 'noball' : null;
  const wicket = !extra && r > 0.95;
  const runs = extra || wicket ? 0 : [0, 0, 0, 1, 1, 1, 2, 3, 4, 6][Math.floor(rand() * 10)];

  const over = Math.floor(s.legalBalls / 6) + 1;
  const ballInOver = (s.legalBalls % 6) + 1;
  const batter = s.striker;
  const legalBalls = s.legalBalls + (extra ? 0 : 1);
  const wickets = s.wickets + (wicket ? 1 : 0);
  let { striker, nonStriker } = s;
  if (wicket) striker = Math.min(wickets + 2, 11);
  if (runs % 2 === 1) [striker, nonStriker] = [nonStriker, striker];
  if (!extra && legalBalls % 6 === 0) [striker, nonStriker] = [nonStriker, striker];

  return {
    type: 'ball', seq: (prev?.seq ?? 0) + 1, innings: s.innings, over, ball: ballInOver,
    batter: `Batter ${batter}`, runs, extra, wicket,
    total: s.total + runs + (extra ? 1 : 0), wickets, legalBalls, striker, nonStriker,
  };
}
