import { MongoClient } from 'mongodb';

export const client = new MongoClient(process.env.MONGO_URL || 'mongodb://localhost:27017');
await client.connect();
const db = client.db('krikbuzz');

export const balls = db.collection('balls');
await balls.createIndex({ matchId: 1, seq: 1 }, { unique: true });

export const lastBall = (matchId) => balls.findOne({ matchId }, { sort: { seq: -1 }, projection: { _id: 0 } });
export const ballsSince = (matchId, since) =>
  balls.find({ matchId, seq: { $gt: since } }, { projection: { _id: 0 } }).sort({ seq: 1 }).toArray();
