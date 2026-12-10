// Rank emblems (patentes): a small shield with the rank's insignia, drawn as SVG (no image files).
// Enlisted ranks (Recruta to Sargento) are bronze with chevrons, Tenente and Capitão silver with bars, Major to General
// gold with stars, and Marechal gold with a red rim and four stars.
import { RANKS } from './config.js';

const TIERS = [
  { from: 0, fill: '#c98a4a', light: '#f0c08a', mark: '#3a2410' },
  { from: 4, fill: '#c9d2de', light: '#ffffff', mark: '#26303f' },
  { from: 6, fill: '#f2b705', light: '#fff2a8', mark: '#4a3200' },
];
const SHIELD = 'M12 1.5 L22.5 5 V13.5 C22.5 20 18 24.5 12 26.5 C6 24.5 1.5 20 1.5 13.5 V5 Z';
const star = (cx, cy, r) => {
  const p = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    p.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return `<polygon points="${p.join(' ')}"/>`;
};
const chevron = (y) => `<polyline points="6.5,${y} 12,${y + 4} 17.5,${y}" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
const bar = (y) => `<rect x="6.5" y="${y}" width="11" height="3.2" rx="1"/>`;

// The insignia inside the shield for rank `index` (0 = Recruta ... RANKS.length - 1 = Marechal).
function insignia(index) {
  if (index === 0) return '<circle cx="12" cy="13" r="2.6"/>';
  if (index <= 3) return Array.from({ length: index }, (_, i) => chevron(8 + i * 4.5 + (3 - index) * 2.2)).join('');
  if (index <= 5) return index === 4 ? bar(11.5) : bar(9) + bar(14.5);
  const stars = index - 5;
  const spots = { 1: [[12, 13.5]], 2: [[8.3, 13.5], [15.7, 13.5]], 3: [[12, 9.5], [8.3, 16], [15.7, 16]], 4: [[8.3, 9.8], [15.7, 9.8], [8.3, 17], [15.7, 17]] }[stars];
  return spots.map(([x, y]) => star(x, y, stars >= 3 ? 3.1 : 3.6)).join('');
}

// Each emblem gets its own gradient id: an id shared with an emblem on a hidden screen would draw it blank.
let made = 0;
export function rankEmblem(index) {
  const i = Math.max(0, Math.min(RANKS.length - 1, index));
  const t = [...TIERS].reverse().find((x) => i >= x.from);
  const rim = i === RANKS.length - 1 ? '#d92d20' : '#1b1d2a';
  const id = `em${i}-${++made}`;
  return `<svg viewBox="0 0 24 28" width="100%" height="100%" aria-label="${RANKS[i][0]}" role="img">`
    + `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.light}"/><stop offset="0.55" stop-color="${t.fill}"/><stop offset="1" stop-color="${t.fill}"/></linearGradient></defs>`
    + `<path d="${SHIELD}" fill="url(#${id})" stroke="${rim}" stroke-width="1.6" stroke-linejoin="round"/>`
    + `<g fill="${t.mark}" stroke="${t.mark}">${insignia(i)}</g></svg>`;
}
