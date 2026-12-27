// Plays out the rest of the regular season many times and writes how often each team lands in each seed to ../odds.js.
// Run it with: node playoffs/tools/odds.js
// Results and betting lines come from nflverse, with the latest final scores from ESPN. A game with no moneyline yet uses its spread. A game with neither
// uses team ratings worked out from the spreads of the last several weeks.
const { execFileSync } = require("child_process"), fs = require("fs"), path = require("path");
const { seeder, TEAMS } = require("./seeds.js");
const RUNS = 50000, RATING_WEEKS = 8, HOME_EDGE = 1.5;
const NAMES = {
  ARI: "Cardinals", ATL: "Falcons", BAL: "Ravens", BUF: "Bills", CAR: "Panthers", CHI: "Bears", CIN: "Bengals", CLE: "Browns", DAL: "Cowboys", DEN: "Broncos", DET: "Lions",
  GB: "Packers", HOU: "Texans", IND: "Colts", JAX: "Jaguars", KC: "Chiefs", LA: "Rams", LAC: "Chargers", LV: "Raiders", MIA: "Dolphins", MIN: "Vikings", NE: "Patriots", NO: "Saints",
  NYG: "Giants", NYJ: "Jets", PHI: "Eagles", PIT: "Steelers", SEA: "Seahawks", SF: "49ers", TB: "Buccaneers", TEN: "Titans", WAS: "Commanders",
};

const get = (url) => execFileSync("curl", ["-sSfL", url], { encoding: "utf8", maxBuffer: 1e8 });
const csv = get("https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv");
const [head, ...lines] = csv.trim().split("\n").map((line) => line.split(","));
const number = (text) => (text === "" || text === undefined ? null : Number(text));
const rows = lines.map((line) => Object.fromEntries(head.map((key, i) => [key, line[i]])));
const season = Math.max(...rows.map((g) => Number(g.season)));
const games = rows.filter((g) => Number(g.season) === season && g.game_type === "REG")
  .map((g) => ({
    week: Number(g.week), away: g.away_team, home: g.home_team, score: [number(g.away_score), number(g.home_score)],
    spread: number(g.spread_line), odds: [number(g.away_moneyline), number(g.home_moneyline)], neutral: g.location === "Neutral",
  }));
if (games.length !== 272 || games.some((g) => !NAMES[g.away] || !NAMES[g.home])) throw new Error("The schedule doesn't look right.");

// nflverse can be an hour or so behind, so final scores it doesn't have yet come from ESPN.
const unplayed = games.filter((g) => g.score[0] === null).map((g) => g.week);
for (const week of unplayed.length ? [Math.min(...unplayed), Math.min(...unplayed) + 1].filter((w) => w <= 18) : []) {
  for (const { competitions: [c] } of JSON.parse(get(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=${season}&seasontype=2&week=${week}`)).events) {
    if (!c.status.type.completed) continue;
    const [away, home] = ["away", "home"].map((side) => c.competitors.find((t) => t.homeAway === side));
    const g = games.find((x) => x.week === week && NAMES[x.away] === away.team.name && NAMES[x.home] === home.team.name);
    if (!g) throw new Error(`ESPN has a game that isn't on the schedule: ${away.team.name} at ${home.team.name}`);
    if (g.score[0] === null) { g.score = [Number(away.score), Number(home.score)]; console.log(`From ESPN: ${g.away} ${g.score[0]}, ${g.home} ${g.score[1]}`); }
  }
}
const done = (g) => g.score[0] !== null && g.score[1] !== null;
const open = games.map((_, i) => i).filter((i) => !done(games[i]));
const nextWeek = open.length ? Math.min(...open.map((i) => games[i].week)) : 18;

// Ratings, in points better than average, that best explain the recent spreads. Newer weeks count more.
const rating = Object.fromEntries(TEAMS.map((t) => [t, 0]));
const recent = games.filter((g) => g.spread !== null && g.week > nextWeek - RATING_WEEKS).map((g) => ({ ...g, weight: 0.85 ** Math.max(0, nextWeek - g.week) }));
const edge = (g) => (g.neutral ? 0 : HOME_EDGE);
for (let pass = 0; pass < 500; pass++) for (const t of TEAMS) {
  let sum = 0, weight = 0.25; // pulls thin evidence toward average
  for (const g of recent) {
    if (g.home === t) { sum += g.weight * (g.spread - edge(g) + rating[g.away]); weight += g.weight; }
    if (g.away === t) { sum += g.weight * (edge(g) - g.spread + rating[g.home]); weight += g.weight; }
  }
  rating[t] = sum / weight;
}

const normal = (z) => { // chance a normal value is below z (Abramowitz and Stegun 26.2.17)
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - tail : tail;
};
const implied = (line) => (line < 0 ? -line / (100 - line) : 100 / (100 + line));
function homeChance(g) {
  if (g.odds.every((x) => x !== null)) { const [a, h] = g.odds.map(implied); return h / (a + h); }
  return normal((g.spread !== null ? g.spread : rating[g.home] - rating[g.away] + edge(g)) / 13.5);
}

const points = Object.fromEntries(TEAMS.map((t) => [t, [0, 0]]));
for (const g of games.filter(done)) [[g.away, 0], [g.home, 1]].forEach(([t, s]) => { points[t][0] += g.score[s]; points[t][1] += g.score[1 - s]; });
const seed = seeder({ games: games.map((g) => [g.away, g.home]), points });
const results = games.map((g) => (!done(g) ? null : g.score[1] > g.score[0] ? 1 : g.score[1] < g.score[0] ? 0 : 0.5));
const chances = open.map((i) => homeChance(games[i]));

let state = 20260116; // fixed, so the same data gives the same odds
const random = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const count = Object.fromEntries(["AFC", "NFC"].map((c) => [c, Array.from({ length: 7 }, () => ({}))]));
for (let run = 0; run < RUNS; run++) {
  open.forEach((i, k) => { results[i] = random() < chances[k] ? 1 : 0; });
  const seeds = seed(results);
  for (const c of ["AFC", "NFC"]) seeds[c].forEach((t, i) => { count[c][i][t] = (count[c][i][t] || 0) + 1; });
}

// Percentages to one decimal, biggest first.
const table = (c) => count[c].map((teams) => Object.entries(teams).sort((a, b) => b[1] - a[1]).map(([t, n]) => [NAMES[t], Math.round((n / RUNS) * 1000) / 10]).filter(([, p]) => p > 0));
const now = (options) => new Date().toLocaleString("en-US", { timeZone: "America/New_York", ...options });
const asOf = `${now({ weekday: "long", month: "long", day: "numeric" })} at ${now({ hour: "numeric", minute: "2-digit" })} ET`;
const block = (c) => `  ${c}: [\n${table(c).map((row) => `    ${JSON.stringify(row)},`).join("\n")}\n  ],`;
fs.writeFileSync(path.join(__dirname, "..", "odds.js"), `// Written by tools/odds.js. Don't edit it by hand.
// Each conference's seeds, 1 through 7: every team that can land there, and how often it did, in percent.
window.SEED_ODDS = {
  asOf: ${JSON.stringify(asOf)},
  gamesLeft: ${open.length},
  runs: ${RUNS},
${block("AFC")}
${block("NFC")}
};
`);
if (process.argv.includes("--details")) {
  console.log(TEAMS.slice().sort((a, b) => rating[b] - rating[a]).map((t) => `${t} ${rating[t].toFixed(1)}`).join("  "));
  open.forEach((i, k) => { const g = games[i]; console.log(g.week, g.away, "@", g.home, "spread", g.spread, "home wins", (chances[k] * 100).toFixed(0) + "%", "rating says", (normal((rating[g.home] - rating[g.away] + edge(g)) / 13.5) * 100).toFixed(0) + "%"); });
}
console.log(`${season} season: ${open.length} games left, ${RUNS} runs.`);
