(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, className, ...kids) => {
    const node = Object.assign(document.createElement(tag), { className });
    node.append(...kids.filter((k) => k !== null));
    return node;
  };
  const problem = (text) => { $("problem").hidden = false; $("problem").append(el("p", "", text)); };
  if (!window.POOL) return problem("pool.js can't be read. Look for a missing comma or quote.");

  const { note, draw, teams, rounds } = window.POOL;
  const COLORS = window.TEAM_COLORS, ODDS = window.SEED_ODDS;

  // One record per person (or pair), in seed order.
  const people = ["AFC", "NFC"].flatMap((conference) =>
    draw[conference].map((name, i) => ({ name, conference, seed: i + 1, team: teams[conference][i], stolenFrom: "", out: "" })));
  const has = (team) => people.find((p) => !p.out && p.team === team);
  const seedOf = {};
  for (const p of people) {
    if (!p.team) continue;
    if (!COLORS[p.team]) problem(`"${p.team}" isn't a team name. Use names like "Bills" or "49ers".`);
    seedOf[p.team] = p.seed;
  }

  // ---- Follow the teams through the results as typed. Nothing is worked out from scores or lines.
  const played = Object.entries(rounds).map(([title, rows]) => ({ title, games: rows.map(readGame) }));

  function readGame([favorite, line, underdog, winner, name]) {
    const sides = [favorite, underdog].map((team) => ({ team, person: has(team) }));
    const label = `${favorite} and ${underdog}`;
    for (const { team, person } of sides) if (!person) problem(`${label}: nobody has the "${team}" at this point.`);
    const game = { line, sides, names: sides.map((s) => (s.person ? s.person.name : "")), winner: null };
    if (!winner || sides.some((s) => !s.person)) return game;

    const won = sides.find((s) => s.team === winner), taker = sides.find((s) => s.person.name === name);
    if (!won) { problem(`${label}: the winner "${winner}" isn't one of the two teams.`); return game; }
    if (!taker) { problem(`${label}: "${name || ""}" isn't one of the two people in this game.`); return game; }
    const before = won.person, loser = sides.find((s) => s !== taker).person, stolen = before !== taker.person;
    if (stolen) taker.person.stolenFrom = before.name;
    taker.person.team = winner;
    loser.out = stolen ? `Stolen by ${name}` : `Lost to ${winner}`;
    return { ...game, winner, name, stolen };
  }

  const last = played[played.length - 1].games[0];
  const champion = last && last.winner ? has(last.winner) : null;
  const left = people.filter((p) => !p.out).length;

  // ---- Drawing
  const oneLine = (name) => name.split(" & ").map((n) => n.replace(/ /g, "\u00a0")).join(" & "); // so "Ann Marie" isn't split

  function paint(node, team) {
    if (!COLORS[team]) return node;
    const [primary, secondary] = COLORS[team];
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(primary.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    node.style.setProperty("--team", primary);
    node.style.setProperty("--trim", secondary);
    node.style.setProperty("--on-team", 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000" : "#fff");
    return node;
  }

  const headings = (...names) => el("thead", "", el("tr", "", ...names.map((name) => el("th", "", name))));

  // The teams that could still land in a seed: everyone at 5% or better, and the rest added together.
  const percent = (p) => (p === 100 ? "100%" : p >= 99.5 ? ">99%" : p < 0.5 ? "<1%" : `${Math.round(p)}%`);
  function maybeCell({ conference, seed }) {
    const all = ODDS[conference][seed - 1], likely = all.filter(([, p]) => p >= 5), rest = 100 - likely.reduce((sum, [, p]) => sum + p, 0);
    return el("td", "maybe", ...likely.map(([team, p]) => paint(el("div", "color", el("span", "", team), el("span", "", percent(p))), team)),
      rest >= 0.5 ? el("div", "", el("span", "", all.length - likely.length === 1 ? all[all.length - 1][0] : "Others"), el("span", "", percent(rest))) : null);
  }

  // The board: one row per person, in seed order. The last column only appears once there's something to say.
  function board() {
    const started = left < people.length;
    return [headings("Seed", "Name", "Team", ...(started ? ["Status"] : [])), el("tbody", "", ...people.map((p) => {
      const status = p.out || (p === champion ? "Winner" : p.stolenFrom ? `Stole from ${p.stolenFrom}` : "In");
      const team = !p.team && ODDS ? maybeCell(p) : el("td", `team ${p.team && !p.out ? "color" : ""}`, p.team);
      return el("tr", [p.out && "out", p.conference === "NFC" && p.seed === 1 && "conference"].filter(Boolean).join(" "),
        el("td", "seed", `${p.conference} ${p.seed}`), el("td", "name", oneLine(p.name)), p.out ? team : paint(team, p.team), started ? el("td", "", status) : null);
    }))];
  }

  // One row per game, in the paper's order. Once there's a winner, only the winner keeps its color.
  function gameRow({ line, sides, names, winner, name, stolen }) {
    const [favorite, underdog] = sides.map(({ team }, i) =>
      paint(el("td", `team ${!winner || team === winner ? "color" : "lost"}`, el("b", "", team), oneLine(names[i])), team));
    const result = !winner ? "" : stolen ? `Stolen by ${name}` : "Kept";
    return el("tr", "", favorite, el("td", "line", line === 0 ? "Even" : String(line).replace(/^0?\.5$/, "½").replace(".5", "½")), underdog, el("td", "", stolen ? el("b", "", result) : result));
  }

  $("note").textContent = note;
  if (champion) {
    $("winner").hidden = false;
    $("winner").append(`Winner: ${champion.name} (${champion.team})`);
  }
  $("board-title").textContent = champion ? "Final Standings" : left < people.length ? `Still In: ${left} of ${people.length}` : "The Draw";
  if (ODDS && people.some((p) => !p.team)) {
    $("board-lead").hidden = false;
    $("board-lead").textContent = `Percentages are each team's chance of landing in that seed, as of ${ODDS.asOf}. They come from playing out the rest of the season ${ODDS.runs.toLocaleString("en-US")} times using betting odds.`;
  }
  $("board").append(...board());
  // The latest round goes first.
  $("rounds").append(...played.filter((r) => r.games.length).reverse().map((r) =>
    el("section", "", el("h2", "", r.title), el("table", "round", headings("Favorite", "Line", "Underdog", "Result"), el("tbody", "", ...r.games.map(gameRow))))));
})();
