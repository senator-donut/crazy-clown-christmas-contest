# Crazy Clown Christmas Contest

An entry form for the 2026 pool. The site is static and runs on GitHub Pages. Entries go to a private Google Sheet through a small Google Apps Script.

## Connect the Google Sheet

Do this from the Google account that should own the entries.

1. Create a blank Google Sheet.
2. Choose **Extensions > Apps Script**. Replace the sample code with all of `apps-script/Code.gs`, then save.
3. Choose `setup` in the function menu, click **Run**, and approve the permission request. Google warns that the app is unverified, because you just wrote it. The sheet now has **Entries** and **All submissions** tabs.
4. Click **Deploy > New deployment** and choose **Web app**. Set **Execute as** to **Me** and **Who has access** to **Anyone**, then deploy.
5. Copy the web app URL, which ends in `/exec`, into `endpoint` in `config.js`. Raise the `?v=` numbers in `index.html`, then commit both files.
6. Submit a test entry on the site, check that it reaches the sheet, then delete its rows.

If you edit the script later, use **Deploy > Manage deployments > Edit > New version**. That keeps the same URL.

## How entries are stored

- **Entries** has one row per entry, with columns in the same order as the original spreadsheet.
- **Nothing is ever overwritten.** If a name is already used, the new entry gets a number, such as "Paul 2". Its row is highlighted and marked in the **Flag** column, and the script's owner gets an email. This also happens when someone sends changed picks. Every row counts in the standings, so delete any that shouldn't. Capital letters, spaces and punctuation don't make a name different.
- **Results** is for corrections. Winners normally come from live scores, but anything chosen or typed here is used instead.
- **All submissions** keeps every version with its time, in case someone enters under the wrong name.

There are no logins, so anyone with the link can enter under any name.

## Standings

`standings.html` shows points, everyone's picks, and a "What if?" page for trying out results.

- **Picks stay hidden until the deadline.** Before then, the script answers standings requests with "still open" and nothing else. The check runs in Google's script, so changing a phone's clock doesn't get around it. After the deadline, names, picks and tiebreaker guesses are public to anyone with the link.
- **Scores** come from ESPN's public scoreboard, which is free but unofficial. If it stops working, fill in the **Results** tab.
- **Rules:** picks are straight up. A tied game scores nothing. Most points wins, and ties go to the closest Giants at Lions total, over or under. Equal guesses split. Only first place counts.
- **Chances** play out every combination of unfinished games, weighing each game by its moneyline, or by its point spread if it has none. While a game is being played, they use ESPN's live win probability, which comes with the scores.
- **Practice:** add `?practice` to the address to see the page with made-up players. It also reports whether live scores are reaching your browser.

## Change the pool

- Deadline: `config.js` and `apps-script/Code.gs`
- Teams and point ranges: `games.js` and `apps-script/Code.gs`
- Kickoff times (Eastern): `games.js`
- Week used for live scores: `SCORES` in `standings.js`
- Lines: `games.js` (shown on the form for reference, since picks are straight up, and used for the chances if a game has no moneyline)
- Moneylines, for the chances: `games.js`
- Team colors: `games.js`
- Tiebreaker game and over/under: `index.html`, plus the Giants at Lions label in `app.js`
- Clown: `clown.svg`. The link preview (`preview.png`) and phone icon (`icon.png`) are pictures of it.

Browsers can hold on to old files for about 10 minutes. After changing a `.js` or `.css` file, raise its `?v=` number in `index.html` and `standings.html` so visitors get the new version right away.

Run `node test/test.js` to check that the site and script agree, and `node test/engine-test.js` to check the scoring.

## Playoff Blind Draw

A separate page for the NFL playoffs, in the `playoffs` folder. See `playoffs/README.md`.
