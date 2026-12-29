import { SPORTS } from "../src/shared/sports";
import { type EspnEvent, day, alarms, matcher, searchable, eventLines, warningLines, calendar, boxingNames, profileKey } from "./lib";

const BOXING_FEED = "https://raw.githubusercontent.com/mhmdmstf/boxing-schedule/refs/heads/main/boxing_schedule.ics";
const ESPN = "https://site.api.espn.com/apis/site/v2/sports";
const MAX_BODY = 20000;
const SUBREQUEST_BUDGET = 48; // Workers free plan allows 50 outbound requests per invocation

type TeamsResponse = { sports?: { leagues?: { teams?: { team: { displayName: string } }[] }[] }[] };
type Saved = { r?: string; picks?: [string, string?][] };
type Env = { SPORTS: KVNamespace };

async function get(url: string) {
  const r = await fetch(url, { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r;
}

/** ESPN rejects date ranges for team sports, so schedules are fetched one month at a time. */
async function espnMonth(sport: string, offset: number, now = new Date()): Promise<EspnEvent[]> {
  const month = day(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1))).slice(0, 6);
  const data = (await (await get(`${ESPN}/${sport}/scoreboard?dates=${month}&limit=500`)).json()) as { events?: EspnEvent[] };
  return data.events || [];
}

async function events(sport: string, keys: string[], mins: string[], months: number) {
  const match = matcher(keys);
  if (sport === "boxing") {
    const ics = (await (await get(BOXING_FEED)).text()).replace(/\r?\n[ \t]/g, "");
    return (ics.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || [])
      .filter(block => match(block))
      .flatMap(block => [...block.split(/\r?\n/).slice(0, -1), ...alarms(mins), "END:VEVENT"]);
  }
  const now = new Date();
  const pages = await Promise.all(Array.from({ length: months }, (_, i) => espnMonth(sport, i, now)));
  const upcoming = new Map(pages.flat().filter(e => +new Date(e.date) > +now - 864e5).map(e => [e.id, e]));
  return [...upcoming.values()].filter(e => match(searchable(e))).flatMap(e => eventLines(e, mins));
}

/** Choices for the "narrow down" picker: fighters or teams, depending on the sport. */
async function options(sport: string): Promise<string[]> {
  if (sport === "boxing") return boxingNames(await (await get(BOXING_FEED)).text());
  if (sport.startsWith("mma/")) {
    const names = new Set<string>();
    for (const month of await Promise.all([0, 1].map(i => espnMonth(sport, i))))
      for (const e of month) for (const c of e.competitions || [])
        for (const p of c.competitors || []) if (p.athlete?.displayName) names.add(p.athlete.displayName);
    return [...names].sort();
  }
  if (!/^(soccer|hockey|basketball|football|baseball)\//.test(sport)) return [];
  const j = (await (await get(`${ESPN}/${sport}/teams?limit=500`)).json()) as TeamsResponse;
  return (j.sports?.[0]?.leagues?.[0]?.teams || []).map(t => t.team.displayName).sort();
}

async function handleConfig(req: Request, url: URL, env: Env) {
  if (!env.SPORTS) return new Response("KV not connected", { status: 500 });
  const key = profileKey(url.searchParams.get("u"));
  if (!key) return new Response("Name must be 3-40 letters, numbers, - or _", { status: 400 });
  if (req.method === "POST") {
    const body = await req.text();
    if (body.length > MAX_BODY) return new Response("too big", { status: 413 });
    await env.SPORTS.put(key, body);
    return new Response("ok");
  }
  return new Response((await env.SPORTS.get(key)) || "{}", { headers: { "content-type": "application/json" } });
}

async function handleCalendar(url: URL, env: Env) {
  const params = url.searchParams;
  const key = profileKey(params.get("u"));
  const saved: Saved = !params.has("p") && env.SPORTS && key ? JSON.parse((await env.SPORTS.get(key)) || "{}") : {};
  const mins = (params.get("r") ?? saved.r ?? "").split(",").filter(x => /^\d+$/.test(x));
  const requested = params.has("p") ? params.getAll("p").map(p => p.split("~")) : saved.picks || [];
  const picks = requested.filter(([s]) => Object.hasOwn(SPORTS, s));
  const months = Math.max(1, Math.min(4, Math.floor(SUBREQUEST_BUDGET / (picks.length || 1))));
  const lists = await Promise.all(picks.map(([sport, keys = ""]) =>
    events(sport, keys.split(",").map(k => k.trim()).filter(Boolean), mins, months)
      .catch((err: Error) => warningLines(sport, err))));
  return new Response(calendar(lists.flat()), { headers: { "content-type": "text/calendar; charset=utf-8" } });
}

export default {
  async fetch(req: Request, env: Env) {
    const url = new URL(req.url);
    try {
      if (url.pathname === "/api/config") return await handleConfig(req, url, env);
      if (url.pathname === "/api/options") {
        const sport = url.searchParams.get("sport") || "";
        if (!Object.hasOwn(SPORTS, sport)) return Response.json([], { status: 400 });
        return Response.json(await options(sport));
      }
      if (url.pathname === "/calendar.ics") return await handleCalendar(url, env);
      return new Response("Not found", { status: 404 });
    } catch (err) {
      return new Response((err as Error).message, { status: 502 });
    }
  },
};
