// Tidebound Banner — game shell: screens, turn flow, AI sequencing, effects.
import {
  createBattle, activeUnit, byId, unitAt, reachable, pathTo, applyMove, undoMove,
  applyAttack, applyAbility, abilityTiles, attackTargets, previewAttack, planAiTurn,
  executeAiPlan, endActivation, terrainAt, ring, hexDist, abilityInfo,
} from './engine.js';
import { CLASSES } from './data.js';
import { drawScene, hexCenter, pixelToHex } from './render.js';
import { attachInput } from './input.js';
import { sfx, ensureAudio, setMuted, isMuted, startAmbient } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const baseSeed = Number(params.get('seed')) || 7;

const view = {
  screen: 'menu', mode: 'move', time: 0, frozen: false, busy: false,
  mouse: { x: -99, y: -99 }, cursor: null, hoverTile: null, inspect: null,
  reach: null, targets: [], abilityTiles: [], aoeTiles: null, path: null,
  forecast: null, hint: null, bottomHint: null, buttons: [],
  projectiles: [], particles: [], floaters: [], banner: null,
  menuMission: 0, menuDifficulty: 'standard', unlocked: 0, cleared: [0, 0, 0],
  muted: false,
};
let state = null;
let seedCounter = 0;
let helpReturn = 'menu';

try {
  const saved = JSON.parse(localStorage.getItem('tidebound-banner') || 'null');
  if (saved) { view.unlocked = saved.unlocked || 0; view.cleared = saved.cleared || view.cleared; }
} catch { /* private mode: campaign simply does not persist */ }
function persist() {
  try { localStorage.setItem('tidebound-banner', JSON.stringify({ unlocked: view.unlocked, cleared: view.cleared })); }
  catch { /* ignore */ }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function announce(msg) { if (statusEl) statusEl.textContent = msg; }

function startBattle(missionIdx, difficulty = view.menuDifficulty) {
  state = createBattle(missionIdx, difficulty, baseSeed + seedCounter);
  view.screen = 'battle'; view.mode = 'move'; view.busy = false;
  view.projectiles = []; view.particles = []; view.floaters = [];
  view.banner = { text: state.mission.title.split('— ')[1], t: 0 };
  announce(state.mission.title + '. ' + state.mission.objective);
  refresh();
  return state;
}

function refresh() {
  if (!state) return;
  const active = activeUnit(state);
  const myTurn = active && active.side === 'party' && state.phase === 'battle';
  view.reach = myTurn && !active.moved && view.mode === 'move' ? reachable(state, active) : null;
  if (myTurn && active.moved && view.mode === 'move') view.reach = null;
  view.targets = myTurn && view.mode !== 'ability' ? attackTargets(state, active) : [];
  view.abilityTiles = myTurn && view.mode === 'ability' ? abilityTiles(state, active) : [];
  updateHover();
  if (!view.cursor && active) view.cursor = { x: active.x, y: active.y };
  if (myTurn && !view.forecast && view.terrainHint) view.hint = view.terrainHint;
  else if (myTurn && !view.forecast) {
    const info = abilityInfo(active);
    view.hint = view.mode === 'ability'
      ? '✦ ' + info.name + ': click a purple hex' + (active.cls === 'pyre' ? ' — the orange ring shows the splash.' : '.') + ' Esc cancels.'
      : active.moved
        ? active.name + ' has moved. Attack a red-ringed enemy, use ' + info.name + ', undo [U], or end the turn [Space].'
        : active.name + ' (' + active.title + '): click a blue hex to move, a red-ringed enemy to attack' +
          (info.ready ? ', or press 2 for ' + info.name + '.' : '.');
  } else if (!myTurn) view.hint = null;
}

function forecastFor(atk, def, opts = {}) {
  const p = previewAttack(state, atk, def, opts);
  const counter = def.range === 1 && hexDist(atk, def) === 1 && !p.kill
    ? 'Surviving melee foes counterattack at half strength.' : 'No counterattack from here.';
  return {
    atkName: atk.name, defName: def.name + ' (' + def.hp + ' HP)',
    hit: p.hit, dmg: p.dmg, critDmg: p.critDmg, kill: p.kill,
    reasons: p.reasons, note: counter,
  };
}

function updateHover() {
  view.forecast = null; view.path = null; view.aoeTiles = null;
  if (!state || view.screen !== 'battle') return;
  const tile = view.hoverTile;
  const active = activeUnit(state);
  const hovered = tile ? unitAt(state, tile.x, tile.y) : null;
  view.inspect = hovered || active;
  if (!tile || !active || active.side !== 'party' || state.phase !== 'battle') return;
  if (view.mode === 'move' && view.reach && !hovered) {
    const t = view.reach.tiles.find((r) => r.x === tile.x && r.y === tile.y);
    if (t) view.path = pathTo(view.reach, tile.x, tile.y);
  }
  if (hovered && hovered.side === 'foe') {
    if (view.mode === 'ability' && view.abilityTiles.some((t) => t.x === tile.x && t.y === tile.y)) {
      const opts = active.cls === 'longbow' ? { bonus: 1, ignoreCover: true }
        : active.cls === 'vanguard' ? { bonus: 2 } : {};
      if (active.cls !== 'pyre') view.forecast = forecastFor(active, hovered, opts);
    } else if (view.targets.some((t) => t.id === hovered.id)) {
      view.forecast = forecastFor(active, hovered);
    }
  }
  if (view.mode === 'ability' && active.cls === 'pyre' &&
      view.abilityTiles.some((t) => t.x === tile.x && t.y === tile.y)) {
    view.aoeTiles = ring(tile.x, tile.y, 1);
  }
  view.terrainHint = null;
  if (tile && !hovered && !view.forecast && view.mode === 'move') {
    const t = terrainAt(state, tile.x, tile.y);
    view.terrainHint = t.name + ' — ' + t.blurb;
  }
}

// ---- effects from engine events -------------------------------------------------
function burst(x, y, color, n = 12, r = 3.4) {
  const { cx, cy } = hexCenter(x, y);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, d = 6 + Math.random() * 26;
    view.particles.push({ x: cx + Math.cos(a) * d, y: cy - 10 + Math.sin(a) * d * 0.7, r, color, t: Math.random() * 0.25 });
  }
}
function floater(x, y, text, color, size = 21) {
  const { cx, cy } = hexCenter(x, y);
  view.floaters.push({ x: cx, y: cy - 42, text, color, size, t: 0 });
}
function drainEvents() {
  if (!state) return;
  for (const e of state.events.splice(0)) {
    if (e.type === 'shot') {
      const a = hexCenter(e.from.x, e.from.y), b = hexCenter(e.to.x, e.to.y);
      const color = e.cls === 'pyre' || e.cls === 'spitter' ? '#ffb84d'
        : e.cls === 'tide' ? '#6fd3e7' : e.side === 'party' ? '#ffe9a8' : '#ff9a8a';
      view.projectiles.push({ x1: a.cx + 12, y1: a.cy - 20, x2: b.cx, y2: b.cy - 12, t: 0, arc: 42, r: 4.6, color });
      if (e.cls === 'longbow' || e.cls === 'thorn') sfx.bow();
      else if (e.cls === 'pyre' || e.cls === 'tide' || e.cls === 'spitter') sfx.magic();
      else sfx.blade();
    } else if (e.type === 'hurt') {
      setTimeout(() => { floater(e.x, e.y, '-' + e.amount, '#ffd9d2'); burst(e.x, e.y, '#ff8c66', 8); sfx.hit(); }, 240);
    } else if (e.type === 'heal') {
      floater(e.x, e.y, '+' + e.amount, '#8be28b'); burst(e.x, e.y, '#6fd3e7', 14, 3); sfx.heal();
    } else if (e.type === 'miss') {
      setTimeout(() => floater(e.x, e.y, 'MISS', '#c9d6de', 17), 240); sfx.miss();
    } else if (e.type === 'death') {
      setTimeout(() => { burst(e.x, e.y, '#ffd166', 22, 4); floater(e.x, e.y, '☠', '#ffd166', 26); sfx.death(); }, 260);
    } else if (e.type === 'nova') {
      burst(e.x, e.y, '#ff7b33', 34, 5); burst(e.x, e.y, '#ffb84d', 22, 3.6); sfx.nova();
    } else if (e.type === 'blink') {
      burst(e.from.x, e.from.y, '#c9a7eb', 16); burst(e.to.x, e.to.y, '#c9a7eb', 16); sfx.magic();
    } else if (e.type === 'move') {
      sfx.move();
    }
  }
}

async function waitSettled(unit, timeout = 900) {
  const t0 = performance.now();
  while (unit && unit.alive && (Math.abs(unit.vx - unit.x) > 0.04 || Math.abs(unit.vy - unit.y) > 0.04)) {
    if (performance.now() - t0 > timeout) break;
    await sleep(30);
  }
  if (unit) { unit.vx = unit.x; unit.vy = unit.y; }
}

async function afterAction(unit) {
  drainEvents();
  await sleep(430);
  if (state.phase === 'over') return onBattleOver();
  endActivation(state, unit);
  view.mode = 'move'; view.cursor = null;
  refresh();
  await runAiTurns(true);
}

async function runAiTurns(force = false) {
  if (view.busy && !force) return;
  view.busy = true;
  try {
    while (state && state.phase === 'battle') {
      const active = activeUnit(state);
      if (!active || active.side === 'party') break;
      refresh();
      await sleep(520);
      const plan = planAiTurn(state, active);
      executeAiPlan(state, active, plan);
      drainEvents();
      await waitSettled(active);
      await sleep(460);
      if (state.phase === 'over') { onBattleOver(); break; }
      endActivation(state, active);
      view.cursor = null;
      refresh();
      const next = activeUnit(state);
      if (next && next.side === 'party') { sfx.turn(); announce(next.name + "'s turn."); }
    }
  } finally {
    view.busy = false;
    refresh();
  }
}

function onBattleOver() {
  drainEvents();
  if (state.winner === 'party') {
    sfx.victory();
    view.cleared[state.missionIdx] = Math.max(view.cleared[state.missionIdx], state.stars);
    view.unlocked = Math.max(view.unlocked, Math.min(2, state.missionIdx + 1));
    persist();
  } else sfx.defeat();
  announce(state.endReason);
  refresh();
}

// ---- player actions ---------------------------------------------------------------
function myActive() {
  const a = state && activeUnit(state);
  return a && a.side === 'party' && state.phase === 'battle' && !view.busy ? a : null;
}
async function clickTile(tile) {
  const active = myActive();
  if (!active || !tile) return;
  view.cursor = tile;
  const clicked = unitAt(state, tile.x, tile.y);
  if (view.mode === 'ability') {
    const spot = view.abilityTiles.find((t) => t.x === tile.x && t.y === tile.y);
    if (spot) {
      view.busy = true;
      applyAbility(state, active, spot);
      await afterAction(active);
      view.busy = false; refresh();
      return;
    }
    view.mode = 'move'; refresh(); return;
  }
  if (clicked && clicked.side === 'foe' && view.targets.some((t) => t.id === clicked.id)) {
    view.busy = true;
    applyAttack(state, active, clicked);
    await afterAction(active);
    view.busy = false; refresh();
    return;
  }
  if (!active.moved && view.reach && view.reach.tiles.some((t) => t.x === tile.x && t.y === tile.y) &&
      !(tile.x === active.x && tile.y === active.y)) {
    applyMove(state, active, tile.x, tile.y);
    drainEvents();
    view.busy = true;
    await waitSettled(active);
    view.busy = false;
    refresh();
    return;
  }
  if (clicked) { view.inspect = clicked; sfx.select(); }
  else sfx.error();
}

function handleButton(id) {
  ensureAudio(); startAmbient();
  if (id === 'help') { helpReturn = view.screen; view.screen = 'help'; }
  else if (id === 'close-help') view.screen = helpReturn === 'help' ? 'menu' : helpReturn;
  else if (id === 'sound') { view.muted = !isMuted(); setMuted(view.muted); }
  else if (id === 'menu') { view.screen = 'menu'; }
  else if (id.startsWith('mission-')) { view.menuMission = Number(id.split('-')[1]); sfx.select(); }
  else if (id.startsWith('diff-')) { view.menuDifficulty = id.slice(5); sfx.select(); }
  else if (id === 'start') { seedCounter++; startBattle(view.menuMission); runAiTurns(); }
  else if (id === 'retry') { seedCounter++; startBattle(state.missionIdx, state.difficulty); runAiTurns(); }
  else if (id === 'next-mission') {
    seedCounter++; view.menuMission = state.missionIdx + 1;
    startBattle(state.missionIdx + 1, state.difficulty); runAiTurns();
  } else if (id === 'mode-attack') { view.mode = view.mode === 'attack' ? 'move' : 'attack'; sfx.select(); refresh(); }
  else if (id === 'mode-ability') { view.mode = view.mode === 'ability' ? 'move' : 'ability'; sfx.select(); refresh(); }
  else if (id === 'undo') { const a = myActive(); if (a && undoMove(state, a)) { sfx.select(); refresh(); } }
  else if (id === 'wait') {
    const a = myActive();
    if (a) { view.busy = true; afterAction(a).then(() => { view.busy = false; refresh(); }); }
  }
}

attachInput(canvas, {
  onMove(p) {
    view.mouse = p;
    const tile = pixelToHex(p.x, p.y);
    if (JSON.stringify(tile) !== JSON.stringify(view.hoverTile)) {
      view.hoverTile = tile;
      if (state && view.screen === 'battle') { refresh(); }
    }
  },
  onClick(p) {
    ensureAudio(); startAmbient();
    const btn = view.buttons.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    if (btn) { handleButton(btn.id); return; }
    if (view.screen === 'battle') clickTile(pixelToHex(p.x, p.y));
  },
  onRightClick() {
    if (view.mode === 'ability' || view.mode === 'attack') { view.mode = 'move'; refresh(); }
  },
  onKey(key) {
    ensureAudio();
    const k = key.toLowerCase();
    if (k === 'h') { handleButton(view.screen === 'help' ? 'close-help' : 'help'); return; }
    if (k === 'm') { handleButton('sound'); return; }
    if (view.screen === 'menu' && (key === 'Enter' || key === ' ')) { handleButton('start'); return; }
    if (view.screen !== 'battle') return;
    const active = myActive();
    const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    if (dirs[k]) {
      const cur = view.cursor || (active ? { x: active.x, y: active.y } : { x: 0, y: 0 });
      view.cursor = {
        x: Math.max(0, Math.min(11, cur.x + dirs[k][0])),
        y: Math.max(0, Math.min(8, cur.y + dirs[k][1])),
      };
      view.hoverTile = view.cursor; refresh();
    } else if (key === 'Enter') clickTile(view.cursor);
    else if (k === '1') handleButton('mode-attack');
    else if (k === '2') handleButton('mode-ability');
    else if (k === 'u') handleButton('undo');
    else if (key === ' ') handleButton('wait');
    else if (key === 'Escape') { view.mode = 'move'; refresh(); }
  },
});

// ---- main loop ----------------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last); last = now;
  if (!view.frozen) {
    view.time += dt;
    if (state) for (const u of state.units) {
      const speed = dt / 260;
      u.vx += Math.max(-speed, Math.min(speed, u.x - u.vx));
      u.vy += Math.max(-speed, Math.min(speed, u.y - u.vy));
      if (u.flash > 0) u.flash = Math.max(0, u.flash - dt / 320);
    }
    for (const p of view.projectiles) p.t += dt / 300;
    view.projectiles = view.projectiles.filter((p) => p.t < 1.05);
    for (const p of view.particles) { p.t += dt / 620; p.y -= dt * 0.02; }
    view.particles = view.particles.filter((p) => p.t < 1);
    for (const f of view.floaters) f.t += dt / 1150;
    view.floaters = view.floaters.filter((f) => f.t < 1);
    if (view.banner) { view.banner.t += dt / 2100; if (view.banner.t >= 1) view.banner = null; }
  }
  drawScene(ctx, state, view);
  requestAnimationFrame(frame);
}

// Boot: menu over a live preview battle, or a staged screenshot moment.
state = createBattle(0, 'standard', baseSeed);
refresh();
const shot = params.get('shot');
if (shot) {
  stageShot(shot, { startBattle: (i, d) => startBattle(i, d), view, refresh });
  view.banner = null;
  refresh();
  // Re-apply staged forecast/hint after refresh recomputed hover state.
  if (shot === 'nova') view.hint = 'Ember Nova: every hex in the orange ring burns — centre 11, edges 6, all set Burning. Friendly fire is real.';
}
window.__tidebound = { get state() { return state; }, view, startBattle };
requestAnimationFrame(frame);
