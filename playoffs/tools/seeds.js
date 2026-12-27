// Works out the seven playoff seeds in each conference from a season's results, using the NFL's tiebreakers.
// season: { games: [[away, home]], points: { team: [scored, allowed] } }, with teams by nflverse abbreviation.
// seed(results) takes one number per game for the home team (1 win, 0 loss, 0.5 tie, null not played)
// and returns { AFC: [seven teams], NFC: [...] }.
const DIVISIONS = {
  "AFC East": "BUF MIA NE NYJ", "AFC North": "BAL CIN CLE PIT", "AFC South": "HOU IND JAX TEN", "AFC West": "DEN KC LAC LV",
  "NFC East": "DAL NYG PHI WAS", "NFC North": "CHI DET GB MIN", "NFC South": "ATL CAR NO TB", "NFC West": "ARI LA SEA SF",
};
const divisionOf = {};
for (const [name, teams] of Object.entries(DIVISIONS)) for (const t of teams.split(" ")) divisionOf[t] = name;
const TEAMS = Object.keys(divisionOf);
const conferenceOf = (t) => divisionOf[t].slice(0, 3);

function seeder({ games, points }) {
  const schedule = Object.fromEntries(TEAMS.map((t) => [t, []])); // [game number, opponent, is home]
  games.forEach(([away, home], g) => { schedule[away].push([g, home, false]); schedule[home].push([g, away, true]); });

  // Points scored and allowed, each ranked within the conference and added together. Lower is better.
  const pointsRank = {};
  for (const t of TEAMS) {
    const rivals = TEAMS.filter((o) => conferenceOf(o) === conferenceOf(t));
    pointsRank[t] = 2 + rivals.filter((o) => points[o][0] > points[t][0]).length + rivals.filter((o) => points[o][1] < points[t][1]).length;
  }

  return function seed(results) {
    // [wins, games] over the team's games against opponents that pass the test. Ties count as half a win.
    const record = (t, against) => {
      let won = 0, n = 0;
      for (const [g, o, home] of schedule[t]) if (results[g] !== null && against(o)) { won += home ? results[g] : 1 - results[g]; n++; }
      return [won, n];
    };
    const pct = ([won, n]) => (n ? won / n : 0);
    const overall = Object.fromEntries(TEAMS.map((t) => [t, record(t, () => true)]));
    const total = (t, onlyWins) => { // combined record of the teams beaten, or of everyone played
      let won = 0, n = 0;
      for (const [g, o, home] of schedule[t]) if (results[g] !== null && (!onlyWins || results[g] === (home ? 1 : 0))) { won += overall[o][0]; n += overall[o][1]; }
      return pct([won, n]);
    };
    const common = (group) => {
      const shared = TEAMS.filter((o) => group.every((t) => schedule[t].some(([g, x]) => x === o && results[g] !== null)));
      return group.map((t) => record(t, (o) => shared.includes(o)));
    };
    const headToHead = (group) => group.map((t) => record(t, (o) => o !== t && group.includes(o)));

    // Each step gives every tied team a number, higher being better, or null if the step doesn't apply.
    const inConference = (group) => group.map((t) => pct(record(t, (o) => conferenceOf(o) === conferenceOf(t))));
    const rest = [(group) => group.map((t) => total(t, true)), (group) => group.map((t) => total(t, false)), (group) => group.map((t) => -pointsRank[t])];
    const divisionSteps = [
      (group) => headToHead(group).map(pct),
      (group) => group.map((t) => pct(record(t, (o) => divisionOf[o] === divisionOf[t]))),
      (group) => common(group).map(pct),
      inConference, ...rest,
    ];
    const wildCardSteps = [
      (group) => {
        const h2h = headToHead(group);
        if (group.length === 2) return h2h[0][1] ? h2h.map(pct) : null;
        // With three or more, only a team that beat or lost to all of the others counts.
        const playedAll = (t) => group.every((o) => o === t || schedule[t].some(([g, x]) => x === o && results[g] !== null));
        return group.map((t, i) => (!playedAll(t) ? 0 : h2h[i][0] === h2h[i][1] ? 1 : h2h[i][0] === 0 ? -1 : 0));
      },
      inConference,
      (group) => { const c = common(group); return c.every(([, n]) => n >= 4) ? c.map(pct) : null; },
      ...rest,
    ];

    // When a step drops anyone, the teams left start again from the first step.
    function best(group, steps) {
      if (group.length === 1) return group[0];
      for (const step of steps) {
        const values = step(group);
        if (!values) continue;
        const top = Math.max(...values), left = group.filter((_, i) => values[i] > top - 1e-9);
        if (left.length < group.length) return best(left, steps);
      }
      return group[0]; // still tied after every step here; the real rules go on to more point totals and a coin toss
    }
    const leaders = (list) => { const top = Math.max(...list.map((t) => pct(overall[t]))); return list.filter((t) => pct(overall[t]) > top - 1e-9); };
    const inOrder = (list, pick) => { const left = list.slice(), out = []; while (left.length) { const t = pick(left); out.push(t); left.splice(left.indexOf(t), 1); } return out; };

    const rank = {}; // place within the division, 0 first
    const winners = { AFC: [], NFC: [] };
    for (const [name, teams] of Object.entries(DIVISIONS)) {
      const order = inOrder(teams.split(" "), (left) => best(leaders(left), divisionSteps));
      order.forEach((t, i) => { rank[t] = i; });
      winners[name.slice(0, 3)].push(order[0]);
    }
    return Object.fromEntries(["AFC", "NFC"].map((c) => {
      const top = inOrder(winners[c], (left) => best(leaders(left), wildCardSteps));
      const others = TEAMS.filter((t) => conferenceOf(t) === c && rank[t] > 0);
      const wild = inOrder(others, (left) => {
        // Only the best team from each division can be in the tie.
        const tied = leaders(left), one = tied.filter((t) => !tied.some((o) => divisionOf[o] === divisionOf[t] && rank[o] < rank[t]));
        return best(one, wildCardSteps);
      });
      return [c, [...top, ...wild.slice(0, 3)]];
    }));
  };
}
module.exports = { seeder, TEAMS, conferenceOf };
