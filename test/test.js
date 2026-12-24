// Runs Code.gs against a small in-memory stand-in for Google Sheets.
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const sheets = {};
const makeSheet = () => ({
  rows: [], cols: 26,
  getMaxColumns() { return this.cols; },
  insertColumnsAfter(_, n) { this.cols += n; },
  setFrozenRows() {}, setFrozenColumns() {}, setColumnWidth() {},
  getDataRange() { return this.getRange(1, 1, this.rows.length, this.getLastColumn()); },
  getLastRow() { return this.rows.length; },
  getLastColumn() { return Math.max(...this.rows.map((r) => r.length)); },
  getRange(r, c, h, w) {
    assert(c + w - 1 <= this.cols, "range is outside the sheet");
    return {
      setValues: (v) => { assert.equal(v.length, h); v.forEach((row, k) => { assert.equal(row.length, w); const to = (this.rows[r - 1 + k] ||= []); while (to.length < c - 1) to.push(""); to.splice(c - 1, w, ...row); }); },
      setBackground: (color) => { (this.colors ||= {})[r] = color; },
      setDataValidation: (rule) => { this.rules = [...(this.rules || []), rule]; },
      getValues: () => this.rows.slice(r - 1, r - 1 + h).map((x) => Array.from({ length: w }, (_, k) => x[c - 1 + k] ?? "")),
    };
  },
});
const rule = { requireValueInList(list) { return { setAllowInvalid: () => ({ build: () => list }) }; } };
const mail = [];
let mailWorks = true;
const book = { getUrl: () => "https://sheet.test", getSheetByName: (n) => sheets[n], insertSheet: (n) => (sheets[n] = makeSheet()) };
let now = Date.parse("2026-12-23T12:00:00-05:00");
class FakeDate extends Date { constructor(...a) { a.length ? super(...a) : super(now); } }
const gs = vm.createContext({
  Date: FakeDate,
  SpreadsheetApp: { getActiveSpreadsheet: () => book, newDataValidation: () => rule, flush() {} },
  console: { log() {}, error() {} },
  Session: { getEffectiveUser: () => ({ getEmail: () => "owner@test" }) },
  MailApp: { sendEmail: (...a) => { if (!mailWorks) throw new Error("no permission"); mail.push(a); } },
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
const SAVED = { ok: true, updated: false, duplicate: false }, UPDATED = { ok: true, updated: true, duplicate: false }, FLAGGED = { ok: true, updated: false, duplicate: true };
const id = (c) => c.repeat(32);
const sheet = () => sheets.Entries.rows;
const flag = (r) => sheet()[r][36];

// A sheet made by the first version of the script: no Flag or ID column, plus a column added by hand.
sheets.Entries = Object.assign(makeSheet(), { cols: 37 });
sheets.Entries.rows = [[...vm.runInContext("HEADER", gs)]];
assert.deepEqual(post({ ...good(), id: id("a") }), SAVED);
assert.equal(sheet()[1][33], 136);
assert.deepEqual([sheet()[0][36], sheet()[0][37], sheet()[1][37]], ["Flag", "Entry ID", id("a")]);

// The same browser can change its own entry.
assert.deepEqual(post({ ...good(), id: id("a"), tiebreaker: 50 }), UPDATED);
assert.equal(sheet().length, 2);
assert.equal(sheet()[1][34], 50);
assert.equal(sheets["All submissions"].rows.length, 3);

// Anyone else with the same name is flagged, and the first entry is untouched.
const first = JSON.stringify(sheet()[1]);
for (const other of [{ id: id("b") }, {}, { id: "=bad" }]) {
  mail.length = 0;
  assert.deepEqual(post({ ...good(), name: " test sr ", tiebreaker: 33, ...other }), FLAGGED);
  assert.equal(JSON.stringify(sheet()[1]), first);
  assert.equal(mail.length, 1);
}
assert.deepEqual([mail[0][0], /row 5 /.test(mail[0][2]), /33|Patriots/.test(mail[0][2])], ["owner@test", true, false]);
assert.equal(sheet().length, 5);
assert.match(flag(2), /SAME NAME/);
assert.equal(sheets.Entries.colors[3], "#ffe08a");
sheet().splice(3, 2); // the owner deletes two of them

// Editing a flagged entry keeps it flagged without another email; the original can still be edited.
mail.length = 0;
assert.deepEqual(post({ ...good(), name: "test sr", id: id("b"), tiebreaker: 34 }), { ok: true, updated: true, duplicate: true });
assert.deepEqual(post({ ...good(), id: id("a"), tiebreaker: 50 }), UPDATED);
assert.equal(flag(1), "");
// The player gives a flagged entry a new name, which clears the flag.
assert.deepEqual(post({ ...good(), name: "Test S", id: id("b") }), UPDATED);
assert.deepEqual([sheet()[2][0], flag(2), sheets.Entries.colors[3], mail.length], ["Test S", "", null, 0]);
// Or the owner renames it in the sheet, and later edits from the player keep that name.
assert.deepEqual(post({ ...good(), name: "Test Sr.", id: id("c") }), FLAGGED);
sheet()[3][0] = "Test Cousin";
assert.deepEqual(post({ ...good(), name: "Test Sr.", id: id("c"), tiebreaker: 41 }), UPDATED);
assert.equal(flag(3), "");
assert.deepEqual([sheet()[3][0], sheet()[3][34]], ["Test Cousin", 41]);
sheet().splice(2, 2);

// If the email can't be sent, the entry is still saved and flagged.
mailWorks = false;
assert.deepEqual(post({ ...good(), name: "TEST SR", id: id("d"), tiebreaker: 60 }), FLAGGED);
assert.deepEqual(post({ ...good(), name: "Test Jr.", id: id("e") }), SAVED);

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
assert.deepEqual(out.entries.map((e) => [e.name, e.tiebreaker]), [["Test Sr.", 50], ["Test Jr.", 48]]);
assert.deepEqual(out.waiting, ["TEST SR"], "a repeated name is held back, and the first one counts");
assert.deepEqual(out.entries[0].picks, plain(good().picks));
assert.deepEqual([out.winners.length, out.winners.filter(Boolean).length, out.total], [16, 0, null], "works without a Results tab");
const before = JSON.stringify(sheets.Entries.rows);
gs.setup(); gs.setup();
assert.equal(JSON.stringify(sheets.Entries.rows), before, "setup leaves entries alone");
assert.equal(sheets.Results.rules.length, 16);
sheets.Results.rows[1][1] = "Jets"; sheets.Results.rows[16][1] = "Tie"; sheets.Results.rows[17][1] = 51;
sheets.Entries.rows[1][1] = ""; // a pick erased by hand
sheets.Entries.rows.splice(2, 1); // the repeat is deleted
sheets.Entries.rows.push(sheets.Entries.rows[1].map(() => "")); // an empty row
out = get();
assert.deepEqual([out.winners[0], out.winners[1], out.winners[15], out.total], ["Jets", null, "Tie", 51]);
assert.equal(out.entries.length, 2);
assert.deepEqual(out.waiting, []);
assert.equal(out.entries[0].picks[0], null);
assert.match(post(good()).error, /closed/);
console.log("All checks passed");
