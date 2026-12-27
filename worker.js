import PAGE from "./page.html";
const SPORTS = {
  "boxing":"Boxing", "mma/ufc":"UFC", "mma/pfl":"PFL",
  "soccer/eng.1":"Premier League", "soccer/uefa.champions":"Champions League", "soccer/usa.1":"MLS",
  "soccer/esp.1":"La Liga", "soccer/ita.1":"Serie A", "soccer/ger.1":"Bundesliga", "soccer/fra.1":"Ligue 1",
  "hockey/nhl":"NHL", "basketball/nba":"NBA", "basketball/wnba":"WNBA", "basketball/mens-college-basketball":"NCAA Basketball",
  "football/nfl":"NFL", "football/college-football":"NCAA Football", "baseball/mlb":"MLB",
  "racing/f1":"Formula 1", "racing/nascar-premier":"NASCAR", "racing/irl":"IndyCar",
  "golf/pga":"PGA Tour", "golf/lpga":"LPGA", "tennis/atp":"ATP Tennis", "tennis/wta":"WTA Tennis"
};
const BOXING = "https://raw.githubusercontent.com/mhmdmstf/boxing-schedule/refs/heads/main/boxing_schedule.ics";
const day = d => d.toISOString().slice(0,10).replace(/-/g,"");
const stamp = d => d.toISOString().replace(/[-:]/g,"").slice(0,15)+"Z";
const esc = s => s.replace(/\\/g,"\\\\").replace(/,/g,"\\,").replace(/;/g,"\\;");
const alarms = mins => mins.flatMap(m => ["BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:Reminder",`TRIGGER:-PT${m}M`,"END:VALARM"]);

const fold = line => {
  let out = "", size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > 74) { out += "\r\n "; size = 1; }
    out += ch; size += n;
  }
  return out;
};

// shown in the calendar when one source fails, so the others still load
function warning(sport, err) {
  const d = day(new Date());
  return ["BEGIN:VEVENT", `UID:error-${sport.replace("/","-")}@mysports`, `DTSTAMP:${stamp(new Date())}`,
    `DTSTART;VALUE=DATE:${d}`, `SUMMARY:${esc("Could not load " + SPORTS[sport])}`,
    `DESCRIPTION:${esc(String(err.message))}`, "END:VEVENT"];
}

async function get(url) {
  const r = await fetch(url, {cf:{cacheTtl:3600, cacheEverything:true}});
  if (!r.ok) throw new Error(url + " " + r.status);
  return r;
}

function searchable(e) {
  const w = [e.name];
  for (const c of [...(e.competitions||[]), ...(e.groupings||[]).flatMap(g => g.competitions||[])]) {
    for (const n of c.notes||[]) w.push(n.headline);
    for (const p of c.competitors||[]) w.push((p.athlete||p.team||{}).displayName);
  }
  return w.join(" | ").toLowerCase();
}

async function events(sport, keys, mins, months) {
  const hit = (k, text) => { try { return k.startsWith("re:") ? new RegExp(k.slice(3)).test(text) : text.includes(k); } catch { return false; } };
  const match = text => !keys.length || keys.some(k => hit(k, text));
  if (sport === "boxing") {
    const ics = (await (await get(BOXING)).text()).replace(/\r?\n[ \t]/g,"");
    return (ics.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g)||[])
      .filter(b => match(b.toLowerCase()))
      .flatMap(b => [...b.split(/\r?\n/).slice(0,-1), ...alarms(mins), "END:VEVENT"]);
  }
  // ESPN rejects date ranges for team sports, so ask one month at a time
  const now = new Date();
  const pages = await Promise.all(Array.from({length:months}, async (_, i) => {
    const month = day(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth()+i, 1))).slice(0,6);
    const url = `https://site.api.espn.com/apis/site/v2/sports/${sport}/scoreboard?dates=${month}&limit=500`;
    return (await (await get(url)).json()).events || [];
  }));
  const found = new Map(pages.flat().filter(e => new Date(e.date) > now - 864e5).map(e => [e.id, e]));
  return [...found.values()].filter(e => match(searchable(e))).flatMap(e => {
    const start = new Date(e.date);
    return ["BEGIN:VEVENT", `UID:${e.id}@mysports`, `DTSTAMP:${stamp(start)}`, `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(new Date(+start+3*36e5))}`, `SUMMARY:${esc(e.name)}`, ...alarms(mins), "END:VEVENT"];
  });
}

async function options(sport) {
  if (sport === "boxing") {
    const ics = (await (await get(BOXING)).text()).replace(/\r?\n[ \t]/g, "");
    const names = new Set();
    for (const m of ics.matchAll(/^SUMMARY:\W*(.+?) VS (.+?)(?: \(\+\d+ more\))?\r?$/gim))
      for (const n of [m[1], m[2]]) names.add(n.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()));
    return [...names].sort();
  }
  if (sport.startsWith("mma/")) {
    const now = new Date(), names = new Set();
    for (let i = 0; i < 2; i++) {
      const month = day(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1))).slice(0, 6);
      const j = await (await get(`https://site.api.espn.com/apis/site/v2/sports/${sport}/scoreboard?dates=${month}&limit=500`)).json();
      for (const e of j.events || []) for (const c of e.competitions || [])
        for (const p of c.competitors || []) if (p.athlete?.displayName) names.add(p.athlete.displayName);
    }
    return [...names].sort();
  }
  if (!/^(soccer|hockey|basketball|football|baseball)\//.test(sport)) return [];
  const j = await (await get(`https://site.api.espn.com/apis/site/v2/sports/${sport}/teams?limit=500`)).json();
  return (j.sports?.[0]?.leagues?.[0]?.teams || []).map(t => t.team.displayName).sort();
}

// no "u" means the original shared config; a name gets its own saved picks
const keyOf = u => { u = (u || "").toLowerCase(); return !u ? "config" : /^[a-z0-9_-]{3,40}$/.test(u) ? "u:" + u : null; };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/api/config") {
      if (!env.SPORTS) return new Response("KV not connected", {status:500});
      const key = keyOf(url.searchParams.get("u"));
      if (!key) return new Response("Name must be 3-40 letters, numbers, - or _", {status:400});
      if (req.method === "POST") {
        const body = await req.text();
        if (body.length > 20000) return new Response("too big", {status:413});
        await env.SPORTS.put(key, body);
        return new Response("ok");
      }
      return new Response((await env.SPORTS.get(key)) || "{}", {headers:{"content-type":"application/json"}});
    }
    if (url.pathname === "/api/options") {
      const sport = url.searchParams.get("sport") || "";
      if (!Object.hasOwn(SPORTS, sport)) return new Response("[]", {status:400});
      try { return Response.json(await options(sport)); } catch (err) { return new Response("[]", {status:502}); }
    }
    if (url.pathname !== "/calendar.ics")
      return new Response(PAGE, {headers:{"content-type":"text/html; charset=utf-8"}});
    let saved = {};
    const key = keyOf(url.searchParams.get("u"));
    if (!url.searchParams.has("p") && env.SPORTS && key) saved = JSON.parse((await env.SPORTS.get(key)) || "{}");
    const mins = (url.searchParams.get("r") ?? saved.r ?? "").split(",").filter(x => /^\d+$/.test(x));
    try {
      const all = url.searchParams.has("p") ? url.searchParams.getAll("p").map(p => p.split("~")) : (saved.picks || []);
      const picks = all.filter(([s]) => Object.hasOwn(SPORTS, s));
      // Cloudflare's free plan allows 50 outside requests per load
      const months = Math.max(1, Math.min(4, Math.floor(48 / (picks.length || 1))));
      const lists = await Promise.all(picks.map(([s,k=""]) =>
        events(s, k.toLowerCase().split(",").map(x => x.trim()).filter(Boolean), mins, months)
          .catch(err => warning(s, err))));
      const body = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//mysports//EN","X-WR-CALNAME:My Sports",...lists.flat(),"END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
      return new Response(body, {headers:{"content-type":"text/calendar; charset=utf-8"}});
    } catch (err) {
      return new Response(err.message, {status:502});
    }
  }
};
