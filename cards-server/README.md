# Card room server

Socket.io server for the Card Room page at `/cards/`. It holds the rooms in memory (up to 20 people each; when a game seats fewer, the first ones in the lobby play and the rest watch), deals and checks every move, and runs the bots.

Games live in `games/`: Chunk, Spades, President, Oh Hell and BS, plus the dice games Liar’s Dice, Bunco, Pass the Chunk, Farkle and Yacht (shared helpers in `dice.js`). Each one exports `setup`, `legalActions`, `apply`, `botAction` and `view`. A game can also export `advance`, for pauses between tricks and hands; `botCall`, for BS’s call window; `seatsFor(n)`, to fill the table to a size it needs (Bunco seats tables of four); and `botDelay(state, peopleSeats)`, to speed up bots nobody is watching.

A game can also split a big room into tables that play at the same time: set `roomMax` (people per room) above `maxPlayers` (people per table) and export `tableSizes(n)`, which returns the size of each table. Spades plays tables of four and Oh Hell splits at 8 or more. The room keeps a separate state and bot timer per table, spectators switch tables with `room:table`, and the game ends when every table is done, with each table's winners winning.

Anyone can sit out the next game (`room:sit-out`) to free their seat, and anyone can ask to host (`host:request`), which the host answers with `host:answer`.

## Run it locally

```sh
cd cards-server
npm install
npm start          # listens on :3002
```

Then serve the site from the repo root on `localhost` (for example `npx http-server -p 8080`) and open `http://localhost:8080/cards/`. On localhost the page talks to `http://localhost:3002`. Add `?server=<url>` to point it at any other server.

`npm test` plays hundreds of bot-only games of each game, then has two clients play every game against a real server.

## Deploy on Render

New Web Service from this repo:

- Root directory: `cards-server`
- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/health`
- Optional env: `ALLOWED_ORIGINS` (comma separated, defaults to chunkford.us and localhost)

Then put the service URL in the `cards-server` meta tag in `cards/index.html`.

Tables live in memory, so a restart or deploy ends any games in progress. On Render's free plan the service sleeps when idle and takes about a minute to wake up on the first visit.
