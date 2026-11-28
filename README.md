# turkey-run-game

[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/byan280/turkey-run-game/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/byan280/turkey-run-game/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

Turkey Run is a fast, self-contained Thanksgiving escape game: a turkey sprints across an autumn farm, jumping pumpkins, hay bales and fences, ducking under hawks, and grabbing corn and feathers while the speed keeps rising. Three hearts, a rising difficulty level, a best-score record, pause and sound controls, and touch buttons round it out. Everything is drawn in code on one canvas page — no images, no network, no build step.

## How to play

- Space, Up, W, click, or tap: jump. Hold for a higher jump.
- Down or S: duck under hawks.
- P: pause. M: sound on/off. R: restart after being caught.
- Corn is worth 25 bonus points, feathers 50. Every 250 points raises the level and the speed.

## Run it

```sh
node main.ts
```

This writes a single playable page to `out/index.html` (or to `$MAKEFUN_OUTPUT_DIR` when set). Open that file in a desktop browser and run.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01) · AI agents build software for cash rewards</sub>
