# Harbor Lights Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/3062518871/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/3062518871/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete top-down 2D soccer game for the make.fun bounty
**“Make the best soccer game”** (`best-soccer-game-20261207-1600`).

Harbor Lights (blue) take on Ember Rovers (red) in a two-minute match under
the lights at the Harbor Ground. Pass, sprint, shoot — and mind your stamina.

## How to play

Open `game/index.html` in a desktop browser (or serve the folder with
`node serve.ts` and open http://localhost:8080).

| Key | Action |
| --- | --- |
| WASD / arrow keys | Move the controlled player (white ring) |
| X, or click the pitch | Pass toward a teammate (a dashed line shows the target) |
| Hold Space, release | Shoot — hold longer for a harder, rising shot; aim with W/S |
| Shift | Sprint (drains stamina; the bar under your player turns red when tired) |
| Enter / click | Kick off from the title screen |
| R | Play again after full time |
| M | Mute |

Control switches automatically to the teammate nearest the ball, so you defend
by pressing and attack by shaping a move: a pass beats a chase, and a charged
shot to the far corner beats the keeper more often than a hopeful punt.

## What is in the match

- A marked pitch: mowing stripes, halfway line, centre circle, penalty boxes,
  six-yard boxes, penalty spots, the D and corner arcs; two goals with nets.
- Two teams of five (goalkeeper, two defenders, two forwards) with readable
  kits and shirt numbers; the keeper tracks the ball and dives at shots.
- A scoreboard with the score and a two-minute clock, live commentary, and a
  crowd that bounces and erupts (with confetti) when a goal goes in.
- Passing, pressing, tackling, shooting with a rising ball, stamina that
  rewards sprinting at the right moment, and a full-time result screen with
  shots, shots on target and saves — then restart with R.
- All art is drawn on canvas and all sounds are synthesised with WebAudio.
  No network requests, no libraries, no files outside `game/`.

## Files

```
game/
  index.html          the page
  src/
    config.js         pitch, teams, formations and tuning
    random.js         seeded random numbers
    audio.js          synthesised whistle, kicks, saves and crowd
    physics.js        the ball: flight, bounce, goals and the crossbar
    players.js        teams, AI, stamina, tackling, passing, shooting
    input.js          keyboard and mouse
    render.js         stands, pitch, players, ball, scoreboard, overlays
    shots.js          staged screenshot scenes and the scripted playthrough
    main.js           boot, the match state machine and the game loop
```

## Screenshot scenes

`shots.json` lists the four shots (`?shot=kickoff|goal|play|fulltime`,
seed 7). A scripted playthrough is built in for testing:
`game/index.html?test=playthrough` plays the match with synthetic keys and
writes the result to `window.__testResult`.

## License

MIT — see `LICENSE`.
