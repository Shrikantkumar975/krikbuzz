import { balls, predictions } from './db.js';

export const BUCKETS = ['0-5', '6-10', '11+'];

export function bucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scoreBucket(predicted, actual) {
  const i = BUCKETS.indexOf(predicted);
  const j = BUCKETS.indexOf(actual);
  if (i === -1 || j === -1) return 0;
  const diff = Math.abs(i - j);
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

export function isOverLocked(currentBall, innings, over) {
  if (!currentBall) return false;
  if (innings < currentBall.innings) return true;
  if (innings > currentBall.innings) return false;
  return currentBall.over >= over;
}

export async function scoreCompletedOver(matchId, innings, over) {
  const overBalls = await balls
    .find({ matchId, innings, over }, { projection: { _id: 0, runs: 1, extra: 1 } })
    .toArray();
  const totalRuns = overBalls.reduce((sum, b) => sum + (b.runs || 0) + (b.extra ? 1 : 0), 0);
  const actual = bucketForRuns(totalRuns);

  const pending = await predictions
    .find({ matchId, innings, over, scored: { $ne: true } })
    .toArray();
  for (const p of pending) {
    await predictions.updateOne(
      { _id: p._id },
      { $set: { points: scoreBucket(p.bucket, actual), actualBucket: actual, scored: true } }
    );
  }
}

export async function getLeaderboard(matchId, innings) {
  const match = { matchId, scored: true };
  if (Number.isInteger(innings) && innings >= 1) match.innings = innings;
  return predictions
    .aggregate([
      { $match: match },
      {
        $group: {
          _id: '$userId',
          name: { $first: '$userName' },
          points: { $sum: '$points' },
          predictions: { $sum: 1 },
        },
      },
      { $sort: { points: -1, name: 1 } },
      { $project: { _id: 0, userId: '$_id', name: 1, points: 1, predictions: 1 } },
    ])
    .toArray();
}
