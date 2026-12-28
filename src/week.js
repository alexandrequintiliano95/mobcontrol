// ISO week of a date, as "2026-W50" (weeks start on Monday), by the Brasília calendar (UTC-3), the same on the server
// (which runs in UTC) and on any phone. Shared by the game and the ranking server. Until 2026-12-27 it used the local
// date, and the server moved to the new week at 21:00 on Sunday in Brasília, so the last three hours did not count.
export function weekKey(date = new Date()) {
  const b = new Date(date.getTime() - 3 * 3600000);
  const d = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
