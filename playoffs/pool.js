// Everything on the page comes from this file. Edit it as the playoffs go on.
window.POOL = {
  // The line under the title.
  note: "Teams go in once the regular season ends. The playoffs start Saturday, January 16.",

  // Who drew each seed, 1 through 7. Shared entries are joined with " & ".
  draw: {
    AFC: ["Paul Jr", "Dan", "Kyle", "Joe", "Greyson & Kieran", "Harry & Ann Marie", "Chris"],
    NFC: ["Paul Sr", "Andrew", "Armin & Declan", "Bryan", "Catherine & Ryan", "Richard & Cam", "Greg"],
  },

  // The team in each seed, 1 through 7, such as "Bills". Leave "" until it's known.
  teams: {
    AFC: ["", "", "", "", "", "", ""],
    NFC: ["", "", "", "", "", "", ""],
  },

  // One row per game, with the Boston Globe's line:
  //   before the game: ["Broncos", 3.5, "Browns"]                      favorite, line, underdog
  //   after the game:  ["Broncos", 3.5, "Browns", "Broncos", "Chris"]  plus the winner, and who has that team now
  // The page marks it as a steal when the winner changes hands. Whoever is left without a team is out.
  rounds: {
    "Wild Card Round": [
    ],
    "Divisional Round": [
    ],
    "Conference Championships": [
    ],
    "Super Bowl": [
    ],
  },
};
