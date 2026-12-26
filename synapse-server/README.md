# Synapse

Use Node 22.13+ with built-in SQLite. From this directory run `npm ci`, then `npm start`. Open http://127.0.0.1:3033/synapse/ in separate browser profiles for each player. Run `npm test` for scoring and live multiplayer tests using an isolated in-memory database.

The server serves only the Synapse client and Socket.io. Defaults are HOST=127.0.0.1, PORT=3033 and DB_PATH=players.sqlite relative to the working directory. Keep the database outside the public site. Run one instance with persistent disk and both folders available. Queue and match state live in memory. Restarts abandon pending matches.

For separate hosting, put the HTTPS server origin (without a trailing slash) in the server meta tag in synapse/index.html and set SITE_ORIGIN to the exact frontend origin on the server. Otherwise the client uses its current origin. Static hosting alone supports solo play. The main site's .vercelignore excludes this server.

## Rules

Each round adds one item, up to 12, alternating ordered digits and unordered tiles. Points count correct positions. Ranked rounds use the server's first valid submission, with elapsed time as tiebreaker. Missing the deadline scores zero. Exact ties replay in duels and advance across the cutoff in royale. First to three wins a duel. Royale starts five seconds after the third player joins or immediately at 32. The top half rounded up survives. Disconnects count as forfeits.

Each ladder starts at 1000. Duel Elo uses K=32. Royale uses the average of pairwise Elo adjustments against all other finishers. Only completed ranked matches count toward leaderboards.

## Before public ranked play

Guest identity uses a random browser token. Losing browser storage loses access. Add recoverable sign-in, rate limits and abuse monitoring before a public competition. The server controls timing and scoring but a modified client can retain the study prompt. Network delay counts toward response time. There is no reconnect grace period.
