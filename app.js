(() => {
  const { endpoint, deadline } = window.POOL_CONFIG;
  const $ = (id) => document.getElementById(id);
  const DRAFT = "cccc-2026-draft";
  const games = window.POOL_TIERS.flatMap((tier) =>
    tier.games.map(([away, home, fav, line, kickoff]) => ({ away, home, fav, line, kickoff, tier })));
  const closesAt = new Date(deadline);
  const isClosed = () => Date.now() >= closesAt.getTime();

  let state = { name: "", tiebreaker: "", picks: games.map(() => ({ team: "", points: 0 })) };
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT));
    if (saved && saved.picks.length === games.length) state = saved;
  } catch { /* no usable draft */ }
  const save = () => { try { localStorage.setItem(DRAFT, JSON.stringify(state)); } catch { /* storage off */ } };

  const el = (tag, props = {}, ...kids) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  };

  // Black or white text, whichever reads better on the color.
  function textOn(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000" : "#fff";
  }

  function build() {
    let i = 0;
    for (const tier of window.POOL_TIERS) {
      const section = el("section", { className: "tier" },
        el("h2", { textContent: tier.title }),
        el("p", { textContent: `Use each number from ${tier.min} to ${tier.max} once.` }));
      for (const _ of tier.games) section.append(gameRow(i++));
      $("tiers").append(section);
    }
  }

  // Kickoffs are stored as Eastern clock times, so format them without any zone shift.
  const kickoffText = (kickoff) => new Date(`${kickoff}:00Z`).toLocaleString("en-US", {
    timeZone: "UTC", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  }) + " ET";

  function gameRow(i) {
    const g = games[i];
    const row = el("fieldset", { id: `game-${i}` },
      el("legend", { className: "sr", textContent: `${g.away} at ${g.home}` }),
      el("p", { className: "when", textContent: kickoffText(g.kickoff) }));
    for (const team of [g.away, g.home]) {
      const input = el("input", { type: "radio", name: `game-${i}`, value: team });
      input.addEventListener("change", () => { state.picks[i].team = team; changed(); });
      const note = (team === g.home ? "Home" : "Away") + (team === g.fav ? `, −${g.line}` : `, +${g.line}`);
      const label = el("label", { className: "team" }, input, el("span", {}, team, el("small", { textContent: note })));
      const [primary, secondary] = window.TEAM_COLORS[team];
      label.style.setProperty("--team", primary);
      label.style.setProperty("--trim", secondary);
      label.style.setProperty("--on-team", textOn(primary));
      row.append(label);
    }
    const select = el("select", { id: `points-${i}` });
    select.setAttribute("aria-label", `Confidence points for ${g.away} at ${g.home}`);
    select.addEventListener("change", () => setPoints(i, Number(select.value)));
    row.append(select);
    return row;
  }

  // Choosing a number another game already has swaps the two.
  function setPoints(i, points) {
    const other = points ? state.picks.findIndex((p, j) => j !== i && p.points === points) : -1;
    if (other >= 0) {
      state.picks[other].points = state.picks[i].points;
      const now = state.picks[other].points;
      $("live").textContent = `${games[other].away} at ${games[other].home} ${now ? `now has ${now}` : "needs a new number"}.`;
    }
    state.picks[i].points = points;
    changed();
  }

  function changed() { save(); showError(""); render(); }

  function render() {
    games.forEach((g, i) => {
      const row = $(`game-${i}`), pick = state.picks[i], select = $(`points-${i}`);
      row.querySelectorAll("input").forEach((r) => { r.checked = r.value === pick.team; });
      const options = [new Option("Points", "0")];
      for (let n = g.tier.max; n >= g.tier.min; n--) {
        const used = state.picks.some((p, j) => j !== i && p.points === n);
        options.push(new Option(used ? `${n} (used)` : String(n), String(n)));
      }
      select.replaceChildren(...options);
      select.value = String(pick.points);
      if (pick.team && pick.points) row.classList.remove("missing");
    });
    const done = state.picks.filter((p) => p.team && p.points).length;
    $("progress").textContent = `${done} of ${games.length} games done`;
  }

  function findProblems() {
    const problems = [];
    const nameOk = state.name.trim().length > 0;
    const tb = state.tiebreaker.trim();
    const tbOk = /^\d{1,3}$/.test(tb);
    $("name").classList.toggle("missing", !nameOk);
    $("tiebreaker").classList.toggle("missing", !tbOk);
    if (!nameOk) problems.push("your name");
    let open = 0;
    state.picks.forEach((p, i) => {
      const bad = !p.team || !p.points;
      $(`game-${i}`).classList.toggle("missing", bad);
      if (bad) open++;
    });
    if (open) problems.push(`a team and points for ${open} ${open === 1 ? "game" : "games"}`);
    if (!tbOk) problems.push("a whole number for the tiebreaker");
    return problems;
  }

  const showError = (text) => {
    $("error").textContent = text;
    $("error").hidden = !text;
    if (text) $("error").focus();
  };

  function receipt() {
    const lines = state.picks
      .slice()
      .sort((a, b) => b.points - a.points)
      .map((p) => `${p.points}  ${p.team}`);
    return [`Crazy Clown Christmas Contest 2026`, state.name.trim(), "", ...lines, "", `Tiebreaker: ${state.tiebreaker.trim()}`].join("\n");
  }

  function showDone(title, text) {
    $("form").hidden = true;
    $("done").hidden = false;
    $("done-title").textContent = title;
    $("done-text").textContent = text;
    $("receipt").textContent = receipt();
    $("done").focus();
    window.scrollTo(0, 0);
  }

  async function submit(event) {
    event.preventDefault();
    showError("");
    if (isClosed()) return checkClosed();
    const problems = findProblems();
    if (problems.length) return showError(`Still needed: ${problems.join("; ")}.`);
    if (!endpoint) return showDone("Your picks are ready", "They have not been submitted. Copy them and send them in.");

    const button = $("submit");
    button.disabled = true;
    button.textContent = "Submitting…";
    try {
      // A plain-text body avoids a CORS preflight, which Apps Script can't answer.
      const res = await fetch(endpoint, {
        method: "POST",
        body: JSON.stringify({ name: state.name.trim(), tiebreaker: Number(state.tiebreaker), picks: state.picks }),
      });
      const out = await res.json();
      if (!out.ok) return showError(out.error || "Your entry wasn't accepted. Check your picks and try again.");
      showDone("You're in!", out.updated
        ? "Your new picks replaced your earlier entry. Here's what we have:"
        : "Your entry is saved. Here's what we have:");
    } catch {
      showError("We couldn't confirm your entry was saved. Check your connection and submit again. Sending it twice is fine, because only your latest entry counts.");
    } finally {
      button.disabled = false;
      button.textContent = endpoint ? "Submit entry" : "Review picks";
    }
  }

  function checkClosed() {
    if (!isClosed()) return;
    $("closed").hidden = false;
    $("offline").hidden = true;
    $("form").hidden = true;
    $("again").hidden = true;
  }

  build();
  $("name").value = state.name;
  $("tiebreaker").value = state.tiebreaker;
  for (const id of ["name", "tiebreaker"]) {
    $(id).addEventListener("input", () => { state[id] = $(id).value; $(id).classList.remove("missing"); showError(""); save(); });
  }
  $("form").addEventListener("submit", submit);
  $("again").addEventListener("click", () => { $("done").hidden = true; $("form").hidden = false; window.scrollTo(0, 0); });
  $("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(receipt());
      $("copy").textContent = "Copied";
      setTimeout(() => { $("copy").textContent = "Copy picks"; }, 2000);
    } catch {
      getSelection().selectAllChildren($("receipt"));
    }
  });
  const when = closesAt.toLocaleString("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
  $("deadline").textContent = `Entries close ${when} Eastern.`;
  if (!endpoint) { $("offline").hidden = false; $("submit").textContent = "Review picks"; }
  render();
  checkClosed();
})();
