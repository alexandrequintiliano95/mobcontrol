// Rank emblems (patentes) in the style of the Brazilian Army insignia, drawn as SVG (no image files), in a 40x28 box.
// Enlisted ranks (Recruta to Sargento) wear an arm patch with chevrons; officers a shoulder board (platina) with a
// button and stars: plain stars for Tenente and Capitão, rayed stars from Major, a laurel wreath and white stars for
// General and Marechal. Colors by tier: bronze (Recruta to Sargento), silver (Tenente, Capitão), gold (Major to General)
// and gold with a red rim for Marechal.
import { RANKS } from './config.js';

const TIERS = [
  { from: 0, fill: '#c98a4a', light: '#f0c08a', mark: '#fff1dc', line: '#5a3616' },
  { from: 4, fill: '#b9c3d1', light: '#ffffff', mark: '#ffffff', line: '#26303f' },
  { from: 6, fill: '#e8a800', light: '#fff2a8', mark: '#ffffff', line: '#4a3200' },
];
const n = (v) => +v.toFixed(2);
// A five-point star centered at (cx, cy), radius r (inner radius `inner` x r).
function starPoints(cx, cy, r, points = 5, inner = 0.45, turn = -Math.PI / 2) {
  const p = [];
  for (let i = 0; i < points * 2; i++) {
    const a = turn + (i * Math.PI) / points, rr = i % 2 ? r * inner : r;
    p.push(`${n(cx + rr * Math.cos(a))},${n(cy + rr * Math.sin(a))}`);
  }
  return p.join(' ');
}
// Officer star: white with a blue center (as on the Army's shoulder boards); `rays` adds a golden burst behind it.
function officerStar(x, y, r, rays) {
  return (rays ? `<polygon points="${starPoints(x, y, r * 1.35, 8, 0.5, 0)}" fill="#ffd23f" stroke="#7a5400" stroke-width="0.4"/>` : '')
    + `<polygon points="${starPoints(x, y, r)}" fill="#ffffff" stroke="#1b1d2a" stroke-width="0.5" stroke-linejoin="round"/>`
    + `<circle cx="${x}" cy="${y + 0.2}" r="${n(r * 0.38)}" fill="#2f6fde"/>`;
}
const whiteStar = (x, y, r) => `<polygon points="${starPoints(x, y, r)}" fill="#ffffff" stroke="#1b1d2a" stroke-width="0.45" stroke-linejoin="round"/>`;
// Laurel wreath of the generals: a green-and-gold oval with a blue center.
const wreath = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="5" fill="#2e7d32" stroke="#ffd23f" stroke-width="1.2"/>`
  + `<ellipse cx="${x}" cy="${y}" rx="3" ry="2.5" fill="#2f6fde" stroke="#ffffff" stroke-width="0.6"/>`;

// Shoulder board pointing left, with its button.
function board(t, rim, inside) {
  // The button stands out from the board: brass on silver, silver on gold.
  const button = t.from >= 6 ? '#eef2f7' : '#f2c94c';
  return `<path d="M1 14 L8 4 H39 V24 H8 Z" fill="url(#G)" stroke="${rim}" stroke-width="1.4" stroke-linejoin="round"/>`
    + `<circle cx="7.6" cy="14" r="2.7" fill="${button}" stroke="#3a2a00" stroke-width="0.7"/>` + inside;
}
// Arm patch: pointed top, round bottom, with `count` chevrons (and the arc of the sergeant).
function patch(t, rim, count, arc) {
  const chevrons = Array.from({ length: count }, (_, i) => {
    const y = 8.5 + i * 3.6 + (3 - count) * 1.8 - (arc ? 1.6 : 0);
    return `<polyline points="14,${n(y + 4)} 20,${n(y)} 26,${n(y + 4)}" fill="none" stroke="${t.mark}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join('');
  const dot = count === 0 ? `<circle cx="20" cy="15" r="2.2" fill="${t.mark}"/>` : '';
  const bow = arc ? `<path d="M15 21.2 Q20 25 25 21.2" fill="none" stroke="${t.mark}" stroke-width="1.8" stroke-linecap="round"/>` : '';
  return `<path d="M12 7 L20 1.5 L28 7 V18.5 C28 23.5 24.5 26.5 20 26.5 C15.5 26.5 12 23.5 12 18.5 Z" fill="url(#G)" stroke="${rim}" stroke-width="1.3" stroke-linejoin="round"/>`
    + chevrons + dot + bow;
}

// What each rank shows (index into RANKS: Recruta, Soldado, Cabo, Sargento, Tenente, Capitão, Major, Coronel,
// General, Marechal).
function insignia(i, t, rim) {
  if (i <= 3) return patch(t, rim, i, i === 3);
  if (i === 4) return board(t, rim, officerStar(25, 14, 5.6, false));
  if (i === 5) return board(t, rim, [15.8, 24.2, 32.6].map((x) => officerStar(x, 14, 3.9, false)).join(''));
  if (i === 6) return board(t, rim, officerStar(24.5, 14.5, 5, true));
  if (i === 7) return board(t, rim, [16.8, 25.5, 34].map((x) => officerStar(x, 14.5, 3.3, true)).join(''));
  if (i === 8) return board(t, rim, wreath(17, 14) + [[27.6, 9.8], [34, 9.8], [30.8, 18.6]].map(([x, y]) => whiteStar(x, y, 3.1)).join(''));
  return board(t, rim, wreath(16, 14) + [[25.8, 9.2], [30.6, 9.2], [35.4, 9.2], [28.2, 18.8], [33, 18.8]].map(([x, y]) => whiteStar(x, y, 2.9)).join(''));
}

// Each emblem gets its own gradient id: an id shared with an emblem on a hidden screen would draw it blank.
let made = 0;
export function rankEmblem(index) {
  const i = Math.max(0, Math.min(RANKS.length - 1, index));
  const t = [...TIERS].reverse().find((x) => i >= x.from);
  const rim = i === RANKS.length - 1 ? '#d92d20' : t.line;
  const id = `em${i}-${++made}`;
  return `<svg viewBox="0 0 40 28" width="100%" height="100%" aria-label="${RANKS[i][0]}" role="img">`
    + `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${t.light}"/><stop offset="0.5" stop-color="${t.fill}"/><stop offset="1" stop-color="${t.fill}"/></linearGradient></defs>`
    + insignia(i, t, rim).replaceAll('url(#G)', `url(#${id})`) + '</svg>';
}
