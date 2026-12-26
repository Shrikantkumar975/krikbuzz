# Krikbuzz Live

## Run
Needs Node 20+ and Docker.

    docker compose up -d
    npm install
    npm run dev:server   # terminal 1
    npm run dev:client   # terminal 2, open http://localhost:5173
    npm test

Production: `npm run build && npm start` (set MONGO_URL and PORT).

## Done
Health, matches, ball replay, WebSocket fan-out with resume, demo simulator, live scoreboard.

## Next
Auth and roles, admin simulate, predictions, leaderboard, chat, AI, Redis pub/sub.
