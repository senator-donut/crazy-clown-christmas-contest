# Playoff Blind Draw

One page that shows who drew each seed, who has which team now, and who's out. Results and lines are typed into `pool.js`. The site doesn't look up scores or work out who covered.

Address: https://senator-donut.github.io/crazy-clown-christmas-contest/playoffs/

## Updating it

Edit `pool.js` and commit it to `main`. The page changes within about 10 minutes.

1. **Until the regular season ends:** each person's bar shows the odds of getting each team. See below for how to refresh them.
2. **Once the seeds are set:** fill in `teams`, seeds 1 through 7 for each conference. Use names like "Bills" or "49ers". A team typed here replaces the odds for that seed.
3. **When the Globe prints the lines:** add a row for each game under its round, as favorite, line, underdog. Use 0 for a pick'em.

   `["Broncos", 3.5, "Browns"],`
4. **After each game:** add the winner and who has that team now.

   `["Broncos", 3.5, "Browns", "Broncos", "Chris"],`

If the team changed hands, the page marks it as stolen. The other person in that game is out. After the Super Bowl, the page announces the winner.

Names have to match the draw exactly, such as "Harry & Ann Marie". If something doesn't match, a box at the top of the page says what to fix.

`note` in `pool.js` is the line under the title. After changing `style.css`, `teams.js` or `site.js`, raise its `?v=` number in `index.html`.

## Seed odds

Run `node playoffs/tools/odds.js` and commit `odds.js`. It needs Node and curl.

It plays out the rest of the regular season 50,000 times and counts where each team lands.

- **Results and betting lines** come from [nflverse](https://github.com/nflverse/nfldata), not the Globe. The latest final scores come from ESPN. A game without a moneyline uses its point spread. A game with neither, usually in the last week, uses team ratings based on recent spreads.
- **Seeds** follow the NFL's tiebreakers (`tools/seeds.js`), which give the real seeds for every season from 2002 through 2025. The last few steps, after strength of schedule, are simplified.
- **Not counted:** ties, and teams resting starters once their seed is locked.

## Artwork

The pennants are drawn by `style.css` in the colors from `teams.js`. `preview.png` is the picture shown when the link is texted, `icon.png` is the home screen icon, made from `logo.svg` (14 pennants, one per person), and `favicon.svg` is a simpler version for browser tabs (7 pennants, one per seed).

The font is Besley. Its license is in `fonts/LICENSE`.
