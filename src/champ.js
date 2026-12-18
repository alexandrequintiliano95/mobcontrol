// Weekly championship of the daily challenge (the owner asked, 2026-12-18): each day's final place gives points
// (CHAMP.points), the best CHAMP.best days of each player count, Monday to Sunday (Brasília days). Shared by the game
// and the ranking server.
import { CHAMP } from './config.js';
import { winCoins } from './progress.js';

export function placePoints(place) {
  if (place <= CHAMP.points.length) return CHAMP.points[place - 1];
  if (place <= 10) return CHAMP.top10;
  if (place <= 20) return CHAMP.top20;
  return CHAMP.rest;
}

const DAY_MS = 86400000;
const shift = (day, k) => new Date(Date.parse(`${day}T12:00:00Z`) + k * DAY_MS).toISOString().slice(0, 10);
// The Monday of a day's week.
export function weekOf(day) {
  const wd = new Date(`${day}T12:00:00Z`).getUTCDay() || 7;
  return shift(day, 1 - wd);
}
export const weekDays = (monday) => Array.from({ length: 7 }, (_, k) => shift(monday, k));

// days: [{ day, board: [{ id, score }] }] in date order, each board best first (its score's fraction is how early
// that day the player got there, as on the daily board). Answers the rows best first:
// { id, place, total, days: [{ day, place, points, counted }], firsts, seconds, thirds }.
export function champStandings(days) {
  const players = new Map();
  days.forEach(({ day, board }, index) => {
    board.forEach(({ id, score }, i) => {
      if (!players.has(id)) players.set(id, { id, days: [] });
      players.get(id).days.push({ day, place: i + 1, points: placePoints(i + 1), index, early: Number(score) % 1 });
    });
  });
  const rows = [...players.values()].map((p) => {
    // The best days count; on equal points the earlier day counts (so "reached first" is fair).
    const best = [...p.days].sort((a, b) => b.points - a.points || a.index - b.index).slice(0, CHAMP.best);
    const counted = new Set(best);
    const last = best.reduce((m, d) => (d.index > m.index ? d : m), best[0]);
    const count = (place) => p.days.filter((d) => d.place === place).length;
    return {
      id: p.id, total: best.reduce((s, d) => s + d.points, 0), firsts: count(1), seconds: count(2), thirds: count(3),
      reachedDay: last.index, reachedEarly: last.early,
      days: p.days.map((d) => ({ day: d.day, place: d.place, points: d.points, counted: counted.has(d) })),
    };
  });
  rows.sort((a, b) => b.total - a.total || b.firsts - a.firsts || b.seconds - a.seconds || b.thirds - a.thirds
    || a.reachedDay - b.reachedDay || b.reachedEarly - a.reachedEarly || (a.id < b.id ? -1 : 1));
  return rows.map((r, i) => {
    const { reachedDay, reachedEarly, ...row } = r;
    return { ...row, place: i + 1 };
  });
}

// What the `index`-th place (0 = 1st) gets: CHAMP.prizes three-star wins of the winner's own best operation
// (at least CHAMP.minOp), so the prize is worth the same to a player at the 100 and one at the 500.
export const champPrize = (index, op) => (CHAMP.prizes[index] ?? 0) * winCoins(Math.max(CHAMP.minOp, op || 0), 3);
