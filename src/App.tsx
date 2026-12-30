import { useEffect, useState } from "react";
import { GROUPS } from "./shared/sports";
import { PRESETS, type Option } from "./presets";
import { loadOptions, loadProfile, savePicks, type Picks } from "./api";
import { SportCard } from "./components/SportCard";
import { PickerDialog } from "./components/PickerDialog";

const button = "flex-1 rounded-xl border border-blue-600 px-4 py-3 font-semibold text-blue-600 dark:border-blue-400 dark:text-blue-400";

export default function App() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [picks, setPicks] = useState<Picks>({});
  const [status, setStatus] = useState("");
  const [narrow, setNarrow] = useState<{ id: string; title: string } | null>(null);
  const [fetched, setFetched] = useState<Record<string, Option[]>>({});

  const link = `${location.origin}/calendar.ics?t=${token}`;

  useEffect(() => {
    loadProfile()
      .then(p => { setEmail(p.email); setToken(p.token); setPicks(p.picks); })
      .catch(() => setStatus("Could not load your profile. Reload the page to sign in again."));
  }, []);

  async function save() {
    const error = await savePicks(picks);
    setStatus(error ? `Not saved: ${error}` : "Saved. Your calendar updates on its next refresh.");
  }

  async function openPicker(id: string, title: string) {
    setNarrow({ id, title });
    if (!fetched[id]) {
      const names = await loadOptions(id);
      setFetched(f => ({ ...f, [id]: names.map(n => [n, n] as const) }));
    }
  }

  const optionsFor = (id: string): Option[] => [...(PRESETS[id] ?? []), ...(fetched[id] ?? [])];
  const labelFor = (id: string) => (key: string) => optionsFor(id).find(o => o[1] === key)?.[0] ?? key.replace(/^re:/, "");
  const setTokens = (id: string, update: (t: string[]) => string[]) =>
    setPicks(p => ({ ...p, [id]: update(p[id] ?? []) }));

  return (
    <div className="min-h-screen bg-zinc-100 pb-36 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <main className="mx-auto max-w-5xl p-4">
        <h1 className="mt-2 text-3xl font-bold">Sports Calendar Sync</h1>
        <p className="mb-4 mt-1 text-zinc-500">
          Pick the sports, teams and fighters you follow. Matching events are added to your calendar, and new ones appear
          automatically. Your picks are saved to your account, so come back any time to change them.
        </p>

        <p className="mt-2 text-sm text-zinc-500">
          {email ? <>Signed in as <b>{email}</b>. <a className="underline" href="/cdn-cgi/access/logout">Sign out</a></> : "Loading your profile…"}
        </p>

        {GROUPS.map(([group, sports]) => (
          <section key={group}>
            <h2 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wider text-zinc-500">{group}</h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
              {sports.map(([id, title]) => (
                <SportCard key={id} name={title} tokens={picks[id]} labelFor={labelFor(id)}
                  onToggle={on => setPicks(p => { const { [id]: _, ...rest } = p; return on ? { ...rest, [id]: [] } : rest; })}
                  onRemove={key => setTokens(id, t => t.filter(x => x !== key))}
                  onNarrow={() => void openPicker(id, title)} />
              ))}
            </div>
          </section>
        ))}
      </main>

      <footer className="fixed inset-x-0 bottom-0 border-t border-zinc-200 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto max-w-5xl">
          <p className="mb-2 min-h-5 break-all text-sm text-zinc-500">{status}</p>
          <div className="flex gap-2">
            <button onClick={save} className={`${button} !bg-blue-600 !text-white dark:!bg-blue-500`}>Save</button>
            <button disabled={!token} onClick={() => (location.href = link.replace(/^https?/, "webcal"))} className={button}>Subscribe</button>
            <button disabled={!token} onClick={() => { setStatus(link); void navigator.clipboard.writeText(link); }} className={button}>Copy link</button>
          </div>
        </div>
      </footer>

      {narrow && (
        <PickerDialog title={narrow.title} selected={picks[narrow.id] ?? []}
          options={PRESETS[narrow.id] || fetched[narrow.id] ? optionsFor(narrow.id) : null}
          onToggle={key => setTokens(narrow.id, t => (t.includes(key) ? t.filter(x => x !== key) : [...t, key]))}
          onClose={() => setNarrow(null)} />
      )}
    </div>
  );
}
