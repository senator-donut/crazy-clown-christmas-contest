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

  // A felt pennant: the team's color, with its second color down the side it hangs from.
  const pennant = (team, look = "") => paint(el("span", `pennant ${look}`, el("b", "", team)), look.includes("gone") ? "" : team);

  const percent = (p) => (p === 100 ? "100%" : p >= 99.5 ? ">99%" : `${Math.round(p)}%`);
  const chances = ({ conference, seed }) => ODDS[conference][seed - 1].filter(([, p]) => p >= 0.5);

  // Before the seeds are set: one bar per person, split by each team's chance of landing in that seed.
  function oddsRow(p) {
    const teams = chances(p);
    const bar = el("div", "bar", ...teams.map(([team, share]) => {
      const part = paint(el("div", "part", el("span", "", el("b", "", team), percent(share))), team);
      part.style.flexGrow = share;
      return part;
    }));
    bar.setAttribute("role", "img");
    bar.setAttribute("aria-label", teams.map(([team, share]) => `${team} ${percent(share)}`).join(", "));
    const rest = el("p", "rest");
    rest.setAttribute("aria-hidden", "true"); // the bar's label already lists every team
    return el("li", "row odds", el("span", "seed", p.seed), el("b", "name", oneLine(p.name)), bar, rest);
  }

  // Teams whose piece of the bar is too narrow for a name are listed under it instead.
  function fitLabels() {
    for (const row of document.querySelectorAll(".odds")) {
      const parts = [...row.querySelectorAll(".part")];
      const small = parts.map((part) => part.firstChild.offsetWidth > part.clientWidth);
      parts.forEach((part, i) => part.classList.toggle("small", small[i]));
      row.querySelector(".rest").replaceChildren(...parts.filter((_, i) => small[i]).map((part) => {
        const [team, share] = part.firstChild.childNodes;
        return paint(el("span", "", el("i", ""), `${team.textContent} ${share.textContent}`), team.textContent);
      }));
    }
  }

  // Once a seed has its team: who has which pennant now, and what happened to everyone else's.
  function teamRow(p) {
    const small = p.out || (p === champion ? "Winner" : p.stolenFrom ? `Stolen from ${p.stolenFrom}` : "");
    return el("li", `row ${p.out ? "out" : ""}`, el("span", "seed", p.seed),
      el("div", "who", el("b", "name", oneLine(p.name)), small ? el("small", "", small) : null), p.team ? pennant(p.team, p.out ? "gone" : "") : null);
  }

  function gameRow({ line, sides, names, winner, name, stolen }) {
    const [favorite, underdog] = sides.map(({ team }, i) =>
      el("div", "side", pennant(team, `${i ? "left" : ""} ${winner && team !== winner ? "gone" : ""}`), el("span", "", oneLine(names[i]))));
    return el("li", "game", favorite, el("span", "line", line === 0 ? "Even" : String(line).replace(/^0?\.5$/, "½").replace(".5", "½")), underdog,
      winner ? el("p", "", stolen ? el("b", "", `${name} stole the ${winner}`) : `${name} kept the ${winner}`) : null);
  }

  // The string of pennants across the top: one per person, taken down when they're out.
  $("flags").append(...people.map((p) => {
    const team = p.team || (ODDS ? chances(p)[0][0] : "");
    return p.out || !team ? el("i", "") : paint(el("i", "up"), team);
  }));

  $("note").textContent = note;
  if (champion) {
    $("winner").hidden = false;
    $("winner").append(el("h2", "", `${champion.name} win${champion.name.includes(" & ") ? "" : "s"}!`), pennant(champion.team));
  }
  $("board-title").textContent = champion ? "How it ended" : left < people.length ? `Still in: ${left} of ${people.length}` : "The draw";
  if (ODDS && people.some((p) => !p.team)) {
    $("board-lead").hidden = false;
    $("board-lead").textContent = `The teams that could land in each seed, as of ${ODDS.asOf}. Based on betting odds and ${ODDS.runs.toLocaleString("en-US")} simulated finishes to the season.`;
  }
  $("board").append(...["AFC", "NFC"].map((c) => el("div", "", el("h3", "", c),
    el("ol", "", ...people.filter((p) => p.conference === c).map((p) => (!p.team && ODDS ? oddsRow(p) : teamRow(p)))))));
  // The latest round goes first.
  $("rounds").append(...played.filter((r) => r.games.length).reverse().map((r) => el("section", "", el("h2", "", r.title),
    el("ul", "games", el("li", "game heads", el("span", "", "Favorite"), el("span", "", "Line"), el("span", "", "Underdog")), ...r.games.map(gameRow)))));

  fitLabels();
  document.fonts.ready.then(fitLabels);
  window.addEventListener("resize", fitLabels);
})();
