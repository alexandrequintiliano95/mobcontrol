import { test } from 'node:test';
import assert from 'node:assert/strict';
import { helpSections } from '../src/help.js';
import { WEAPONS, ZOMBIES, CARDS, MODIFIERS, ITEMS, UPGRADES, BOSS_KINDS, ALL_BOSS_KINDS } from '../src/config.js';

const text = () => JSON.stringify(helpSections());

test('the help screen has titled sections, each with entries', () => {
  for (const s of helpSections()) {
    assert.ok(s.title);
    assert.ok(s.entries.length > 0, s.title);
    for (const e of s.entries) assert.ok(e.name && e.text, `${s.title}: ${JSON.stringify(e)}`);
  }
});
test('every weapon, zombie, card, modifier, item, upgrade and boss is explained', () => {
  const all = text();
  for (const w of Object.values(WEAPONS)) assert.ok(all.includes(w.label), w.label);
  for (const c of Object.values(CARDS)) assert.ok(all.includes(c.label), c.label);
  for (const m of Object.values(MODIFIERS)) assert.ok(all.includes(m.label), m.label);
  for (const i of Object.values(ITEMS)) assert.ok(all.includes(i.label), i.label);
  for (const u of Object.values(UPGRADES)) assert.ok(all.includes(u.label), u.label);
  const zombies = helpSections().find((s) => s.id === 'zombies').entries;
  assert.equal(zombies.length, Object.keys(ZOMBIES).length);
  assert.equal(helpSections().find((s) => s.id === 'boss').entries.length, ALL_BOSS_KINDS.length + 2);
});

test('the update history lists dates newest first, each with what changed', async () => {
  const { UPDATES } = await import('../src/news.js');
  const day = ([d]) => d.split('/').reverse().join('');
  assert.ok(UPDATES.length >= 2);
  for (let i = 1; i < UPDATES.length; i++) assert.ok(day(UPDATES[i - 1]) > day(UPDATES[i]));
  for (const [, items] of UPDATES) assert.ok(items.length > 0 && items.every((t) => typeof t === 'string' && t.length > 5));
});

test('every rank has its own emblem', async () => {
  const { rankEmblem } = await import('../src/emblem.js');
  const { RANKS } = await import('../src/config.js');
  const all = RANKS.map((_, i) => rankEmblem(i));
  assert.equal(new Set(all.map((svg) => svg.replace(/em\d+-\d+/g, ''))).size, RANKS.length);
  assert.notEqual(rankEmblem(0), rankEmblem(0), 'two emblems never share a gradient id');
  for (const svg of all) assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
});
