// Same order as the pool spreadsheet: [away, home, favorite, line, kickoff].
// Kickoffs are Eastern time.
// Keep the teams and tiers the same as in apps-script/Code.gs.
window.POOL_TIERS = [
  { title: "Group 1: 10–16 points", min: 10, max: 16, games: [
    ["Patriots", "Jets", "Jets", 1.5, "2026-12-27T13:00"],
    ["Titans", "Raiders", "Raiders", 2.5, "2026-12-27T16:05"],
    ["49ers", "Chiefs", "49ers", 3, "2026-12-27T16:25"],
    ["Bills", "Broncos", "Bills", 3, "2026-12-25T16:30"],
    ["Browns", "Ravens", "Ravens", 3, "2026-12-27T13:00"],
    ["Panthers", "Steelers", "Panthers", 3, "2026-12-27T13:00"],
    ["Buccaneers", "Falcons", "Buccaneers", 3, "2026-12-27T13:00"],
  ]},
  { title: "Group 2: 6–9 points", min: 6, max: 9, games: [
    ["Packers", "Bears", "Bears", 3.5, "2026-12-25T13:00"],
    ["Chargers", "Dolphins", "Chargers", 4.5, "2026-12-27T13:00"],
    ["Rams", "Seahawks", "Seahawks", 3.5, "2026-12-25T20:15"],
    ["Jaguars", "Cowboys", "Jaguars", 3.5, "2026-12-27T20:20"],
  ]},
  { title: "Group 3: 1–5 points", min: 1, max: 5, games: [
    ["Commanders", "Vikings", "Vikings", 7, "2026-12-26T20:00"],
    ["Texans", "Eagles", "Texans", 7, "2026-12-24T20:15"],
    ["Cardinals", "Saints", "Saints", 6.5, "2026-12-27T13:00"],
    ["Bengals", "Colts", "Bengals", 7, "2026-12-26T16:30"],
    ["Giants", "Lions", "Lions", 6, "2026-12-28T20:15"],
  ]},
];

// Moneylines from Pinnacle, Friday, Dec 25, 2026, about 6 PM ET. They set the chances on the standings page.
// A game without both teams here uses the spread above instead.
window.MONEY_LINES = {
  Rams: 175, Seahawks: -196,
  Bengals: -402, Colts: 323,
  Commanders: 281, Vikings: -341,
  Buccaneers: -172, Falcons: 151,
  Patriots: 136, Jets: -154,
  Cardinals: 229, Saints: -271,
  Browns: 153, Ravens: -175,
  Panthers: -155, Steelers: 137,
  Chargers: -223, Dolphins: 192,
  Titans: 138, Raiders: -157,
  "49ers": -156, Chiefs: 138,
  Jaguars: -201, Cowboys: 175,
  Giants: 224, Lions: -264,
};

// [primary, secondary], from github.com/nflverse/nflverse-pbp (teams_colors_logos.csv).
window.TEAM_COLORS = {
  "49ers": ["#AA0000", "#B3995D"],
  "Bears": ["#0B162A", "#E64100"],
  "Bengals": ["#FB4F14", "#000000"],
  "Bills": ["#00338D", "#C60C30"],
  "Broncos": ["#002244", "#FB4F14"],
  "Browns": ["#FF3C00", "#311D00"],
  "Buccaneers": ["#A71930", "#322F2B"],
  "Cardinals": ["#97233F", "#000000"],
  "Chargers": ["#007BC7", "#FFC20E"],
  "Chiefs": ["#E31837", "#FFB612"],
  "Colts": ["#002C5F", "#A5ACAF"],
  "Commanders": ["#5A1414", "#FFB612"],
  "Cowboys": ["#002244", "#B0B7BC"],
  "Dolphins": ["#008E97", "#F58220"],
  "Eagles": ["#004C54", "#A5ACAF"],
  "Falcons": ["#A71930", "#000000"],
  "Giants": ["#0B2265", "#A71930"],
  "Jaguars": ["#006778", "#000000"],
  "Jets": ["#003F2D", "#000000"],
  "Lions": ["#0076B6", "#B0B7BC"],
  "Packers": ["#203731", "#FFB612"],
  "Panthers": ["#0085CA", "#000000"],
  "Patriots": ["#002244", "#C60C30"],
  "Raiders": ["#000000", "#A5ACAF"],
  "Rams": ["#003594", "#FFD100"],
  "Ravens": ["#241773", "#9E7C0C"],
  "Saints": ["#D3BC8D", "#000000"],
  "Seahawks": ["#002244", "#69BE28"],
  "Steelers": ["#000000", "#FFB612"],
  "Texans": ["#03202F", "#A71930"],
  "Titans": ["#4495D2", "#D50A0A"],
  "Vikings": ["#4F2683", "#FFC62F"],
};
