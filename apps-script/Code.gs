// Receives entries from the website and writes them to this Google Sheet.
// Setup steps are in README.md.

// Entries sent after this time are refused. Keep it the same as in config.js.
const DEADLINE = "2026-12-24T20:15:00-05:00";

const TIERS = [
  { min: 10, max: 16, games: [["Patriots", "Jets"], ["Titans", "Raiders"], ["49ers", "Chiefs"], ["Bills", "Broncos"], ["Browns", "Ravens"], ["Panthers", "Steelers"], ["Buccaneers", "Falcons"]] },
  { min: 6, max: 9, games: [["Packers", "Bears"], ["Chargers", "Dolphins"], ["Rams", "Seahawks"], ["Jaguars", "Cowboys"]] },
  { min: 1, max: 5, games: [["Commanders", "Vikings"], ["Texans", "Eagles"], ["Cardinals", "Saints"], ["Bengals", "Colts"], ["Giants", "Lions"]] },
];
const GAMES = TIERS.flatMap((t) => t.games.map((teams) => ({ teams, min: t.min, max: t.max })));
const HEADER = ["Name", ...GAMES.flatMap((g) => g.teams), "Points (136)", "Tiebreaker: Giants - Lions total", "Submitted"];

function doPost(e) {
  let entry;
  try {
    entry = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ ok: false, error: "The entry couldn't be read. Reload the page and try again." });
  }
  const now = new Date();
  if (now >= new Date(DEADLINE)) return reply({ ok: false, error: "Entries are closed. The deadline has passed." });
  const error = validate(entry);
  if (error) return reply({ ok: false, error });

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
  } catch (err) {
    return reply({ ok: false, error: "The pool is busy. Wait a moment and submit again." });
  }
  try {
    const name = entry.name.trim().replace(/\s+/g, " ");
    const row = [name];
    let total = 0;
    GAMES.forEach((g, i) => {
      const pick = entry.picks[i];
      total += pick.points;
      g.teams.forEach((team) => row.push(team === pick.team ? pick.points : ""));
    });
    row.push(total, entry.tiebreaker, now);

    // "All submissions" keeps every version; "Entries" has one row per person.
    const log = tab("All submissions");
    write(log, log.getLastRow() + 1, row);

    const entries = tab("Entries");
    const last = entries.getLastRow();
    const names = last > 1 ? entries.getRange(2, 1, last - 1, 1).getValues() : [];
    const at = names.findIndex((r) => key(r[0]) === key(name));
    write(entries, at >= 0 ? at + 2 : last + 1, row);
    SpreadsheetApp.flush();
    return reply({ ok: true, updated: at >= 0 });
  } finally {
    lock.releaseLock();
  }
}

function validate(entry) {
  if (!entry || typeof entry.name !== "string") return "Enter your name.";
  // Must start with a letter, so a name can never be read as a formula.
  if (!/^\p{L}[\p{L}\p{M}\d .,'’&\/\-]{0,39}$/u.test(entry.name.trim())) return "Use only letters, numbers and simple punctuation in your name.";
  if (!Number.isInteger(entry.tiebreaker) || entry.tiebreaker < 0 || entry.tiebreaker > 999) return "Enter a whole number for the tiebreaker.";
  if (!Array.isArray(entry.picks) || entry.picks.length !== GAMES.length) return "Pick a team in all 16 games.";
  const used = new Set();
  for (let i = 0; i < GAMES.length; i++) {
    const g = GAMES[i], pick = entry.picks[i], label = g.teams.join(" at ");
    if (!pick || !g.teams.includes(pick.team)) return "Pick a team for " + label + ".";
    if (!Number.isInteger(pick.points) || pick.points < g.min || pick.points > g.max) return "Use " + g.min + " to " + g.max + " points for " + label + ".";
    if (used.has(pick.points)) return "You used " + pick.points + " points more than once.";
    used.add(pick.points);
  }
  return "";
}

function key(name) {
  return String(name).toLowerCase().replace(/[^\p{L}\d]/gu, "");
}

function write(sheet, rowNumber, row) {
  sheet.getRange(rowNumber, 1, 1, row.length).setValues([row]);
}

function tab(name) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = book.getSheetByName(name);
  if (!sheet) {
    sheet = book.insertSheet(name);
    // The default tab has 26 columns, fewer than an entry needs.
    if (sheet.getMaxColumns() < HEADER.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), HEADER.length - sheet.getMaxColumns());
    write(sheet, 1, HEADER);
    sheet.setFrozenRows(1);
    sheet.setFrozenColumns(1);
  }
  return sheet;
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// Run this once from the editor. It creates the tabs and asks for permission.
function setup() {
  tab("Entries");
  tab("All submissions");
}
