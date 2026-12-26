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
  const match = text => !keys.length || keys.some(k => text.includes(k));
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

const PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>My Sports</title>
<style>:root{color-scheme:light dark}body{font:16px system-ui;max-width:30rem;margin:auto;padding:1rem}
.s{padding:.5rem 0;border-bottom:1px solid #8884}input[type=text]{width:100%;box-sizing:border-box;font:inherit;margin-top:.3rem;display:none}
:checked~input[type=text]{display:block}button{font:inherit;width:100%;padding:.8rem;margin-top:1rem}p{word-break:break-all}</style>
<h1>My Sports</h1><div id="list"></div>
<h3>Remind me</h3><label><input type="checkbox" class="r" value="10080" checked> 1 week before</label><br>
<label><input type="checkbox" class="r" value="1440"> 1 day before</label><br>
<label><input type="checkbox" class="r" value="0" checked> At start</label>
<button id="save">Save my picks</button><button id="go">Add to my calendar (once)</button><button id="copy">Copy link (for Google)</button><p id="out"></p>
<script>
const S=${JSON.stringify(SPORTS)};
for(const [k,n] of Object.entries(S)) list.insertAdjacentHTML("beforeend",'<div class="s"><input type="checkbox" class="p" id="'+k+'"> <label for="'+k+'">'+n+'</label><input type="text" placeholder="Only these (team or fighter, comma separated)"></div>');
const picks=()=>[...document.querySelectorAll(".p:checked")].map(c=>[c.id,c.parentNode.querySelector("[type=text]").value]);
const rem=()=>[...document.querySelectorAll(".r:checked")].map(c=>c.value).join(",");
fetch("/api/config").then(r=>r.json()).then(c=>{
  if(!c.picks)return;
  c.picks.forEach(([k,v])=>{const e=document.getElementById(k);if(e){e.checked=true;e.parentNode.querySelector("[type=text]").value=v}});
  document.querySelectorAll(".r").forEach(e=>e.checked=c.r.split(",").includes(e.value));
}).catch(()=>{});
save.onclick=async()=>{
  const r=await fetch("/api/config",{method:"POST",body:JSON.stringify({picks:picks(),r:rem()})});
  out.textContent=r.ok?"Saved. Your calendar updates on its next refresh.":"Not saved: "+r.status+" "+await r.text();
};
function link(){
  const q=new URLSearchParams();
  document.querySelectorAll(".p:checked").forEach(c=>q.append("p",c.id+"~"+c.parentNode.querySelector("[type=text]").value));
  q.set("r",[...document.querySelectorAll(".r:checked")].map(c=>c.value).join(","));
  if(!q.has("p")){out.textContent="Pick at least one sport.";return}
  return location.origin+"/calendar.ics";
}
go.onclick=()=>{const u=link();if(u)location.href=u.replace(/^https?/,"webcal")};
copy.onclick=()=>{const u=link();if(u){out.textContent=u;navigator.clipboard.writeText(u)}};
</script>`;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/api/config") {
      if (!env.SPORTS) return new Response("KV not connected", {status:500});
      if (req.method === "POST") {
        await env.SPORTS.put("config", await req.text());
        return new Response("ok");
      }
      return new Response((await env.SPORTS.get("config")) || "{}", {headers:{"content-type":"application/json"}});
    }
    if (url.pathname !== "/calendar.ics")
      return new Response(PAGE, {headers:{"content-type":"text/html; charset=utf-8"}});
    let saved = {};
    if (!url.searchParams.has("p") && env.SPORTS) saved = JSON.parse((await env.SPORTS.get("config")) || "{}");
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
