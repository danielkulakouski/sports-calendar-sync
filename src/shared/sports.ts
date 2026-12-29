/** Single source of truth for supported sports, shared by the UI and the Worker. */
export type Sport = readonly [id: string, name: string];

/** `id` is an ESPN scoreboard path (or "boxing", which has its own feed). */
export const GROUPS: ReadonlyArray<readonly [group: string, sports: readonly Sport[]]> = [
  ["Combat", [["boxing", "Boxing"], ["mma/ufc", "UFC"], ["mma/pfl", "PFL"]]],
  ["Soccer", [
    ["soccer/eng.1", "Premier League"], ["soccer/uefa.champions", "Champions League"], ["soccer/usa.1", "MLS"],
    ["soccer/esp.1", "La Liga"], ["soccer/ita.1", "Serie A"], ["soccer/ger.1", "Bundesliga"], ["soccer/fra.1", "Ligue 1"],
  ]],
  ["North American sports", [
    ["hockey/nhl", "NHL"], ["basketball/nba", "NBA"], ["basketball/wnba", "WNBA"],
    ["basketball/mens-college-basketball", "NCAA Basketball"], ["football/nfl", "NFL"],
    ["football/college-football", "NCAA Football"], ["baseball/mlb", "MLB"],
  ]],
  ["Motorsport", [["racing/f1", "Formula 1"], ["racing/nascar-premier", "NASCAR"], ["racing/irl", "IndyCar"]]],
  ["Golf & tennis", [["golf/pga", "PGA Tour"], ["golf/lpga", "LPGA"], ["tennis/atp", "ATP Tennis"], ["tennis/wta", "WTA Tennis"]]],
];

export const SPORTS: Record<string, string> = Object.fromEntries(GROUPS.flatMap(([, sports]) => sports));
