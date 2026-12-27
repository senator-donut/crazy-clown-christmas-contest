# Playoff Blind Draw

One page that shows who drew each seed, who has which team now, and who's out. Everything on it comes from `pool.js`. The site doesn't look up scores or work out who covered.

Address: https://senator-donut.github.io/crazy-clown-christmas-contest/playoffs/

## Updating it

Edit `pool.js` and commit it to `main`. The page changes within about 10 minutes.

1. **After the regular season:** fill in `teams`, seeds 1 through 7 for each conference. Use names like "Bills" or "49ers".
2. **When the Globe prints the lines:** add a row for each game under its round, as favorite, line, underdog. Use 0 for a pick'em.

   `["Broncos", 3.5, "Browns"],`
3. **After each game:** add the winner and who has that team now.

   `["Broncos", 3.5, "Browns", "Broncos", "Chris"],`

If the team changed hands, the page marks it as a steal. The other person in that game is out. After the Super Bowl, the page announces the winner.

Names have to match the draw exactly, such as "Harry & Ann Marie". If something doesn't match, a box at the top of the page says what to fix.

`note` in `pool.js` is the line under the title. `robber.svg` is the clown, and `preview.png` and `icon.png` are pictures of it. After changing `style.css`, `teams.js` or `site.js`, raise its `?v=` number in `index.html`.
