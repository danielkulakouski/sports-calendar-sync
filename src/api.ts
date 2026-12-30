export type Picks = Record<string, string[]>;
export type Profile = { email: string; picks: Picks; token: string };

type Wire = { email: string; picks: [string, string][]; token: string };

export async function loadProfile(): Promise<Profile> {
  const res = await fetch("/api/profile");
  if (!res.ok) throw new Error(String(res.status));
  const { email, picks, token } = (await res.json()) as Wire;
  return { email, token, picks: Object.fromEntries(picks.map(([sport, keys]) => [sport, keys ? keys.split(",") : []])) };
}

export async function savePicks(picks: Picks): Promise<string | null> {
  const body = JSON.stringify({ picks: Object.entries(picks).map(([sport, keys]) => [sport, keys.join(",")]) });
  const res = await fetch("/api/profile", { method: "PUT", body });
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
