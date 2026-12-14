// Tidebound Banner — original classes, foes, terrain and missions.
// Terrain legend: . plain  f forest  h hill  w water  r ruin  e ember vent  b bridge  s shrine
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, cover: 0, evade: 0, blurb: 'Open ground.' },
  f: { name: 'Pinewood', cost: 2, cover: 1, evade: 25, blurb: 'Cover: −25% to be hit, −1 damage. Costs 2 to enter.' },
  h: { name: 'High ground', cost: 2, cover: 0, evade: 0, height: 1, blurb: 'Height: +1 range, +2 damage, +10% hit. Costs 2.' },
  w: { name: 'Deep water', cost: 99, cover: 0, evade: 0, blurb: 'Impassable — hold the bridges.' },
  r: { name: 'Old ruin', cost: 1, cover: 2, evade: 20, blurb: 'Stone cover: −20% to be hit, −2 damage.' },
  e: { name: 'Ember vent', cost: 1, cover: 0, evade: 0, blurb: 'Burns for 2 at turn start, but +2 damage while you stand here.' },
  b: { name: 'Bridge', cost: 1, cover: 0, evade: 0, blurb: 'The only way across. Exposed.' },
  s: { name: 'Tide shrine', cost: 99, cover: 0, evade: 0, blurb: 'Protect it. If it falls, the mission falls.' },
};

export const CLASSES = {
  vanguard: { name: 'Vanguard', hero: 'Maren', glyph: 'V', hp: 36, move: 4, range: 1, dmg: 9, def: 3, speed: 5,
    ability: 'Aegis Slam', abilityCd: 3, color: '#ffd166',
    blurb: 'Shield-wall anchor. Aegis Slam guards her and every adjacent ally (+3 DEF).' },
  longbow: { name: 'Longbow', hero: 'Tilo', glyph: 'L', hp: 22, move: 4, range: 3, dmg: 8, def: 1, speed: 7,
    ability: 'Piercing Volley', abilityCd: 3, color: '#8be28b',
    blurb: 'Range 3, longer from hills. Volley reaches 4, ignores cover and Marks the target.' },
  pyre: { name: 'Pyre Sage', hero: 'Sef', glyph: 'P', hp: 22, move: 3, range: 2, dmg: 11, def: 0, speed: 4,
    ability: 'Ember Nova', abilityCd: 3, color: '#ff9a5c',
    blurb: 'Glass cannon. Ember Nova splashes a whole hex and its neighbours, and sets them burning.' },
  tide: { name: 'Tidecaller', hero: 'Iona', glyph: 'T', hp: 24, move: 4, range: 2, dmg: 6, def: 1, speed: 6,
    ability: 'Mending Tide', abilityCd: 2, color: '#6fd3e7',
    blurb: 'Healer. Her bolts Slow enemies; Mending Tide heals 14 and cleanses an ally at range 3.' },
  skirmisher: { name: 'Skirmisher', hero: 'Rook', glyph: 'S', hp: 26, move: 6, range: 1, dmg: 9, def: 1, speed: 9,
    ability: 'Shadowstep', abilityCd: 3, color: '#c9a7eb',
    blurb: 'Fastest blade. Shadowstep blinks up to 3 hexes and strikes; hits Marked foes for +4.' },
};

export const FOES = {
  brute: { name: 'Cinder Brute', glyph: 'B', hp: 30, move: 3, range: 1, dmg: 10, def: 2, speed: 3, color: '#e4572e',
    blurb: 'Slow, huge, hits like a falling gate.' },
  spitter: { name: 'Ash Spitter', glyph: 'A', hp: 20, move: 4, range: 2, dmg: 7, def: 0, speed: 6, color: '#f2c14e',
    blurb: 'Lobs burning ash that leaves you smouldering.' },
  wraith: { name: 'Gloam Wraith', glyph: 'W', hp: 18, move: 6, range: 1, dmg: 9, def: 0, speed: 10, color: '#b8c0ff',
    blurb: 'Acts first, blinks behind your line, vanishes from cover.' },
  thorn: { name: 'Thorn Archer', glyph: 'H', hp: 21, move: 4, range: 3, dmg: 7, def: 1, speed: 7, color: '#e07a9a',
    blurb: 'Keeps its distance and pincushions whoever stands in the open.' },
  warlord: { name: 'Vesskar, Cinder Warlord', glyph: 'K', hp: 46, move: 4, range: 1, dmg: 12, def: 3, speed: 6, color: '#ff4d6d',
    blurb: 'The banner-burner himself. Fell him and his host breaks.' },
};

export const DIFFICULTY = {
  story: { name: 'Story', foeHp: 0.8, foeDmg: -2, blurb: 'A gentler tide.' },
  standard: { name: 'Standard', foeHp: 1, foeDmg: 0, blurb: 'The intended fight.' },
  brutal: { name: 'Brutal', foeHp: 1.25, foeDmg: 2, blurb: 'Every mistake is paid for.' },
};

// 12 x 9 hex fields. Party deploys west, the Cinder host east.
export const MISSIONS = [
  {
    id: 'ford', title: 'Mission I — The Ember Ford',
    objective: 'Rout the Cinder host (defeat every enemy).',
    intro: 'The host burned the ferry and holds the far bank. Take the bridges, use the pines, and break them before dusk.',
    rows: [
      '..f...ww..f.',
      '.f..h.ww.h..',
      '....f.bb..f.',
      '.r....ww..r.',
      '..f.h.ww.e..',
      '....f.bb....',
      '.h....ww.fh.',
      '..f.r.ww....',
      '....f.ww..f.',
    ],
    party: [['vanguard', 1, 4], ['longbow', 0, 2], ['pyre', 0, 5], ['tide', 1, 6], ['skirmisher', 2, 3]],
    foes: [['brute', 8, 4], ['thorn', 10, 2], ['spitter', 9, 6], ['wraith', 8, 1], ['brute', 10, 7], ['thorn', 11, 5]],
    par: 7,
  },
  {
    id: 'shrine', title: 'Mission II — The Sunken Shrine',
    objective: 'Keep the Tide Shrine standing for 5 rounds — or rout the host.',
    intro: 'They came to drown the shrine-light. Hold the ruins around it; every round it shines, the tide turns.',
    rows: [
      '.f..r...f...',
      '..h....f..h.',
      'f...ww...r..',
      '...fww.h....',
      '.r...s...f..',
      '....fww..r..',
      '..h.ww....f.',
      '.f...r..h...',
      '....f....f..',
    ],
    party: [['vanguard', 4, 4], ['longbow', 3, 2], ['pyre', 3, 6], ['tide', 4, 6], ['skirmisher', 6, 4]],
    foes: [['wraith', 9, 3], ['brute', 10, 4], ['spitter', 10, 6], ['thorn', 11, 2], ['brute', 9, 7], ['spitter', 11, 5], ['wraith', 8, 1]],
    shrine: { x: 5, y: 4, hp: 52 }, surviveRounds: 5, par: 5,
  },
  {
    id: 'crown', title: 'Mission III — Crown of Cinders',
    objective: 'Defeat Vesskar, the Cinder Warlord. His host will break without him.',
    intro: 'Vesskar plants his burning banner on the old crown-stone. Cut the head off the host — mind the ember vents.',
    rows: [
      '..f..e....f.',
      '.r...hh..r..',
      '...f.h..f...',
      '.h..e..e..h.',
      '..f...r...f.',
      '....e..e....',
      '.r..f..f..r.',
      '..h...hh....',
      '.f....e...f.',
    ],
    party: [['vanguard', 1, 4], ['longbow', 0, 2], ['pyre', 0, 6], ['tide', 1, 7], ['skirmisher', 2, 3]],
    foes: [['warlord', 9, 4], ['brute', 8, 3], ['brute', 8, 5], ['thorn', 11, 2], ['spitter', 10, 7], ['wraith', 7, 1], ['wraith', 7, 7]],
    par: 8,
  },
];
