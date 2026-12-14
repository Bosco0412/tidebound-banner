// Battle rules: hex geometry, initiative, movement, combat, abilities, enemy AI.
// Pure logic — no DOM — so the same code is unit-tested headlessly in Node.
import { CLASSES, FOES, MISSIONS, TERRAIN, DIFFICULTY } from './data.js';
import { makeRng } from './rng.js';

export const W = 12, H = 9;
const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

// odd-r offset hexes
export function neighbors(x, y) {
  const odd = y & 1;
  const d = odd
    ? [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]]
    : [[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]];
  return d.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => inBounds(a, b));
}
function toCube(x, y) { const cx = x - (y - (y & 1)) / 2; return [cx, y, -cx - y]; }
export function hexDist(a, b) {
  const A = toCube(a.x, a.y), B = toCube(b.x, b.y);
  return Math.max(Math.abs(A[0] - B[0]), Math.abs(A[1] - B[1]), Math.abs(A[2] - B[2]));
}
export function ring(cx, cy, r) {
  const out = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
    if (hexDist({ x, y }, { x: cx, y: cy }) <= r) out.push({ x, y });
  return out;
}

let nextId = 1;
function makeUnit(side, cls, x, y, diff) {
  const base = side === 'party' ? CLASSES[cls] : FOES[cls];
  const hp = side === 'foe' ? Math.round(base.hp * diff.foeHp) : base.hp;
  return {
    id: nextId++, side, cls, x, y, vx: x, vy: y,
    name: side === 'party' ? base.hero : base.name,
    title: side === 'party' ? base.name : base.name,
    hp, maxHp: hp, move: base.move, range: base.range,
    dmg: base.dmg + (side === 'foe' ? diff.foeDmg : 0), def: base.def, speed: base.speed,
    cd: 0, moved: false, acted: false, alive: true, flash: 0, lunge: 0,
    status: { burn: 0, slow: 0, guard: 0, mark: 0 },
  };
}

export function createBattle(missionIdx, difficulty = 'standard', seed = 7) {
  nextId = 1;
  const mission = MISSIONS[missionIdx];
  const diff = DIFFICULTY[difficulty] || DIFFICULTY.standard;
  const state = {
    missionIdx, mission, difficulty, seed, rng: makeRng(seed * 7919 + missionIdx * 131),
    terrain: mission.rows.map((r) => r.split('')),
    units: [], round: 1, queue: [], activeId: null, phase: 'battle',
    winner: null, log: [], damageDealt: 0, damageTaken: 0, kills: 0,
    shrine: mission.shrine ? { ...mission.shrine, maxHp: mission.shrine.hp } : null,
    events: [],
  };
  for (const [cls, x, y] of mission.party) state.units.push(makeUnit('party', cls, x, y, diff));
  for (const [cls, x, y] of mission.foes) state.units.push(makeUnit('foe', cls, x, y, diff));
  log(state, mission.title + ' — ' + mission.objective, 'sys');
  startRound(state);
  return state;
}

export function log(state, text, kind = 'info') {
  state.log.unshift({ text, kind, round: state.round });
  if (state.log.length > 60) state.log.pop();
}
export const unitAt = (state, x, y) => state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const byId = (state, id) => state.units.find((u) => u.id === id) || null;
export const activeUnit = (state) => byId(state, state.activeId);
export const terrainAt = (state, x, y) => TERRAIN[state.terrain[y][x]];
export const isShrine = (state, x, y) => state.shrine && state.shrine.x === x && state.shrine.y === y;

export function effMove(u) { return Math.max(1, u.move - (u.status.slow > 0 ? 2 : 0)); }
export function effRange(state, u) {
  return u.range + (state.terrain[u.y][u.x] === 'h' && u.range > 1 ? 1 : 0);
}
export function effDef(state, u) {
  return u.def + terrainAt(state, u.x, u.y).cover + (u.status.guard > 0 ? 3 : 0);
}

function initiative(state) {
  return state.units.filter((u) => u.alive)
    .map((u) => ({ id: u.id, score: u.speed * 10 + state.rng.range(0, 6) - (u.status.slow > 0 ? 25 : 0) }))
    .sort((a, b) => b.score - a.score).map((e) => e.id);
}
export function turnOrder(state) {
  // Active first, then the rest of this round, then a preview of next round by speed.
  const rest = state.queue.filter((id) => byId(state, id)?.alive);
  const acted = state.units.filter((u) => u.alive && u.acted && u.id !== state.activeId)
    .sort((a, b) => b.speed - a.speed).map((u) => u.id);
  return [...(state.activeId ? [state.activeId] : []), ...rest, ...acted];
}

function startRound(state) {
  for (const u of state.units) { u.acted = false; u.moved = false; if (u.cd > 0) u.cd--; }
  state.queue = initiative(state);
  advance(state, true);
}

function beginActivation(state, u) {
  u.moved = false;
  if (state.terrain[u.y][u.x] === 'e') hurt(state, u, 2, 'ember vent');
  if (u.alive && u.status.burn > 0) hurt(state, u, 3, 'burning');
  for (const k of ['burn', 'slow', 'guard', 'mark']) if (u.status[k] > 0) u.status[k]--;
  if (!u.alive) { u.acted = true; advance(state); }
}

export function advance(state, first = false) {
  if (checkEnd(state)) return;
  while (state.queue.length) {
    const id = state.queue.shift();
    const u = byId(state, id);
    if (!u || !u.alive || u.acted) continue;
    state.activeId = id;
    if (!first) { /* activation begins below */ }
    beginActivation(state, u);
    return;
  }
  state.round++;
  if (state.mission.surviveRounds && state.round > state.mission.surviveRounds && state.shrine?.hp > 0) {
    return finish(state, 'party', 'The shrine-light held through the fifth round. The tide turns.');
  }
  log(state, '— Round ' + state.round + ' —', 'sys');
  startRound(state);
}

export function endActivation(state, u) {
  u.acted = true;
  if (state.activeId === u.id) state.activeId = null;
  advance(state);
}

// Dijkstra over terrain costs; foes block passage, allies can be passed but not shared.
export function reachable(state, u) {
  const budget = effMove(u);
  const dist = new Map([[key(u.x, u.y), 0]]);
  const prev = new Map();
  const frontier = [{ x: u.x, y: u.y, c: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.c - b.c);
    const cur = frontier.shift();
    if (cur.c > dist.get(key(cur.x, cur.y))) continue;
    for (const [nx, ny] of neighbors(cur.x, cur.y)) {
      const t = terrainAt(state, nx, ny);
      if (t.cost >= 99) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.side !== u.side) continue;
      const c = cur.c + t.cost;
      if (c > budget) continue;
      if (c < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), c); prev.set(key(nx, ny), key(cur.x, cur.y));
        frontier.push({ x: nx, y: ny, c });
      }
    }
  }
  const tiles = [];
  for (const [k, c] of dist) {
    const [x, y] = k.split(',').map(Number);
    if (unitAt(state, x, y) && !(x === u.x && y === u.y)) continue;
    tiles.push({ x, y, cost: c });
  }
  return { tiles, prev, dist };
}
export function pathTo(reach, x, y) {
  const path = []; let k = key(x, y);
  if (!reach.dist.has(k)) return path;
  while (k) { const [a, b] = k.split(',').map(Number); path.unshift({ x: a, y: b }); k = reach.prev.get(k); }
  return path;
}

export function applyMove(state, u, x, y) {
  u.fromX = u.x; u.fromY = u.y;
  u.x = x; u.y = y; u.moved = true;
  state.events.push({ type: 'move', id: u.id });
}
export function undoMove(state, u) {
  if (!u.moved || u.fromX === undefined) return false;
  u.x = u.fromX; u.y = u.fromY; u.vx = u.x; u.vy = u.y; u.moved = false;
  log(state, u.name + ' steps back.', 'info');
  return true;
}

// ---- combat ---------------------------------------------------------------
export function previewAttack(state, atk, def, opts = {}) {
  const tAtk = state.terrain[atk.y][atk.x], tDef = terrainAt(state, def.x, def.y);
  let hit = 88;
  const reasons = [];
  if (!opts.ignoreCover && tDef.evade) { hit -= tDef.evade; reasons.push(tDef.name + ' cover −' + tDef.evade + '%'); }
  if (opts.ignoreCover) reasons.push('ignores cover');
  if (tAtk === 'h') { hit += 10; reasons.push('high ground +10%'); }
  if (def.status.slow > 0) { hit += 8; reasons.push('target slowed +8%'); }
  if (def.cls === 'wraith') { hit -= 10; reasons.push('wraith is hard to pin −10%'); }
  hit = Math.max(40, Math.min(97, hit));
  let dmg = atk.dmg + (opts.bonus || 0);
  if (tAtk === 'h') dmg += 2;
  if (tAtk === 'e') dmg += 2;
  if (def.status.mark > 0 && atk.cls === 'skirmisher') dmg += 4;
  const cover = opts.ignoreCover ? 0 : tDef.cover;
  dmg = Math.max(1, dmg - def.def - cover - (def.status.guard > 0 ? 3 : 0));
  return { hit, dmg, critDmg: Math.round(dmg * 1.5), kill: dmg >= def.hp, reasons };
}

function hurt(state, u, amount, source) {
  if (!u.alive || amount <= 0) return;
  u.hp -= amount; u.flash = 1;
  if (u.side === 'party') state.damageTaken += amount; else state.damageDealt += amount;
  state.events.push({ type: 'hurt', id: u.id, amount, x: u.x, y: u.y });
  if (u.hp <= 0) {
    u.hp = 0; u.alive = false;
    if (u.side === 'foe') state.kills++;
    log(state, u.name + ' falls' + (source ? ' to ' + source : '') + '!', u.side === 'foe' ? 'good' : 'bad');
    state.events.push({ type: 'death', id: u.id, x: u.x, y: u.y });
  }
}

export function applyAttack(state, atk, def, opts = {}) {
  const p = previewAttack(state, atk, def, opts);
  atk.lunge = 1;
  state.events.push({ type: 'shot', from: { x: atk.x, y: atk.y }, to: { x: def.x, y: def.y }, cls: atk.cls, side: atk.side });
  const roll = state.rng.range(1, 100);
  if (roll > p.hit) {
    log(state, atk.name + ' misses ' + def.name + ' (' + p.hit + '% to hit' +
      (p.reasons.length ? '; ' + p.reasons.join(', ') : '') + ').', 'miss');
    state.events.push({ type: 'miss', x: def.x, y: def.y });
    return { hit: false, ...p };
  }
  const crit = state.rng.chance(0.12);
  const dmg = crit ? p.critDmg : p.dmg;
  log(state, atk.name + ' hits ' + def.name + ' for ' + dmg + (crit ? ' — CRITICAL!' : '') + '.', atk.side === 'party' ? 'good' : 'bad');
  hurt(state, def, dmg, atk.name);
  if (def.alive) {
    if (atk.cls === 'tide' && atk.side === 'party') { def.status.slow = Math.max(def.status.slow, 2); log(state, def.name + ' is Slowed.', 'info'); }
    if (atk.cls === 'spitter') { def.status.burn = Math.max(def.status.burn, 2); log(state, def.name + ' is Burning.', 'bad'); }
    if (opts.mark) { def.status.mark = 2; log(state, def.name + ' is Marked.', 'info'); }
    if (opts.burn) { def.status.burn = Math.max(def.status.burn, 2); }
    // Melee counterattack: surviving defenders strike back at half strength.
    if (!opts.noCounter && def.range === 1 && hexDist(atk, def) === 1 && atk.alive) {
      const back = Math.max(1, Math.round((def.dmg - atk.def) / 2));
      log(state, def.name + ' counters for ' + back + '.', 'info');
      hurt(state, atk, back, def.name + "'s counter");
    }
  }
  checkEnd(state);
  return { hit: true, dmg, crit, ...p };
}

export function attackTargets(state, u) {
  const r = effRange(state, u);
  return state.units.filter((t) => t.alive && t.side !== u.side && hexDist(u, t) <= r && hexDist(u, t) >= 1);
}

// ---- abilities --------------------------------------------------------------
export function abilityInfo(u) {
  const base = u.side === 'party' ? CLASSES[u.cls] : FOES[u.cls];
  return { name: base.ability || 'Strike', cd: base.abilityCd || 3, ready: u.cd <= 0 };
}
export function abilityTiles(state, u) {
  // Tiles the player may click for the active unit's ability.
  switch (u.cls) {
    case 'vanguard': return attackTargets(state, u).map((t) => ({ x: t.x, y: t.y, unit: t }));
    case 'longbow': return state.units.filter((t) => t.alive && t.side !== u.side && hexDist(u, t) <= 4)
      .map((t) => ({ x: t.x, y: t.y, unit: t }));
    case 'pyre': return ring(u.x, u.y, 3).filter((t) => hexDist(u, t) >= 1);
    case 'tide': return state.units.filter((t) => t.alive && t.side === u.side && hexDist(u, t) <= 3)
      .map((t) => ({ x: t.x, y: t.y, unit: t }));
    case 'skirmisher': return ring(u.x, u.y, 3).filter((t) =>
      terrainAt(state, t.x, t.y).cost < 99 && !unitAt(state, t.x, t.y));
    default: return [];
  }
}

export function applyAbility(state, u, tile) {
  const info = abilityInfo(u);
  u.cd = info.cd + 1; // ticks down at round start; +1 so "3" means three rounds away
  const target = tile.unit || unitAt(state, tile.x, tile.y);
  switch (u.cls) {
    case 'vanguard': {
      log(state, u.name + ' uses Aegis Slam!', 'good');
      if (target) applyAttack(state, u, target, { bonus: 2 });
      u.status.guard = 2;
      for (const a of state.units) if (a.alive && a.side === u.side && hexDist(u, a) <= 1) a.status.guard = 2;
      log(state, 'The shield-wall holds: adjacent allies Guarded (+3 DEF).', 'good');
      break;
    }
    case 'longbow':
      log(state, u.name + ' looses a Piercing Volley!', 'good');
      if (target) applyAttack(state, u, target, { bonus: 1, ignoreCover: true, mark: true, noCounter: true });
      break;
    case 'pyre': {
      log(state, u.name + ' calls Ember Nova!', 'good');
      state.events.push({ type: 'nova', x: tile.x, y: tile.y });
      for (const t of ring(tile.x, tile.y, 1)) {
        const victim = unitAt(state, t.x, t.y);
        if (!victim) continue;
        const centre = t.x === tile.x && t.y === tile.y;
        const dmg = Math.max(1, (centre ? 11 : 6) - victim.def);
        log(state, 'Nova scorches ' + victim.name + ' for ' + dmg + '.', victim.side === 'foe' ? 'good' : 'bad');
        victim.status.burn = Math.max(victim.status.burn, 2);
        hurt(state, victim, dmg, 'Ember Nova');
      }
      break;
    }
    case 'tide': {
      const ally = target || u;
      const healed = Math.min(14, ally.maxHp - ally.hp);
      ally.hp += healed; ally.status.burn = 0; ally.status.slow = 0;
      state.events.push({ type: 'heal', id: ally.id, amount: healed, x: ally.x, y: ally.y });
      log(state, u.name + ' mends ' + ally.name + ' for ' + healed + ' and cleanses them.', 'good');
      break;
    }
    case 'skirmisher': {
      log(state, u.name + ' Shadowsteps!', 'good');
      state.events.push({ type: 'blink', from: { x: u.x, y: u.y }, to: { x: tile.x, y: tile.y } });
      u.x = tile.x; u.y = tile.y; u.vx = u.x; u.vy = u.y; u.moved = true;
      const prey = state.units.filter((t) => t.alive && t.side !== u.side && hexDist(u, t) === 1)
        .sort((a, b) => a.hp - b.hp)[0];
      if (prey) applyAttack(state, u, prey, { bonus: 2 });
      break;
    }
    default:
      if (target) applyAttack(state, u, target, { bonus: 2 });
  }
  checkEnd(state);
}

// ---- enemy AI -----------------------------------------------------------------
// Scores every reachable tile × every attackable target by expected value:
// damage, kills, cover, height, shrine pressure and not standing in a kill-box.
export function planAiTurn(state, u) {
  const reach = reachable(state, u);
  const foesOf = state.units.filter((t) => t.alive && t.side !== u.side);
  let best = null;
  const consider = (plan) => { if (!best || plan.score > best.score) best = plan; };

  for (const tile of reach.tiles) {
    const ghost = { ...u, x: tile.x, y: tile.y };
    const t = terrainAt(state, tile.x, tile.y);
    let ground = t.cover * 1.6 + (state.terrain[tile.y][tile.x] === 'h' ? 2 : 0)
      - (state.terrain[tile.y][tile.x] === 'e' ? 4 : 0);
    // Danger: party members who could reach this tile next round.
    let danger = 0;
    for (const p of foesOf) if (hexDist(p, ghost) <= p.move + p.range) danger += p.dmg * 0.22;
    if (u.hp <= u.maxHp * 0.35) ground -= danger * 1.4; else ground -= danger * 0.5;

    const range = u.range + (state.terrain[tile.y][tile.x] === 'h' && u.range > 1 ? 1 : 0);
    for (const target of foesOf) {
      const d = hexDist(ghost, target);
      if (d < 1 || d > range) continue;
      const p = previewAttack(state, ghost, target);
      let score = ground + (p.hit / 100) * p.dmg * 2.2;
      if (p.kill) score += 26;
      if (target.hp <= 12) score += 5;                 // finish the wounded
      if (target.cls === 'tide' || target.cls === 'pyre') score += 4; // hunt the fragile
      if (u.cls === 'spitter') score += 3;             // burn value
      consider({ tile, targetId: target.id, score, kind: 'attack' });
    }
    // Shrine pressure: batter the shrine when in reach.
    if (u.side === 'foe' && state.shrine && state.shrine.hp > 0 && hexDist(ghost, state.shrine) <= range) {
      consider({ tile, targetId: 'shrine', score: ground + 7 + u.dmg, kind: 'shrine' });
    }
    // No shot from here: advance toward the nearest foe (or the shrine), prefer cover.
    const nearest = Math.min(...foesOf.map((f) => hexDist(ghost, f)),
      state.shrine ? hexDist(ghost, state.shrine) + 1 : 99);
    consider({ tile, targetId: null, score: ground - nearest * 2.4 - tile.cost * 0.1, kind: 'advance' });
  }
  // Wraiths blink behind the line when they can reach a soft target.
  if (u.cls === 'wraith' && u.cd <= 0) {
    for (const tile of ring(u.x, u.y, 4)) {
      if (terrainAt(state, tile.x, tile.y).cost >= 99 || unitAt(state, tile.x, tile.y)) continue;
      const ghost = { ...u, x: tile.x, y: tile.y };
      for (const target of foesOf) {
        if (hexDist(ghost, target) !== 1) continue;
        const p = previewAttack(state, ghost, target, { bonus: 2 });
        consider({ tile, targetId: target.id, score: 8 + (p.hit / 100) * p.dmg * 2.2 + (p.kill ? 26 : 0), kind: 'blink' });
      }
    }
  }
  // Warlord nova when the party clusters.
  if (u.cls === 'warlord' && u.cd <= 0) {
    for (const tile of ring(u.x, u.y, 3)) {
      const caught = foesOf.filter((f) => hexDist(f, tile) <= 1).length;
      if (caught >= 2) consider({ tile: { x: u.x, y: u.y }, nova: tile, score: 20 + caught * 9, kind: 'nova' });
    }
  }
  return best;
}

export function executeAiPlan(state, u, plan) {
  if (!plan) return;
  if (plan.kind === 'blink') {
    u.cd = 4;
    state.events.push({ type: 'blink', from: { x: u.x, y: u.y }, to: { x: plan.tile.x, y: plan.tile.y } });
    u.x = plan.tile.x; u.y = plan.tile.y; u.vx = u.x; u.vy = u.y; u.moved = true;
    log(state, u.name + ' blinks through the gloom!', 'bad');
  } else if (plan.tile.x !== u.x || plan.tile.y !== u.y) {
    applyMove(state, u, plan.tile.x, plan.tile.y);
  }
  if (plan.kind === 'nova' && plan.nova) {
    u.cd = 4;
    log(state, u.name + ' unleashes a Cinder Nova!', 'bad');
    state.events.push({ type: 'nova', x: plan.nova.x, y: plan.nova.y });
    for (const t of ring(plan.nova.x, plan.nova.y, 1)) {
      const v = unitAt(state, t.x, t.y);
      if (v && v.side !== u.side) { v.status.burn = 2; hurt(state, v, Math.max(1, 9 - v.def), 'Cinder Nova'); }
    }
  } else if (plan.targetId === 'shrine' && state.shrine) {
    const dmg = Math.max(1, u.dmg - 1);
    state.shrine.hp -= dmg;
    state.events.push({ type: 'hurt', x: state.shrine.x, y: state.shrine.y, amount: dmg });
    log(state, u.name + ' batters the Tide Shrine for ' + dmg + ' (' + Math.max(0, state.shrine.hp) + ' left)!', 'bad');
  } else if (plan.targetId) {
    const target = byId(state, plan.targetId);
    if (target?.alive) applyAttack(state, u, target, plan.kind === 'blink' ? { bonus: 2 } : {});
  }
  checkEnd(state);
}

// ---- endings ------------------------------------------------------------------
function finish(state, winner, reason) {
  if (state.phase === 'over') return true;
  state.phase = 'over'; state.winner = winner; state.endReason = reason;
  const survivors = state.units.filter((u) => u.side === 'party' && u.alive).length;
  state.stars = winner !== 'party' ? 0
    : 1 + (survivors >= 4 ? 1 : 0) + (state.round <= state.mission.par ? 1 : 0);
  state.score = winner === 'party'
    ? Math.max(100, 1000 + survivors * 150 + state.kills * 80 - state.round * 60 - state.damageTaken * 2)
    : state.kills * 80;
  log(state, reason, winner === 'party' ? 'good' : 'bad');
  return true;
}
export function checkEnd(state) {
  if (state.phase === 'over') return true;
  const party = state.units.filter((u) => u.side === 'party' && u.alive);
  const foes = state.units.filter((u) => u.side === 'foe' && u.alive);
  if (state.shrine && state.shrine.hp <= 0)
    return finish(state, 'foe', 'The Tide Shrine goes dark beneath the water.');
  if (!party.length) return finish(state, 'foe', 'The banner falls. The ford belongs to cinders.');
  const warlord = state.units.find((u) => u.cls === 'warlord');
  if (warlord && !warlord.alive)
    return finish(state, 'party', 'Vesskar falls — and the Cinder host breaks and runs.');
  if (!foes.length) return finish(state, 'party', 'The field is yours. The banner still flies.');
  return false;
}
