# Stats each game sends

The server's `result` event carries `players[].stats`, one object per seat. The reward layer reads these names to award badges and XP. A game can send more than this; anything not listed is ignored. Every stat is about that player (or their team, in team games).

## Every game

| Stat | Type | Meaning |
| --- | --- | --- |
| `place` | number | Finishing place, 1 is best. Ties share a place. Every game should send it: places 2 to 5 earn extra XP and 1 to 5 earn chips. |

Each game's length (short, medium or long) is set in `cards/rewards/<game>.js`, not by the server.

## Chunk (shipped)

`wildFinish`, `bigWin`, `called` (booleans), `caught` (number of catches).

## Spades (shipped)

`nilMade`, `setOpponents`, `boston`, `noBagPenalty` (booleans).

## President

| Stat | Type | Meaning |
| --- | --- | --- |
| `rankHistory` | string[] | Your rank after each hand, e.g. `['scum', 'vice-scum', 'president']` |
| `playedQuad` | boolean | Played four of a kind |
| `presidentStreak` | number | Longest run of hands finished as President |

## Oh Hell

| Stat | Type | Meaning |
| --- | --- | --- |
| `allBidsMade` | boolean | Made every bid in the game |
| `zeroOnMax` | boolean | Made a 0 bid on the biggest hand |
| `hookMade` | boolean | Was the dealer with a blocked bid and still made it |

## BS

| Stat | Type | Meaning |
| --- | --- | --- |
| `callsWon` | number | Correct BS calls |
| `liesInRow` | number | Longest run of lies nobody called |
| `noLies` | boolean | Never played a false claim |

## Liar's Dice

| Stat | Type | Meaning |
| --- | --- | --- |
| `exactCall` | boolean | Won a challenge where the bid was exactly right |
| `diceLeft` | number | Dice left at the end |

## Bunco

| Stat | Type | Meaning |
| --- | --- | --- |
| `buncos` | number | Times you rolled three of the round's number |
| `headWin` | boolean | Won a round at the head table |

## Pass the Chunk

| Stat | Type | Meaning |
| --- | --- | --- |
| `chipsLeft` | number | Chips left at the end |
| `keptAll` | boolean | Kept every chip for a whole round |

## Farkle

| Stat | Type | Meaning |
| --- | --- | --- |
| `hotDice` | number | Times you scored with all six dice |
| `sixKind` | boolean | Rolled six of a kind |
| `comeback` | boolean | Won after being in last place past 7,500 |

## Yacht

| Stat | Type | Meaning |
| --- | --- | --- |
| `yachts` | number | Yachts scored |
| `score` | number | Final score |

## Chuggle

| Stat | Type | Meaning |
| --- | --- | --- |
| `words` | number | Words that scored (found by nobody else) |
| `longest` | string | Longest word that scored |
| `score` | number | Final score |
