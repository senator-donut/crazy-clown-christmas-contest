// The pool's scoring math, with no page code. Used by standings.js and test/engine-test.js.
//   game:    { teams: [away, home], fav, line, odds: [away, home] moneylines, if known,
//              live: the home team's chance right now, from 0 to 1, if it's being played }
//   entry:   { name, tiebreaker, picks: [{ team, points } or null, one per game] }
//   results: one per game: null (not finished), a team name, or "TIE" (nobody scores)
//   total:   the Giants at Lions total, or null if it isn't known
(() => {
  // Chances weigh games by the live odds during a game, then the moneyline, then the spread,
  // and totals by the over/under. NFL margins and totals both land about 13.5 points either side of the line.
  const SPREAD = 13.5, OVER_UNDER = 50, MAX_TOTAL = 150;
  const normal = (z) => { // chance a normal value is below z (Abramowitz and Stegun 26.2.17)
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const tail = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) *
      t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z > 0 ? 1 - tail : tail;
  };
  const implied = (line) => (line < 0 ? -line / (100 - line) : 100 / (100 + line));
  function homeChance(g) {
    if (Number.isFinite(g.live)) return Math.min(0.999, Math.max(0.001, g.live)); // it isn't over until it's final
    if (!g.odds) return normal((g.fav === g.teams[1] ? g.line : -g.line) / SPREAD);
    const [away, home] = g.odds.map(implied); // together a little over 100%: the bookmaker's cut
    return home / (away + home);
  }
  const totalChance = Array.from({ length: MAX_TOTAL + 1 }, (_, t) => Math.exp(-(((t - OVER_UNDER) / SPREAD) ** 2) / 2));
  const totalSum = totalChance.reduce((a, b) => a + b);

  // Of the tied entries, who wins at this total: closest guess either way, and equal misses split.
  function closest(entries, tied, total) {
    const miss = (e) => (Number.isFinite(entries[e].tiebreaker) ? Math.abs(entries[e].tiebreaker - total) : Infinity);
    const best = Math.min(...tied.map(miss));
    return tied.filter((e) => miss(e) === best);
  }

  // The totals that decide a tie, as [{ from, to, winners }] with neighbors merged.
  function tieRanges(entries, tied) {
    const ranges = [];
    for (let t = 0; t <= MAX_TOTAL; t++) {
      const winners = closest(entries, tied, t), last = ranges[ranges.length - 1];
      if (last && last.winners.join() === winners.join()) last.to = t;
      else ranges.push({ from: t, to: t, winners });
    }
    return ranges;
  }

  // Plays out every combination of the unfinished games.
  function analyze(games, entries, results, total = null) {
    const n = entries.length;
    const open = games.map((_, i) => i).filter((i) => results[i] === null);
    const points = entries.map((e) => e.picks.reduce((sum, p, i) => sum + (p && results[i] === p.team ? p.points : 0), 0));
    const max = entries.map((e, k) => points[k] + open.reduce((sum, i) => sum + (e.picks[i] ? e.picks[i].points : 0), 0));

    // Work out each half of the unfinished games once, then combine halves. Bit b set = home team won.
    const half = (list) => {
      const size = 1 << list.length, pts = new Int32Array(size * n), prob = new Float64Array(size);
      for (let mask = 0; mask < size; mask++) {
        prob[mask] = 1;
        list.forEach((i, b) => {
          const side = (mask >> b) & 1, home = homeChance(games[i]);
          prob[mask] *= side ? home : 1 - home;
          entries.forEach((e, k) => {
            const p = e.picks[i];
            if (p && p.team === games[i].teams[side]) pts[mask * n + k] += p.points;
          });
        });
      }
      return { size, pts, prob };
    };
    const lowBits = open.length >> 1;
    const low = half(open.slice(0, lowBits)), high = half(open.slice(lowBits));

    const chance = new Array(n).fill(0), wins = new Array(n).fill(0), maybe = new Array(n).fill(0);
    const best = entries.map(() => ({ score: 0, mask: 0 }));
    const sideChance = entries.map(() => open.map(() => [0, 0]));
    const sidePossible = entries.map(() => open.map(() => [0, 0]));

    const shareCache = new Map();
    const shares = (tied) => { // [[entry, share of the win]]
      const key = tied.join();
      if (!shareCache.has(key)) {
        const sum = new Map();
        const add = (t, weight) => { const w = closest(entries, tied, t); w.forEach((e) => sum.set(e, (sum.get(e) || 0) + weight / w.length)); };
        if (total !== null) add(total, 1);
        else totalChance.forEach((w, t) => add(t, w / totalSum));
        shareCache.set(key, [...sum]);
      }
      return shareCache.get(key);
    };

    for (let h = 0; h < high.size; h++) {
      for (let l = 0; l < low.size; l++) {
        let top = -1, tied = [];
        for (let e = 0; e < n; e++) {
          const p = points[e] + high.pts[h * n + e] + low.pts[l * n + e];
          if (p > top) { top = p; tied = [e]; } else if (p === top) tied.push(e);
        }
        if (!tied.length) continue;
        const mask = (h << lowBits) | l, prob = high.prob[h] * low.prob[l];
        for (const [e, share] of tied.length === 1 ? [[tied[0], 1]] : shares(tied)) {
          const weight = prob * share;
          chance[e] += weight;
          if (share > 1 - 1e-9) wins[e]++; else maybe[e]++;
          if (weight > best[e].score) best[e] = { score: weight, mask };
          for (let b = 0; b < open.length; b++) {
            const side = (mask >> b) & 1;
            sideChance[e][b][side] += weight;
            sidePossible[e][b][side]++;
          }
        }
      }
    }

    // For one entry: what each unfinished game means for their chance.
    const paths = (e) => open.map((i, b) => {
      const home = homeChance(games[i]), given = [sideChance[e][b][0] / (1 - home), sideChance[e][b][1] / home];
      const side = given[1] > given[0] ? 1 : 0;
      return { game: i, team: games[i].teams[side], must: sidePossible[e][b][1 - side] === 0, chance: given[side], gain: given[side] - chance[e] };
    });
    // The likeliest way for one entry to win, as a full list of results, or null if they can't.
    const bestPath = (e) => (wins[e] + maybe[e] === 0 ? null
      : results.map((r, i) => (r !== null ? r : games[i].teams[(best[e].mask >> open.indexOf(i)) & 1])));

    return { open, points, max, chance, wins, maybe, outcomes: 2 ** open.length, paths, bestPath };
  }

  // Who has the most points right now, and who wins once ties are settled (null while a tie waits on the total).
  function leaders(entries, points, total) {
    const top = Math.max(...points), tied = entries.map((_, e) => e).filter((e) => points[e] === top);
    return { top, tied, winners: tied.length === 1 ? tied : total === null ? null : closest(entries, tied, total) };
  }

  const randomTotal = () => {
    let r = Math.random() * totalSum;
    return Math.max(0, totalChance.findIndex((w) => (r -= w) <= 0));
  };

  const api = { analyze, leaders, tieRanges, homeChance, randomTotal };
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.PoolEngine = api;
})();
