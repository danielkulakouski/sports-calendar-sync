import { SPORTS } from "../src/shared/sports";
import { type EspnEvent, day, alarms, matcher, searchable, eventLines, warningLines, calendar, boxingNames, profileKey } from "./lib";
import { type Jwk, newToken, sha256Hex, verifyAccessJwt } from "./auth";

const BOXING_FEED = "https://raw.githubusercontent.com/mhmdmstf/boxing-schedule/refs/heads/main/boxing_schedule.ics";
const ESPN = "https://site.api.espn.com/apis/site/v2/sports";
const MAX_BODY = 20000;
const TOKEN = /^[a-f0-9]{32}$/;
const SUBREQUEST_BUDGET = 48; // Workers free plan allows 50 outbound requests per invocation

type TeamsResponse = { sports?: { leagues?: { teams?: { team: { displayName: string } }[] }[] }[] };
type Picks = [string, string][];
type Profile = { picks: Picks; token: string };
/** A stored profile. Legacy name-based profiles may carry reminders (`r`) or point at a user profile (`alias`). */
type Saved = { r?: string; picks?: [string, string?][]; alias?: string };
type Env = { SPORTS: KVNamespace; ACCESS_TEAM_DOMAIN: string; ACCESS_AUD: string; DEV_EMAIL?: string };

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

/** The signed-in user's email, from the Cloudflare Access token (or DEV_EMAIL when running on localhost). */
async function identify(req: Request, env: Env): Promise<string | null> {
  if (env.DEV_EMAIL && new URL(req.url).hostname === "localhost") return env.DEV_EMAIL.toLowerCase();
  const jwt = req.headers.get("cf-access-jwt-assertion");
  if (!jwt) return null;
  const { keys } = (await (await get(`https://${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`)).json()) as { keys: Jwk[] };
  return verifyAccessJwt(jwt, { teamDomain: env.ACCESS_TEAM_DOMAIN, aud: env.ACCESS_AUD }, keys);
}

/** One profile per user, keyed by a hash of their email; a random token identifies their private calendar link. */
async function loadProfile(env: Env, email: string) {
  const key = "user:" + (await sha256Hex(email));
  const stored = await env.SPORTS.get(key);
  if (stored) return { key, profile: JSON.parse(stored) as Profile };
  const profile: Profile = { picks: [], token: newToken() };
  await env.SPORTS.put(key, JSON.stringify(profile));
  await env.SPORTS.put("token:" + profile.token, key);
  return { key, profile };
}

const cleanPicks = (raw: unknown): Picks =>
  Array.isArray(raw)
    ? raw.filter((p): p is [string, string] => Array.isArray(p) && typeof p[0] === "string" && typeof p[1] === "string" && Object.hasOwn(SPORTS, p[0]))
    : [];

async function handleProfile(req: Request, env: Env) {
  const email = await identify(req, env);
  if (!email) return new Response("Sign in required", { status: 401 });
  const { key, profile } = await loadProfile(env, email);
  if (req.method === "PUT") {
    const body = await req.text();
    if (body.length > MAX_BODY) return new Response("too big", { status: 413 });
    let parsed: { picks?: unknown };
    try { parsed = JSON.parse(body); } catch { return new Response("bad json", { status: 400 }); }
    profile.picks = cleanPicks(parsed.picks);
    await env.SPORTS.put(key, JSON.stringify(profile));
  }
  return Response.json({ email, picks: profile.picks, token: profile.token });
}

/** Calendar links use a secret token; older name-based links (?u=name) keep working. */
async function savedFor(url: URL, env: Env): Promise<Saved> {
  const token = url.searchParams.get("t");
  const key = token ? (TOKEN.test(token) ? await env.SPORTS.get("token:" + token) : null) : profileKey(url.searchParams.get("u"));
  if (!key) return {};
  let saved: Saved = JSON.parse((await env.SPORTS.get(key)) || "{}");
  if (saved.alias) saved = JSON.parse((await env.SPORTS.get(saved.alias)) || "{}");
  return saved;
}

async function handleCalendar(url: URL, env: Env) {
  const saved = await savedFor(url, env);
  const mins = (saved.r ?? "").split(",").filter(x => /^\d+$/.test(x));
  const picks = (saved.picks ?? []).filter(([s]) => Object.hasOwn(SPORTS, s));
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
      if (url.pathname === "/api/profile") return await handleProfile(req, env);
      if (url.pathname === "/api/options") {
        if (!(await identify(req, env))) return new Response("Sign in required", { status: 401 });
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
