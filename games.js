// Same order as the pool spreadsheet: [away, home, favorite, line].
// Keep the teams and tiers the same as in apps-script/Code.gs.
window.POOL_TIERS = [
  { title: "Group 1: 10–16 points", min: 10, max: 16, games: [
    ["Patriots", "Jets", "Jets", 1.5],
    ["Titans", "Raiders", "Raiders", 2.5],
    ["49ers", "Chiefs", "49ers", 3],
    ["Bills", "Broncos", "Bills", 3],
    ["Browns", "Ravens", "Ravens", 3],
    ["Panthers", "Steelers", "Panthers", 3],
    ["Buccaneers", "Falcons", "Buccaneers", 3],
  ]},
  { title: "Group 2: 6–9 points", min: 6, max: 9, games: [
    ["Packers", "Bears", "Bears", 3.5],
    ["Chargers", "Dolphins", "Chargers", 4.5],
    ["Rams", "Seahawks", "Seahawks", 3.5],
    ["Jaguars", "Cowboys", "Jaguars", 3.5],
  ]},
  { title: "Group 3: 1–5 points", min: 1, max: 5, games: [
    ["Commanders", "Vikings", "Vikings", 7],
    ["Texans", "Eagles", "Texans", 7],
    ["Cardinals", "Saints", "Saints", 6.5],
    ["Bengals", "Colts", "Bengals", 7],
    ["Giants", "Lions", "Lions", 6],
  ]},
];
