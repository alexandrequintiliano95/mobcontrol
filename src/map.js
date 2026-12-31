// Campaign map (the owner asked, 2026-12-30): the road of operations climbing through the scenery of each block of 50
// (desert and ruined city, snow, forest, military base), a coin every 5 operations (gold with stars once won), a
// milestone chest every MAP.every, the player's own marker and the other players' flags. Drawn as SVG with DOM calls
// only (names go in as text, never as markup).
import { MAP, THEME_BLOCK } from './config.js';
import { themeOf } from './level.js';

const NS = 'http://www.w3.org/2000/svg';
export const MAP_STEP = 6.3; // pixels per operation along the map
const TOP_PAD = 150, BOTTOM_PAD = 130, WIDTH = 400;

// How far the map goes: a little past the next milestone.
export const mapTop = (level) => (Math.floor((level - 1) / MAP.every) + 2) * MAP.every;
// The scenery family of the block an operation is in (desert and city share one: they alternate inside it).
export const bandOf = (n) => { const t = themeOf(n); return t === 'city' ? 'desert' : t; };

function seeded(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export function drawMap(svg, { level, players = [], avatar = 'icons/map-avatar.jpg' }) {
  const doc = svg.ownerDocument;
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  // Far enough up for the player's next milestone and for whoever is ahead.
  const top = Math.max(mapTop(level), ...players.map((p) => mapTop(p.op))), H = TOP_PAD + BOTTOM_PAD + top * MAP_STEP;
  svg.setAttribute('viewBox', `0 0 ${WIDTH} ${H}`);
  svg.setAttribute('width', WIDTH);
  svg.setAttribute('height', H);
  const el = (tag, attrs, parent = svg) => { const e = doc.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };
  const txt = (x, y, s, attrs, parent) => { const t = el('text', { x, y, ...attrs }, parent); t.textContent = s; return t; };
  const Y = (op) => H - BOTTOM_PAD - op * MAP_STEP;
  const X = (op) => WIDTH / 2 + Math.sin(op / 10.5) * 105;
  const done = level - 1; // operations won

  const defs = el('defs', {});
  const grad = (id, stops, attrs = { x1: 0, y1: 0, x2: 0, y2: 1 }, tag = 'linearGradient') => { const g = el(tag, { id, ...attrs }, defs); for (const [o, c, a = 1] of stops) el('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, g); };
  grad('mSnow', [[0, '#9fb8d6'], [1, '#e9f2fb']]);
  grad('mDesert', [[0, '#f3c779'], [1, '#c98a3d']]);
  grad('mForest', [[0, '#2f6b35'], [1, '#1d4a24']]);
  grad('mBase', [[0, '#6d7462'], [1, '#3b4034']]);
  grad('mGold', [[0, '#fff6c2'], [0.45, '#ffd23f'], [1, '#b8860b']], { cx: '35%', cy: '30%', r: '75%' }, 'radialGradient');
  grad('mLock', [[0, '#8f97b8'], [1, '#2a2f48']], { cx: '35%', cy: '30%', r: '75%' }, 'radialGradient');
  grad('mNext', [[0, '#e2b8ff'], [0.5, '#9b4dff'], [1, '#4b1a8f']], { cx: '35%', cy: '30%', r: '75%' }, 'radialGradient');
  grad('mGlow', [[0, '#ffd23f', 0.75], [1, '#ffd23f', 0]], {}, 'radialGradient');
  grad('mGlowP', [[0, '#c56bff', 0.8], [1, '#c56bff', 0]], {}, 'radialGradient');
  const sh = el('filter', { id: 'mSh', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
  el('feDropShadow', { dx: 0, dy: 3, stdDeviation: 2.5, 'flood-color': '#000', 'flood-opacity': 0.55 }, sh);
  const clip = el('clipPath', { id: 'mAv' }, defs);
  el('circle', { cx: 0, cy: 0, r: 27 }, clip);

  // Scenery, one band per block of operations.
  const land = el('g', {});
  for (let b0 = 1; b0 <= top; b0 += THEME_BLOCK) {
    const b1 = b0 + THEME_BLOCK - 1, kind = bandOf(b0);
    const yTop = b1 >= top ? 0 : Y(b1 + 0.5), yBot = b0 === 1 ? H : Y(b0 - 0.5), h = yBot - yTop;
    const rnd = seeded(b0 * 7919 + 13);
    el('rect', { x: 0, y: yTop, width: WIDTH, height: h, fill: `url(#m${kind[0].toUpperCase()}${kind.slice(1)})` }, land);
    const spot = () => { const side = rnd() < 0.5; return [side ? 15 + rnd() * 70 : WIDTH - 85 + rnd() * 70, yTop + 30 + rnd() * (h - 60)]; };
    if (kind === 'snow') {
      for (let i = 0; i < 3; i++) { const x = -40 + i * 150 + rnd() * 30, w = 190 + rnd() * 40, hh = 130 + rnd() * 60, yb = yBot - 20;
        el('path', { d: `M${x} ${yb} L${x + w / 2} ${yb - hh} L${x + w} ${yb} Z`, fill: ['#7f99b8', '#8aa3c1', '#7690b0'][i] }, land);
        el('path', { d: `M${x + w / 2} ${yb - hh} L${x + w * 0.34} ${yb - hh * 0.66} L${x + w * 0.45} ${yb - hh * 0.72} L${x + w * 0.54} ${yb - hh * 0.62} L${x + w * 0.67} ${yb - hh * 0.68} Z`, fill: '#fff' }, land); }
      el('rect', { x: 0, y: yBot - 24, width: WIDTH, height: 24, fill: '#f4f8fd' }, land);
      for (let i = 0; i < 9; i++) { const [x, y] = spot(); pine(x, y, 0.8 + rnd() * 0.4, true); }
      for (let i = 0; i < 70; i++) el('circle', { cx: rnd() * WIDTH, cy: yTop + rnd() * h, r: 1 + rnd() * 2.2, fill: '#fff', opacity: 0.85 }, land);
    } else if (kind === 'desert') {
      for (let k = 0; k < 4; k++) { const y0 = yTop + 60 + k * (h / 4), a = 30 + rnd() * 25;
        el('path', { d: `M0 ${y0} Q80 ${y0 - a} 170 ${y0 - 8} T400 ${y0 - 20} L400 ${y0 + 60} Q250 ${y0 + 30} 0 ${y0 + 60} Z`, fill: ['#f7d28e', '#e9b665', '#dda353', '#efc073'][k], opacity: 0.8 }, land); }
      for (let i = 0; i < 6; i++) { const [x, y] = spot(); cactus(x, y, 0.8 + rnd() * 0.4); }
      for (let i = 0; i < 3; i++) { const [x, y] = spot(); ruin(x, y, rnd); }
      for (let i = 0; i < 4; i++) { const [x, y] = spot(); el('ellipse', { cx: x, cy: y, rx: 14, ry: 7, fill: '#8b6a44' }, land); el('ellipse', { cx: x - 3, cy: y - 2, rx: 9, ry: 4, fill: '#a98457' }, land); }
    } else if (kind === 'forest') {
      for (let i = 0; i < 16; i++) { const [x, y] = spot(); pine(x, y, 0.8 + rnd() * 0.5, false); }
      for (let i = 0; i < 60; i++) el('ellipse', { cx: rnd() * WIDTH, cy: yTop + rnd() * h, rx: 2.5, ry: 1.4, fill: ['#d9822b', '#c0392b', '#e5b33a'][i % 3], opacity: 0.8, transform: `rotate(${rnd() * 180})` }, land);
    } else {
      for (let y = yTop + 12; y < yBot; y += 38) el('line', { x1: 0, y1: y, x2: WIDTH, y2: y, stroke: '#2e3229', 'stroke-width': 1.5, opacity: 0.6 }, land);
      for (let x = 0; x < WIDTH; x += 44) el('line', { x1: x, y1: yTop, x2: x, y2: yBot, stroke: '#2e3229', 'stroke-width': 1.5, opacity: 0.4 }, land);
      for (let i = 0; i < 16; i++) el('rect', { x: i * 30, y: yBot - 12, width: 15, height: 8, fill: i % 2 ? '#1c1c1c' : '#f2c230', transform: 'skewX(-30)' }, land);
      for (let i = 0; i < 3; i++) { const [x, y] = spot(); tent(x, y); }
      for (let i = 0; i < 2; i++) { const [x, y] = spot(); for (let j = 0; j < 4; j++) el('rect', { x: x - 30 + j * 15, y, width: 16, height: 9, rx: 4, fill: '#b9a374', stroke: '#7d6b45' }, land); }
      const [tx, ty] = spot(); tower(tx, ty);
    }
  }
  function pine(x, y, s, snow) {
    el('rect', { x: x - 2 * s, y, width: 4 * s, height: 7 * s, fill: '#5b3b22' }, land);
    for (let i = 0; i < 3; i++) { const yy = y - i * 9 * s, w = (16 - i * 4) * s;
      el('path', { d: `M${x - w} ${yy} L${x} ${yy - 14 * s} L${x + w} ${yy} Z`, fill: snow ? '#1f5a3a' : ['#2f7d3a', '#3b8f45', '#2a6e33'][i] }, land);
      if (snow) el('path', { d: `M${x - w * 0.5} ${yy - 7 * s} L${x} ${yy - 14 * s} L${x + w * 0.5} ${yy - 7 * s} Z`, fill: '#fff' }, land); }
  }
  function cactus(x, y, s) {
    const c = '#3f8a3a';
    for (const [rx, ry, w, h] of [[-4, -34, 8, 34], [-14, -24, 6, 14], [-14, -12, 12, 5], [8, -28, 6, 12], [3, -19, 11, 5]]) el('rect', { x: x + rx * s, y: y + ry * s, width: w * s, height: h * s, rx: 3 * s, fill: c }, land);
  }
  function ruin(x, y, rnd) {
    const w = 26 + rnd() * 16, h = 30 + rnd() * 26;
    el('path', { d: `M${x} ${y} v${-h} l${w * 0.3} ${-6} l${w * 0.25} ${10} l${w * 0.45} ${-8} v${h + 4} Z`, fill: '#8f7f6a', stroke: '#5e5243', 'stroke-width': 1.5 }, land);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) el('rect', { x: x + 5 + c * (w / 2), y: y - h + 10 + r * 12, width: 6, height: 7, fill: '#3b342b' }, land);
  }
  function tent(x, y) { el('path', { d: `M${x - 26} ${y} L${x} ${y - 26} L${x + 26} ${y} Z`, fill: '#5f6b3a' }, land); el('path', { d: `M${x - 6} ${y} L${x} ${y - 14} L${x + 6} ${y} Z`, fill: '#2c3219' }, land); }
  function tower(x, y) {
    el('rect', { x: x - 12, y: y - 40, width: 4, height: 40, fill: '#3a3a3a' }, land); el('rect', { x: x + 8, y: y - 40, width: 4, height: 40, fill: '#3a3a3a' }, land);
    el('rect', { x: x - 18, y: y - 52, width: 36, height: 14, fill: '#4b5236' }, land); el('path', { d: `M${x - 22} ${y - 52} L${x} ${y - 66} L${x + 22} ${y - 52} Z`, fill: '#2f3422' }, land);
  }

  // The road: asphalt with the game's dashed centre line, gold up to where the player is.
  const path = (from, to) => { let d = ''; for (let op = from; op <= to; op += 0.5) d += `${op === from ? 'M' : 'L'}${X(op).toFixed(1)} ${Y(op).toFixed(1)} `; return d; };
  const all = path(-8, top + 12);
  el('path', { d: all, fill: 'none', stroke: '#000', 'stroke-opacity': 0.3, 'stroke-width': 40, 'stroke-linecap': 'round', transform: 'translate(0,5)' });
  el('path', { d: all, fill: 'none', stroke: '#e8dcc0', 'stroke-width': 36, 'stroke-linecap': 'round' });
  el('path', { d: all, fill: 'none', stroke: '#3b3e46', 'stroke-width': 30, 'stroke-linecap': 'round' });
  el('path', { d: all, fill: 'none', stroke: '#fff', 'stroke-width': 2.5, 'stroke-dasharray': '10 12', opacity: 0.7 });
  const walked = path(-8, level);
  el('path', { d: walked, fill: 'none', stroke: '#ffd23f', 'stroke-width': 10, opacity: 0.18 });
  el('path', { d: walked, fill: 'none', stroke: '#ffd23f', 'stroke-width': 4, 'stroke-dasharray': '10 12' });

  // A coin every 5 operations (numbered every 10): gold with three stars once won.
  const star = (x, y, r) => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; d += `${i ? 'L' : 'M'}${(x + Math.cos(a) * rr).toFixed(1)} ${(y + Math.sin(a) * rr).toFixed(1)}`; } el('path', { d: `${d}Z`, fill: '#ffd23f', stroke: '#7a5600', 'stroke-width': 0.8 }); };
  for (let op = 5; op <= top; op += 5) {
    if (op % MAP.every === 0 || op === level) continue;
    const x = X(op), y = Y(op), won = op <= done, r = op % 10 === 0 ? 13 : 8;
    el('circle', { cx: x, cy: y, r: r + 3, fill: '#0b0e1c', opacity: 0.5, filter: 'url(#mSh)' });
    el('circle', { cx: x, cy: y, r, fill: won ? 'url(#mGold)' : 'url(#mLock)', stroke: won ? '#fff6c2' : '#9aa1c4', 'stroke-width': 2 });
    if (op % 10 === 0) {
      txt(x, y + 4, String(op), { 'text-anchor': 'middle', 'font-size': op >= 1000 ? 8 : 9.5, 'font-weight': 900, fill: won ? '#3a2600' : '#e6e9f8' });
      if (won) { star(x - 12, y - 17, 5); star(x, y - 20, 6); star(x + 12, y - 17, 5); }
    }
  }

  // Milestones: a big medallion with a ribbon; the next one glows purple with its chest.
  const next = (Math.floor(done / MAP.every) + 1) * MAP.every;
  for (let op = MAP.every; op <= top; op += MAP.every) {
    const x = X(op), y = Y(op), won = op <= done, isNext = op === next;
    el('circle', { cx: x, cy: y, r: 46, fill: isNext ? 'url(#mGlowP)' : won ? 'url(#mGlow)' : 'none' });
    el('circle', { cx: x, cy: y, r: 27, fill: isNext ? 'url(#mNext)' : won ? 'url(#mGold)' : 'url(#mLock)', stroke: '#fff', 'stroke-width': 3.5, filter: 'url(#mSh)' });
    if (won) el('path', { d: `M${x - 10} ${y} L${x - 3} ${y + 8} L${x + 11} ${y - 8}`, fill: 'none', stroke: '#3a2600', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    else {
      el('rect', { x: x - 12, y: y - 2, width: 24, height: 14, rx: 2, fill: '#8a5320', stroke: '#3b2208', 'stroke-width': 1.5 });
      el('path', { d: `M${x - 12} ${y - 2} Q${x} ${y - 14} ${x + 12} ${y - 2} Z`, fill: '#a8662a', stroke: '#3b2208', 'stroke-width': 1.5 });
      el('rect', { x: x - 12, y: y + 1, width: 24, height: 3, fill: '#ffd23f' });
      el('rect', { x: x - 3, y: y - 1, width: 6, height: 7, rx: 1, fill: '#ffd23f', stroke: '#7a5600' });
    }
    const w = 118, lx = x > WIDTH / 2 ? x - w - 36 : x + 36, ly = y - 15;
    el('path', { d: `M${lx} ${ly} h${w} l-8 15 l8 15 h-${w} l8 -15 z`, fill: isNext ? '#6a2bc2' : won ? '#b8860b' : '#3a4060', stroke: '#fff', 'stroke-width': 1.5, filter: 'url(#mSh)' });
    txt(lx + w / 2, ly + 12, `MARCO ${op}`, { 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 900, fill: '#fff' });
    txt(lx + w / 2, ly + 24, won ? 'CONQUISTADO' : 'BAÚ SORTEADO', { 'text-anchor': 'middle', 'font-size': 8.5, 'font-weight': 800, fill: isNext ? '#f1dcff' : won ? '#fff3c4' : '#cfd3ea' });
  }

  // Every other player: a flag with their name and operation where they are on the road (close ones step aside).
  const colors = ['#e0473c', '#2f9e5a', '#b33f8a', '#e08a1e', '#2a8fbf'];
  const placed = [];
  players.forEach((p, i) => {
    if (!(p.op >= 1 && p.op <= top)) return;
    const x = X(p.op), y0 = Y(p.op), side = x <= WIDTH / 2 ? 1 : -1;
    let y = y0;
    while (placed.some((q) => Math.abs(q - y) < 38) || Math.abs(y - (Y(level) - 46)) < 50) y -= 38;
    placed.push(y);
    const cx = x + side * 46, color = colors[i % colors.length];
    // A pin beside the road with the player's initial, tied to their operation, and a name tag.
    el('line', { x1: x, y1: y0, x2: cx, y2: y, stroke: '#fff', 'stroke-width': 2.5, 'stroke-dasharray': '3 3' });
    el('circle', { cx: x, cy: y0, r: 5, fill: color, stroke: '#fff', 'stroke-width': 2 });
    el('circle', { cx, cy: y, r: 19, fill: color, stroke: '#fff', 'stroke-width': 3, filter: 'url(#mSh)' });
    if (p.portrait) {
      const cp = el('clipPath', { id: `mPin${i}` }, defs);
      el('circle', { cx, cy: y, r: 16 }, cp);
      el('image', { href: p.portrait, x: cx - 16, y: y - 16, width: 32, height: 32, 'clip-path': `url(#mPin${i})`, preserveAspectRatio: 'xMidYMid slice' });
    }
    else txt(cx, y + 6, [...p.name][0]?.toUpperCase() ?? '?', { 'text-anchor': 'middle', 'font-size': 16, 'font-weight': 900, fill: '#fff' });
    const label = `${p.name} · ${p.op}`, w = Math.min(170, 18 + label.length * 6.4), lx = side > 0 ? cx + 24 : cx - 24 - w;
    el('rect', { x: lx, y: y - 11, width: w, height: 22, rx: 11, fill: '#0b0e1c', opacity: 0.85, stroke: color, 'stroke-width': 1.5 });
    txt(lx + w / 2, y + 4, label, { 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 900, fill: '#fff' });
  });

  // The player: their portrait over the current operation.
  const px = X(level), py = Y(level);
  el('circle', { cx: px, cy: py, r: 13, fill: 'url(#mGold)', stroke: '#fff', 'stroke-width': 2.5 });
  const pg = el('g', { transform: `translate(${px},${py - 46})` });
  el('circle', { cx: 0, cy: 0, r: 40, fill: 'url(#mGlow)' }, pg);
  el('path', { d: 'M-9 24 L0 38 L9 24 Z', fill: '#ffd23f', stroke: '#fff', 'stroke-width': 2 }, pg);
  el('circle', { cx: 0, cy: 0, r: 30, fill: '#ffd23f', stroke: '#fff', 'stroke-width': 3, filter: 'url(#mSh)' }, pg);
  el('image', { href: avatar, x: -27, y: -27, width: 54, height: 54, 'clip-path': 'url(#mAv)', preserveAspectRatio: 'xMidYMid slice' }, pg);
  el('rect', { x: -30, y: 30, width: 60, height: 17, rx: 8.5, fill: '#2563eb', stroke: '#fff', 'stroke-width': 1.5 }, pg);
  txt(0, 42, 'VOCÊ', { 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 900, fill: '#fff' }, pg);
  return { playerY: py, height: H, next, yOf: Y };
}
