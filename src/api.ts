export type Picks = Record<string, string[]>;

type Saved = { picks?: [string, string][] };

export async function loadPicks(name: string): Promise<Picks | null> {
  const saved: Saved = await (await fetch(`/api/config?u=${encodeURIComponent(name)}`)).json();
  if (!saved.picks) return null;
  return Object.fromEntries(saved.picks.map(([sport, keys]) => [sport, keys ? keys.split(",") : []]));
}

export async function savePicks(name: string, picks: Picks): Promise<string | null> {
  const body = JSON.stringify({ picks: Object.entries(picks).map(([sport, keys]) => [sport, keys.join(",")]) });
  const res = await fetch(`/api/config?u=${encodeURIComponent(name)}`, { method: "POST", body });
  return res.ok ? null : `${res.status} ${await res.text()}`;
}

/** Teams or fighters for the "narrow down" picker. */
export async function loadOptions(sport: string): Promise<string[]> {
  try {
    return await (await fetch(`/api/options?sport=${encodeURIComponent(sport)}`)).json();
  } catch {
    return [];
  }
}

export const normalizeName = (raw: string) => raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
