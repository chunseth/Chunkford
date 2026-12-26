# Card room server

Socket.io server for the Card Room page at `/cards/`. It holds the rooms in memory (up to 20 people each; when a game seats fewer, the first ones in the lobby play and the rest watch), deals and checks every move, and runs the bots.

Games live in `games/`: Chunk, Spades, President, Oh Hell, BS, Dutch, Speed, Tile Rummy and Nertz, the team word game Chunknames, the dice games Liar’s Dice, Bunco, Pass the Chunk, Farkle and Yacht (shared helpers in `dice.js`), and the word games Imposter, Chunkergories and Chuggle (its word list is `words/enable.txt`). Imposter keeps its word list in `games/imposter-words.js` and Chunkergories its categories in `chunkergories-lists.js`: edit those files to add or change words. Each one exports `setup`, `legalActions`, `apply`, `botAction` and `view`. A game can also export `cleanOptions` and `checkOptions`, for its own lobby settings (Imposter's word list); `advance`, for pauses between tricks and hands; `botCall`, for BS’s call window; `seatsFor(n)`, to fill the table to a size it needs (Bunco seats tables of four); and `botDelay(state, peopleSeats)`, to speed up bots nobody is watching. `setup` gets the bot seats as a third argument (`{ bots }`, a list of seat numbers), for games like Chunkergories where everyone moves at once and each phase is a timed `pause`. Imposter gets `bots` as one true or false per seat, with its word ideas. Every game also gets `options.people`, the seats held by people (Chunknames gives the guessing turn to one). A game with `realtime: true` (Speed, Nertz) has no turns. If it has `botPace` (Nertz), each bot gets its own pace from that and `presence`/`wakeAt` handle away players and stalls; otherwise (Speed) the room asks `botAction` for each bot on its own `botDelay()` clock, and a `null` action means the bot has nothing to play.

A game can also split a big room into tables that play at the same time: set `roomMax` (people per room) above `maxPlayers` (people per table) and export `tableSizes(n)`, which returns the size of each table. Spades plays tables of four, Oh Hell splits at 8 or more, and Tile Rummy splits past 4. The room keeps a separate state and bot timer per table, spectators switch tables with `room:table`, and the game ends when every table is done, with each table's winners winning.

Anyone can sit out the next game (`room:sit-out`) to free their seat, and anyone can ask to host (`host:request`), which the host answers with `host:answer`.

Players are known by the id their browser keeps, so a refresh or a dropped connection puts them back in their seat: the page rejoins the table on load, on reconnect, and when it comes back from the background. Someone who is away gets 15 seconds (`AWAY_GRACE`) before a bot plays their turn or hosting passes to the next person. A game can give a step longer with `awayGrace(state)` (Imposter gives 45 seconds for votes), and can hand the turn to someone who is here with `presence(state, idleSeats)` (Chunknames moves the guessing turn to a teammate). `npm test` checks all this in `reconnect-smoke.mjs`.

## Run it locally

```sh
cd cards-server
npm install
npm start          # listens on :3002
```

Then serve the site from the repo root on `localhost` (for example `npx http-server -p 8080`) and open `http://localhost:8080/cards/`. On localhost the page talks to `http://localhost:3002`. Add `?server=<url>` to point it at any other server.

`npm test` plays hundreds of bot-only games of each game, then has two clients play every game against a real server. `chuggle-check.mjs` checks Chuggle's word rules and has three people and two bots play it on a real server.

Chuggle checks words against the ENABLE word list in `words/enable.txt` (public domain; see `words/README.md`).

## Deploy on Render

New Web Service from this repo:

- Root directory: `cards-server`
- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/health`
- Optional env: `ALLOWED_ORIGINS` (comma separated, defaults to chunkford.us and localhost)

Then put the service URL in the `cards-server` meta tag in `cards/index.html`.

Tables live in memory, so a restart or deploy ends any games in progress. On Render's free plan the service sleeps when idle and takes about a minute to wake up on the first visit.
