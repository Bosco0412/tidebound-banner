// Screenshot staging: ?shot=cover|shrine|nova|victory&seed=N starts a real battle
// and plays it forward to a named, readable moment, then freezes the clock.
import { hexCenter } from './render.js';
import { ring, log } from './engine.js';

function place(state, cls, side, x, y, hp) {
  const u = state.units.find((t) => t.cls === cls && t.side === side && !t._placed)
    || state.units.find((t) => t.cls === cls && t.side === side);
  u._placed = true; u.x = x; u.y = y; u.vx = x; u.vy = y;
  if (hp !== undefined) u.hp = Math.min(hp, u.maxHp);
  return u;
}
function setActive(state, unit, actedCls = []) {
  for (const u of state.units) u.acted = actedCls.includes(u.cls + ':' + u.side);
  state.activeId = unit.id;
  state.queue = state.units.filter((u) => u.alive && !u.acted && u.id !== unit.id)
    .sort((a, b) => b.speed - a.speed).map((u) => u.id);
}
function fx(view, from, to, color, text, textColor) {
  const a = hexCenter(from.x, from.y), b = hexCenter(to.x, to.y);
  view.projectiles.push({ x1: a.cx + 14, y1: a.cy - 22, x2: b.cx, y2: b.cy - 14, t: 0.62, arc: 46, r: 5, color });
  view.floaters.push({ x: b.cx + 6, y: b.cy - 44, text, color: textColor, size: 24, t: 0.3 });
  for (let i = 0; i < 14; i++) {
    view.particles.push({
      x: b.cx + Math.cos(i * 2.4) * (8 + i * 1.6), y: b.cy - 12 + Math.sin(i * 2.4) * (6 + i),
      r: 3.4, color: i % 2 ? '#ffb84d' : '#ff7b33', t: 0.35,
    });
  }
}

export function stageShot(name, ctx) {
  const { startBattle, view, refresh } = ctx;
  view.frozen = true; view.time = 1400;
  if (name === 'cover') {
    const state = startBattle(0, 'standard');
    state.round = 3;
    place(state, 'vanguard', 'party', 5, 3, 27);
    const longbow = place(state, 'longbow', 'party', 4, 4, 22);
    place(state, 'pyre', 'party', 3, 6, 16);
    place(state, 'tide', 'party', 4, 6, 24);
    place(state, 'skirmisher', 'party', 6, 2, 19);
    place(state, 'brute', 'foe', 8, 3, 21);
    const thorn = place(state, 'thorn', 'foe', 8, 4, 14);
    place(state, 'spitter', 'foe', 9, 6, 20);
    place(state, 'wraith', 'foe', 8, 1, 18);
    place(state, 'brute', 'foe', 10, 7, 30);
    place(state, 'thorn', 'foe', 10, 2, 21);
    thorn.status.mark = 2;
    setActive(state, longbow, ['skirmisher:party', 'wraith:foe']);
    log(state, 'Rook marks the Thorn Archer from the bridge.', 'good');
    log(state, 'Maren holds the ford — Guarded.', 'good');
    state.units.find((u) => u.cls === 'vanguard').status.guard = 2;
    view.mode = 'move'; view.cursor = { x: thorn.x, y: thorn.y };
    view.hoverTile = { x: thorn.x, y: thorn.y };
    fx(view, { x: 3, y: 6 }, { x: 8, y: 3 }, '#ffb84d', '-9', '#ffe9a8');
    refresh();
  } else if (name === 'shrine') {
    const state = startBattle(1, 'standard');
    state.round = 3;
    if (state.shrine) state.shrine.hp = 31;
    place(state, 'vanguard', 'party', 4, 4, 24);
    place(state, 'longbow', 'party', 3, 2, 18);
    place(state, 'pyre', 'party', 3, 6, 20);
    place(state, 'tide', 'party', 3, 5, 15);
    const skirmisher = place(state, 'skirmisher', 'party', 6, 3, 25);
    place(state, 'wraith', 'foe', 7, 5, 11);
    place(state, 'brute', 'foe', 6, 4, 26);
    place(state, 'spitter', 'foe', 9, 6, 20);
    place(state, 'thorn', 'foe', 10, 2, 21);
    place(state, 'brute', 'foe', 9, 7, 30);
    place(state, 'spitter', 'foe', 10, 5, 13);
    place(state, 'wraith', 'foe', 8, 1, 18);
    state.units.find((u) => u.cls === 'tide').status.burn = 1;
    setActive(state, skirmisher, ['wraith:foe', 'longbow:party']);
    log(state, 'The shrine-light holds — two rounds to go.', 'sys');
    log(state, 'Ash Spitter sets Iona Burning!', 'bad');
    view.mode = 'move'; view.cursor = { x: 6, y: 4 }; view.hoverTile = { x: 6, y: 4 };
    fx(view, { x: 9, y: 6 }, { x: 3, y: 5 }, '#f2c14e', 'BURN', '#ff9a5c');
    refresh();
  } else if (name === 'nova') {
    const state = startBattle(2, 'standard');
    state.round = 5;
    place(state, 'vanguard', 'party', 6, 4, 22);
    place(state, 'longbow', 'party', 4, 2, 22);
    const pyre = place(state, 'pyre', 'party', 6, 6, 14);
    place(state, 'tide', 'party', 5, 7, 24);
    place(state, 'skirmisher', 'party', 7, 2, 17);
    const warlord = place(state, 'warlord', 'foe', 9, 4, 34);
    place(state, 'brute', 'foe', 8, 3, 19);
    place(state, 'brute', 'foe', 8, 5, 24);
    place(state, 'thorn', 'foe', 11, 2, 21);
    place(state, 'spitter', 'foe', 10, 7, 20);
    place(state, 'wraith', 'foe', 7, 1, 9);
    place(state, 'wraith', 'foe', 7, 7, 18);
    warlord.status.mark = 2;
    setActive(state, pyre, ['skirmisher:party', 'wraith:foe', 'longbow:party', 'thorn:foe']);
    log(state, 'Vesskar is Marked — one nova could break the host.', 'good');
    view.mode = 'ability';
    view.cursor = { x: 8, y: 4 }; view.hoverTile = { x: 8, y: 4 };
    view.aoeTiles = ring(8, 4, 1);
    view.hint = 'Ember Nova: every hex in the orange ring burns — centre 11, edges 6, all set Burning. Friendly fire is real.';
    fx(view, { x: 4, y: 2 }, { x: 7, y: 1 }, '#8be28b', '-12 CRIT', '#ffe9a8');
    refresh();
  } else if (name === 'victory') {
    const state = startBattle(2, 'standard');
    state.round = 7;
    const vanguard = place(state, 'vanguard', 'party', 9, 4, 18);
    place(state, 'longbow', 'party', 8, 2, 22);
    place(state, 'pyre', 'party', 9, 6, 11);
    place(state, 'tide', 'party', 10, 7, 24);
    place(state, 'skirmisher', 'party', 10, 3, 13);
    for (const u of state.units) {
      if (u.side === 'foe') { u.alive = false; u.hp = 0; }
      u.acted = u.id !== vanguard.id;
    }
    state.activeId = vanguard.id; state.queue = [];
    view.cursor = { x: 9, y: 4 }; view.hoverTile = { x: 9, y: 4 };
    state.kills = 7; state.damageDealt = 164; state.damageTaken = 71;
    state.phase = 'over'; state.winner = 'party'; state.stars = 3; state.score = 1470;
    state.endReason = 'Vesskar falls — and the Cinder host breaks and runs.';
    log(state, state.endReason, 'good');
    view.mode = 'move';
    fx(view, { x: 6, y: 6 }, { x: 9, y: 4 }, '#ffb84d', '☠', '#ffd166');
    refresh();
  }
}
