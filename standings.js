(() => {
  const { endpoint, deadline } = window.POOL_CONFIG;
  const Engine = window.PoolEngine;
  const $ = (id) => document.getElementById(id);
  const oddsFor = (...teams) => { const lines = teams.map((t) => window.MONEY_LINES[t]); return lines.every(Number.isFinite) ? lines : null; };
  const games = window.POOL_TIERS.flatMap((tier) => tier.games.map(([away, home, fav, line, kickoff]) =>
    ({ title: `${away} at ${home}`, teams: [away, home], fav, line, kickoff, odds: oddsFor(away, home) })));
  const byKickoff = games.map((_, i) => i).sort((a, b) => games[a].kickoff.localeCompare(games[b].kickoff) || a - b);
  const tiebreakGame = games.findIndex((g) => g.title === "Giants at Lions");
  const closesAt = new Date(deadline);
  const practice = new URLSearchParams(location.search).has("practice");
  // Regular season (type 2), week 16 of 2026. The feed refuses date ranges.
  const ESPN = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/";
  const SCORES = `${ESPN}scoreboard?dates=2026&seasontype=2&week=16`;
  const ME = "cccc-2026-me", CACHE = "cccc-2026-entries";

  const load = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const store = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is off */ } };
  const nameKey = (name) => String(name).toLowerCase().replace(/[^\p{L}\d]/gu, "");

  // ---- Data
  let entries = null; // [{ name, tiebreaker, picks }]
  let typed = { winners: games.map(() => null), total: null }; // corrections from the Results tab
  let live = games.map(() => null); // { state: "pre" | "in" | "post", score: [away, home], detail, home: home team's live chance or null, id }
  let scoresAt = null, scoresFailed = false;

  // The player this phone follows: their choice here, or whoever entered from this phone.
  const sent = load("cccc-2026-sent");
  let me = nameKey(load(ME) || (sent && (sent.savedAs || (sent.entry && sent.entry.name))) || "");
  const myIndex = () => entries.findIndex((e) => nameKey(e.name) === me);

  let picked = games.map(() => null), pickedTotal = null; // the scenario
  const openRows = new Set(); // names whose picks are showing
  const openGames = new Set(); // games showing who picked whom

  // What has really happened: winners, and the Giants at Lions total.
  function reality() {
    const results = games.map((g, i) => {
      const fix = typed.winners[i];
      if (fix === "Tie") return "TIE";
      if (g.teams.includes(fix)) return fix;
      const now = live[i];
      if (!now || now.state !== "post") return null;
      return now.score[0] === now.score[1] ? "TIE" : g.teams[now.score[0] > now.score[1] ? 0 : 1];
    });
    const last = live[tiebreakGame];
    const total = typed.total !== null ? typed.total : last && last.state === "post" ? last.score[0] + last.score[1] : null;
    return { results, total };
  }

  async function loadEntries() {
    const out = await (await fetch(endpoint)).json(); // throws until the script has been updated
    if (!out.ok) throw new Error("not ok");
    if (out.open) return false;
    entries = out.entries.map((e) => ({ ...e, tiebreaker: typeof e.tiebreaker === "number" ? e.tiebreaker : null }));
    typed = { winners: out.winners, total: out.total };
    store(CACHE, { entries, typed });
    return true;
  }

  // ESPN's chance for the home team after the latest play, from 0 to 1, or null if it isn't there.
  function liveChance({ situation }) {
    const { homeWinPercentage: home, awayWinPercentage: away } = (situation && situation.lastPlay && situation.lastPlay.probability) || {};
    return home >= 0 && away >= 0 && home + away > 0 ? home / (home + away) : null;
  }

  // The scores leave it out between a touchdown and the next kickoff, but the game's own page has it.
  async function latestChance(id) {
    try {
      const { winprobability } = await (await fetch(`${ESPN}summary?event=${id}`, { signal: AbortSignal.timeout(5000) })).json();
      const { homeWinPercentage: home, tiePercentage: tie = 0 } = winprobability[winprobability.length - 1];
      return home >= 0 && tie < 1 ? home / (1 - tie) : null;
    } catch {
      return null;
    }
  }

  async function fetchScores() {
    const { events } = await (await fetch(SCORES)).json();
    const next = games.map(() => null);
    for (const event of events) {
      const game = event.competitions[0], sides = ["away", "home"].map((s) => game.competitors.find((c) => c.homeAway === s));
      const i = games.findIndex((g) => sides.every((s, k) => s.team.name === g.teams[k]));
      if (i < 0) continue;
      const { state, completed, shortDetail } = (game.status || event.status).type;
      next[i] = { state: completed ? "post" : state === "in" ? "in" : "pre", score: sides.map((s) => Number(s.score) || 0), detail: shortDetail, home: liveChance(game), id: event.id };
    }
    await Promise.all(next.filter((now) => now && now.state === "in" && now.home === null).map(async (now) => { now.home = await latestChance(now.id); }));
    return next;
  }

  async function loadScores() {
    try {
      live = await fetchScores();
      // If ESPN doesn't have the live odds this time, keep the last ones.
      games.forEach((g, i) => { g.live = live[i] && live[i].state === "in" ? live[i].home ?? g.live : null; });
      scoresFailed = false;
      scoresAt = new Date();
    } catch {
      scoresFailed = true;
    }
  }

  // ---- Page helpers
  const el = (tag, props = {}, ...kids) => {
    const { attrs = {}, ...rest } = props;
    const node = Object.assign(document.createElement(tag), rest);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.append(...kids);
    return node;
  };
  function paint(node, team) {
    const [primary, secondary] = window.TEAM_COLORS[team];
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(primary.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    node.style.setProperty("--team", primary);
    node.style.setProperty("--trim", secondary);
    node.style.setProperty("--on-team", 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000" : "#fff");
    return node;
  }
  const kickoffText = (kickoff) => new Date(`${kickoff}:00Z`).toLocaleString("en-US", {
    timeZone: "UTC", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET";
  const and = (names) => (names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
  const count = (n, word) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
  const percent = (p) => (p < 0.01 ? "<1%" : p > 0.99 ? ">99%" : `${Math.round(p * 100)}%`);
  const chanceText = (a, e) => (a.wins[e] + a.maybe[e] === 0 ? "Out" : a.wins[e] === a.outcomes ? "100%" : percent(a.chance[e]));

  // Each team's chance to win, live or from the moneylines, as whole numbers that add up to 100, or null without either.
  const isLive = (g) => Number.isFinite(g.live);
  function winOdds(g) {
    if (!g.odds && !isLive(g)) return null;
    const home = Math.min(99, Math.max(1, Math.round(Engine.homeChance(g) * 100)));
    return [100 - home, home];
  }

  // ---- Standings tables
  // Places go by points. Once everything is settled, the tiebreaker decides first place.
  function places(a, total) {
    const done = !a.open.length, lead = done ? Engine.leaders(entries, a.points, total) : null;
    const wins = (e) => Boolean(lead && lead.winners && lead.winners.includes(e));
    const order = entries.map((_, e) => e).sort((x, y) =>
      a.points[y] - a.points[x] || wins(y) - wins(x) || a.chance[y] - a.chance[x] || entries[x].name.localeCompare(entries[y].name));
    const place = [];
    for (const e of order) {
      place[e] = 1 + order.filter((o) => a.points[o] > a.points[e] || (a.points[o] === a.points[e] && wins(o) && !wins(e))).length;
    }
    return { order, place };
  }

  function drawTable(table, a, { total, before, expand }) {
    const { order, place } = places(a, total);
    const head = ["", "Name", "Points", "Best", "Chance to win"];
    const body = el("tbody");
    for (const e of order) {
      const entry = entries[e], isMe = e === myIndex(), out = a.wins[e] + a.maybe[e] === 0;
      const name = el("td", { className: "name" });
      const open = openRows.has(entry.name);
      if (expand) {
        const button = el("button", { type: "button", textContent: entry.name, attrs: { "aria-expanded": open } });
        button.addEventListener("click", () => {
          if (!openRows.delete(entry.name)) openRows.add(entry.name);
          draw();
          [...table.querySelectorAll("td.name button")].find((b) => b.textContent === entry.name).focus();
        });
        name.append(button);
      } else {
        name.append(entry.name);
        const moved = before.place[e] - place[e];
        if (moved) name.append(" ", el("span", { className: `move ${moved > 0 ? "up" : "down"}`, textContent: `${moved > 0 ? "▲" : "▼"}${Math.abs(moved)}`, attrs: { "aria-label": `${moved > 0 ? "up" : "down"} ${Math.abs(moved)}`, role: "img" } }));
      }
      body.append(el("tr", { className: [isMe && "me", out && "out", place[e] === 1 && "first"].filter(Boolean).join(" ") },
        el("td", { textContent: place[e] }), name,
        el("td", { className: "points", textContent: a.points[e] }), el("td", { textContent: a.max[e] }), el("td", { textContent: chanceText(a, e) })));
      if (expand && open) body.append(el("tr", { className: "picks" }, picksCell(entry)));
    }
    table.replaceChildren(el("thead", {}, el("tr", {}, ...head.map((h) => el("th", { textContent: h, scope: "col" })))), body);
    return { order, place };
  }

  function picksCell(entry) {
    const { results } = reality();
    const list = entry.picks.map((p, i) => ({ p, r: results[i] })).filter(({ p }) => p).sort((x, y) => y.p.points - x.p.points);
    return el("td", { colSpan: 5 },
      el("ol", {}, ...list.map(({ p, r }) => {
        const state = r === null ? "" : r === p.team ? "won" : "lost";
        return paint(el("li", { className: state }, el("b", { textContent: p.points }), el("span", { textContent: p.team }),
          ...(state ? [el("i", { textContent: state === "won" ? "✓" : "✗", attrs: { role: "img", "aria-label": state } })] : [])), p.team);
      })),
      el("p", { textContent: entry.tiebreaker === null ? "No tiebreaker guess" : `Tiebreaker guess: ${entry.tiebreaker} points, Giants at Lions` }));
  }

  function drawGames(results) {
    // Games being played, then the next ones up, then finished games with the latest first.
    const playing = (i) => results[i] === null && Boolean(live[i]) && live[i].state === "in";
    const order = [...byKickoff.filter(playing), ...byKickoff.filter((i) => results[i] === null && !playing(i)), ...byKickoff.filter((i) => results[i] !== null).reverse()];
    $("games").replaceChildren(...order.map((i) => {
      const g = games[i], now = live[i], started = now && now.state !== "pre";
      const backers = (team) => entries.map((e, k) => ({ name: e.name, pick: e.picks[i], isMe: k === myIndex() }))
        .filter(({ pick }) => pick && pick.team === team).sort((x, y) => y.pick.points - x.pick.points || x.name.localeCompare(y.name));
      const sides = g.teams.map((team) => ({ team, people: backers(team) })), open = openGames.has(i);
      const status = results[i] !== null ? (results[i] === "TIE" ? "Final, tie. Nobody scores." : "Final")
        : started ? el("span", { className: "live", textContent: now.detail || "Live" }) : kickoffText(g.kickoff);
      const button = el("button", { type: "button", textContent: "See who picked whom", attrs: { "aria-expanded": open, "data-game": i, "aria-label": `See who picked whom, ${g.title}` } });
      button.addEventListener("click", () => {
        if (!openGames.delete(i)) openGames.add(i);
        drawGames(results);
        $("games").querySelector(`[data-game="${i}"]`).focus();
      });
      const odds = winOdds(g), fav = odds && (odds[1] >= odds[0] ? 1 : 0);
      const outcome = (team) => (results[i] === null ? "" : results[i] === team ? "won" : "lost");
      return el("li", {}, el("div", { className: "game" }, el("small", { className: "when" }, el("span", {}, status),
          ...(odds ? [el("span", { className: "odds", textContent: `${isLive(g) ? "ESPN live:" : started ? "Pinnacle had" : "Pinnacle:"} ${g.teams[fav]} ${odds[fav]}%` })] : [])),
        ...sides.map(({ team }, k) => {
          const name = el("span", { textContent: team }), score = started ? [el("b", { textContent: now.score[k] })] : [];
          return el("div", { className: `side-name ${outcome(team)}` }, ...(k ? [...score, name] : [name, ...score]));
        }),
        // Bar lengths are people. The words under it say the same thing, with the points.
        el("div", { className: "meter", attrs: { "aria-hidden": "true" } }, ...sides.filter((s) => s.people.length).map((s) => {
          const part = paint(el("span", { className: outcome(s.team) }), s.team);
          part.style.flexGrow = s.people.length;
          return part;
        })),
        ...sides.map(({ team, people }) => el("small", { className: `backers ${people.length ? outcome(team) : "lost"}`, textContent: people.length
          ? `${people.length} ${people.length === 1 ? "person" : "people"}, ${count(people.reduce((sum, { pick }) => sum + pick.points, 0), "point")}` : "Nobody" })),
        button), ...(open ? sides.map((side) => backersList(side, outcome(side.team))) : []));
    }));
  }

  // Everyone who picked one team, with the points they put on it, biggest first.
  function backersList({ team, people }, outcome) {
    return el("div", { className: `who ${outcome}` },
      paint(el("h3", {}, el("b", { textContent: team }), people.length ? "" : " Nobody"), team),
      ...(people.length ? [el("ul", {}, ...people.map(({ name, pick, isMe }) =>
        el("li", { className: isMe ? "me" : "" }, el("b", { textContent: pick.points }), el("span", { textContent: name }))))] : []));
  }

  // ---- What if?
  function drawWhatIf(real, now, nowPlaces) {
    const left = now.open;
    $("over").hidden = left.length > 0;
    $("maker").hidden = !left.length;
    if (!left.length) return;

    const results = real.results.map((r, i) => (r !== null ? r : picked[i]));
    const total = real.total !== null ? real.total : pickedTotal;
    const a = Engine.analyze(games, entries, results, total), mine = myIndex();
    const changed = left.some((i) => picked[i]) || pickedTotal !== null;

    // Player list
    const names = entries.map((e) => e.name).sort((x, y) => x.localeCompare(y));
    $("me").replaceChildren(el("option", { value: "", textContent: "Choose a name" }), ...names.map((n) => el("option", { value: nameKey(n), textContent: n })));
    $("me").value = mine < 0 ? "" : me;
    $("path").disabled = mine < 0 || now.wins[mine] + now.maybe[mine] === 0;

    drawAnswer(a, now, mine, changed, total);

    // Unfinished games
    $("open-games").replaceChildren(...byKickoff.filter((i) => left.includes(i)).map((i) => {
      const g = games[i], odds = winOdds(g), state = live[i], pick = mine < 0 ? null : entries[mine].picks[i];
      const playing = state && state.state === "in";
      return el("fieldset", {}, el("legend", { className: "sr-only", textContent: g.title }),
        el("p", { className: "when" }, playing
          ? el("span", { className: "live", textContent: `${state.detail || "Live"}: ${g.teams[0]} ${state.score[0]}, ${g.teams[1]} ${state.score[1]}` })
          : el("span", { textContent: kickoffText(g.kickoff) })),
        ...g.teams.map((team, k) => {
          const button = paint(el("button", { type: "button", className: "side", attrs: { "aria-pressed": picked[i] === team } }, team,
            ...(odds ? [el("small", { textContent: `${odds[k]}% to win` })] : []),
            ...(pick && pick.team === team ? [el("small", { textContent: `Picked, ${count(pick.points, "point")}` })] : [])), team);
          button.addEventListener("click", () => {
            picked[i] = picked[i] === team ? null : team;
            draw();
            const at = byKickoff.filter((x) => left.includes(x)).indexOf(i);
            $("open-games").children[at].querySelectorAll(".side")[g.teams.indexOf(team)].focus({ preventScroll: true });
          });
          return button;
        }));
    }));
    $("total-field").hidden = real.total !== null;

    // Outcome
    const after = drawTable($("what-table"), a, { total, before: nowPlaces, expand: false });
    drawTie(a, total);
    $("clear").disabled = !changed;
    const top = after.order.reduce((best, e) => (a.chance[e] > a.chance[best] + 1e-12 ? e : best));
    const lead = a.open.length ? null : Engine.leaders(entries, a.points, total);
    $("summary").replaceChildren(...(lead
      ? lead.winners ? [el("b", { textContent: `${and(lead.winners.map((e) => entries[e].name))} ${lead.winners.length > 1 ? "split" : "wins"}` }), ` with ${lead.top} points`]
        : [el("b", { textContent: `${lead.tied.length}-way tie` }), ` at ${lead.top} points`]
      : [mine >= 0 ? `${entries[mine].name}: ${chanceText(a, mine)}. ` : "", "Favorite: ", el("b", { textContent: entries[top].name }), `, ${chanceText(a, top)}`]));
  }

  function drawAnswer(a, now, mine, changed, total) {
    const box = $("answer");
    if (mine < 0) return box.replaceChildren(el("p", { textContent: "Choose a name to see what they need to win." }));
    const name = entries[mine].name, can = a.wins[mine] + a.maybe[mine];
    if (!can) {
      return box.replaceChildren(el("p", { className: "big", textContent: "Out" }),
        el("p", { textContent: now.wins[mine] + now.maybe[mine] ? `${name} can't win if these results happen. Change a pick or press Clear.` : `${name} can't finish first anymore, whatever happens.` }));
    }
    const parts = [el("p", { className: "big" }, chanceText(a, mine), el("small", { textContent: `chance ${name} wins${changed ? ", if your picks happen" : ""}` }))];
    if (!a.open.length) {
      parts.push(el("p", { textContent: a.wins[mine] ? `${name} wins with ${a.points[mine]} points.`
        : total === null ? `${name} is tied at ${a.points[mine]} points, so the tiebreaker decides.` : `${name} splits the win at ${a.points[mine]} points.` }));
      return box.replaceChildren(...parts);
    }
    const ties = a.maybe[mine];
    parts.push(el("p", { textContent: `Finishes first in ${can.toLocaleString("en-US")} of ${a.outcomes.toLocaleString("en-US")} possible outcomes${ties ? `, counting ${ties.toLocaleString("en-US")} that ${ties === 1 ? "needs" : "need"} the tiebreaker or a split` : ""}.` }));
    const steps = a.paths(mine), chips = (list, label) => el("ul", {}, ...list.map((s) => paint(el("li", { textContent: label(s) }), s.team)));
    const must = steps.filter((s) => s.must);
    if (must.length) parts.push(el("h3", { textContent: must.length === 1 ? "This team has to win" : "These teams all have to win" }), chips(must, (s) => s.team));
    const helps = steps.filter((s) => !s.must && s.gain > 0.005).sort((x, y) => y.gain - x.gain).slice(0, 4);
    if (helps.length) parts.push(el("h3", { textContent: `${must.length ? "These would also raise it" : "Wins that would raise that most"}` }), chips(helps, (s) => `${s.team}, to ${percent(s.chance)}`));
    box.replaceChildren(...parts);
  }

  // When a finished scenario ends in a tie, spell out which totals each person needs.
  function drawTie(a, total) {
    const lead = a.open.length || total !== null ? null : Engine.leaders(entries, a.points, total);
    $("tie").hidden = !lead || lead.tied.length < 2;
    if ($("tie").hidden) return;
    const ranges = Engine.tieRanges(entries, lead.tied);
    $("tie").replaceChildren(
      el("p", { textContent: `${and(lead.tied.map((e) => entries[e].name))} tie at ${lead.top} points. The Giants at Lions total decides it:` }),
      ...ranges.map((r, k) => {
        const span = ranges.length === 1 ? "Any total" : k === 0 ? `${r.to} or less` : k === ranges.length - 1 ? `${r.from} or more` : r.from === r.to ? `Exactly ${r.from}` : `${r.from} to ${r.to}`;
        return el("p", {}, el("b", { textContent: span }), `: ${and(r.winners.map((e) => entries[e].name))} ${r.winners.length > 1 ? "split" : "wins"}`);
      }));
  }

  // ---- Drawing everything
  function draw() {
    const real = reality();
    real.results.forEach((r, i) => { if (r !== null) picked[i] = null; }); // a finished game leaves the scenario
    const a = Engine.analyze(games, entries, real.results, real.total);
    const now = drawTable($("table"), a, { total: real.total, expand: true });
    drawGames(real.results);
    drawWhatIf(real, a, now);

    const done = games.length - a.open.length;
    const lead = a.open.length ? null : Engine.leaders(entries, a.points, real.total);
    const champ = entries.findIndex((_, e) => a.wins[e] === a.outcomes);
    const winners = lead ? lead.winners : champ >= 0 ? [champ] : null;
    $("winner").hidden = !winners;
    if (winners) {
      $("winner").replaceChildren(el("h2", { textContent: `${and(winners.map((e) => entries[e].name))} ${winners.length > 1 ? "split the win!" : "wins!"}` }),
        el("p", { textContent: lead ? `${lead.top} points${lead.tied.length > winners.length ? ", and the closest tiebreaker guess" : ""}` : "Nobody can catch up, with games still to play." }));
    }
    drawStatus(done);
  }

  function drawStatus(done) {
    $("status").textContent = `${done} of ${games.length} games final.${scoresAt && !practice ? ` Updated ${scoresAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}.` : ""}`;
    $("feed").hidden = !scoresFailed;
    $("feed").textContent = scoresAt ? "Live scores have stopped updating. We'll keep trying." : "Live scores aren't loading, so some finished games may be missing. We'll keep trying.";
  }

  function showView() {
    const what = location.hash === "#whatif";
    $("view-standings").hidden = what;
    $("view-whatif").hidden = !what;
    for (const [id, on] of [["tab-standings", !what], ["tab-whatif", what]]) {
      if (on) $(id).setAttribute("aria-current", "page"); else $(id).removeAttribute("aria-current");
    }
  }

  function wait(title, text, links) {
    $("board").hidden = true;
    $("wait").hidden = false;
    $("wait-title").textContent = title;
    $("wait-text").textContent = text;
    $("wait-links").replaceChildren(...links);
  }
  function showBoard() {
    $("wait").hidden = true;
    $("board").hidden = false;
    draw();
  }

  // ---- Practice data: made-up players, picks and scores
  function setUpPractice() {
    let seed = 10960; // chosen because it makes a close race
    const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let i = 0; i < 5; i++) rand();
    const names = ["Jingles", "Bozo Bob", "Tinsel", "Honker", "Giggles", "Noodle", "Sprinkles", "Rudy", "Wiggles", "Pickles", "Dasher", "Bubbles", "Holly", "Whoopee", "Snowball", "Buttons", "Frosty"];
    entries = names.map((name) => ({
      name, tiebreaker: 40 + Math.floor(rand() * 20),
      picks: window.POOL_TIERS.flatMap((tier) => {
        const numbers = tier.games.map((_, k) => ({ n: tier.max - k, r: rand() })).sort((x, y) => x.r - y.r);
        return tier.games.map(([away, home, fav], k) => ({ team: (rand() < 0.65) === (fav === away) ? away : home, points: numbers[k].n }));
      }),
    }));
    const scores = games.map(() => { const x = [10 + Math.floor(rand() * 21), 10 + Math.floor(rand() * 21)]; if (x[0] === x[1]) x[1] += 3; return x; });
    const stages = [["Thursday, before kickoff", 0], ["After Saturday's games", 6], ["Sunday afternoon", 12], ["Monday, before the last game", 15], ["All games final", 16]];
    $("stage").append(...stages.map(([label, n]) => el("option", { value: n, textContent: label })));
    $("stage").value = "12";
    const apply = () => {
      const n = Number($("stage").value);
      live = games.map((_, i) => {
        const at = byKickoff.indexOf(i);
        if (at < n) return { state: "post", score: scores[i], detail: "Final" };
        return n === 12 && at === 12 ? { state: "in", score: [7, 10], detail: "6:41 - 2nd" } : { state: "pre", score: [0, 0], detail: "" };
      });
      showBoard();
    };
    $("stage").addEventListener("change", apply);
    $("practice").hidden = false;
    if (!entries.some((e) => nameKey(e.name) === me)) me = "";
    apply();
    // Lets whoever runs the pool confirm, on a real phone, that the score feed is reachable.
    fetchScores().then((found) => found.filter(Boolean).length, () => 0).then((n) => {
      $("feed-check").textContent = n === games.length ? "Live scores check: working." : n ? `Live scores check: only ${n} of ${games.length} games found.` : "Live scores check: not loading.";
    });
  }

  // ---- Start
  async function start() {
    const link = (href, text, className = "") => el("a", { href, textContent: text, className });
    if (Date.now() < closesAt.getTime()) {
      setTimeout(start, Math.min(closesAt.getTime() - Date.now() + 1000, 2 ** 31 - 1));
      return wait("Standings open Thursday night", "Everyone's picks stay hidden until entries close Thursday, December 24 at 8:15 PM ET.",
        [link("./", "Enter your picks"), link("?practice", "Try it with made-up players", "secondary")]);
    }
    const cached = load(CACHE);
    if (cached && Array.isArray(cached.entries) && cached.entries.length) {
      ({ entries, typed } = cached);
      showBoard();
    } else {
      wait("Loading the picks…", "This can take a few seconds.", []);
    }
    const scores = loadScores();
    try {
      const ready = await loadEntries();
      await scores;
      if (!ready || !entries.length) { entries = null; wait("No picks to show yet", "Check back in a few minutes.", []); } else showBoard();
    } catch {
      await scores;
      if (entries) return showBoard();
      const again = el("button", { type: "button", textContent: "Try again" });
      again.addEventListener("click", start);
      wait("The picks aren't loading", "The standings may not be set up yet, or your connection dropped.", [again]);
    }
  }

  window.addEventListener("hashchange", () => { showView(); window.scrollTo(0, 0); });
  $("me").addEventListener("change", () => { me = $("me").value; if (!practice) store(ME, me); draw(); });
  $("total").addEventListener("input", () => { const t = $("total").value.trim(); pickedTotal = /^\d{1,3}$/.test(t) ? Number(t) : null; draw(); });
  const setScenario = (results, total) => {
    picked = results;
    pickedTotal = total;
    $("total").value = total === null ? "" : total;
    draw();
  };
  $("clear").addEventListener("click", () => setScenario(games.map(() => null), null));
  $("random").addEventListener("click", () => setScenario(games.map((g) => g.teams[Math.random() < Engine.homeChance(g) ? 1 : 0]), Engine.randomTotal()));
  $("path").addEventListener("click", () => {
    // The likeliest set of results that makes them win. Their own guess stands in for the total if it comes to a tie.
    const real = reality(), a = Engine.analyze(games, entries, real.results, real.total), mine = myIndex(), results = a.bestPath(mine);
    const tied = Engine.leaders(entries, Engine.analyze(games, entries, results, null).points, null).winners === null;
    setScenario(results, tied && real.total === null ? entries[mine].tiebreaker : null);
  });

  showView();
  if (practice) setUpPractice();
  else {
    start();
    // Scores refresh every minute while the page is on screen, and right away when someone comes back to it.
    // The page is only redrawn if a score changed, so it doesn't jump around under someone's finger.
    const refresh = async () => {
      if (document.hidden || !entries) return;
      const before = JSON.stringify(live);
      await loadScores();
      if (JSON.stringify(live) !== before) draw();
      else drawStatus(reality().results.filter((r) => r !== null).length);
    };
    setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
  }
})();
