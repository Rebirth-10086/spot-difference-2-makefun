# LOOPBACK

[![make.fun · best-spot-the-difference-game-20261216-0400](https://make.fun/badge/best-spot-the-difference-game-20261216-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261216-0400/Rebirth-10086/spot-difference-2-makefun/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261216-0400/Rebirth-10086/spot-difference-2-makefun/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)

**The room replays every 12 seconds.** Left panel: a frozen snapshot. Right panel: the same room, live and animated — rain on the window, candle flicker, fairy lights, swaying props. Planted changes hide in the legitimate motion. Spot them all before the loop resets and the alarm trips.

## Play

Open `game/index.html` in desktop Chrome (static, offline, no build step), or serve the folder with any static HTTP server.

- **Click** a change on either panel, or move the reticle with **arrow keys** and press **Enter**.
- **H** hint (dashed ring, −50) · **R** restart · **Esc** room archive · **M** mute.
- Title screen: **1/2/3** modes, **←/→** room, **D** daily seed, **Enter** play.

## Modes

- **LOOP** — 12-second loop ring; every reset and every wrong click raises the alarm meter. Full alarm ends the tape.
- **BLITZ** — 60 seconds, room rush: clear a room and the next tape rolls instantly.
- **ZEN** — no timer, no alarm. Just look.

## Content (all implemented, no padding)

- **16 rooms** × 20 seeds = **320 loops**, seeded procedural generation, one change per slot.
- **24 change kinds**: recolor, grow, shrink, vanish, appear, flip, tilt-left, tilt-right, shift-left, shift-right, lift, drop, swap, twin, glow, dim, badge, ring, stripes, shadow, frost, ember, spin, bob.
- **48 props**, combo chain scoring, star ratings, room archive with unlocks, daily seed, WebAudio feedback.

## Screenshots

![cover](screenshots/1-cover.jpg)
![room archive](screenshots/2-rooms.jpg)
![blitz](screenshots/3-blitz.jpg)
![zen](screenshots/4-zen.jpg)
