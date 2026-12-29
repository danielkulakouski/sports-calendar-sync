import test from "node:test";
import assert from "node:assert/strict";
import { esc, fold, matcher, searchable, eventLines, warningLines, calendar, boxingNames, profileKey, alarms } from "../src/lib.js";

const heavyweight = "re:(?<!(super|light|junior|cruiser) )heavyweight";

test("esc escapes iCalendar special characters", () => {
  assert.equal(esc("a,b;c\\d"), "a\\,b\\;c\\\\d");
});

test("fold keeps lines within 75 octets and unfolds back to the original", () => {
  const long = "SUMMARY:" + "ü".repeat(100);
  const folded = fold(long);
  for (const line of folded.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75);
  assert.equal(folded.replace(/\r\n /g, ""), long);
});

test("matcher: empty keys match everything, substrings ignore case", () => {
  assert.ok(matcher([])("anything"));
  assert.ok(matcher(["Canucks"])("Vancouver canucks at Boston"));
  assert.ok(!matcher(["Canucks"])("Boston at Montreal"));
});

test("matcher: regex keys, numbered UFC events only", () => {
  const numbered = matcher(["re:\\bufc \\d"]);
  assert.ok(numbered("UFC 336: Van vs. Kape"));
  assert.ok(!numbered("UFC Fight Night: A vs B"));
});

test("matcher: heavyweight excludes light heavyweight and cruiserweight", () => {
  const m = matcher([heavyweight]);
  assert.ok(m("Dubois vs Parker, heavyweight, 12 rounds"));
  assert.ok(!m("Khataev, light heavyweight, 12 rounds"));
});

test("matcher: an invalid regex matches nothing instead of throwing", () => {
  assert.ok(!matcher(["re:("])("anything"));
});

test("searchable collects names, notes and competitors", () => {
  const e = { name: "Game", competitions: [{ notes: [{ headline: "Stanley Cup Final" }], competitors: [{ team: { displayName: "Bruins" } }] }] };
  assert.equal(searchable(e), "Game | Stanley Cup Final | Bruins");
});

test("eventLines adds one alarm per reminder", () => {
  const lines = eventLines({ id: "1", name: "A, B", date: "2027-01-02T23:00Z" }, ["1440", "0"]);
  assert.ok(lines.includes("SUMMARY:A\\, B"));
  assert.equal(lines.filter(l => l === "BEGIN:VALARM").length, 2);
  assert.deepEqual(alarms([]), []);
});

test("warningLines produces an all-day entry naming the failed sport", () => {
  const lines = warningLines("hockey/nhl", new Error("boom"), new Date("2027-01-01T00:00:00Z"));
  assert.ok(lines.includes("SUMMARY:Could not load NHL"));
  assert.ok(lines.includes("DTSTART;VALUE=DATE:20270101"));
});

test("calendar wraps events and ends with CRLF", () => {
  const out = calendar(["BEGIN:VEVENT", "END:VEVENT"]);
  assert.ok(out.startsWith("BEGIN:VCALENDAR\r\n") && out.endsWith("END:VCALENDAR\r\n"));
});

test("boxingNames parses main-event fighters", () => {
  const ics = "BEGIN:VEVENT\r\nSUMMARY:🥊 DANIEL DUBOIS VS JOSEPH PARKER (+2 more)\r\nEND:VEVENT\r\n";
  assert.deepEqual(boxingNames(ics), ["Daniel Dubois", "Joseph Parker"]);
});

test("profileKey validates names", () => {
  assert.equal(profileKey(""), "config");
  assert.equal(profileKey("Dan-1"), "u:dan-1");
  assert.equal(profileKey("ab"), null);
  assert.equal(profileKey("bad name!"), null);
});
