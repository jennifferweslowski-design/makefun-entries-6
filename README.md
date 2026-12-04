# makefun-entries-6

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/jennifferweslowski-design/makefun-entries-6/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/jennifferweslowski-design/makefun-entries-6/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

## Spark Ladder

A word ladder with a spark: climb from a start word to a target word across
five rounds, changing exactly one letter per step into a real English word.
The twist is the glowing spark letter — if the letter you change into matches
the spark, you earn a streak bonus, and a fresh spark lights after every
step. Beat par, race the 90-second clock, and ask for a hint (−40 points)
when the ladder gets steep. Click letter tiles or type and press Enter.

## Run it

Serve the `game/` folder with any static HTTP server and open `index.html`
in a desktop browser — no install, no network, no build step:

```sh
python3 -m http.server --directory game 8000
# then open http://localhost:8000/
```

<sub>Built for a <a href="https://make.fun/?ref=9m1pnqst">make.fun</a> bounty.</sub>
