(() => {
  const { endpoint, deadline } = window.POOL_CONFIG;
  const $ = (id) => document.getElementById(id);
  const DRAFT = "cccc-2026-draft", SENT = "cccc-2026-sent";
  const games = window.POOL_TIERS.flatMap((tier) =>
    tier.games.map(([away, home, fav, line, kickoff]) => ({ title: `${away} at ${home}`, teams: [away, home], fav, line, kickoff, tier })));
  const closesAt = new Date(deadline);
  const isClosed = () => Date.now() >= closesAt.getTime();
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  // ---- Saved data: the form as it stands, and the last entry sent from this browser.
  const load = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const store = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is off */ } };
  const isEntry = (e) => Boolean(e) && Array.isArray(e.picks) && e.picks.length === games.length;
  // A private ID proves an update comes from the browser that sent the entry, so nobody
  // else who types the same name can replace it. sentAs is the name it was last sent under.
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  const blank = () => ({ id: newId(), sentAs: "", name: "", tiebreaker: "", picks: games.map(() => ({ team: "", points: 0 })) });

  let state = load(DRAFT);
  if (!isEntry(state)) state = blank();
  if (!state.id) state.id = newId();
  let sent = load(SENT); // { at, entry, id, duplicate }
  if (!sent || !isEntry(sent.entry)) sent = null;

  const cleanName = (name) => name.trim().replace(/\s+/g, " ");
  const nameKey = (name) => name.toLowerCase().replace(/[^\p{L}\d]/gu, ""); // same rule as Code.gs
  const currentEntry = () => ({ name: cleanName(state.name), tiebreaker: Number(state.tiebreaker), picks: state.picks });
  const matchesSent = () => Boolean(sent) && state.tiebreaker.trim() !== "" && JSON.stringify(currentEntry()) === JSON.stringify(sent.entry);
  // A flagged entry can be given a new name; any other new name makes a separate entry.
  const isUpdate = () => Boolean(sent) && (nameKey(state.name) === nameKey(sent.entry.name) || Boolean(sent.duplicate && state.id === sent.id));
  const sentWhen = () => {
    const d = new Date(sent.at);
    return `${d.toLocaleDateString("en-US", { weekday: "long" })} at ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
  };

  let attempted = false; // has Submit been pressed with something missing?
  let message = null; // { text, game?, error? }

  // ---- Building the page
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
  function paint(node, team) {
    const [primary, secondary] = window.TEAM_COLORS[team];
    node.style.setProperty("--team", primary);
    node.style.setProperty("--trim", secondary);
    node.style.setProperty("--on-team", textOn(primary));
    return node;
  }

  // Kickoffs are stored as Eastern clock times, so format them without any zone shift.
  const kickoffText = (kickoff) => new Date(`${kickoff}:00Z`).toLocaleString("en-US", {
    timeZone: "UTC", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  }) + " ET";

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

  function gameRow(i) {
    const g = games[i];
    const row = el("fieldset", { id: `game-${i}` },
      el("legend", { className: "sr-only", textContent: g.title }),
      el("p", { className: "when" }, el("span", { textContent: kickoffText(g.kickoff) }), el("span", { className: "need" })));
    g.teams.forEach((team, side) => {
      const input = el("input", { type: "radio", name: `game-${i}`, value: team });
      input.addEventListener("change", () => { state.picks[i].team = team; changed(); });
      const note = (side ? "Home" : "Away") + (team === g.fav ? `, favored by ${g.line}` : "");
      row.append(paint(el("label", { className: "team" }, input, el("span", {}, team, el("small", { textContent: note }))), team));
    });
    const chips = el("div", { className: "chips" });
    chips.setAttribute("role", "toolbar");
    chips.setAttribute("aria-label", `Points for ${g.title}`);
    for (let n = g.tier.max; n >= g.tier.min; n--) {
      const chip = el("button", { type: "button", className: "chip", textContent: n });
      chip.dataset.points = n;
      chip.addEventListener("click", () => setPoints(i, n));
      chips.append(chip);
    }
    // One Tab stop per game; the arrow keys move between numbers.
    chips.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const all = [...chips.children];
      all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus();
    });
    row.append(chips);
    return row;
  }

  // ---- Changing picks
  // Choosing a number another game already has trades the two, and says so.
  function setPoints(i, points) {
    const picks = state.picks, mine = picks[i].points;
    let note = null;
    if (mine === points) {
      picks[i].points = 0;
    } else {
      const other = picks.findIndex((p, j) => j !== i && p.points === points);
      if (other >= 0) {
        picks[other].points = mine;
        note = { game: other, text: mine ? `now has ${mine}.` : "needs a new number." };
      }
      picks[i].points = points;
    }
    changed(note);
  }

  function changed(note = null) {
    message = note;
    store(DRAFT, state);
    render();
  }

  // ---- What's still missing
  function missingItems() {
    const items = [];
    if (!cleanName(state.name)) items.push({ label: "your name", target: () => $("name") });
    games.forEach((g, i) => {
      const { team, points } = state.picks[i];
      if (team && points) return;
      items.push({ label: g.title, game: true, target: () => $(`game-${i}`).querySelector(team ? ".chip:not(.used)" : "input") });
    });
    if (!/^\d{1,3}$/.test(state.tiebreaker.trim())) items.push({ label: "the tiebreaker", target: () => $("tiebreaker") });
    return items;
  }

  function goTo(item) {
    const node = item.target();
    (node.closest("fieldset") || node).scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" });
    node.focus({ preventScroll: true });
  }

  const linkTo = (item) => {
    const button = el("button", { type: "button", className: "link", textContent: item.label });
    button.addEventListener("click", () => goTo(item));
    return button;
  };

  // ---- Drawing the current state
  function render() {
    const missing = missingItems();

    games.forEach((g, i) => {
      const row = $(`game-${i}`), pick = state.picks[i];
      const noTeam = !pick.team, noPoints = !pick.points;
      const flagged = attempted || (message && message.game === i);
      row.querySelectorAll("input").forEach((r) => { r.checked = r.value === pick.team; });
      const chips = [...row.querySelectorAll(".chip")];
      for (const chip of chips) {
        const n = Number(chip.dataset.points);
        const holder = state.picks.findIndex((p, j) => j !== i && p.points === n);
        chip.classList.toggle("used", holder >= 0);
        chip.setAttribute("aria-pressed", String(n === pick.points));
        chip.setAttribute("aria-label", holder >= 0 ? `${n} points, used on ${games[holder].title}` : `${n} points`);
        chip.tabIndex = -1;
      }
      (chips.find((c) => Number(c.dataset.points) === pick.points) || chips.find((c) => !c.classList.contains("used")) || chips[0]).tabIndex = 0;
      row.classList.toggle("missing-team", attempted && noTeam);
      row.classList.toggle("missing-points", Boolean(flagged) && noPoints);
      row.querySelector(".need").textContent = !flagged ? ""
        : attempted && noTeam && noPoints ? "Pick a team and a number"
        : attempted && noTeam ? "Pick a team"
        : noPoints ? "Needs a number" : "";
    });
    $("name").classList.toggle("missing", attempted && missing.some((m) => m.label === "your name"));
    $("tiebreaker").classList.toggle("missing", attempted && missing.some((m) => m.label === "the tiebreaker"));

    const left = missing.filter((m) => m.game).length, done = games.length - left;
    $("fill").style.width = `${(done / games.length) * 100}%`;
    $("progress").textContent = isUpdate() && !missing.length && !matchesSent() ? "Changes not sent yet" : `${done} of ${games.length} games done`;
    $("submit").textContent = !endpoint ? "Review picks" : isUpdate() ? "Update entry" : "Submit entry";

    renderMessage(missing);
    renderSent();
  }

  function renderMessage(missing) {
    const box = $("message"), parts = [];
    if (message && message.game !== undefined) {
      const i = message.game;
      parts.push(linkTo({ label: games[i].title, target: () => $(`game-${i}`).querySelector(".chip[tabindex='0']") }), ` ${message.text}`);
    } else if (message) {
      parts.push(message.text);
    } else if (attempted && missing.length) {
      const openGames = missing.filter((m) => m.game);
      const list = openGames.length > 3
        ? [...missing.filter((m) => !m.game && m.label === "your name"), { ...openGames[0], label: `${openGames.length} games` }, ...missing.filter((m) => m.label === "the tiebreaker")]
        : missing;
      parts.push("Still needed: ");
      list.forEach((item, n) => parts.push(...(n ? [", "] : []), linkTo(item)));
    }
    box.hidden = !parts.length;
    box.classList.toggle("error", Boolean(!message || message.error));
    box.replaceChildren(...parts);
  }

  function renderSent() {
    $("sent").hidden = !sent || isClosed();
    if (!sent) return;
    const same = matchesSent();
    $("undo").hidden = same || !isUpdate();
    $("sent-text").textContent = !isUpdate()
      ? `${sent.entry.name}'s entry was sent ${sentWhen()} and stays as it is. This will be a separate entry.`
      : same ? `Your entry was sent ${sentWhen()}. You can change it until entries close.`
      : `You've made changes since you sent your entry ${sentWhen()}. Press Update entry to send them.`;
  }

  // ---- Confirmation
  function receipt(entry) {
    const lines = entry.picks.slice().sort((a, b) => b.points - a.points).map((p) => `${p.points}  ${p.team}`);
    return ["Crazy Clown Christmas Contest 2026", entry.name, "", ...lines, "", `Tiebreaker: ${entry.tiebreaker}`].join("\n");
  }

  const DUPLICATE = "Your picks are saved, but there was already an entry with this name, and it hasn't been changed. If that wasn't you, tap Change my picks, add a last initial to your name and send it again. If it was you, whoever runs the pool will check which one to use.";
  const doneTitle = () => (sent.duplicate ? "Saved, but that name is taken" : `You're in, ${sent.entry.name}!`);

  let shown = null; // the entry on the confirmation card
  function showDone(entry, title, text) {
    shown = entry;
    $("form").hidden = true;
    $("sent").hidden = true;
    $("done").hidden = false;
    $("done-title").textContent = title;
    $("done-text").textContent = text;
    const ranked = entry.picks.slice().sort((a, b) => b.points - a.points);
    $("card").replaceChildren(
      el("h3", { textContent: entry.name }),
      el("p", { className: "sub", textContent: "Crazy Clown Christmas Contest 2026" }),
      el("ol", {}, ...ranked.map((p) => paint(el("li", {}, el("b", { textContent: p.points }), p.team), p.team))),
      el("p", { className: "tb", textContent: `Tiebreaker: ${entry.tiebreaker} points, Giants at Lions` }));
  }

  function showForm() {
    $("done").hidden = true;
    $("form").hidden = false;
    render();
    window.scrollTo(0, 0);
  }

  function confetti(colors) {
    if (calm.matches) return;
    const canvas = $("confetti"), ctx = canvas.getContext("2d");
    canvas.hidden = false;
    const w = canvas.width = innerWidth, h = canvas.height = innerHeight;
    const bits = Array.from({ length: 140 }, (_, n) => ({
      x: w / 2, y: h * 0.35, vx: (Math.random() - 0.5) * w * 1.6, vy: -h * (0.3 + Math.random() * 0.8),
      size: 6 + Math.random() * 7, spin: Math.random() * 12, round: n % 3 === 0, color: colors[n % colors.length],
    }));
    const start = performance.now();
    requestAnimationFrame(function frame(now) {
      const t = Math.max(0, now - start) / 1000;
      ctx.clearRect(0, 0, w, h);
      if (t > 3) { canvas.hidden = true; return; }
      ctx.globalAlpha = Math.min(1, 3 - t);
      for (const b of bits) {
        const drag = (1 - Math.exp(-1.6 * t)) / 1.6;
        ctx.save();
        ctx.translate(b.x + b.vx * drag, b.y + b.vy * drag + h * 0.32 * t * t);
        ctx.rotate(b.spin * t);
        ctx.fillStyle = b.color;
        if (b.round) { ctx.beginPath(); ctx.arc(0, 0, b.size / 2, 0, 7); ctx.fill(); }
        else ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
        ctx.restore();
      }
      requestAnimationFrame(frame);
    });
  }

  // ---- Sending
  async function submit(event) {
    event.preventDefault();
    if (isClosed()) return close();
    message = null;
    const missing = missingItems();
    attempted = missing.length > 0;
    render();
    if (attempted) return goTo(missing[0]);

    const entry = JSON.parse(JSON.stringify(currentEntry()));
    if (state.sentAs && state.sentAs !== nameKey(entry.name) && !isUpdate()) state.id = newId();
    state.sentAs = nameKey(entry.name);
    store(DRAFT, state);
    if (!endpoint) {
      showDone(entry, "Your picks are ready", "They have not been submitted. Copy them and send them in.");
      return focusDone();
    }
    const button = $("submit"), fail = (text) => { message = { text, error: true }; };
    $("form").inert = true;
    button.textContent = "Sending…";
    try {
      // A plain-text body avoids a CORS preflight, which Apps Script can't answer.
      const res = await fetch(endpoint, { method: "POST", body: JSON.stringify({ ...entry, id: state.id }) });
      const out = await res.json();
      if (out.ok) {
        sent = { at: Date.now(), entry, id: state.id, duplicate: Boolean(out.duplicate) };
        store(SENT, sent);
        showDone(entry, doneTitle(), sent.duplicate ? DUPLICATE : out.updated
          ? "Your new picks replaced your earlier entry. You can change them until entries close."
          : "Your entry is saved. You can change it until entries close.");
        focusDone();
        if (!sent.duplicate) confetti(entry.picks.flatMap((p) => window.TEAM_COLORS[p.team]));
      } else {
        fail(out.error || "Your entry wasn't accepted. Check your picks and try again.");
      }
    } catch {
      fail("We couldn't confirm your entry was saved. Check your connection and submit again. Sending it twice is fine, because only your latest entry counts.");
    } finally {
      $("form").inert = false;
      render();
      if (!$("done").hidden) $("sent").hidden = true;
    }
  }

  function focusDone() {
    window.scrollTo(0, 0);
    $("done").focus({ preventScroll: true });
  }

  // ---- Deadline
  function close() {
    $("closed").hidden = false;
    for (const id of ["offline", "sent", "form", "again", "another", "countdown"]) $(id).hidden = true;
    if (sent) showDone(sent.entry, `${sent.entry.name}'s entry`, `Sent ${sentWhen()}.`);
    else $("done").hidden = true;
  }

  function tick() {
    if (isClosed()) { clearInterval(timer); return close(); }
    const mins = Math.floor((closesAt - Date.now()) / 60000);
    const parts = [[Math.floor(mins / 1440), "day"], [Math.floor(mins / 60) % 24, "hour"], [mins % 60, "minute"]]
      .filter(([n]) => n).slice(0, 2).map(([n, unit]) => `${n} ${unit}${n === 1 ? "" : "s"}`);
    $("countdown").textContent = parts.length ? `${parts.join(", ")} left` : "Less than a minute left";
    $("countdown").hidden = false;
  }

  // ---- Start
  build();
  const fillFields = () => { $("name").value = state.name; $("tiebreaker").value = state.tiebreaker; };
  fillFields();
  for (const id of ["name", "tiebreaker"]) $(id).addEventListener("input", () => { state[id] = $(id).value; changed(); });
  $("form").addEventListener("submit", submit);
  $("again").addEventListener("click", showForm);
  $("another").addEventListener("click", () => {
    state = blank();
    attempted = false;
    fillFields();
    changed();
    showForm();
    $("name").focus();
  });
  $("undo").addEventListener("click", () => {
    state = { ...state, ...JSON.parse(JSON.stringify(sent.entry)), tiebreaker: String(sent.entry.tiebreaker) };
    attempted = false;
    fillFields();
    changed();
  });
  $("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(receipt(shown));
      $("copy").textContent = "Copied";
    } catch {
      $("copy").textContent = "Couldn't copy";
    }
    setTimeout(() => { $("copy").textContent = "Copy picks"; }, 2000);
  });
  $("deadline").textContent = "Entries close " + closesAt.toLocaleString("en-US", {
    timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).replace(/ (?=\d+:|[AP]M)/g, "\u00a0") + "\u00a0ET";
  $("offline").hidden = Boolean(endpoint);
  render();
  if (matchesSent()) showDone(sent.entry, doneTitle(), sent.duplicate ? DUPLICATE : `Sent ${sentWhen()}. You can change it until entries close.`);
  const timer = setInterval(tick, 15000);
  tick();
})();
