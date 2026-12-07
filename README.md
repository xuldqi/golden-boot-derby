# Golden Boot Derby

[![Golden Boot Derby](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/xuldqi/golden-boot-derby/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/xuldqi/golden-boot-derby/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Five-a-side arcade football, built for make.fun's **Build the best soccer game** bounty
($100 in USDC). You are **Azure** (blue), attacking the right-hand goal against **Crimson**
(red). A match lasts 2:00 on the clock; goals pause it for a 3-second celebration, then the
team that conceded kicks off again. Full time shows the result, shots and passes, and your
best winning margin (kept in the browser between visits).

## How to play

- **WASD / arrows** — move (the gold-ringed player is yours; control auto-switches to the
  Azure outfielder nearest the ball, **Q** cycles)
- **Space** — shoot toward the Crimson goal
- **X** — pass to the best-placed teammate
- **Click anywhere on the pitch** — pass toward that spot
- **Shift** — sprint (drains the stamina bar under your player; under 15 stamina you cannot
  sprint)
- **P / Esc** — pause, **M** — mute

The ball has friction, a glued dribble, 640 px/s shots, 430 px/s passes with a lead on the
receiver, tackles inside 24 px (a carrier is shielded for 0.4 s after receiving), traps on
slow balls, deflections on fast ones, and a goalkeeper's touch is a save — the keeper
distributes to a defender at once. Touchlines and goal lines bounce indoor-style, except
inside a goal mouth, where crossing the line is a goal. The crowd bounces on every goal.

## How to run

No build step, no network: the game is static files under `game/`, all art drawn in code
and all sound synthesised with the Web Audio API.

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser.

## Checks

```sh
node ~/workspace/makefun/soccer-verify-rebuild.mjs selftest   # 11 in-page checks (?selftest=1)
node ~/workspace/makefun/soccer-verify-rebuild.mjs shots      # regenerate the 4 screenshots from shots.json
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # write out/dossier.json
```

## Files

- `game/src/world.js` — rules and state: kick-offs, goals, tackles, saves, AI
- `game/src/render.js` — drawing: stands, striped pitch, goals, players, scoreboard
- `game/src/input.js` — keyboard and click-to-pass
- `game/src/shots.js` — the four screenshot scenes and the autopilot
- `game/src/selftest.js` — the 11 in-page checks
- `game/src/audio.js` — synthesised kick, pass, whistle, cheer and horn
- `game/src/config.js`, `game/src/random.js` — tuning and the seeded RNG
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
