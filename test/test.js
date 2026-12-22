// Runs Code.gs against a small in-memory stand-in for Google Sheets.
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const sheets = {};
const makeSheet = () => ({
  rows: [], cols: 26,
  getMaxColumns() { return this.cols; },
  insertColumnsAfter(_, n) { this.cols += n; },
  setFrozenRows() {}, setFrozenColumns() {},
  getLastRow() { return this.rows.length; },
  getRange(r, c, h, w) {
    assert(c + w - 1 <= this.cols, "range is outside the sheet");
    return {
      setValues: (v) => { assert.equal(v[0].length, w); this.rows[r - 1] = v[0]; },
      getValues: () => this.rows.slice(r - 1, r - 1 + h).map((x) => x.slice(c - 1, c - 1 + w)),
    };
  },
});
const book = { getSheetByName: (n) => sheets[n], insertSheet: (n) => (sheets[n] = makeSheet()) };
let now = Date.parse("2026-12-23T12:00:00-05:00");
class FakeDate extends Date { constructor(...a) { a.length ? super(...a) : super(now); } }
const gs = vm.createContext({
  Date: FakeDate,
  SpreadsheetApp: { getActiveSpreadsheet: () => book, flush() {} },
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
now = Date.parse(site.window.POOL_CONFIG.deadline);
assert.match(post(good()).error, /closed/);
console.log("All checks passed");
