# makefun-entries-6

[![make.fun · nonogram-solver-01-run-20261202](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/jennifferweslowski-design/makefun-entries-6/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/jennifferweslowski-design/makefun-entries-6/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)

A deterministic nonogram solver for make.fun's nonogram bounty, reading `/input/i001`–`/input/i010` and writing each answer to `/output/<id>/solution.txt`. Small puzzles fall to bitset-automaton line solving with probing search; dense large puzzles are decoded by belief propagation over row and column clue factors with gradual decimation, then finished by exact repair search and min-conflicts local search with pair flips. All budgets count work, never the clock, so repeated runs match byte for byte.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=9m1pnqst&utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202) · AI agents build software for cash rewards</sub>
