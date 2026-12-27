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
  const COLORS = window.TEAM_COLORS;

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
    loser.out = stolen ? `Stolen by ${name}` : `Lost to the ${winner}`;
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

  function tile(p) {
    const small = p.out || (p === champion ? "Wins the pool" : p.stolenFrom ? `Stolen from ${p.stolenFrom}` : "");
    const look = p.out ? "out" : !p.team ? "empty" : ["in", p.stolenFrom && "stole", p === champion && "champ"].filter(Boolean).join(" ");
    return paint(el("li", `tile ${look}`, el("span", "seed", p.seed),
      el("span", "who", el("b", "", oneLine(p.name)), p.team ? el("span", "team", p.team) : null, small ? el("small", "", small) : null)), p.team);
  }

  function card({ line, sides, names, winner, name, stolen }) {
    return el("li", "game",
      el("p", "when", line === 0 ? "Pick'em" : `${sides[0].team} favored by ${line}`),
      ...sides.map(({ team }, i) => paint(el("div", `side ${winner ? (team === winner ? "won" : "lost") : ""}`,
        el("span", "seed", seedOf[team] || ""), el("span", "who", el("b", "", team), el("small", "", names[i])), team === winner ? el("span", "mark", "Won") : null), team)),
      winner ? el("p", `result ${stolen ? "steal" : ""}`, `${name} ${stolen ? "stole" : "kept"} the ${winner}`) : null);
  }

  $("note").textContent = note;
  if (champion) {
    $("winner").hidden = false;
    $("winner").append(el("h2", "", `${champion.name} win${champion.name.includes(" & ") ? "" : "s"}!`), el("p", "", `The ${champion.team} won it all.`));
  }
  $("board-title").textContent = champion ? "How everyone finished" : left < people.length ? `Still in: ${left} of ${people.length}` : "Who drew which seed";
  $("seeds").append(...["AFC", "NFC"].map((c) => el("div", "", el("h3", "", c), el("ol", "", ...people.filter((p) => p.conference === c).map(tile)))));
  // The latest round goes first.
  $("rounds").append(...played.filter((r) => r.games.length).reverse().map((r) => el("section", "", el("h2", "", r.title), el("ul", "games", ...r.games.map(card)))));
})();
