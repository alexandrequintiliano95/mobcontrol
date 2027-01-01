// Tunable game constants (frozen, so they cannot be changed from the browser console). Simulation units: x is lateral, z is forward distance.
// Season of the game: saves and ranking boards from another season are not used (everyone starts over).
// Season 2 started on 2026-12-08, when the owner reset everybody's progress (logins were kept); season 3 on 2026-12-08
// too, after missions started paying by operation and Recrutas/Arsenal got locked until operation 20.
export const SEASON = 3;
export const ROAD_HALF = 6;
export const SQUAD_SPEED = 7;
export const STEER_SPEED = 20;
export const SOLDIER_RADIUS = 0.28;
export const SOLDIER_FOLLOW = 10;
export const FORMATION_SPACING = 0.55;
// Widest a squad gets (center to the outermost soldier); past that it grows longer.
export const FORMATION_MAX_HALF = 2.5;
// Platoons: past `keepAlone` lone soldiers, every `size` soldiers merge into one big figure (`scale`, `radius`)
// on a wider lattice (`spacing`). A barrel crash takes at most `areaKills` soldiers from a platoon; an explosion takes
// more from a platoon at its center and fewer at its edge (the whole platoon right where it goes off).
export const PLATOON = Object.freeze({ size: 10, keepAlone: 10, spacing: 0.95, radius: 0.45, scale: 1.6, areaKills: 4 });
export const MAX_SOLDIERS = 300;
export const BULLET_SPEED = 34;
export const BULLET_RANGE = 30;
function deepFreeze(table) {
  for (const v of Object.values(table)) if (typeof v === 'object') Object.freeze(v);
  return Object.freeze(table);
}
export const SHOTGUN_FROM_LEVEL = 6;
export const SNIPER_FROM_LEVEL = 30;
export const BARREL_RADIUS = 0.75;
export const GATE_PER_DAMAGE = 1;
export const GATE_MAX = 30;
// A blue gate never gives more than this (the owner found +146 too easy in the high operations).
export const BLUE_GATE_MAX = 80;
// The blue gate right before the boss gives at most this (the owner always reached the boss with 200+ soldiers).
export const FINAL_GATE_MAX = 80;
// From operation `from` on, the blue gate before the boss always gives `value` (the owner asked, 2026-12-14).
export const FINAL_GATE_LATE = deepFreeze({ from: 450, value: 100 });
// A red gate never takes more than this (was 60; the owner raised it).
export const RED_GATE_MAX = 120;
export const GATE_FULL_SQUAD = 6;
export const RECRUIT_SPEED = 12;
export const ZOMBIE_ACTIVATE_DIST = Infinity; // zombies march from the start
export const ZOMBIE_HOMING = 0;
export const BOSS_GAP = 24;
export const DRAG_GAIN = 2;
export const KEY_SPEED = 9;
// Every KILL_REWARD zombies shot down, one soldier joins the squad.
export const KILL_REWARD = 20;

export const WEAPONS = deepFreeze({
  rifle: { label: 'Fuzil', damage: 1, rate: 3, pierce: 1, splash: 0 },
  smg: { label: 'Metralhadora', damage: 0.75, rate: 6, pierce: 1, splash: 0 },
  // The hunter: slow, but each round goes through the whole horde, reaches furthest and hits the boss `bossBoost` times
  // as hard. From SNIPER_FROM_LEVEL it is offered beside the first weapon on odd operations (as the shotgun on even ones).
  // `layoutDamage`: what the level generator assumes (6, as before the owner asked for a stronger sniper in 2026-12-15),
  // so the roads drawn with it stay the same.
  // 2026-12-24 (the owner found it too weak on the road at Operation 662): damage 14 (was 8) and throughShield (its shots go
  // past a shield zombie's shield, straight into its life). The boss and the gates take what they did with 8 (8 x 3 = 24
  // per shot on the boss, 8 on a gate): the boss was already where it should be, and with 3x it went from 16 to 34 wins
  // in 46 (Operations 201-400, autopilot forced to it) against 5 for the minigun; like this, 22. The same day the owner
  // found it too easy with 14 and asked for the middle: 11.
  sniper: { label: 'Sniper', damage: 11, layoutDamage: 6, rate: 0.9, pierce: 99, splash: 0, range: 32, bossBoost: 24 / 11, gateBoost: 8 / 11, throughShield: true },
  bazooka: { label: 'Bazuca', damage: 7, rate: 1.5, pierce: 1, splash: 1.6, range: 25 },
  ak47: { label: 'AK-47', damage: 1.6, rate: 7, pierce: 2, splash: 0, range: 27 },
  minigun: { label: 'Minigun', damage: 1.2, rate: 14, pierce: 1, splash: 0, range: 25 },
  // The "12": several pellets per shot, spread sideways, short reach. Not a tier: offered beside the first weapon.
  // Its short reach leaves little time to shoot a gate, so each pellet counts `gateBoost` times on gates; only part of
  // the fan lands on the boss, so the boss is sized for `bossShare` of its pellets.
  shotgun: { label: 'Escopeta 12', damage: 3, rate: 2.5, pierce: 1, splash: 0, pellets: 6, spread: 0.55, range: 9, gateBoost: 3, bossShare: 0.75 },
  // High-operation weapons (WEAPON_FROM; the owner wanted new weapons where they stopped changing). The flamethrower: a
  // stream of fire with short reach that burns through `pierce` zombies at once; counts double on gates (short reach,
  // like the shotgun). The laser: a beam through the whole horde, a little weaker than the minigun on one target.
  flame: { label: 'Lança-chamas', damage: 1.25, rate: 16, pierce: 6, splash: 0, range: 15, gateBoost: 2, bossShare: 0.75 },
  laser: { label: 'Laser', damage: 3, layoutDamage: 2, rate: 6, pierce: 99, splash: 0, range: 28 },
});
// Damage per second of one soldier when every pellet hits.
export const weaponDps = (w) => w.damage * w.rate * (w.pellets ?? 1);
// What the boss fight is sized for: a shotgun only lands part of its fan on the boss.
export const bossDps = (w) => weaponDps(w) * (w.bossShare ?? 1);
export const WEAPON_ORDER = deepFreeze(['rifle', 'smg', 'sniper', 'bazooka', 'ak47', 'minigun', 'flame', 'laser']);
// Operation from which a weapon can show up on the road (the others follow the tier rule in level.js).
export const WEAPON_FROM = deepFreeze({ flame: 60, laser: 100 });
// The tank is an allied unit (one per operation), not a weapon. Zombies run faster while it is around.
// Tank: `damage` is a shell at operation 1; it grows like the zombies' life (with the operation and the upgrades, see
// tankShell in sim.js), and in the boss fight every shot takes `bossShare` of the boss's life (the owner found it too
// weak: it hit a fixed 30 on the road and 90 on the boss whatever the operation).
// In 2026-12-17 the owner found it too strong: the shell now grows `shellGrowth` as fast as the zombies' life (it grew
// just as fast) and a shot takes 0.8% of the boss (was 1.5%).
export const TANK = deepFreeze({ hp: 25, damage: 30, shellGrowth: 0.5, bossShare: 0.008, rate: 1.2, splash: 2.6, radius: 0.9, zombieSpeedup: 1.6, fromLevel: 30 });

export const SPITTER_FROM = 140;
export const BAT_FROM = 150;
export const ZOMBIES = deepFreeze({
  walker: { hp: 3, speed: 1.6, radius: 0.35, kills: 1 },
  runner: { hp: 1.5, speed: 3.6, radius: 0.3, kills: 1 },
  brute: { hp: 14, speed: 1.1, radius: 0.6, kills: 5 },
  shield: { hp: 3, shield: 10, speed: 1.3, radius: 0.4, kills: 1 },
  bomber: { hp: 2, speed: 2.4, radius: 0.35, kills: 0, blast: 1.4 },
  fatty: { hp: 12, speed: 0.9, radius: 0.55, kills: 2, splits: 6 },
  mini: { hp: 1, speed: 3.2, radius: 0.25, kills: 1 },
  // Spitter (from SPITTER_FROM): every `every` s, when the squad is within `range`, it throws a glob that lands after
  // `flight` s where the squad is heading; it kills up to `kills` soldiers per platoon within `radius` (moving dodges).
  spitter: { hp: 4, speed: 1.0, radius: 0.38, kills: 1, spit: { every: 2.2, range: 22, flight: 0.9, radius: 0.9, kills: 2 } },
  // Zombie bat (from BAT_FROM): fast and fragile, weaving from side to side as it flies in.
  bat: { hp: 1.2, speed: 3.8, radius: 0.3, kills: 1, weave: 2.4 },
  // Zombie dog: waits out of sight, runs in zigzagging and pees radioactive puddles (see DOG).
  dog: { hp: 8, speed: 2.4, radius: 0.4, kills: 1 },
});
// Zombie dog: from `fromLevel`, `chance` of one per operation (a second one from `twoFrom`). It waits until the squad
// is `enterDist` away, then runs in zigzagging (`sideSpeed`, turning every `turnEvery` seconds) and leaves a puddle
// every `peeEvery` seconds. Stepping on a puddle costs `puddleKills` soldiers (all of them, if fewer) and uses it up.
// Hostages (the owner asked, 2026-12-30): from operation `from` on, a share (`chance`) of the operations puts a cage of
// civilians somewhere between `at` of the road, `clear` away from any barrel, gate or card, with `guards` zombies
// standing still in front of it. Kill every guard before the squad gets to the cage and the hostages join it
// (`soldiers.base` + `perLevel` per operation, up to `max`); reach the cage with a guard alive and they are lost.
export const HOSTAGES = deepFreeze({ from: 15, chance: 0.4, at: [0.35, 0.7], clear: 8, guards: 8, soldiers: { base: 6, perLevel: 0.03, max: 30 } });

// Vehicle barrel (the owner asked, 2026-12-30): from operation `from` on, a share (`chance`) of the operations has a barrel
// between `at` of the road (`clear` away from anything else) that gives a truck. The player drives it when they want
// (a button, road only): for `seconds` the squad runs over every zombie in its way and crosses barrels, mines and
// puddles unharmed, but nobody shoots.
export const VEHICLE = deepFreeze({ from: 20, chance: 0.35, at: [0.2, 0.6], clear: 8, seconds: 8 });

// Campaign map (the owner asked, 2026-12-30): a milestone every `every` operations. Winning one opens its chest, drawn:
// `big` of the time `bigWins` three-star wins of that operation in coins, half of the rest `coins` (a range) of those
// wins, otherwise `items` items at random.
export const MAP = deepFreeze({ every: 50, big: 0.1, bigWins: 10, coins: [3, 6], items: 3 });

export const DOG = deepFreeze({ fromLevel: 12, chance: 0.5, twoFrom: 60, enterDist: 42, sideSpeed: 5, turnEvery: [0.3, 0.9], peeEvery: 1.2, puddleRadius: 0.8, puddleLife: 60, puddleKills: 30,
  // It only starts peeing once it is `peeFrom` from the squad (inside the guns' reach), the first time `peeEvery` later,
  // so a quick shot can stop it before the first puddle.
  peeFrom: 26,
  // When it comes in, a road dog toughens up to `hold` seconds of the squad's full fire (it zigzags, so most bullets miss).
  hold: 0.2,
  // Some bosses (from `bossFrom`, `bossChance` of them) let 2 to `bossMax` dogs loose during the fight, one every `bossEvery` s.
  bossFrom: 20, bossChance: 0.4, bossMax: 3, bossEvery: 5 });
// What a boss sends at the squad (the summoner's zombies and the boss dogs): they come out beside the boss, `ahead` of
// it but at least `clear` in front of the squad, and
// rush straight at the soldiers at `speed` (faster than the boss, so it never shields them), steering `turn` per s.
// A rushing dog does not pee; it bites `dogBite` soldiers on contact.
// A boss dog comes out in the middle of the squad's fire: it takes at least `dogHold` seconds of that fire. It always
// gets one bite in (shots cannot kill it before), then keeps biting every `biteEvery` seconds until shot down.
export const BOSS_MINIONS = deepFreeze({ speed: 6, turn: 4, ahead: 2.5, dogBite: 2, dogHold: 0.4, clear: 4, biteEvery: 0.8 });
// Weapon barrels: when one comes within `sizeAt` of the squad, it toughens up to `holdSeconds` of the squad's
// full fire (the number on it never goes down), so a big squad does not grab a weapon it did not aim at.
// Barrels sized to the squad's real fire when they come within `sizeAt`. A weapon barrel rises to `holdSeconds` of it (so it
// is not broken by accident). From `lateFrom` on (the owner found barrels impossible from 300: the road expects a bigger
// squad than players have) a weapon barrel takes exactly `lateHold` of it, and a soldier barrel at most `lateSoldier`.
// The tank barrel takes exactly `tankHold` of it at any operation, counting at most `tankSquad` soldiers (it fell almost
// at once: the owner asked for more). A weapon that reaches less than `refRange` has the barrel in reach for less time,
// so every hold is scaled by range / refRange (the shotgun, range 9: the tank barrel always hit the squad first).
export const WEAPON_BARREL = deepFreeze({ sizeAt: 35, holdSeconds: 1.5, lateFrom: 200, lateHold: 1, lateSoldier: 0.8, tankHold: 1.3, tankSquad: 150, refRange: 25, repeatChance: 1 / 3 });
export const BOSS_KINDS = deepFreeze(['brute', 'summoner', 'charger']);
// From NEW_BOSSES_FROM the three new bosses join the rotation (the owner asked for them in the high operations).
export const NEW_BOSSES_FROM = 150;
export const ALL_BOSS_KINDS = deepFreeze(['brute', 'jumper', 'summoner', 'armored', 'charger', 'splitter']);
// Saltador: every `every` s it leaps onto the squad (`time` s in the air); the landing knocks down soldiers within
// `radius` (up to `kills` per platoon); it starts leaping once it has reached the squad. Blindado: takes `armor` of the damage while it walks in; full damage once it
// stops to punch. Divisor: at `at` of its life it lets two brutes loose, each with `share` of its full life.
export const BOSS_SPECIALS = deepFreeze({
  jumper: { every: 7, time: 0.6, radius: 2, kills: 1 },
  armored: { armor: 0.9 },
  splitter: { at: 0.5, share: 0.03 },
});
// The boss's name and what it does, shown on its health bar (and the help screen).
export const BOSS_NAMES = deepFreeze({
  brute: { label: 'Brutamontes', does: 'Soca sem parar' },
  summoner: { label: 'Invocador', does: 'Chama zumbis' },
  charger: { label: 'Corredor', does: 'Chega bem mais rápido' },
  jumper: { label: 'Saltador', does: 'Pula em cima do esquadrão' },
  armored: { label: 'Blindado', does: 'Só toma dano cheio quando para para socar' },
  splitter: { label: 'Divisor', does: 'Na metade da vida, solta dois brutamontes' },
});

export const BOSS = deepFreeze({ radius: 1.6, speed: 2.4, killRate: 8, reach: 0.8, retreat: 10, advance: 4, stepSpeed: 9, chase: 2, minSeconds: 6, summonEvery: 2.5, summonCount: 3, chargerSpeed: 3.6, tankPunch: 0.6, punch: 1, turn: 0.6 });
// Operation 5's boss falls and gets up, once (level.boss.rises; the owner asked for a scare there, 2026-12-22): `down` s
// on the ground, where nothing touches it, then furious: `speed`, `chase` and `killRate` times what it was, and `scale`
// times bigger. Its second life lasts its run to the squad plus the time it takes to punch down `lossShare` of it, so it
// is as close with a squad of any size. Measured over the whole operation: whoever backs off when it gets up wins every
// time with some 75% of the squad; whoever stands there wins about half, and loses to it with 0% to 5% of its life left.
// Each defeat to it (counted while the game is open) takes `ease` off `lossShare` on the next try, at most `easeMax` times:
// after two, standing there wins too.
export const BOSS_RISE = deepFreeze({ down: 1.8, speed: 1.8, chase: 2, killRate: 1.5, lossShare: 0.8, efficiency: 1, scale: 1.25, ease: 0.08, easeMax: 3 });
// The first ten operations each bring one surprise of their own (the owner asked, 2026-12-22: six of the nine outside
// players had stopped before operation 30 with nearly every star, so it was too easy and every road looked the same).
// Only that operation has it: nothing lent leaves the stock, counts for a mission or stays afterwards. Except for the
// boss of 5, none makes its operation harder nor easier (`grow` makes up for the help; measured with the autopilot).
//   wall     zombies from side to side, met at `at` of the road; announced `warn` ahead, when the item in `lend` is lent,
//            and that item goes off by itself `auto` ahead if nobody touches it
//   cage     `soldiers` locked up in the middle of the road; it takes `hold` seconds of the squad's fire
//   weapon   every weapon barrel lends this one; it opens when shot, touched or passed by, so nobody goes without it
//   dog, tank   joins by itself at that share of the road (the dog, only for a player without one)
//   elite    the first card choice has the Elite, which a level never places otherwise
//   theme    the scenery of the whole operation, with `scene` as its card before the start and `steer` instead of its own
//            turning speed (at the 0.45 of the real snow, an unsteady hand lost 9 of 24 tries instead of 1)
//   rises    the boss falls and gets up (BOSS_RISE)
//   giant    a bigger boss that takes `seconds` of the squad's fire; the item in `lend` goes off `auto` s into the fight
//   grow     between those shares of the road, `by` times as many zombies in each horde
//   soft     up to that share of the road, soldier barrels with `by` of their life (it makes up for the ice)
// Texts: `banner` as each thing happens, `own` how to have it for good and `next` the tease of what comes (win screen).
export const SURPRISES = deepFreeze({
  1: { wall: { at: 0.56, rows: 8, cols: 12, gap: 1.15, clear: 20, warn: 36, auto: 11 }, lend: { airstrike: 1 },
    banner: { wall: ['HORDA GIGANTE!', 'TOQUE EM AÉREO'] }, next: 'tem gente presa na estrada' },
  2: { cage: { at: 0.31, soldiers: 40, hold: 0.6 }, grow: { from: 0.4, by: 1.5 },
    banner: { cage: ['SOLDADOS PRESOS!', 'QUEBRE A JAULA'] }, next: 'uma arma que atravessa todo mundo' },
  3: { weapon: 'laser', grow: { from: 0.45, by: 3 }, next: 'um reforço de quatro patas' },
  4: { dog: { at: 0.2, spec: 'attack' }, grow: { from: 0.25, by: 1.5 },
    banner: { dog: 'O CÃO DE GUERRA CHEGOU!' }, own: 'O cão volta na Operação 10. Para levar sempre: QUARTEL, aba ITENS.', next: 'um chefão que não aceita perder' },
  5: { rises: true, banner: { rise: ['ELE LEVANTOU FURIOSO!', 'RECUE!'] }, next: 'vai esquentar' },
  6: { weapon: 'flame', grow: { from: 0.48, by: 3 }, next: 'um reforço de 40 toneladas' },
  7: { tank: { at: 0.31 }, grow: { from: 0.45, by: 1.75 }, banner: { tank: 'UM TANQUE DO NOSSO LADO!' }, next: 'uma carta dourada' },
  8: { elite: true, banner: { elite: ['CARTA ELITE!', 'PASSE PELA DOURADA'] }, own: 'Para ela aparecer mais: QUARTEL, melhoria Carta rara.', next: 'leve casaco' },
  9: { theme: 'snow', steer: 0.75, soft: { to: 0.25, by: 0.8 }, grow: { to: 0.42, by: 0.5 }, scene: { label: 'Nevasca', rule: 'A rua congelou: o batalhão demora mais para virar' }, next: 'tudo junto contra um gigante' },
  10: { weapon: 'laser', dog: { at: 0.15, spec: 'attack' }, tank: { at: 0.6 }, giant: { seconds: 35, auto: 6 }, lend: { airstrike: 1 }, grow: { from: 0.25, by: 1.25 },
    banner: { dog: 'O CÃO VOLTOU!', weapon: 'O LASER VOLTOU!', tank: 'O TANQUE VOLTOU!', giant: ['CHEFÃO GIGANTE!', 'TODOS CONTRA ELE!'] }, next: 'um chefão que corre' },
});
// A weapon lent for one operation: its barrel takes this many seconds of the squad's fire (an ordinary one takes 1,5).
export const LENT_HOLD = 0.8;
// How long what joins on the road takes to catch up with the squad, so it is seen coming.
export const JOIN_SECONDS = 1.4;
// From operation 50 on the boss walks in faster, chases harder and punches faster.
export const BOSS_LATE = deepFreeze({ fromLevel: 50, speed: 4, chargerSpeed: 6, chase: 4, killRate: 10, lossShare: 0.5, efficiency: 0.65 });
// From operation 60 on each punch hits twice as hard (two soldiers, or double damage on the tank).
export const BOSS_HIGH = deepFreeze({ fromLevel: 60, punch: 2 });
// From operation 230 on the boss punches `perHundred` faster per 100 operations, with the same life (the owner found
// the 700s easy on 2026-12-27: the fight cost about 33 of 260 soldiers).
// Bosses that backing off does not escape get only part of it (`shares`): the jumper leaps onto the squad, the summoner
// sends zombies and dogs after it, the armored one only takes full damage once it is punching.
// It stops growing at `max` times the normal punch (from Operation 564 on; the owner found it out of control, then 2.5 still too fast).
export const BOSS_LATER = deepFreeze({ fromLevel: 230, perHundred: 0.3, max: 2, shares: { jumper: 0.5, summoner: 0.5, armored: 0.5, charger: 0 } });
// The charger reaches the squad in about 3 s (the others in about 9), so from BOSS_LATER.fromLevel on it has only `hp`
// of its life (the owner lost 4 of 4 to it at 771, with it at 37% to 61%).
// From operation `from` on the boss has `hp` times its life (the owner found the high operations easy, 2026-12-30: in his
// 91 recorded runs from 771 to 851 he won 82, arriving with 265 and ending with 232; with +45% he wins 73 and ends with 208).
export const BOSS_TOUGH = deepFreeze({ from: 500, hp: 1.45 });
export const bossToughAt = (n) => (n >= BOSS_TOUGH.from ? BOSS_TOUGH.hp : 1);
export const CHARGER_LATE = deepFreeze({ hp: 0.6 });
// Waves of 10 (the owner asked on 2026-12-27, "como no Candy Crush"): from `from` on, the zombies of the road and the
// boss's punches are scaled by the operation's place in its ten (x1 to x10): the first five easy, then three hard, a
// harder ninth and the hardest tenth. About neutral on average (0.95). `labels`: what the card before 3-2-1 says.
// The owner's test account "teste" (created 2026-12-27): hidden from everything others see (boards, daily, pot, prizes,
// notifications) and from his player log and survey (the owner asked); its runs are still recorded.
export const HIDDEN_ACCOUNTS = Object.freeze(['788e3c72-f3c1-426a-aaae-b7aabefe1609']);
// Off every ranking (boards, daily, campeonato, pot and the notifications they send), but still in the player log and
// the survey: the owner's test account Charmander (he asked on 2026-12-28).
export const OFF_RANKING = Object.freeze(['f7b99ee6-08a8-4d91-bf3f-a82a6dca1487', ...HIDDEN_ACCOUNTS]);
// Only for the accounts in `users` for now (the owner's test account Charmander; he asked on 2026-12-27, from 300 on).
export const WAVE = deepFreeze({ from: 301, users: ['f7b99ee6-08a8-4d91-bf3f-a82a6dca1487', '788e3c72-f3c1-426a-aaae-b7aabefe1609'], steps: [0.75, 0.75, 0.75, 0.75, 0.75, 1.05, 1.05, 1.05, 1.2, 1.4],
  labels: { 9: ['OPERAÇÃO DIFÍCIL', 'Zumbis mais fortes e chefão mais rápido. A próxima é a mais difícil da dezena.'], 10: ['OPERAÇÃO MUITO DIFÍCIL', 'A mais difícil da dezena. Depois dela, as próximas cinco são mais tranquilas.'] } });
export const waveOf = (n) => (n < WAVE.from ? 1 : WAVE.steps[(n - 1) % 10]);
export const waveLabel = (n) => (n < WAVE.from ? null : WAVE.labels[((n - 1) % 10) + 1] ?? null);

// Permanent upgrades bought with coins in the barracks. Level L costs cost * growth^L; each level adds `step`.
// `from`: the operation it can be bought from (Recrutas and Arsenal would make the first operations too easy).
export const UPGRADES = deepFreeze({
  damage: { label: 'Dano', tip: '+5% de dano por nível', max: 10, cost: 60, growth: 1.35, step: 0.05 },
  rate: { label: 'Cadência', tip: '+3% de tiros por nível', max: 10, cost: 60, growth: 1.35, step: 0.03 },
  squad: { label: 'Recrutas', tip: '+1 soldado no começo', max: 3, cost: 150, growth: 2, step: 1, from: 20 },
  tank: { label: 'Blindagem', tip: '+10% de vida do tanque', max: 5, cost: 100, growth: 1.5, step: 0.1 },
  // Upgrades that change how a run plays, not just numbers.
  arsenal: { label: 'Arsenal', tip: 'Começa a fase com Metralhadora em vez de Fuzil', max: 1, cost: 3000, growth: 1, step: 1, from: 20 },
  cardTime: { label: 'Cartas duradouras', tip: '+20% de duração dos bônus das cartas', max: 5, cost: 600, growth: 1.5, step: 0.2 },
  cardChoice: { label: 'Mais opções', tip: 'Cartas com 3 opções desde a Operação 8', max: 1, cost: 4000, growth: 1, step: 1 },
  rareCard: { label: 'Carta rara', tip: '+4% de chance, em cada portão de cartas, de aparecer a carta Elite (Dano extra e Fúria juntos)', max: 3, cost: 1500, growth: 1.6, step: 0.04 },
});
// Training: a maxed upgrade of `ids` can be trained without end, each training adding `step` (+1%) and costing `growth`
// times the one before (the first costs `growth` times the upgrade's last level). Each training is a point of merit,
// and merit sets the rank (RANKS: name and merit needed). Training counts for UPGRADE_TOUGHNESS like the upgrades.
export const TRAINING = deepFreeze({ ids: ['damage', 'rate', 'tank', 'cardTime'], step: 0.01, growth: 1.25 });
export const RANKS = deepFreeze([
  ['Recruta', 0], ['Soldado', 3], ['Cabo', 8], ['Sargento', 15], ['Tenente', 24],
  ['Capitão', 35], ['Major', 48], ['Coronel', 62], ['General', 80], ['Marechal', 100],
]);
// Barrels, zombies and the boss get (damage x rate upgrades) ^ UPGRADE_TOUGHNESS tougher: upgrades still pay off, only less.
export const UPGRADE_TOUGHNESS = 0.9;
// Coins: a win pays (base + perLevel x operation) times the star multiplier, plus `modifierBonus` per active modifier.
export const COINS = deepFreeze({ base: 10, perLevel: 0.4, stars: [0, 1, 1.5, 2], modifierBonus: 0.2, lossShare: 0.25, oldSavePerLevel: 10 });

// Operation modifiers: one rule per operation from MODIFIER_FROM_LEVEL, two from MODIFIER_TWO_FROM.
export const MODIFIER_FROM_LEVEL = 30;
export const MODIFIER_TWO_FROM = 80;
export const MODIFIERS = deepFreeze({
  night: { label: 'Noite', tip: 'Escuro e neblina: os zumbis aparecem só de perto' },
  doubleHorde: { label: 'Horda dupla', tip: 'Hordas com o dobro de zumbis, barris com o dobro de soldados', horde: 2, soldiers: 2 },
  runners: { label: 'Corredores', tip: 'Os zumbis comuns correm, mas as hordas são um pouco menores', horde: 0.8 },
  bombers: { label: 'Explosivos', tip: 'Zumbis-bomba em toda horda', share: 0.1 },
  noBlue: { label: 'Sem ajuda', tip: 'Só o último portão é azul' },
  giantBoss: { label: 'Chefão gigante', tip: 'Chefão maior, com 30% a mais de vida, mas soca mais devagar', bossHp: 1.3, killRate: 0.6, scale: 1.3 },
});

// Card choices on the road: the squad runs through one panel and gets that bonus.
export const CARD_FROM_LEVEL = 8;
export const CARDS = deepFreeze({
  fire: { label: 'Dano extra', tip: '+50% de dano por 12s', seconds: 12, damage: 1.5 },
  // Demolidor and Caça-chefão took the places of Perfurante and Escudo in 2026-12-22 (the owner: nobody took them; the
  // recordings showed the boss and the barrels killing most, not the zombies). Same places in the list, so every road
  // keeps its card draws.
  demolish: { label: 'Demolidor', tip: 'Dano dobrado em barris e portões por 12s', seconds: 12, structure: 2 },
  fury: { label: 'Fúria', tip: '+50% de tiros por 12s', seconds: 12, rate: 1.5 },
  hunter: { label: 'Caça-chefão', tip: 'Guardada até o chefão: +40% de dano nele na luta', boss: 1.4 },
  airstrike: { label: 'Bombardeio', tip: 'Destrói os zumbis à frente', range: 40 },
  reinforce: { label: 'Reforços', tip: '+15% de soldados', share: 0.15, min: 3 },
  // Rare card: never placed by the level, only swapped in by the "Carta rara" upgrade. Dano extra and Fúria at once
  // (it used to add soldiers, but late squads already reach the 300 cap without it).
  elite: { label: 'Elite', tip: '+50% de dano e +50% de tiros por 12s', seconds: 12, damage: 1.5, rate: 1.5, rare: true },
});

// Items bought in the barracks and used with a button during a run (at most `perRun` of each per run).
// The air strike's jet (item and Bombardeio card): it crosses the road from `behind` the squad at `speed`, and each
// zombie in the strip dies when the jet passes over it, with the bombs (the owner asked, 2026-12-23; it was 110, then 66,
// and he found it too fast both times).
export const AIR_STRIKE = deepFreeze({ speed: 45, behind: 8 });
export const ITEMS = deepFreeze({
  // In the boss fight the grenade is thrown at the boss when it is within `bossReach`.
  grenade: { label: 'Granada', tip: 'Explode os zumbis à frente; no chefão, é jogada em cima dele (4% da vida)', cost: 40, perRun: 3, ahead: 11, radius: 5, bossDamage: 0.04, bossReach: 18 },
  airstrike: { label: 'Ataque aéreo', tip: 'Destrói os zumbis da tela e tira 10% da vida do chefão', cost: 90, perRun: 1, range: 45, bossDamage: 0.1 },
  // Speed: a short sprint along the road (not in the boss fight), so a card still on reaches the boss (the owner's
  // idea: the end of a road is often empty).
  speed: { label: 'Velocidade', tip: 'O esquadrão corre 3x mais rápido por 2 segundos (só na estrada). Bom para chegar ao chefão com uma carta ainda ativa', cost: 80, perRun: 1, speed: 3, seconds: 2 },
  medkit: { label: 'Kit médico', tip: 'Recupera metade de todos os soldados perdidos na fase (melhor perto do fim ou no chefão)', cost: 70, perRun: 1, share: 0.5, min: 5 },
});

// Missions. Every day brings DAILY_MISSIONS easy ones (they change at midnight); the challenges are LONG_MISSIONS
// harder ones that stay until done, paying much more; when all of them are done a new, harder series comes.
// Each type: `one`/`many` texts ({n} is the goal), and [goal, reward] for `daily` and `long` (omit to keep it out).
// Long goals grow by `longGrowth` per series after the first, rewards by `longPay`.
export const DAILY_MISSIONS = 3;
export const LONG_MISSIONS = 4;
// Each new series of challenges: goals +`longGrowth` of the first one, prizes the same (the owner found the prizes
// falling behind; they grew +25%), except challenges with a fixed goal, whose prize grows `fixedPay`.
export const MISSION_SERIES = deepFreeze({ longGrowth: 0.5, longPay: 0.5, fixedPay: 0.25 });
export const MISSION_TYPES = deepFreeze({
  kills: { one: 'Mate 1 zumbi', many: 'Mate {n} zumbis', daily: [400, 100], long: [5000, 1200] },
  wins: { one: 'Vença 1 operação', many: 'Vença {n} operações', daily: [3, 120], long: [25, 2000] },
  // Many 3-star wins take long, so this challenge pays much more (the owner found 45 for 3.000 too little).
  stars3: { one: 'Vença 1 operação com 3 estrelas', many: 'Vença {n} operações com 3 estrelas', daily: [2, 120], long: [15, 5000] },
  cards: { one: 'Pegue 1 carta', many: 'Pegue {n} cartas', daily: [5, 80], long: [40, 1000] },
  // Items cost coins that do not scale with the operation, so these pay in full from the start (`fullPay`) and their
  // goal does not grow with the series: they must always pay more than the items they ask for.
  items: { one: 'Use 1 item', many: 'Use {n} itens', daily: [3, 250], long: [40, 3000], fixedGoal: true, fullPay: true },
  dogs: { one: 'Mate 1 cachorro zumbi', many: 'Mate {n} cachorros zumbi', daily: [2, 100], long: [15, 1200] },
  dry: { one: 'Vença 1 fase com cachorro sem pisar em poça', many: 'Vença {n} fases com cachorro sem pisar em poça', daily: [1, 120], long: [5, 1500] },
  vet: { one: 'Mate 1 cachorro antes de ele fazer xixi', many: 'Mate {n} cachorros antes de fazerem xixi', daily: [1, 100], long: [5, 1200] },
  shotgun: { one: 'Vença 1 chefão com a Escopeta 12', many: 'Vença {n} chefões com a Escopeta 12', daily: [1, 150], long: [5, 2000] },
  untouched: { one: 'Vença 1 chefão sem perder soldado para ele', many: 'Vença {n} chefões sem perder soldado para eles', long: [2, 2500] },
  army: { one: 'Chegue ao chefão com 300 soldados', many: 'Chegue ao chefão com 300 soldados {n} vezes', daily: [1, 120], long: [5, 1500] },
  // Its goal does not grow with the series (8 in a row was too much): only the reward does.
  streak: { one: '3 estrelas em 1 fase', many: '3 estrelas em {n} fases seguidas', long: [4, 4000], streak: true, fixedGoal: true },
  modWins: { one: 'Vença 1 operação com 2 regras especiais', many: 'Vença {n} operações com 2 regras especiais', daily: [2, 120], long: [15, 1500] },
});

// Squad looks bought in the barracks (pure decoration).
// Scenery: every THEME_BLOCK operations the road moves on (desert/city, then snow, forest and military base, round and
// round), and each new scenery has a rule of its own, shown on the rules card before the 3-2-1.
export const THEME_BLOCK = 50;
export const THEME_CYCLE = deepFreeze(['classic', 'snow', 'forest', 'base']);
export const THEMES = deepFreeze({
  snow: { label: 'Neve', rule: 'Gelo: o batalhão demora mais para virar', steer: 0.45 },
  forest: { label: 'Floresta', rule: 'Mata fechada: as armas alcançam 15% menos', range: 0.85 },
  base: { label: 'Base militar', rule: 'Campo minado: minas no chão explodem quem passar por cima', mines: { every: 45, radius: 0.55, kills: 8 } },
});

// River stage: an extra stage after operations `first`, `first + every`... (5, 15, 25, 35...), played once each (the one
// after 5 is from 2026-12-22, a break and a prize right after the boss that gets up).
// No boss: the end of the road is the finish. A current sways the squad sideways (up to `push` units each way, in a
// smooth wave of `period` s); hordes are `hordeHp` as tough and red gates take `redGate` of their soldiers; a win pays `pay` times what
// the operation pays. It is meant to be won most of the time (the autopilot with no upgrades wins about 13 in 14).
export const BONUS = deepFreeze({ first: 5, every: 10, pay: 10, hordeHp: 0.4, redGate: 0.5, current: { push: 3, period: 8 } });

// Achievements (medals): kept forever, each unlocked once. `stat` goals add up over runs (`save.stats`), `level` is the
// highest operation won, the others are checked in progress.js (`checkAchievements`). Their count shows on the ranking.
// Each one pays `reward` coins once, when unlocked (medals from before the prizes existed are paid later, once).
export const ACHIEVEMENTS = deepFreeze({
  firstWin: { label: 'Primeira vitória', text: 'Vença uma operação', level: 1, reward: 200 },
  op50: { label: 'Veterano', text: 'Vença a Operação 50', level: 50, reward: 2000 },
  op100: { label: 'Centenário', text: 'Vença a Operação 100', level: 100, reward: 5000 },
  op200: { label: 'Lenda', text: 'Vença a Operação 200', level: 200, reward: 10000 },
  untouched: { label: 'Intocável', text: 'Vença um chefão sem perder soldado para ele', reward: 1500 },
  army: { label: 'Exército completo', text: 'Chegue ao chefão com 300 soldados', reward: 1500 },
  dogs: { label: 'Caçador de cachorros', text: 'Mate 100 cachorros zumbis', stat: 'dogs', goal: 100, reward: 2000 },
  killer: { label: 'Exterminador', text: 'Mate 50.000 zumbis', stat: 'kills', goal: 50000, reward: 4000 },
  cards: { label: 'Mestre das cartas', text: 'Pegue 300 cartas', stat: 'cards', goal: 300, reward: 2000 },
  sailor: { label: 'Marinheiro', text: 'Vença 5 fases bônus no rio', stat: 'river', goal: 5, reward: 1500 },
  perfect: { label: 'Perfeccionista', text: 'Vença 50 operações com 3 estrelas', stat: 'stars3', goal: 50, reward: 5000 },
  wardrobe: { label: 'Colecionador', text: 'Tenha todos os uniformes', reward: 3000 },
  marshal: { label: 'Marechal', text: 'Chegue à patente de Marechal', reward: 10000 },
});
// Totals kept in save.stats: the achievements read some, the ESTATÍSTICAS tab of the barracks shows them all
// (`best` is the biggest squad ever, `seconds` the time played; the ones after stars3 came later and start at zero).
export const ACHIEVEMENT_STATS = deepFreeze(['kills', 'dogs', 'cards', 'river', 'stars3', 'runs', 'wins', 'bosses', 'lost', 'items', 'best', 'seconds', 'dailies']);

// Daily challenge (the owner asked): one operation a day (Brasília time), the same for everyone (operation between minOp
// and maxOp and the weapons drawn from the date), open once `from` operations are won (it was 30 until 2026-12-22: only 3
// of the 9 outside players ever got there, and everybody plays it with the same gear). Any number of tries. A win pays
// the player `playerShare` of a win of that operation (the owner asked) and the rest goes to the day's pot, and when the day is over the 1st of the day's board
// (most soldiers alive at the end) takes the whole pot. At most one win every `potEvery` s per player adds to it.
// Daily challenge score (no shared ceiling, the owner saw everyone stuck at the same soldier count): `kill` per zombie,
// `soldier` per soldier alive at the end, and up to `boss` for a quick boss (minus `bossPerSecond` per second of fight).
// The server refuses scores above `maxScore`.
// `mixFrom`: from that day on the day's hash is scrambled before picking the operation (before it, days next to each
// other fell on nearly the same operation: 117, 116, 115, 114...); earlier days keep the operation they had.
// The survey on the menu (the owner asked in 2026-12-19): asked once per account (a new `id` asks everyone again), to
// whoever has reached Operation `fromLevel` (every account that already played is past it; new ones wait until there);
// it cannot be closed without a choice. Up to `earlyUntil` it adds the owner's note that the start is meant to be easy.
// `textMax`: the optional suggestion.
// Run recorder (src/recorder.js, tools/replay.mjs; the owner asked in 2026-12-19, to calibrate the autopilot on how he
// really plays): only these account ids record their runs (his test account "Charmander"); the server keeps the last
// `keep` of each.
// Since 2026-12-20 every account is recorded (`all`; the owner wants to see how the players play), but the ones in
// `skip` (none: his main account was left out at first, and he asked for it too); `users` is his test account
// (Charmander), recorded first.
export const RECORD = deepFreeze({ all: true, skip: [], users: ['f7b99ee6-08a8-4d91-bf3f-a82a6dca1487'], keep: 100, maxBytes: 900000 });
export const recordsRuns = (id) => !!id && (RECORD.users.includes(id) || (RECORD.all && !RECORD.skip.includes(id)));

// Difficulty being recalibrated with the autopilot that now plays like the owner (2026-12-19), first tried only on his
// test account (RECORD.users; `tuning` of generateLevel/generateBonus, `level.tuning`): a gate that started red reaches
// `redGateCap` only if every shot of the squad lands on it the whole time it is in reach (fullFireRate in sim.js; he turned
// every red gate into +30 in about a second with the strong guns; a cap of 0 and then 1/3 of each shot were tried, and the
// owner did not like either: with 1/3 a -120 stopped at -90), zombies get `zombieHp` times their life and the boss
// `bossHp` times. Everyone else plays without it.
// Each value can also be a list of [from operation, value] steps (see tuningAt).
// A red gate turned this way goes up to at most `redGateShare` of its own size (a -60 up to +15, a -120 up to +30): the
// bigger the risk, the bigger the prize, never for free (the owner chose this in 2026-12-19). Only from Operation 31:
// up to 30 every shot landing still gives +30 (with the share there the pilot won half of Operations 16-30).
export const TUNING = deepFreeze({ next: { redGateCap: 30, redGateShare: [[1, Infinity], [31, 0.25]], redGateFull: 0.97, barrelHorde: { lane: 2.5, floor: 0.5 }, zombieHp: [[1, 1], [31, 1.1], [51, 1.3]], bossHp: [[1, 1], [51, 1.6]] } });
// A TUNING value for operation n: a plain number, or the last [from, value] step reached.
export const tuningAt = (v, n) => (Array.isArray(v) ? v.reduce((cur, [from, x]) => (n >= from ? x : cur), v[0][1]) : v);
// How far a gate can be shot up: GATE_MAX, or, under a tuning, a gate that started red up to its cap and its share.
export function gateTopOf(tuning, n, gate) {
  const T = TUNING[tuning];
  if (!T || gate.start >= 0) return GATE_MAX;
  return Math.min(GATE_MAX, tuningAt(T.redGateCap, n), -gate.start * tuningAt(T.redGateShare ?? Infinity, n));
}

// A new `id` asks everyone again; `afterWins` waits for that many operations won after the player first sees it (the
// second round, 2026-12-21, asks how the new difficulty feels after 10 operations with it).
// Since 2026-12-25 the survey comes back every 20 operations won (`every`; the owner asked).
export const SURVEY = deepFreeze({ id: '2026-12-25', fromLevel: 5, every: 20, earlyUntil: 10, textMax: 500,
  choices: [['easy', 'ESTÁ FÁCIL'], ['ok', 'ESTÁ BOM'], ['hard', 'ESTÁ DIFÍCIL']] });

// `reserveFrom`: from this day on soldiers past 300 wait in a reserve in the daily (see refillFromReserve in sim.js).
export const DAILY = deepFreeze({ from: 10, reserveFrom: '2026-12-28', minOp: 40, maxOp: 160, mixFrom: '2026-12-18', potEvery: 30, playerShare: 0.3,
  points: { kill: 1, soldier: 10, boss: 600, bossPerSecond: 10 }, maxScore: 50000,
  // From `varietyFrom` on (the owner asked, 2026-12-18) each day also draws, apart from the operation: the scene (any
  // land one), the boss (any of the six), two weapons of `weapons` plus Sniper or Escopeta beside the first, the
  // modifiers (as many as the operation would have) and the war dog's specialization (lent to everyone that day).
  // Scene and boss never repeat the day before. Earlier days keep the phase they had.
  varietyFrom: '2026-12-19', themes: ['desert', 'city', 'snow', 'forest', 'base'], weapons: ['bazooka', 'ak47', 'minigun', 'flame', 'laser'] });

// Weekly championship of the daily challenge (the owner asked, 2026-12-18; see src/champ.js): points by each day's final
// place (1st to 5th, then 6th-10th, 11th-20th and anyone else who won the day), the best `best` days count. The top
// three get `prizes` coins, fixed (the owner chose them over prizes that grew with each winner's operation).
// The weekly board (operations won in the week) pays its top three when the week closes, from the week of `from` on
// (the owner asked, 2026-12-22). Everybody competes, his own accounts too (WEEK_SKIP in api/_rank.js is empty).
export const WEEK_PRIZE = deepFreeze({ from: '2026-12-21', prizes: [30000, 20000, 10000] });
export const CHAMP = deepFreeze({ points: [100, 85, 70, 60, 50], top10: 40, top20: 25, rest: 10, best: 4, prizes: [30000, 20000, 10000] });

// Items cost more from operation `from` on: +`perLevel` of the base price per operation past it (x1.5 at 200, x2 at
// 300; the owner found them too cheap up there at +1% and then a bit too dear, so half of it). The item missions pay more along with them.
export const ITEM_PRICE = deepFreeze({ from: 100, perLevel: 0.005 });

// War dog: a pet bought once in the barracks (the owner asked). It runs beside the squad and bites the nearest zombie
// within `range` ahead every `every` s, as hard as `soldiers` soldiers firing the squad's weapon. Not on the river.
// `bossShare`: in the boss fight, with no zombie to bite, it bites the boss for that share of its life (the owner asked).
export const PET = deepFreeze({ label: 'Cão de guerra', nameMax: 14, cost: 15000, range: 10, every: 0.6, soldiers: 12, side: 1.2, bossShare: 0.015 });

// War dog specializations (the owner asked, 2026-12-18): one equipped at a time, switched for free between runs.
// Ataque comes with the dog (and is given to everyone who already had it); the others cost `cost` each.
// attack: bites zombies `damage` times as hard, special zombies first (`prefers`), and the boss for `bossShare` a bite.
// rescue: for every `every` soldiers lost in the run, `back` come back (up to the cap; they count again when they die).
// sniffer: marks mines and puddles within `mark` ahead; every `every` s it runs to the nearest one within `reach` ahead
//   and makes it harmless; in about `findChance` of the runs it finds something on the road (between `findFrom` and
//   `findTo` of it): coins (`findCoins` of a one-star win of the operation) half the time, else an item.
// guard: stops the first `bites` bites of the boss dogs, and holds a guard, ready again `every` s after it is used,
//   that stops one blast (bomb zombie), mine or puddle.
export const PET_SPECS = deepFreeze({
  attack: { label: 'Ataque', cost: 0, damage: 1.5, bossShare: 0.0225, prefers: ['dog', 'bomber', 'spitter', 'bat', 'shield', 'brute', 'fatty'],
    tip: 'Morde mais forte e vai primeiro nos zumbis especiais.', perks: ['+50% de dano nos zumbis', 'Prioriza cachorros zumbis, zumbis-bomba, cuspidores e outros especiais', 'Cada mordida no chefão tira 2,25% da vida dele'] },
  rescue: { label: 'Resgate', cost: 5000, every: 20, back: 5,
    tip: 'Traz soldados feridos de volta para o batalhão.', perks: ['A cada 20 soldados perdidos, 5 voltam', 'Nunca passa de 300 soldados', 'Continua mordendo zumbis e chefão'] },
  sniffer: { label: 'Farejador', cost: 5000, mark: 30, reach: 12, oneIn: 2, findChance: 0.5, findFrom: 0.2, findTo: 0.85, findCoins: 0.2,
    tip: 'Fareja minas e poças e acha recompensas pelo caminho.', perks: ['Marca minas e poças radioativas antes de você chegar', 'Desarma metade das minas e poças: uma sim, outra não', 'Em metade das operações acha moedas ou um item (não vale no desafio do dia)'] },
  guard: { label: 'Guarda', cost: 5000, bites: 3, every: 15,
    tip: 'Protege o batalhão de mordidas e explosões.', perks: ['Bloqueia as 3 primeiras mordidas dos cachorros do chefão', 'A cada 15 s, segura uma explosão, mina ou poça', 'O escudo azul em volta dele mostra quando está pronto'] },
});

// Weekend events: on Saturday and Sunday one of these holds for everyone, a different one each weekend in turn
// (eventFor in progress.js; the owner asked for weekend events).
export const WEEKEND_EVENTS = deepFreeze({
  doubleCoins: { label: 'Moedas em dobro', text: 'Toda partida paga o dobro de moedas.', coins: 2 },
  headStart: { label: 'Reforço inicial', text: 'O batalhão começa a operação com 15 soldados a mais.', soldiers: 15 },
  longCards: { label: 'Cartas turbinadas', text: 'Os bônus das cartas duram o dobro do tempo.', cardTime: 2 },
});

// Holiday events, on fixed dates (MM-DD, local), over any weekday and ahead of the weekend ones; kept apart from
// WEEKEND_EVENTS so the weekend rotation does not change. New Year (the owner asked, 2026-12-30): double coins, fireworks
// in the sky and on every explosion, party hats on the zombies, and the first operation won on Jan 1 pays `firstWin`.
export const HOLIDAYS = deepFreeze({
  newYear: { label: 'Ano Novo', text: 'Moedas em dobro, fogos no céu e zumbis de chapéu de festa. A primeira operação vencida em 1º de janeiro vale 2.027 moedas a mais.', days: ['12-31', '01-01'], coins: 2, party: true, firstWin: { day: '01-01', coins: 2027 } },
});

// Chest opened after every operation won with 3 stars: half the time coins (one to two times a 1-star win of that
// operation), otherwise one item at random (sometimes two).
export const CHEST = deepFreeze({ coinsChance: 0.5, coins: [1, 2], twoItems: 0.3 });

// Prize for days in a row: the first open of each day gives that day's prize (coins grow with the operation, like the
// missions; items are always whole). Missing a day starts over at day 1; after day 7 it starts over too.
export const STREAK = deepFreeze([
  { coins: 50 },
  { coins: 80 },
  { items: { grenade: 2 } },
  { coins: 150 },
  { coins: 300 },
  { coins: 200, items: { medkit: 1 } },
  { coins: 600, items: { airstrike: 1 } },
]);

export const SKINS = deepFreeze({
  blue: { label: 'Azul', cost: 0, uniform: 0x2f6fde, pants: 0x23407a, helmet: 0x1d3f7a, pack: 0x274f9e },
  camo: { label: 'Camuflado', cost: 1000, uniform: 0x5b6b34, pants: 0x3f4a24, helmet: 0x4a5a2a, pack: 0x6b5a34 },
  desert: { label: 'Deserto', cost: 1000, uniform: 0xc8a46a, pants: 0x9c7c4a, helmet: 0xb08d55, pack: 0x8a6d40 },
  black: { label: 'Forças especiais', cost: 1600, uniform: 0x2a2d33, pants: 0x1b1d21, helmet: 0x15171b, pack: 0x33373f },
  red: { label: 'Vermelho', cost: 1600, uniform: 0xc0392b, pants: 0x7a2018, helmet: 0x8e2a20, pack: 0x9c2f24 },
  gold: { label: 'Dourado', cost: 6000, uniform: 0xe0b23a, pants: 0x9c7a1f, helmet: 0xf2c94c, pack: 0xb8901f },
  // Prizes of the season pass (`pass`: the month): never for sale, only for who reaches level 30 that month.
  arctic: { label: 'Camuflado Ártico', cost: 0, pass: '2027-01', uniform: 0xdfe6ec, pants: 0x8e9aa6, helmet: 0xeef3f7, pack: 0xc9d3dc },
});

// Season pass (the owner asked, 2026-12-25): every Brasília month, 30 levels of `perLevel` points each, starting over
// on the 1st. Points: a won operation (normal or river) and its stars, each mission done, and the daily challenge won
// (once a day). Every level pays coins (`coins` x a 3-star win of the player's operation: 232 on Operation 120), except the ones with `items`
// and the looks of the month (`seasons`): level 10 the dog, 20 the shots, 30 the uniform, kept for good. Calibrated so
// about 20 minutes a day (12 wins, 3 daily missions, the challenge) end it in the month.
export const PASS = deepFreeze({
  from: '2027-01', levels: 30, perLevel: 250, coins: 2,
  xp: { win: 10, star: 5, dailyMission: 25, longMission: 100, dailyWin: 20 },
  items: { 5: { grenade: 3 }, 15: { airstrike: 1, medkit: 1 }, 25: { speed: 2 } },
  seasons: {
    '2027-01': { name: 'Inverno', skin: 'arctic', perks: { 10: 'pet:arctic', 20: 'shots:ice' } },
  },
  gear: { 'pet:arctic': 'Cão ártico', 'shots:ice': 'Tiros de gelo' },
});
