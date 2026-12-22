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

- **Entries** has one row per person, with columns in the same order as the original spreadsheet. A second entry under the same name replaces the first.
- **All submissions** keeps every version with its time, in case someone enters under the wrong name.

There are no logins, so anyone with the link can enter under any name.

## Change the pool

- Deadline: `config.js` and `apps-script/Code.gs`
- Teams and point ranges: `games.js` and `apps-script/Code.gs`
- Kickoff times (Eastern): `games.js`
- Lines: `games.js` (shown for reference only, since picks are straight up)
- Team colors: `games.js`
- Tiebreaker game and over/under: `index.html`, plus the Giants at Lions label in `app.js`
- Clown: `clown.svg`. The link preview (`preview.png`) and phone icon (`icon.png`) are pictures of it.

Browsers can hold on to old files for about 10 minutes. After changing a `.js` or `.css` file, raise every `?v=` number in `index.html` so visitors get the new version right away.

Run `node test/test.js` to check that the site and script agree.
