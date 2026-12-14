// Canvas rendering: hex battlefield, unit silhouettes, range overlays,
// initiative strip, forecast card, battle log, minimap, menu and endings.
import { CLASSES, FOES, MISSIONS, TERRAIN, DIFFICULTY } from './data.js';
import { W, H, hexDist, turnOrder, byId, terrainAt, effDef, effMove, effRange, abilityInfo } from './engine.js';
import { tileNoise } from './rng.js';

export const VIEW_W = 1280, VIEW_H = 720;
const S = 38, HEX_W = Math.sqrt(3) * S, OX = 22, OY = 92;
export const PANEL_X = 858;
export function hexCenter(x, y) {
  return { cx: OX + HEX_W * (x + (y & 1) * 0.5) + HEX_W / 2, cy: OY + S + 1.5 * S * y };
}
export function pixelToHex(px, py) {
  let best = null, bestD = 1e9;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const { cx, cy } = hexCenter(x, y);
    const d = (px - cx) ** 2 + (py - cy) ** 2;
    if (d < bestD) { bestD = d; best = { x, y }; }
  }
  return bestD <= S * S * 1.15 ? best : null;
}
function hexPath(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 180 * (60 * i - 30);
    const px = cx + r * Math.cos(a), py = cy + r * Math.sin(a);
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.closePath();
}
const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
function text(ctx, str, x, y, size, color, align = 'left', weight = 600) {
  ctx.font = weight + ' ' + size + 'px ' + FONT;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrap(ctx, str, x, y, maxW, size, color, lh = size * 1.35, weight = 500) {
  ctx.font = weight + ' ' + size + 'px ' + FONT;
  const words = String(str).split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) {
      text(ctx, line, x, yy, size, color, 'left', weight); yy += lh; line = w;
    } else line = line ? line + ' ' + w : w;
  }
  if (line) text(ctx, line, x, yy, size, color, 'left', weight);
  return yy + lh;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, fill = 'rgba(13,26,38,0.92)', stroke = 'rgba(111,211,231,0.35)') {
  roundRect(ctx, x, y, w, h, 12); ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke();
}
export function button(ctx, view, id, x, y, w, h, label, opts = {}) {
  const hover = view.mouse.x >= x && view.mouse.x <= x + w && view.mouse.y >= y && view.mouse.y <= y + h;
  const dis = opts.disabled;
  roundRect(ctx, x, y, w, h, 9);
  ctx.fillStyle = dis ? 'rgba(40,52,64,0.85)' : opts.primary ? (hover ? '#ffb84d' : '#f59e2e')
    : opts.active ? '#1d5f74' : hover ? '#22455c' : '#16303f';
  ctx.fill();
  ctx.strokeStyle = dis ? 'rgba(255,255,255,0.12)' : opts.primary ? '#ffd166' : 'rgba(111,211,231,0.55)';
  ctx.lineWidth = opts.active ? 2.5 : 1.5; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 15,
    dis ? '#7d8b96' : opts.primary ? '#231303' : '#eaf6fb', 'center', 800);
  if (!dis) view.buttons.push({ id, x, y, w, h });
  return hover;
}

// ---- terrain ------------------------------------------------------------------
const TILE_FILL = {
  '.': ['#3d6b4f', '#33593f'], f: ['#2c5a3c', '#234a30'], h: ['#8a7a52', '#75663f'],
  w: ['#1d5f7a', '#144a63'], r: ['#6b6f66', '#565a50'], e: ['#5c3a33', '#4a2d28'],
  b: ['#7a5c3a', '#684d2f'], s: ['#2a6b74', '#1f545c'],
};
function drawTerrain(ctx, state, x, y, time) {
  const ch = state.terrain[y][x];
  const { cx, cy } = hexCenter(x, y);
  const [c1, c2] = TILE_FILL[ch];
  const grad = ctx.createLinearGradient(cx, cy - S, cx, cy + S);
  grad.addColorStop(0, c1); grad.addColorStop(1, c2);
  hexPath(ctx, cx, cy, S - 1.5); ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = 'rgba(6,18,24,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.save(); hexPath(ctx, cx, cy, S - 2); ctx.clip();
  // deterministic speckle texture
  for (let i = 0; i < 9; i++) {
    const a = tileNoise(x, y, i) * Math.PI * 2, r = tileNoise(x, y, i + 20) * S * 0.8;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.13)';
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, 2.4, 0, 7); ctx.fill();
  }
  if (ch === 'f') {
    for (const [dx, dy, s] of [[-15, 8, 1], [2, -4, 1.25], [16, 10, 0.9]]) {
      ctx.fillStyle = '#173d24';
      ctx.beginPath(); ctx.moveTo(cx + dx, cy + dy - 22 * s);
      ctx.lineTo(cx + dx - 10 * s, cy + dy + 8 * s); ctx.lineTo(cx + dx + 10 * s, cy + dy + 8 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2e7d46';
      ctx.beginPath(); ctx.moveTo(cx + dx, cy + dy - 22 * s);
      ctx.lineTo(cx + dx - 6 * s, cy + dy + 2 * s); ctx.lineTo(cx + dx + 6 * s, cy + dy + 2 * s); ctx.closePath(); ctx.fill();
    }
  } else if (ch === 'h') {
    ctx.strokeStyle = 'rgba(255,240,200,0.5)'; ctx.lineWidth = 2.4;
    for (const r of [9, 16, 23]) { ctx.beginPath(); ctx.arc(cx, cy + 12, r, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke(); }
    ctx.fillStyle = '#e8dcc0'; ctx.beginPath();
    ctx.moveTo(cx - 7, cy - 14); ctx.lineTo(cx, cy - 24); ctx.lineTo(cx + 7, cy - 14); ctx.closePath(); ctx.fill();
  } else if (ch === 'w') {
    ctx.strokeStyle = 'rgba(160,225,245,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = cy - 13 + i * 13, off = Math.sin(time / 700 + x + i * 2) * 4;
      ctx.beginPath();
      for (let px = -22; px <= 22; px += 6) {
        const py = wy + Math.sin((px + off) / 7) * 2.2;
        px === -22 ? ctx.moveTo(cx + px, py) : ctx.lineTo(cx + px, py);
      }
      ctx.stroke();
    }
  } else if (ch === 'r') {
    ctx.fillStyle = '#9aa092';
    for (const [dx, hh] of [[-16, 20], [0, 28], [16, 15]]) {
      ctx.fillRect(cx + dx - 4, cy + 12 - hh, 8, hh);
      ctx.fillRect(cx + dx - 6, cy + 10 - hh, 12, 4);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(cx - 22, cy + 12, 44, 4);
  } else if (ch === 'e') {
    const glow = 0.55 + Math.sin(time / 260 + x * 2 + y) * 0.25;
    ctx.strokeStyle = 'rgba(255,' + Math.round(120 + glow * 80) + ',40,' + glow + ')'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(cx - 20, cy + 10); ctx.lineTo(cx - 6, cy - 2); ctx.lineTo(cx + 4, cy + 6); ctx.lineTo(cx + 20, cy - 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 4, cy + 16); ctx.lineTo(cx + 2, cy + 2); ctx.lineTo(cx + 14, cy + 14); ctx.stroke();
  } else if (ch === 'b') {
    ctx.fillStyle = '#8f6d42';
    for (let i = -2; i <= 2; i++) ctx.fillRect(cx - 26, cy + i * 10 - 4, 52, 7);
    ctx.strokeStyle = 'rgba(40,24,8,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 26, cy - 22); ctx.lineTo(cx + 26, cy - 22);
    ctx.moveTo(cx - 26, cy + 22); ctx.lineTo(cx + 26, cy + 22); ctx.stroke();
  } else if (ch === 's') {
    const bob = Math.sin(time / 500) * 3;
    ctx.fillStyle = 'rgba(111,211,231,0.25)';
    ctx.beginPath(); ctx.arc(cx, cy - 4, 24 + Math.sin(time / 400) * 3, 0, 7); ctx.fill();
    ctx.fillStyle = '#bff1ff';
    ctx.beginPath(); ctx.moveTo(cx, cy - 30 + bob); ctx.lineTo(cx + 11, cy - 4 + bob);
    ctx.lineTo(cx, cy + 16 + bob); ctx.lineTo(cx - 11, cy - 4 + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2a9db8';
    ctx.beginPath(); ctx.moveTo(cx, cy - 30 + bob); ctx.lineTo(cx + 11, cy - 4 + bob); ctx.lineTo(cx, cy + 16 + bob); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ---- unit figures ---------------------------------------------------------------
function figure(ctx, u, cx, cy, scale, time) {
  const base = u.side === 'party' ? CLASSES[u.cls] : FOES[u.cls];
  const col = base.color;
  const bob = Math.sin(time / 420 + u.id * 1.7) * 1.6;
  ctx.save(); ctx.translate(cx, cy + bob); ctx.scale(scale, scale);
  // shadow + team base
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 24, 17, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = u.side === 'party' ? '#ffd166' : '#ff5c47'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.ellipse(0, 23, 16, 5.5, 0, 0, 7); ctx.stroke();
  const skin = u.side === 'party' ? '#f2c99b' : '#c9b8a6';
  const dark = '#1b2a36';
  const body = (w, h, color) => {
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(-w, 22); ctx.lineTo(-w * 0.72, -h); ctx.lineTo(w * 0.72, -h); ctx.lineTo(w, 22); ctx.closePath(); ctx.fill();
  };
  const head = (y = -16, r = 7.5) => { ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, y, r, 0, 7); ctx.fill(); };
  switch (u.cls) {
    case 'vanguard': // tower shield + spear + plume helm
      body(11, 8, '#33566e'); head(-15);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, -19, 8, Math.PI, 0); ctx.fill();
      ctx.fillRect(-2, -30, 4, 9);
      ctx.fillStyle = '#d9e6ee'; roundRect(ctx, -17, -12, 15, 32, 5); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 2.4; roundRect(ctx, -17, -12, 15, 32, 5); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(-9.5, 3, 4, 0, 7); ctx.fill();
      ctx.strokeStyle = '#e8eef2'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(13, 20); ctx.lineTo(17, -24); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(17, -31); ctx.lineTo(13.5, -22); ctx.lineTo(20.5, -22); ctx.closePath(); ctx.fill();
      break;
    case 'longbow': // hood + great bow
      body(10, 8, '#2e5c3a'); head(-15);
      ctx.fillStyle = '#3f7d4e'; ctx.beginPath(); ctx.arc(0, -16, 9, Math.PI * 0.9, Math.PI * 2.05); ctx.lineTo(6, -8); ctx.lineTo(-7, -8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(12, -2, 21, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
      const bx = 12 + 21 * Math.cos(1.25), by = 21 * Math.sin(1.25);
      ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(bx, -2 + by); ctx.stroke();
      ctx.fillStyle = col; ctx.fillRect(-13, -14, 5, 16);
      break;
    case 'pyre': // robe + orb staff + flame hair
      body(13, 6, '#6e3324'); head(-14);
      ctx.fillStyle = '#ff7b33';
      ctx.beginPath(); ctx.moveTo(-7, -18); ctx.quadraticCurveTo(-4, -32, 1, -26);
      ctx.quadraticCurveTo(4, -34, 7, -24); ctx.quadraticCurveTo(9, -16, 5, -14); ctx.lineTo(-5, -14); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5c4033'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(14, 22); ctx.lineTo(17, -18); ctx.stroke();
      const fl = 1 + Math.sin(time / 130 + u.id) * 0.18;
      ctx.fillStyle = 'rgba(255,150,60,0.4)'; ctx.beginPath(); ctx.arc(17, -23, 9 * fl, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffb84d'; ctx.beginPath(); ctx.arc(17, -23, 5.4 * fl, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(17, -23, 2.4, 0, 7); ctx.fill();
      break;
    case 'tide': // hood + wave cloak + pearl staff
      body(12, 7, '#1d5f74'); head(-15);
      ctx.fillStyle = '#2a9db8'; ctx.beginPath(); ctx.arc(0, -16, 9.5, Math.PI * 0.85, Math.PI * 2.1); ctx.lineTo(7, -7); ctx.lineTo(-8, -7); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#bff1ff'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(-4, 12, 6, Math.PI, 0); ctx.arc(5, 12, 6, Math.PI, 0); ctx.stroke();
      ctx.strokeStyle = '#d9e6ee'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(-15, 22); ctx.lineTo(-17, -16); ctx.stroke();
      ctx.fillStyle = '#bff1ff'; ctx.beginPath(); ctx.arc(-17, -20, 5.5, 0, 7); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(-17, -20, 8, 0, 7); ctx.stroke();
      break;
    case 'skirmisher': // cloak + twin daggers
      body(10, 8, '#3c2d55'); head(-15, 7);
      ctx.fillStyle = '#57407e'; ctx.beginPath(); ctx.moveTo(-9, -12); ctx.lineTo(0, -26); ctx.lineTo(9, -12); ctx.lineTo(6, -6); ctx.lineTo(-6, -6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = dark; ctx.fillRect(-7, -17, 14, 4.5);
      ctx.strokeStyle = '#e8eef2'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-11, 2); ctx.lineTo(-19, -9); ctx.moveTo(11, 2); ctx.lineTo(19, -9); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, 7); ctx.fill();
      break;
    case 'brute': // horned hulk + maul
      body(16, 10, '#5c2d20'); head(-17, 8.5);
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.arc(-11, -20, 7, Math.PI * 0.4, Math.PI * 1.25); ctx.stroke();
      ctx.beginPath(); ctx.arc(11, -20, 7, Math.PI * -0.25, Math.PI * 0.6); ctx.stroke();
      ctx.fillStyle = col; ctx.fillRect(-14, -8, 28, 7);
      ctx.strokeStyle = '#7a5c3a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(15, 16); ctx.lineTo(22, -14); ctx.stroke();
      ctx.fillStyle = '#8a8f96'; roundRect(ctx, 15, -26, 15, 13, 3); ctx.fill();
      break;
    case 'spitter': // bloated ash-sac
      ctx.fillStyle = '#6e5a24'; ctx.beginPath(); ctx.ellipse(0, 4, 15, 18, 0, 0, 7); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 8, 9, 11, 0, 0, 7); ctx.fill();
      head(-16, 7);
      ctx.fillStyle = '#3a2c10'; ctx.beginPath(); ctx.ellipse(0, -12, 4.5, 3, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,150,60,0.75)';
      for (const [dx, dy] of [[-9, -2], [8, 2], [-4, 14]]) { ctx.beginPath(); ctx.arc(dx, dy, 2.6, 0, 7); ctx.fill(); }
      break;
    case 'wraith': // translucent ghost + claws
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = '#8d9bd6'; ctx.beginPath();
      ctx.moveTo(-11, 22); ctx.quadraticCurveTo(-13, -16, 0, -24); ctx.quadraticCurveTo(13, -16, 11, 22);
      ctx.lineTo(6, 15); ctx.lineTo(0, 22); ctx.lineTo(-6, 15); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#eef1ff'; ctx.beginPath(); ctx.ellipse(0, -13, 7, 8.5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#1b2340';
      ctx.beginPath(); ctx.arc(-2.8, -14, 1.7, 0, 7); ctx.arc(2.8, -14, 1.7, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -7, 2.2, 3.2, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#dfe6ff'; ctx.lineWidth = 2.4;
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(s * 11, 0 + i * 3); ctx.lineTo(s * (18 + i * 2), -4 + i * 4); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    case 'thorn': // thorn crown + crossbow
      body(10, 8, '#5c2d3d'); head(-15);
      ctx.strokeStyle = '#2e5c3a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -18, 8, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = col;
      for (const dx of [-7, 0, 7]) { ctx.beginPath(); ctx.moveTo(dx - 2.4, -23); ctx.lineTo(dx, -31); ctx.lineTo(dx + 2.4, -23); ctx.closePath(); ctx.fill(); }
      ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(20, -4); ctx.moveTo(16, -13); ctx.lineTo(18, 5); ctx.stroke();
      break;
    case 'warlord': // crowned giant + burning banner-blade
      body(15, 12, '#4a1f2b'); head(-19, 8.5);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.moveTo(-9, -24); ctx.lineTo(-9, -33); ctx.lineTo(-4, -27); ctx.lineTo(0, -35);
      ctx.lineTo(4, -27); ctx.lineTo(9, -33); ctx.lineTo(9, -24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = col; ctx.fillRect(-15, -10, 30, 8);
      ctx.strokeStyle = '#d9e6ee'; ctx.lineWidth = 4.4;
      ctx.beginPath(); ctx.moveTo(16, 20); ctx.lineTo(24, -22); ctx.stroke();
      ctx.fillStyle = 'rgba(255,110,50,0.85)';
      ctx.beginPath(); ctx.moveTo(24, -22); ctx.quadraticCurveTo(34, -14, 26, -4); ctx.quadraticCurveTo(22, -12, 24, -22); ctx.fill();
      ctx.fillStyle = '#2b2b33'; roundRect(ctx, -24, -10, 13, 30, 5); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 2.2; roundRect(ctx, -24, -10, 13, 30, 5); ctx.stroke();
      break;
    default:
      body(11, 8, col); head(-15);
  }
  if (u.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, u.flash);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, -2, 17, 25, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawUnit(ctx, state, u, view) {
  const { cx, cy } = hexCenter(u.vx, u.vy);
  const isActive = state.activeId === u.id;
  if (isActive) {
    const pulse = 1 + Math.sin(view.time / 220) * 0.07;
    hexPath(ctx, cx, cy, (S - 3) * pulse);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4; ctx.stroke();
    text(ctx, '▼', cx, cy - S - 8 + Math.sin(view.time / 220) * 3, 17, '#ffd166', 'center', 900);
  }
  ctx.save();
  if (u.acted && !isActive) ctx.globalAlpha = 0.55;
  figure(ctx, u, cx, cy - 2, u.cls === 'warlord' || u.cls === 'brute' ? 1.08 : 0.96, view.time);
  ctx.restore();
  // name + hp bar + status pips
  const w = 52, pct = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = 'rgba(5,14,20,0.78)'; roundRect(ctx, cx - w / 2, cy + 25, w, 13, 4); ctx.fill();
  ctx.fillStyle = u.side === 'party' ? '#57d977' : '#ff6b57';
  if (pct > 0) { roundRect(ctx, cx - w / 2 + 1.5, cy + 26.5, (w - 3) * pct, 4.5, 2); ctx.fill(); }
  text(ctx, u.name.split(',')[0] + ' ' + u.hp, cx, cy + 35.5, 9.5, '#eaf6fb', 'center', 800);
  const pips = [['burn', 'B', '#ff8c42'], ['slow', 'S', '#6fd3e7'], ['guard', 'G', '#ffd166'], ['mark', 'M', '#ff4d6d']]
    .filter(([k]) => u.status[k] > 0);
  pips.forEach(([, letter, color], i) => {
    const px = cx + 20 + i * 13, py = cy - 30;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(px, py, 6.5, 0, 7); ctx.fill();
    text(ctx, letter, px, py + 0.5, 9, '#14100a', 'center', 900);
  });
  if (u.acted && !isActive) text(ctx, '✓', cx - 22, cy - 28, 15, '#9fb6c4', 'center', 900);
}

// ---- board ---------------------------------------------------------------------
function drawBoard(ctx, state, view) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTerrain(ctx, state, x, y, view.time);
  const active = byId(state, state.activeId);
  // move range
  if (view.mode === 'move' && view.reach) {
    for (const t of view.reach.tiles) {
      if (active && t.x === active.x && t.y === active.y) continue;
      const { cx, cy } = hexCenter(t.x, t.y);
      hexPath(ctx, cx, cy, S - 3);
      ctx.fillStyle = 'rgba(80,200,255,0.42)'; ctx.fill();
      ctx.strokeStyle = 'rgba(140,225,255,0.75)'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = 'rgba(220,245,255,0.9)';
      ctx.beginPath(); ctx.arc(cx, cy + 16, 3.4, 0, 7); ctx.fill();
    }
  }
  // ability tiles / AoE preview
  if (view.mode === 'ability' && view.abilityTiles) {
    for (const t of view.abilityTiles) {
      const { cx, cy } = hexCenter(t.x, t.y);
      hexPath(ctx, cx, cy, S - 3);
      ctx.fillStyle = 'rgba(190,120,255,0.28)'; ctx.fill();
      ctx.strokeStyle = 'rgba(215,170,255,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    if (view.aoeTiles) for (const t of view.aoeTiles) {
      const { cx, cy } = hexCenter(t.x, t.y);
      hexPath(ctx, cx, cy, S - 2);
      ctx.fillStyle = 'rgba(255,110,50,0.42)'; ctx.fill();
      ctx.strokeStyle = '#ffb84d'; ctx.lineWidth = 2.4; ctx.stroke();
    }
  }
  // path preview
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3.4; ctx.setLineDash([2, 7]); ctx.lineCap = 'round';
    ctx.beginPath();
    view.path.forEach((p, i) => { const { cx, cy } = hexCenter(p.x, p.y); i ? ctx.lineTo(cx, cy + 8) : ctx.moveTo(cx, cy + 8); });
    ctx.stroke(); ctx.setLineDash([]);
  }
  // attack targets
  if ((view.mode === 'attack' || view.mode === 'move') && view.targets) {
    for (const t of view.targets) {
      const { cx, cy } = hexCenter(t.x, t.y);
      hexPath(ctx, cx, cy, S - 2.5);
      ctx.fillStyle = 'rgba(255,70,55,0.44)'; ctx.fill();
      ctx.strokeStyle = '#ff7a66'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.strokeStyle = '#ffd9d2'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy - 4, 15 + Math.sin(view.time / 200) * 1.6, 0, 7); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 21, cy - 4); ctx.lineTo(cx - 11, cy - 4); ctx.moveTo(cx + 11, cy - 4); ctx.lineTo(cx + 21, cy - 4);
      ctx.moveTo(cx, cy - 25); ctx.lineTo(cx, cy - 15); ctx.stroke();
    }
  }
  // shrine hp
  if (state.shrine && state.shrine.hp > 0) {
    const { cx, cy } = hexCenter(state.shrine.x, state.shrine.y);
    ctx.fillStyle = 'rgba(5,14,20,0.8)'; roundRect(ctx, cx - 28, cy + 25, 56, 13, 4); ctx.fill();
    ctx.fillStyle = '#6fd3e7'; roundRect(ctx, cx - 26.5, cy + 26.5, 53 * Math.max(0, state.shrine.hp / state.shrine.maxHp), 4.5, 2); ctx.fill();
    text(ctx, 'SHRINE ' + Math.max(0, state.shrine.hp), cx, cy + 35.5, 9.5, '#dff7ff', 'center', 800);
  }
  const sorted = state.units.filter((u) => u.alive).slice().sort((a, b) => a.vy - b.vy);
  for (const u of sorted) drawUnit(ctx, state, u, view);
  // cursor hex
  if (view.cursor) {
    const { cx, cy } = hexCenter(view.cursor.x, view.cursor.y);
    hexPath(ctx, cx, cy, S - 1.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.6; ctx.stroke();
  }
  // projectiles, particles, floating text
  for (const p of view.projectiles) {
    const t = Math.min(1, p.t);
    const x = p.x1 + (p.x2 - p.x1) * t, y = p.y1 + (p.y2 - p.y1) * t - Math.sin(t * Math.PI) * p.arc;
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x, y, p.r, 0, 7); ctx.fill();
    ctx.strokeStyle = p.color; ctx.globalAlpha = 0.55; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(x - (p.x2 - p.x1) * 0.06, y - (p.y2 - p.y1) * 0.06 + 4); ctx.lineTo(x, y); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const p of view.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t);
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - p.t * 0.5), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of view.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.t * f.t);
    ctx.font = '900 ' + f.size + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,10,14,0.85)';
    ctx.strokeText(f.text, f.x, f.y - f.t * 44);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - f.t * 44);
  }
  ctx.globalAlpha = 1;
}

// ---- side panel ------------------------------------------------------------------
function drawPanel(ctx, state, view) {
  const x = PANEL_X, w = VIEW_W - PANEL_X - 14;
  panel(ctx, x, 62, w, VIEW_H - 76);
  text(ctx, state.mission.title.toUpperCase(), x + 16, 84, 16.5, '#ffd166', 'left', 900);
  wrap(ctx, 'Objective: ' + state.mission.objective, x + 16, 106, w - 32, 13, '#cfe8f2', 17);
  const foesLeft = state.units.filter((u) => u.side === 'foe' && u.alive).length;
  const partyLeft = state.units.filter((u) => u.side === 'party' && u.alive).length;
  text(ctx, 'ROUND ' + state.round + (state.mission.surviveRounds ? ' / ' + state.mission.surviveRounds : '') +
    '   ·   Banner ' + partyLeft + '  vs  Cinder host ' + foesLeft, x + 16, 140, 13.5, '#8fd8ef', 'left', 800);

  // initiative strip
  text(ctx, 'TURN ORDER  →', x + 16, 164, 12, '#7fa6b8', 'left', 900);
  const order = turnOrder(state).slice(0, 8);
  order.forEach((id, i) => {
    const u = byId(state, id); if (!u) return;
    const cx = x + 34 + i * 46, cy = 196, isActive = id === state.activeId;
    if (isActive) { ctx.fillStyle = 'rgba(255,209,102,0.18)'; roundRect(ctx, cx - 21, cy - 26, 42, 58, 9); ctx.fill(); }
    ctx.fillStyle = u.side === 'party' ? '#173d52' : '#4d2126';
    ctx.beginPath(); ctx.arc(cx, cy - 4, 16, 0, 7); ctx.fill();
    ctx.strokeStyle = isActive ? '#ffd166' : u.side === 'party' ? '#6fd3e7' : '#ff7a66';
    ctx.lineWidth = isActive ? 3 : 1.8; ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy - 4, 15, 0, 7); ctx.clip();
    figure(ctx, { ...u, flash: 0 }, cx, cy + 8, 0.62, view.time);
    ctx.restore();
    text(ctx, u.name.split(',')[0].slice(0, 6), cx, cy + 19, 9.5, isActive ? '#ffd166' : '#cfe8f2', 'center', 800);
    if (u.acted && !isActive) text(ctx, '✓', cx + 13, cy - 17, 12, '#9fb6c4', 'center', 900);
  });

  // active / inspected unit card
  const u = view.inspect || byId(state, state.activeId);
  let cy = 238;
  if (u) {
    const base = u.side === 'party' ? CLASSES[u.cls] : FOES[u.cls];
    panel(ctx, x + 12, cy, w - 24, 132, u.side === 'party' ? 'rgba(18,48,66,0.95)' : 'rgba(58,26,30,0.95)',
      u.side === 'party' ? 'rgba(111,211,231,0.5)' : 'rgba(255,122,102,0.5)');
    figure(ctx, { ...u, flash: 0 }, x + 52, cy + 58, 1.05, view.time);
    text(ctx, u.name, x + 92, cy + 24, 19, '#ffffff', 'left', 900);
    text(ctx, (u.side === 'party' ? u.title : 'Cinder host') + '  ·  ' + terrainAt(state, u.x, u.y).name,
      x + 92, cy + 46, 12.5, base.color, 'left', 800);
    const pct = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(ctx, x + 92, cy + 56, w - 120, 13, 5); ctx.fill();
    ctx.fillStyle = pct > 0.35 ? '#57d977' : '#ff6b57';
    if (pct > 0) { roundRect(ctx, x + 93.5, cy + 57.5, (w - 123) * pct, 10, 4); ctx.fill(); }
    text(ctx, 'HP ' + u.hp + ' / ' + u.maxHp, x + 92 + (w - 120) / 2, cy + 63, 11.5, '#08141c', 'center', 900);
    const stats = [
      ['MOVE', effMove(u)], ['RANGE', effRange(state, u)], ['DMG', u.dmg],
      ['DEF', effDef(state, u)], ['SPEED', u.speed],
    ];
    stats.forEach(([label, val], i) => {
      const sx = x + 92 + i * 58;
      text(ctx, label, sx, cy + 86, 10, '#7fa6b8', 'left', 900);
      text(ctx, String(val), sx, cy + 104, 19, '#eaf6fb', 'left', 900);
    });
    if (u.side === 'party') {
      const info = abilityInfo(u);
      text(ctx, '✦ ' + info.name + (info.ready ? ' — READY' : ' — ' + u.cd + ' round' + (u.cd > 1 ? 's' : '')),
        x + 92, cy + 122, 12.5, info.ready ? '#d7aaff' : '#7d8b96', 'left', 800);
    } else {
      wrap(ctx, base.blurb, x + 92, cy + 114, w - 116, 11.5, '#e8c9c2', 14);
    }
    cy += 144;
  }

  // action buttons (player's activation only)
  const active = byId(state, state.activeId);
  const myTurn = active && active.side === 'party' && state.phase === 'battle' && !view.busy;
  const bw = (w - 36) / 2;
  if (myTurn) {
    const info = abilityInfo(active);
    button(ctx, view, 'mode-attack', x + 12, cy, bw, 40,
      '⚔ Attack  [1]', { active: view.mode === 'attack', disabled: !view.targets?.length });
    button(ctx, view, 'mode-ability', x + 24 + bw, cy, bw, 40,
      '✦ ' + info.name + (info.ready ? '' : ' (' + active.cd + ')') + '  [2]',
      { active: view.mode === 'ability', disabled: !info.ready, size: 13.5 });
    button(ctx, view, 'undo', x + 12, cy + 48, bw, 36, '↩ Undo move  [U]', { disabled: !active.moved });
    button(ctx, view, 'wait', x + 24 + bw, cy + 48, bw, 36, '⏭ End turn  [Space]', { primary: true, size: 13.5 });
    cy += 96;
  } else if (state.phase === 'battle') {
    panel(ctx, x + 12, cy, w - 24, 44, 'rgba(58,26,30,0.9)', 'rgba(255,122,102,0.45)');
    text(ctx, active ? 'Enemy turn — ' + active.name + ' is acting…' : '…', x + w / 2, cy + 22, 15, '#ffd9d2', 'center', 800);
    cy += 56;
  }

  // forecast / terrain hint
  if (view.forecast) {
    const f = view.forecast;
    panel(ctx, x + 12, cy, w - 24, 86, 'rgba(66,44,14,0.95)', 'rgba(255,209,102,0.65)');
    text(ctx, '⚔ ' + f.atkName + ' → ' + f.defName, x + 24, cy + 18, 15, '#ffe9a8', 'left', 900);
    text(ctx, f.hit + '% to hit   ·   ' + f.dmg + ' damage' + (f.critDmg !== f.dmg ? '  (crit ' + f.critDmg + ')' : '') +
      (f.kill ? '   ·   ☠ LETHAL' : ''), x + 24, cy + 40, 14.5, f.kill ? '#ff9a8a' : '#ffffff', 'left', 800);
    wrap(ctx, (f.reasons.length ? f.reasons.join(' · ') + '. ' : '') + f.note, x + 24, cy + 60, w - 48, 12, '#e8d9b8', 15);
    cy += 96;
  } else if (view.hint) {
    panel(ctx, x + 12, cy, w - 24, 52, 'rgba(16,38,52,0.9)', 'rgba(111,211,231,0.35)');
    wrap(ctx, view.hint, x + 24, cy + 17, w - 48, 13, '#cfe8f2', 17);
    cy += 62;
  }

  // battle log + minimap
  const logY = Math.max(cy + 4, 548);
  text(ctx, 'BATTLE LOG', x + 16, logY, 11.5, '#7fa6b8', 'left', 900);
  const colors = { good: '#8be28b', bad: '#ff9a8a', miss: '#c9b8a6', sys: '#ffd166', info: '#b8d4e2' };
  state.log.slice(0, 5).forEach((entry, i) => {
    const s = entry.text.length > 40 ? entry.text.slice(0, 39) + '…' : entry.text;
    text(ctx, '· ' + s, x + 16, logY + 20 + i * 19, 12, colors[entry.kind] || colors.info, 'left', 600);
  });
  drawMinimap(ctx, state, x + w - 122, logY - 6, 108, 92);
}

function drawMinimap(ctx, state, x, y, w, h) {
  panel(ctx, x, y, w, h, 'rgba(8,20,28,0.92)', 'rgba(111,211,231,0.35)');
  const sx = w / W, sy = h / H;
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const ch = state.terrain[ty][tx];
    ctx.fillStyle = TILE_FILL[ch][0];
    ctx.fillRect(x + tx * sx + 1, y + ty * sy + 1, sx - 2, sy - 2);
  }
  for (const u of state.units) {
    if (!u.alive) continue;
    ctx.fillStyle = u.side === 'party' ? '#ffd166' : '#ff5c47';
    ctx.beginPath(); ctx.arc(x + (u.x + 0.5) * sx, y + (u.y + 0.5) * sy, u.id === state.activeId ? 4 : 3, 0, 7); ctx.fill();
    if (u.id === state.activeId) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke(); }
  }
}

// ---- chrome, menu, overlays --------------------------------------------------------
function drawTopBar(ctx, state, view) {
  const grad = ctx.createLinearGradient(0, 0, 0, 54);
  grad.addColorStop(0, '#122c3e'); grad.addColorStop(1, '#0b1e2c');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, 54);
  ctx.fillStyle = 'rgba(255,209,102,0.75)'; ctx.fillRect(0, 53, VIEW_W, 1.6);
  text(ctx, '⚑ TIDEBOUND BANNER', 20, 28, 22, '#ffd166', 'left', 900);
  text(ctx, 'turn-based tactics', 314, 29, 13, '#7fa6b8', 'left', 700);
  if (state) {
    text(ctx, DIFFICULTY[state.difficulty].name + '  ·  seed ' + state.seed, 470, 29, 13, '#8fd8ef', 'left', 700);
  }
  button(ctx, view, 'help', 1012, 10, 78, 34, '? Help [H]', { size: 13 });
  button(ctx, view, 'sound', 1098, 10, 78, 34, view.muted ? '🔇 Muted' : '🔊 Sound', { size: 13 });
  button(ctx, view, 'menu', 1184, 10, 82, 34, '☰ Menu', { size: 13 });
}

function drawBottomHint(ctx, view) {
  panel(ctx, 14, 648, 830, 58, 'rgba(10,24,34,0.9)', 'rgba(111,211,231,0.3)');
  const lines = view.bottomHint || [
    'Click a blue hex to move · click a red-ringed enemy to attack · hover any enemy for the damage forecast.',
    'Keys: Arrows/WASD cursor · Enter confirm · 1 attack · 2 ability · U undo · Space end turn · H help · M mute.',
  ];
  lines.forEach((l, i) => text(ctx, l, 28, 666 + i * 22, 13.5, i ? '#7fa6b8' : '#eaf6fb', 'left', i ? 600 : 700));
}

function drawMenu(ctx, view) {
  ctx.fillStyle = 'rgba(5,14,22,0.72)'; ctx.fillRect(0, 54, VIEW_W, VIEW_H - 54);
  panel(ctx, 150, 84, 980, 596, 'rgba(10,26,38,0.97)', 'rgba(255,209,102,0.55)');
  text(ctx, '⚑  TIDEBOUND BANNER', 640, 138, 46, '#ffd166', 'center', 900);
  text(ctx, 'Five heroes. One burning banner. Hold the tide-line, hex by hex.', 640, 176, 17, '#cfe8f2', 'center', 600);
  MISSIONS.forEach((m, i) => {
    const x = 190 + i * 308, y = 206, w = 284, h = 196;
    const locked = i > view.unlocked;
    const selected = view.menuMission === i;
    panel(ctx, x, y, w, h, selected ? 'rgba(29,79,96,0.98)' : 'rgba(16,38,52,0.95)',
      selected ? '#ffd166' : 'rgba(111,211,231,0.4)');
    text(ctx, ['I', 'II', 'III'][i], x + w / 2, y + 34, 30, locked ? '#5c6b76' : '#ffd166', 'center', 900);
    wrap(ctx, m.title.split('— ')[1], x + 18, y + 66, w - 36, 17, locked ? '#7d8b96' : '#ffffff', 21, 800);
    wrap(ctx, m.objective, x + 18, y + 104, w - 36, 13, locked ? '#66737e' : '#b8d4e2', 17);
    text(ctx, locked ? '🔒 Win the previous mission' : (view.cleared[i] ? '★'.repeat(view.cleared[i]) + ' cleared' : 'Not yet cleared'),
      x + w / 2, y + h - 22, 13, locked ? '#66737e' : '#8be28b', 'center', 800);
    if (!locked) view.buttons.push({ id: 'mission-' + i, x, y, w, h });
  });
  text(ctx, 'DIFFICULTY', 640, 434, 12.5, '#7fa6b8', 'center', 900);
  Object.entries(DIFFICULTY).forEach(([key, d], i) => {
    button(ctx, view, 'diff-' + key, 400 + i * 168, 452, 156, 40, d.name,
      { active: view.menuDifficulty === key, size: 15 });
  });
  text(ctx, DIFFICULTY[view.menuDifficulty].blurb, 640, 510, 13.5, '#8fd8ef', 'center', 600);
  button(ctx, view, 'start', 490, 532, 300, 56, '⚔  Begin the battle', { primary: true, size: 19 });
  wrap(ctx, 'How to play: heroes and enemies act in initiative order (fastest first). On a hero\'s turn, move along the blue hexes, ' +
    'then attack a red-ringed foe or unleash their ability — or undo the move and think again. Forest and ruins give cover, ' +
    'hills extend range, ember vents burn. Hover any enemy to see exactly why a shot might miss.',
    230, 616, 820, 13.5, '#b8d4e2', 18);
}

function drawHelp(ctx, view) {
  ctx.fillStyle = 'rgba(5,14,22,0.78)'; ctx.fillRect(0, 54, VIEW_W, VIEW_H - 54);
  panel(ctx, 240, 92, 800, 548, 'rgba(10,26,38,0.98)', 'rgba(255,209,102,0.55)');
  text(ctx, 'How to play', 640, 132, 32, '#ffd166', 'center', 900);
  const rows = [
    ['Turn order', 'Everyone acts once per round, fastest first — watch the strip at top-right. Rook and wraiths strike early; brutes lumber last.'],
    ['Move, then act', 'Blue hexes are reachable (forest and hills cost 2). After moving you may attack, use an ability, undo the move, or end the turn.'],
    ['Forecast', 'Hover a red-ringed enemy: hit chance, damage, crit and cover reasons are shown before you commit. Melee defenders counterattack.'],
    ['Terrain', 'Pinewood −25% to be hit · Ruin −20% and −2 damage · Hill +1 range, +2 damage · Ember vent burns 2 but adds +2 damage · Water blocks.'],
    ['Status', 'B Burning (3/round) · S Slowed (−2 move, acts later) · G Guarded (+3 DEF) · M Marked (Rook hits +4). Iona cleanses with her heal.'],
    ['Abilities', 'Aegis Slam guards allies · Piercing Volley ignores cover and Marks · Ember Nova splashes a hex ring · Mending Tide heals 14 · Shadowstep blinks and strikes.'],
    ['Keys', 'Arrows/WASD move the cursor, Enter confirms, 1 attack, 2 ability, U undo, Space end turn, Esc cancel, H help, M mute.'],
  ];
  rows.forEach(([k, v], i) => {
    const y = 176 + i * 58;
    text(ctx, k, 286, y, 16, '#8fd8ef', 'left', 900);
    wrap(ctx, v, 430, y, 560, 14.5, '#eaf6fb', 19);
  });
  button(ctx, view, 'close-help', 545, 588, 190, 42, 'Back to battle', { primary: true, size: 15 });
}

function drawOver(ctx, state, view) {
  const won = state.winner === 'party';
  ctx.fillStyle = won ? 'rgba(8,30,24,0.62)' : 'rgba(34,10,12,0.66)';
  ctx.fillRect(0, 54, PANEL_X - 8, VIEW_H - 54);
  panel(ctx, 170, 196, 510, 330, 'rgba(10,26,38,0.97)', won ? 'rgba(255,209,102,0.8)' : 'rgba(255,122,102,0.7)');
  text(ctx, won ? '⚑ VICTORY' : '✕ DEFEAT', 425, 252, 44, won ? '#ffd166' : '#ff9a8a', 'center', 900);
  wrap(ctx, state.endReason || '', 220, 292, 410, 16, '#eaf6fb', 22);
  if (won) text(ctx, '★'.repeat(state.stars) + '☆'.repeat(3 - state.stars), 425, 348, 34, '#ffd166', 'center', 900);
  const lines = [
    'Rounds: ' + state.round + '   (par ' + state.mission.par + ')',
    'Enemies felled: ' + state.kills + '   ·   Damage dealt: ' + state.damageDealt + '   ·   Taken: ' + state.damageTaken,
    'Score: ' + state.score,
  ];
  lines.forEach((l, i) => text(ctx, l, 425, 392 + i * 26, 15.5, '#cfe8f2', 'center', 700));
  if (won && state.missionIdx < MISSIONS.length - 1)
    button(ctx, view, 'next-mission', 235, 472, 180, 42, 'Next mission →', { primary: true, size: 15 });
  button(ctx, view, 'retry', won && state.missionIdx < MISSIONS.length - 1 ? 435 : 335, 472, 180, 42,
    won ? 'Replay mission' : 'Try again', { primary: !(won && state.missionIdx < MISSIONS.length - 1), size: 15 });
}

export function drawScene(ctx, state, view) {
  view.buttons = [];
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, '#0d2233'); bg.addColorStop(1, '#081722');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (state) { drawBoard(ctx, state, view); drawPanel(ctx, state, view); drawBottomHint(ctx, view); }
  drawTopBar(ctx, state, view);
  if (view.screen === 'menu') drawMenu(ctx, view);
  else if (view.screen === 'help') drawHelp(ctx, view);
  else if (state && state.phase === 'over') drawOver(ctx, state, view);
  if (view.banner && view.banner.t < 1) {
    ctx.globalAlpha = Math.sin(Math.min(1, view.banner.t) * Math.PI);
    panel(ctx, 250, 300, 360, 74, 'rgba(10,26,38,0.94)', 'rgba(255,209,102,0.8)');
    text(ctx, view.banner.text, 430, 338, 27, '#ffd166', 'center', 900);
    ctx.globalAlpha = 1;
  }
}
