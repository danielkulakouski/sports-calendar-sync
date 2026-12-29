import { expect, test } from "vitest";
import { esc, fold, matcher, searchable, eventLines, warningLines, calendar, boxingNames, profileKey, alarms } from "./lib";

const heavyweight = "re:(?<!(super|light|junior|cruiser) )heavyweight";

test("esc escapes iCalendar special characters", () => {
  expect(esc("a,b;c\\d")).toBe("a\\,b\\;c\\\\d");
});

test("fold keeps lines within 75 octets and unfolds back to the original", () => {
  const long = "SUMMARY:" + "ü".repeat(100);
  const folded = fold(long);
  for (const line of folded.split("\r\n")) expect(new TextEncoder().encode(line).length <= 75).toBeTruthy();
  expect(folded.replace(/\r\n /g, "")).toBe(long);
});

test("matcher: empty keys match everything, substrings ignore case", () => {
  expect(matcher([])("anything")).toBeTruthy();
  expect(matcher(["Canucks"])("Vancouver canucks at Boston")).toBeTruthy();
  expect(matcher(["Canucks"])("Boston at Montreal")).toBeFalsy();
});

test("matcher: regex keys, numbered UFC events only", () => {
  const numbered = matcher(["re:\\bufc \\d"]);
  expect(numbered("UFC 336: Van vs. Kape")).toBeTruthy();
  expect(numbered("UFC Fight Night: A vs B")).toBeFalsy();
});

test("matcher: heavyweight excludes light heavyweight and cruiserweight", () => {
  const m = matcher([heavyweight]);
  expect(m("Dubois vs Parker, heavyweight, 12 rounds")).toBeTruthy();
  expect(m("Khataev, light heavyweight, 12 rounds")).toBeFalsy();
});

test("matcher: an invalid regex matches nothing instead of throwing", () => {
  expect(matcher(["re:("])("anything")).toBeFalsy();
});

test("searchable collects names, notes and competitors", () => {
  const e = { id: "1", date: "2027-01-02T23:00Z", name: "Game", competitions: [{ notes: [{ headline: "Stanley Cup Final" }], competitors: [{ team: { displayName: "Bruins" } }] }] };
  expect(searchable(e)).toBe("Game | Stanley Cup Final | Bruins");
});

test("eventLines adds one alarm per reminder", () => {
  const lines = eventLines({ id: "1", name: "A, B", date: "2027-01-02T23:00Z" }, ["1440", "0"]);
  expect(lines.includes("SUMMARY:A\\, B")).toBeTruthy();
  expect(lines.filter(l => l === "BEGIN:VALARM").length).toBe(2);
  expect(alarms([])).toEqual([]);
});

test("warningLines produces an all-day entry naming the failed sport", () => {
  const lines = warningLines("hockey/nhl", new Error("boom"), new Date("2027-01-01T00:00:00Z"));
  expect(lines.includes("SUMMARY:Could not load NHL")).toBeTruthy();
  expect(lines.includes("DTSTART;VALUE=DATE:20270101")).toBeTruthy();
});

test("calendar wraps events and ends with CRLF", () => {
  const out = calendar(["BEGIN:VEVENT", "END:VEVENT"]);
  expect(out.startsWith("BEGIN:VCALENDAR\r\n") && out.endsWith("END:VCALENDAR\r\n")).toBeTruthy();
});

test("boxingNames parses main-event fighters", () => {
  const ics = "BEGIN:VEVENT\r\nSUMMARY:🥊 DANIEL DUBOIS VS JOSEPH PARKER (+2 more)\r\nEND:VEVENT\r\n";
  expect(boxingNames(ics)).toEqual(["Daniel Dubois", "Joseph Parker"]);
});

test("profileKey validates names", () => {
  expect(profileKey("")).toBe("config");
  expect(profileKey("Dan-1")).toBe("u:dan-1");
  expect(profileKey("ab")).toBe(null);
  expect(profileKey("bad name!")).toBe(null);
});
