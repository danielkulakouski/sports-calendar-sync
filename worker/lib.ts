// Pure helpers: no network and no Workers APIs, so they run under plain Node for tests.

import { SPORTS } from "../src/shared/sports";

type Competitor = { athlete?: { displayName?: string }; team?: { displayName?: string } };
type Competition = { notes?: { headline: string }[]; competitors?: Competitor[] };
export type EspnEvent = {
  id: string; name: string; date: string;
  competitions?: Competition[]; groupings?: { competitions?: Competition[] }[];
};

export const day = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
export const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
export const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;");

export const alarms = (mins: string[]) => mins.flatMap(m =>
  ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Reminder", `TRIGGER:-PT${m}M`, "END:VALARM"]);

/** RFC 5545 limits lines to 75 octets; continuation lines start with a space. */
export function fold(line: string) {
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
export function matcher(keys: string[]) {
  const tests: ((text: string) => boolean)[] = keys.map(raw => {
    const k = raw.toLowerCase();
    if (!k.startsWith("re:")) return (text: string) => text.includes(k);
    try { const re = new RegExp(k.slice(3)); return (text: string) => re.test(text); } catch { return () => false; }
  });
  return (text: string) => !tests.length || tests.some(test => test(text.toLowerCase()));
}

/** Text an ESPN event can be filtered on: its name, notes and competitor names. */
export function searchable(e: EspnEvent) {
  const parts: (string | undefined)[] = [e.name];
  const competitions = [...(e.competitions || []), ...(e.groupings || []).flatMap(g => g.competitions || [])];
  for (const c of competitions) {
    for (const n of c.notes || []) parts.push(n.headline);
    for (const p of c.competitors || []) parts.push((p.athlete || p.team || {}).displayName);
  }
  return parts.join(" | ");
}

/** Turns an ESPN event into calendar lines (3 hour default duration). */
export function eventLines(e: EspnEvent, mins: string[]) {
  const start = new Date(e.date);
  return ["BEGIN:VEVENT", `UID:${e.id}@sportscalsync`, `DTSTAMP:${stamp(start)}`, `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(new Date(+start + 3 * 36e5))}`, `SUMMARY:${esc(e.name)}`, ...alarms(mins), "END:VEVENT"];
}

/** Shown in the calendar when one source fails, so the others still load. */
export function warningLines(sport: string, err: Error, now = new Date()) {
  return ["BEGIN:VEVENT", `UID:error-${sport.replace("/", "-")}@sportscalsync`, `DTSTAMP:${stamp(now)}`,
    `DTSTART;VALUE=DATE:${day(now)}`, `SUMMARY:${esc("Could not load " + (SPORTS[sport] ?? sport))}`,
    `DESCRIPTION:${esc(String(err.message))}`, "END:VEVENT"];
}

export const calendar = (lines: string[]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//sportscalsync//EN", "X-WR-CALNAME:Sports Calendar Sync", ...lines, "END:VCALENDAR"]
    .map(fold).join("\r\n") + "\r\n";

/** Fighter names from the main events of the boxing feed ("A VS B (+2 more)"). */
export function boxingNames(ics: string) {
  const text = ics.replace(/\r?\n[ \t]/g, "");
  const names = new Set<string>();
  for (const m of text.matchAll(/^SUMMARY:\W*(.+?) VS (.+?)(?: \(\+\d+ more\))?\r?$/gim))
    for (const n of [m[1], m[2]]) names.add(n.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()));
  return [...names].sort();
}

/** KV key for a saved profile: no name means the original shared profile; invalid names return null. */
export function profileKey(name?: string | null) {
  const n = (name || "").toLowerCase();
  return !n ? "config" : /^[a-z0-9_-]{3,40}$/.test(n) ? "u:" + n : null;
}
