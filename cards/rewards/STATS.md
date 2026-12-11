# Stats each game sends

The server's `result` event carries `players[].stats`, one object per seat. The reward layer reads these names to award badges and XP. A game can send more than this; anything not listed is ignored. Every stat is about that player (or their team, in team games).

## Every game

| Stat | Type | Meaning |
| --- | --- | --- |
| `place` | number | Finishing place, 1 is best. Ties share a place. Every game should send it: places 2 to 5 earn extra XP and 1 to 5 earn chips. |

Each game's length (short, medium or long) is set in `cards/rewards/<game>.js`, not by the server.

## Chunk

`wildFinish`, `bigWin`, `called` (booleans), `caught` (number of catches).

## Spades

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

## Dutch

| Stat | Type | Meaning |
| --- | --- | --- |
| `calledDutch` | boolean | Called Dutch |
| `dutchWon` | boolean | Called Dutch and had the lowest grid |
| `zero` | boolean | Finished on 0 |
| `total` | number | Final grid total |

## Chunkergories

| Stat | Type | Meaning |
| --- | --- | --- |
| `perfectRounds` | number | Rounds where every answer scored |
| `bestRound` | number | Best round's points |
| `matched` | number | Answers that matched someone else's |
| `votedOut` | number | Answers the table voted out |
| `score` | number | Final score |

## Chunknames

| Stat | Type | Meaning |
| --- | --- | --- |
| `team` | string | Your team's name |
| `clueGiver` | boolean | You gave your team's clues |
| `found` | number | Your team's words you found |
| `hitTrap` | boolean | You tapped the trap word |

## Imposter

| Stat | Type | Meaning |
| --- | --- | --- |
| `imposter` | boolean | You were the imposter |
| `caught` | boolean | You were the imposter and the table voted you out |
| `votedRight` | boolean | You voted for the imposter and the table caught them |
| `wronglyAccused` | boolean | The table voted you out and you weren't the imposter |

## Nertz

| Stat | Type | Meaning |
| --- | --- | --- |
| `nertzCalls` | number | Rounds you ended by emptying your Nertz pile |
| `beats` | number | Races to a pile you won |
| `beaten` | number | Races to a pile you lost |
| `cardsPlayed` | number | Cards you put in the middle |

## Speed

| Stat | Type | Meaning |
| --- | --- | --- |
| `cardsLeft` | number | Cards left in your hand and stock at the end |
| `plays` | number | Cards you played |

## Tile Rummy

| Stat | Type | Meaning |
| --- | --- | --- |
| `wentOut` | boolean | You emptied your rack first |
| `tilesLeft` | number | Tiles left on your rack |
| `rackValue` | number | Value of the tiles left on your rack |
