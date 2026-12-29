// Pure helpers: no network and no Workers APIs, so they run under plain Node for tests.

/** Supported sources: ESPN scoreboard paths (plus "boxing", which has its own feed) mapped to display names. */
export const SPORTS = {
  "boxing": "Boxing", "mma/ufc": "UFC", "mma/pfl": "PFL",
  "soccer/eng.1": "Premier League", "soccer/uefa.champions": "Champions League", "soccer/usa.1": "MLS",
  "soccer/esp.1": "La Liga", "soccer/ita.1": "Serie A", "soccer/ger.1": "Bundesliga", "soccer/fra.1": "Ligue 1",
  "hockey/nhl": "NHL", "basketball/nba": "NBA", "basketball/wnba": "WNBA", "basketball/mens-college-basketball": "NCAA Basketball",
  "football/nfl": "NFL", "football/college-football": "NCAA Football", "baseball/mlb": "MLB",
  "racing/f1": "Formula 1", "racing/nascar-premier": "NASCAR", "racing/irl": "IndyCar",
  "golf/pga": "PGA Tour", "golf/lpga": "LPGA", "tennis/atp": "ATP Tennis", "tennis/wta": "WTA Tennis",
};

export const day = d => d.toISOString().slice(0, 10).replace(/-/g, "");
export const stamp = d => d.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
export const esc = s => s.replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;");

export const alarms = mins => mins.flatMap(m =>
  ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Reminder", `TRIGGER:-PT${m}M`, "END:VALARM"]);

/** RFC 5545 limits lines to 75 octets; continuation lines start with a space. */
export function fold(line) {
  const encoder = new TextEncoder();
  let out = "", size = 0;
  for (const ch of line) {
    const n = encoder.encode(ch).length;
    if (size + n > 74) { out += "\r\n "; size = 1; }
    out += ch; size += n;
  }
  return out;
}

/**
 * Builds a case-insensitive text matcher from filter keys. A key matches as a substring,
 * or as a regular expression when prefixed with "re:". No keys matches everything.
 */
export function matcher(keys) {
  const tests = keys.map(raw => {
    const k = raw.toLowerCase();
    if (!k.startsWith("re:")) return text => text.includes(k);
    try { const re = new RegExp(k.slice(3)); return text => re.test(text); } catch { return () => false; }
  });
  return text => !tests.length || tests.some(test => test(text.toLowerCase()));
}

/** Text an ESPN event can be filtered on: its name, notes and competitor names. */
export function searchable(e) {
  const parts = [e.name];
  const competitions = [...(e.competitions || []), ...(e.groupings || []).flatMap(g => g.competitions || [])];
  for (const c of competitions) {
    for (const n of c.notes || []) parts.push(n.headline);
    for (const p of c.competitors || []) parts.push((p.athlete || p.team || {}).displayName);
  }
  return parts.join(" | ");
}

/** Turns an ESPN event into calendar lines (3 hour default duration). */
export function eventLines(e, mins) {
  const start = new Date(e.date);
  return ["BEGIN:VEVENT", `UID:${e.id}@sportscalsync`, `DTSTAMP:${stamp(start)}`, `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(new Date(+start + 3 * 36e5))}`, `SUMMARY:${esc(e.name)}`, ...alarms(mins), "END:VEVENT"];
}

/** Shown in the calendar when one source fails, so the others still load. */
export function warningLines(sport, err, now = new Date()) {
  return ["BEGIN:VEVENT", `UID:error-${sport.replace("/", "-")}@sportscalsync`, `DTSTAMP:${stamp(now)}`,
    `DTSTART;VALUE=DATE:${day(now)}`, `SUMMARY:${esc("Could not load " + SPORTS[sport])}`,
    `DESCRIPTION:${esc(String(err.message))}`, "END:VEVENT"];
}

export const calendar = lines =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//sportscalsync//EN", "X-WR-CALNAME:Sports Calendar Sync", ...lines, "END:VCALENDAR"]
    .map(fold).join("\r\n") + "\r\n";

/** Fighter names from the main events of the boxing feed ("A VS B (+2 more)"). */
export function boxingNames(ics) {
  const text = ics.replace(/\r?\n[ \t]/g, "");
  const names = new Set();
  for (const m of text.matchAll(/^SUMMARY:\W*(.+?) VS (.+?)(?: \(\+\d+ more\))?\r?$/gim))
    for (const n of [m[1], m[2]]) names.add(n.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()));
  return [...names].sort();
}

/** KV key for a saved profile: no name means the original shared profile; invalid names return null. */
export function profileKey(name) {
  const n = (name || "").toLowerCase();
  return !n ? "config" : /^[a-z0-9_-]{3,40}$/.test(n) ? "u:" + n : null;
}
