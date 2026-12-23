// Runs Code.gs against a small in-memory stand-in for Google Sheets.
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const sheets = {};
const makeSheet = () => ({
  rows: [], cols: 26,
  getMaxColumns() { return this.cols; },
  insertColumnsAfter(_, n) { this.cols += n; },
  setFrozenRows() {}, setFrozenColumns() {}, setColumnWidth() {},
  getDataRange() { return { getValues: () => this.rows.map((r) => r.slice()) }; },
  getLastRow() { return this.rows.length; },
  getRange(r, c, h, w) {
    assert(c + w - 1 <= this.cols, "range is outside the sheet");
    return {
      setValues: (v) => { assert.equal(v.length, h); v.forEach((row, k) => { assert.equal(row.length, w); this.rows[r - 1 + k] = row; }); },
      setDataValidation: (rule) => { this.rules = [...(this.rules || []), rule]; },
      getValues: () => this.rows.slice(r - 1, r - 1 + h).map((x) => x.slice(c - 1, c - 1 + w)),
    };
  },
});
const rule = { requireValueInList(list) { return { setAllowInvalid: () => ({ build: () => list }) }; } };
const book = { getSheetByName: (n) => sheets[n], insertSheet: (n) => (sheets[n] = makeSheet()) };
let now = Date.parse("2026-12-23T12:00:00-05:00");
class FakeDate extends Date { constructor(...a) { a.length ? super(...a) : super(now); } }
const gs = vm.createContext({
  Date: FakeDate,
  SpreadsheetApp: { getActiveSpreadsheet: () => book, newDataValidation: () => rule, flush() {} },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { MimeType: {}, createTextOutput: (t) => ({ setMimeType: () => t }) },
});
vm.runInContext(read("apps-script/Code.gs"), gs);
const site = { window: {} };
vm.runInNewContext(read("games.js") + read("config.js"), site);

const plain = (x) => JSON.parse(JSON.stringify(x));
assert.deepEqual(plain(vm.runInContext("TIERS", gs)),
  plain(site.window.POOL_TIERS.map((t) => ({ min: t.min, max: t.max, games: t.games.map((g) => g.slice(0, 2)) }))));
assert.equal(vm.runInContext("DEADLINE", gs), site.window.POOL_CONFIG.deadline);

for (const team of site.window.POOL_TIERS.flatMap((t) => t.games.flatMap((g) => g.slice(0, 2)))) {
  assert.equal((site.window.TEAM_COLORS[team] || []).filter((c) => /^#[0-9A-F]{6}$/.test(c)).length, 2, `${team} needs two colors`);
}

// Every kickoff is a real time, and entries close at the first one.
const kickoffs = site.window.POOL_TIERS.flatMap((t) => t.games.map((g) => g[4])).sort();
kickoffs.forEach((k) => assert(!Number.isNaN(Date.parse(k)), `bad kickoff ${k}`));
assert.equal(`${kickoffs[0]}:00-05:00`, site.window.POOL_CONFIG.deadline);

const post = (x) => JSON.parse(gs.doPost({ postData: { contents: typeof x === "string" ? x : JSON.stringify(x) } }));
const good = () => ({
  name: "Test Sr.", tiebreaker: 48,
  picks: site.window.POOL_TIERS.flatMap((t) => t.games.map((g, i) => ({ team: g[i % 2], points: t.max - i }))),
});
assert.deepEqual(post(good()), { ok: true, updated: false });
assert.equal(sheets.Entries.rows[1][33], 136);
assert.deepEqual(post({ ...good(), name: " test sr ", tiebreaker: 50 }), { ok: true, updated: true });
assert.equal(sheets.Entries.rows.length, 2);
assert.equal(sheets.Entries.rows[1][34], 50);
assert.equal(sheets["All submissions"].rows.length, 3);
assert.deepEqual(post({ ...good(), name: "Test Jr." }), { ok: true, updated: false });

const bad = (change) => { const e = good(); change(e); assert.equal(post(e).ok, false); };
bad((e) => { e.name = "=IMPORTXML(1)"; });
bad((e) => { e.name = ""; });
bad((e) => { e.tiebreaker = 1.5; });
bad((e) => { e.picks.pop(); });
bad((e) => { e.picks[0].team = "Lions"; });
bad((e) => { e.picks[0].points = 15; });
bad((e) => { e.picks[0].points = 9; });
assert.equal(post("not json").ok, false);

// Reading entries back for the standings page.
const get = () => JSON.parse(gs.doGet());
for (const time of ["2026-12-23T12:00:00-05:00", "2026-12-24T20:14:59.999-05:00"]) {
  now = Date.parse(time);
  assert.equal(gs.doGet({ parameter: { all: "1", deadline: "2020-01-01" } }), '{"ok":true,"open":true}', "no names or picks leave the sheet before the deadline");
}
now = Date.parse(site.window.POOL_CONFIG.deadline);
let out = get();
assert.deepEqual(out.entries.map((e) => [e.name, e.tiebreaker]), [["test sr", 50], ["Test Jr.", 48]]);
assert.deepEqual(out.entries[0].picks, plain(good().picks));
assert.deepEqual([out.winners.length, out.winners.filter(Boolean).length, out.total], [16, 0, null], "works without a Results tab");
const before = JSON.stringify(sheets.Entries.rows);
gs.setup(); gs.setup();
assert.equal(JSON.stringify(sheets.Entries.rows), before, "setup leaves entries alone");
assert.equal(sheets.Results.rules.length, 16);
sheets.Results.rows[1][1] = "Jets"; sheets.Results.rows[16][1] = "Tie"; sheets.Results.rows[17][1] = 51;
sheets.Entries.rows[1][1] = ""; // a pick erased by hand
sheets.Entries.rows.push(sheets.Entries.rows[1].map(() => "")); // an empty row
out = get();
assert.deepEqual([out.winners[0], out.winners[1], out.winners[15], out.total], ["Jets", null, "Tie", 51]);
assert.equal(out.entries.length, 2);
assert.equal(out.entries[0].picks[0], null);
assert.match(post(good()).error, /closed/);
console.log("All checks passed");
