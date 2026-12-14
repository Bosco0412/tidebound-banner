[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Bosco0412/tidebound-banner/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Bosco0412/tidebound-banner/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Tidebound Banner

An original turn-based tactics game for the desktop browser. Five heroes hold
a tide-line against the Cinder host across three hex battlefields: a river
ford with two bridges, a sunken shrine to defend, and the crown-stone where
Vesskar, the Cinder Warlord, plants his burning banner.

Original art, names and synthesised sound; no libraries, no network requests,
no build step. Open `game/index.html` through any static server
(`node serve.ts`, then the printed localhost address) and play.

## How to play

- **Initiative** — heroes and enemies act interleaved, fastest first. The turn
  order strip (top right) always shows who is next; the gold ring marks who is
  acting now.
- **Move, then act** — click a blue hex to move (forest and hills cost 2),
  then click a red-ringed enemy to attack, press **2** for the hero's ability,
  **U** to undo the move, or **Space** to end the turn.
- **Forecast before you commit** — hovering any enemy shows hit chance,
  damage, crit damage, whether the blow is lethal, and exactly why a shot
  might miss (cover, high ground, a slowed target). Surviving melee defenders
  counterattack at half strength.
- **Keyboard** — Arrows/WASD move the cursor, Enter confirms, 1 attack,
  2 ability, U undo, Space end turn, Esc cancel, H help, M mute.

## The banner (your five heroes)

- **Maren, Vanguard** — shield-wall anchor. *Aegis Slam* guards her and every
  adjacent ally (+3 DEF).
- **Tilo, Longbow** — range 3, longer from hills. *Piercing Volley* reaches 4,
  ignores cover and Marks the target.
- **Sef, Pyre Sage** — glass cannon. *Ember Nova* splashes a hex and its whole
  ring, setting everyone there Burning — friendly fire included.
- **Iona, Tidecaller** — healer. Her bolts Slow enemies; *Mending Tide* heals
  14 and cleanses an ally.
- **Rook, Skirmisher** — fastest blade. *Shadowstep* blinks up to 3 hexes and
  strikes; he hits Marked foes for +4, so Tilo's volley sets up his kill.

The Cinder host fields horned **Brutes**, ash-lobbing **Spitters** that leave
you Burning, **Gloam Wraiths** that blink behind your line, **Thorn Archers**
who pincushion anyone in the open, and **Vesskar** himself, whose Cinder Nova
punishes a clustered party. The enemy AI scores every reachable hex by
expected damage, kills, cover, height and danger, hunts your fragile heroes,
batters the shrine, and retreats its wounded toward safety.

## Terrain and status

Pinewood gives cover (−25% to be hit, −1 damage), old ruins more (−20%, −2),
high ground extends range and damage (+1 range, +2 damage, +10% hit), ember
vents burn you for 2 at turn start but add +2 damage while you stand in them,
deep water blocks movement so bridges matter, and the Tide Shrine must not
fall. Status effects — **B**urning, **S**lowed, **G**uarded, **M**arked —
show as letter pips over each unit and tick down each round.

## Campaign

1. **The Ember Ford** — rout the host across the river.
2. **The Sunken Shrine** — keep the shrine standing for 5 rounds, or rout them.
3. **Crown of Cinders** — defeat Vesskar; his host breaks without him.

Winning unlocks the next mission and records a 1–3 star rating (survivors and
par rounds) plus a score. Three difficulties — Story, Standard, Brutal —
scale the host's health and damage. Add `?seed=<anything>` to the address to
replay a particular battle: combat rolls and initiative are seeded.

## Layout

- `game/index.html`, `game/style.css` — page shell.
- `game/src/data.js` — classes, foes, terrain, difficulties, the three missions.
- `game/src/engine.js` — pure rules: hex geometry, initiative, Dijkstra
  movement, combat previews, abilities, status, the scoring enemy AI, endings.
  No DOM, so it is unit-tested headlessly in Node (auto-battles on every
  mission and difficulty must terminate; movement, undo, range, forecast and
  healing are asserted).
- `game/src/render.js` — all canvas drawing: terrain, unit silhouettes, range
  overlays, initiative strip, forecast card, battle log, minimap, menu, endings.
- `game/src/main.js` — screens, turn flow, AI sequencing, effects, campaign.
- `game/src/input.js` — mouse and keyboard folded into logical coordinates.
- `game/src/audio.js` — WebAudio-synthesised effects and tide-pad ambience.
- `game/src/rng.js` — seeded randomness; one seed replays one battle.
- `game/src/shots.js` — `?shot=cover|shrine|nova|victory&seed=N` plays a real
  battle forward to a named moment for screenshots.
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes
  `dossier.json` with the vendored kit library in `vendor/makefun-game.ts`.
- `serve.ts` — tiny local static server for play-testing.
