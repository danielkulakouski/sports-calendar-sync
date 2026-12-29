import { useEffect, useState } from "react";
import { GROUPS } from "./shared/sports";
import { PRESETS, type Option } from "./presets";
import { loadOptions, loadPicks, normalizeName, savePicks, type Picks } from "./api";
import { SportCard } from "./components/SportCard";
import { PickerDialog } from "./components/PickerDialog";

const button = "flex-1 rounded-xl border border-blue-600 px-4 py-3 font-semibold text-blue-600 dark:border-blue-400 dark:text-blue-400";

export default function App() {
  const [name, setName] = useState(() => new URLSearchParams(location.search).get("u") ?? localStorage.getItem("u") ?? "");
  const [picks, setPicks] = useState<Picks>({});
  const [status, setStatus] = useState("");
  const [narrow, setNarrow] = useState<{ id: string; title: string } | null>(null);
  const [fetched, setFetched] = useState<Record<string, Option[]>>({});

  const clean = normalizeName(name);
  const valid = () => clean.length >= 3 || (setStatus("Enter a name (3+ letters or numbers) first."), false);
  const link = `${location.origin}/calendar.ics?u=${clean}`;

  async function load() {
    if (!valid()) return;
    try {
      const saved = await loadPicks(clean);
      setPicks(saved ?? {});
      setStatus(saved ? `Loaded ${clean}.` : "New name. Pick your sports, then Save.");
      localStorage.setItem("u", clean);
      history.replaceState(null, "", `?u=${clean}`);
    } catch {
      setStatus("Could not load.");
    }
  }
  useEffect(() => { if (clean.length >= 3) void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    if (!valid()) return;
    const error = await savePicks(clean, picks);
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
          automatically. Your picks are saved on this site, so come back any time to change them.
        </p>

        <h2 className="mt-6 text-xs font-semibold uppercase tracking-wider text-zinc-500">Your name</h2>
        <div className="mt-2 flex gap-2">
          <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. daniel-canucks-7392"
            autoComplete="off" autoCapitalize="none"
            className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900" />
          <button onClick={load} className={`${button} flex-none`}>Load</button>
        </div>
        <p className="mt-2 text-sm text-zinc-500">
          Your picks are saved under this name, and your calendar link uses it. There's no password, so anyone with the name
          can change your picks: make it hard to guess.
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
            <button onClick={() => valid() && (location.href = link.replace(/^https?/, "webcal"))} className={button}>Subscribe</button>
            <button onClick={() => valid() && (setStatus(link), void navigator.clipboard.writeText(link))} className={button}>Copy link</button>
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
