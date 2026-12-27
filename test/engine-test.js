// Checks engine.js against a slow, obvious version that plays out every outcome one at a time.
const path = require("path"), fs = require("fs"), vm = require("vm"), assert = require("assert");
const { analyze, leaders, tieRanges, homeChance } = require("../engine.js");
const site = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "games.js"), "utf8"), site);
const tiers = site.window.POOL_TIERS;
const lines = site.window.MONEY_LINES;
const games = tiers.flatMap((t) => t.games.map(([a, h, fav, line]) => ({ teams: [a, h], fav, line, odds: lines[a] && lines[h] ? [lines[a], lines[h]] : null })));

// Moneylines: every name is a real team, both teams of a game are listed, and the favorite matches the spread.
const teams = games.flatMap((g) => g.teams);
for (const team of Object.keys(lines)) assert(teams.includes(team), `${team} isn't in this pool`);
for (const g of games) {
  assert.equal(Boolean(lines[g.teams[0]]), Boolean(lines[g.teams[1]]), `${g.teams.join(" at ")} needs both moneylines`);
  assert.equal(homeChance(g) > 0.5, g.fav === g.teams[1], `${g.teams.join(" at ")} has the wrong favorite`);
}
// -200 is 2/3 and +170 is 10/27, so the home favorite's fair share is 9/14.
assert(Math.abs(homeChance({ odds: [170, -200] }) - 9 / 14) < 1e-12);
assert(Math.abs(homeChance({ odds: [170, -200] }) + homeChance({ odds: [-200, 170] }) - 1) < 1e-12);
assert(Math.abs(homeChance({ teams: ["A", "B"], fav: "B", line: 3 }) - 0.5879) < 0.001);
// Live odds come first, and a game that isn't final is never a sure thing.
assert.equal(homeChance({ odds: [170, -200], live: 0.25 }), 0.25);
assert.deepEqual([0, 1].map((live) => homeChance({ odds: [170, -200], live })), [0.001, 0.999]);
assert.equal(homeChance({ odds: [170, -200], live: null }), homeChance({ odds: [170, -200] }));

let seed = 7;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const makeEntry = (k) => ({
  name: `P${k}`, tiebreaker: 40 + Math.floor(rand() * 8),
  picks: tiers.flatMap((t) => {
    const nums = t.games.map((_, i) => t.max - i).sort(() => rand() - 0.5);
    return t.games.map((g, i) => ({ team: g[rand() < 0.5 ? 0 : 1], points: nums[i] }));
  }),
});
const near = (a, b, what) => assert(Math.abs(a - b) < 1e-9, `${what}: ${a} vs ${b}`);

function slow(entries, results, total) {
  const open = results.flatMap((r, i) => (r === null ? [i] : []));
  const chance = entries.map(() => 0), can = entries.map(() => 0);
  const weights = []; let sum = 0;
  for (let t = 0; t <= 150; t++) { const w = Math.exp(-(((t - 50) / 13.5) ** 2) / 2); weights.push(w); sum += w; }
  for (let mask = 0; mask < 2 ** open.length; mask++) {
    const full = results.slice(); let p = 1;
    open.forEach((i, b) => { const s = Math.floor(mask / 2 ** b) % 2; full[i] = games[i].teams[s]; p *= s ? homeChance(games[i]) : 1 - homeChance(games[i]); });
    const pts = entries.map((e) => e.picks.reduce((a, x, i) => a + (x.team === full[i] ? x.points : 0), 0));
    const tied = pts.flatMap((x, e) => (x === Math.max(...pts) ? [e] : []));
    const got = new Set();
    const settle = (t, w) => {
      const miss = tied.map((e) => Math.abs(entries[e].tiebreaker - t)), best = Math.min(...miss), who = tied.filter((_, k) => miss[k] === best);
      who.forEach((e) => { chance[e] += (p * w) / who.length; got.add(e); });
    };
    if (total !== null) settle(total, 1); else weights.forEach((w, t) => settle(t, w / sum));
    got.forEach((e) => can[e]++);
  }
  return { chance, can };
}

for (const [openCount, total] of [[0, null], [0, 44], [1, null], [4, null], [5, 43], [9, null]]) {
  const entries = Array.from({ length: 12 }, (_, k) => makeEntry(k));
  entries.push({ ...entries[0], name: "same picks", tiebreaker: entries[0].tiebreaker + 3 }); // forces ties
  const results = games.map((g, i) => (i < openCount ? null : i === 15 ? "TIE" : g.teams[rand() < 0.5 ? 0 : 1]));
  const a = analyze(games, entries, results, total), b = slow(entries, results, total);
  near(a.chance.reduce((x, y) => x + y), 1, "chances add up to 1");
  entries.forEach((_, e) => {
    near(a.chance[e], b.chance[e], `chance of ${e} with ${openCount} open`);
    assert.equal(a.wins[e] + a.maybe[e], b.can[e]);
    // The suggested path must really lead to a win, using their own tiebreaker guess.
    const p = a.bestPath(e);
    assert.equal(p === null, b.can[e] === 0);
    if (p) assert(leaders(entries, analyze(games, entries, p, total).points, total ?? entries[e].tiebreaker).winners.includes(e));
    // "Must have" means the other result leaves no way to win, and the chances given each result are right.
    for (const step of a.paths(e)) {
      const flip = (team) => results.map((r, i) => (i === step.game ? team : r));
      const other = games[step.game].teams.find((t) => t !== step.team);
      assert.equal(step.must, slow(entries, flip(other), total).can[e] === 0);
      if (openCount < 9) near(step.chance, slow(entries, flip(step.team), total).chance[e], "chance given a result");
    }
  });
}

// Tiebreaker: closest either way, equal misses split.
const guess = (...t) => t.map((tiebreaker, k) => ({ name: `G${k}`, tiebreaker, picks: [] }));
assert.deepEqual(leaders(guess(45, 51), [90, 90], 47).winners, [0]);
assert.deepEqual(leaders(guess(45, 51), [90, 90], 49).winners, [1]);
assert.deepEqual(leaders(guess(45, 51), [90, 90], 48).winners, [0, 1]);
assert.deepEqual(leaders(guess(45, 51), [90, 91], 45).winners, [1]);
assert.equal(leaders(guess(45, 51), [90, 90], null).winners, null);
assert.deepEqual(tieRanges(guess(45, 51), [0, 1]), [{ from: 0, to: 47, winners: [0] }, { from: 48, to: 48, winners: [0, 1] }, { from: 49, to: 150, winners: [1] }]);

const entries = Array.from({ length: 20 }, (_, k) => makeEntry(k)), start = process.hrtime.bigint();
analyze(games, entries, games.map(() => null), null);
console.log(`Engine checks passed. All 65,536 outcomes for 20 people took ${Number((process.hrtime.bigint() - start) / 1000000n)} ms`);
