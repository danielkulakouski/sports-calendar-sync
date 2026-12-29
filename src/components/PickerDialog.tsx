import { useEffect, useRef, useState } from "react";
import type { Option } from "../presets";

type Props = {
  title: string;
  options: readonly Option[] | null; // null while loading
  selected: string[];
  onToggle: (key: string) => void;
  onClose: () => void;
};

export function PickerDialog({ title, options, selected, onToggle, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  useEffect(() => { ref.current?.showModal(); }, []);

  const shown = (options ?? []).filter(([label]) => label.toLowerCase().includes(query.toLowerCase()));
  return (
    <dialog ref={ref} onClose={onClose}
      className="m-auto w-full max-w-md rounded-2xl bg-white p-4 text-zinc-900 backdrop:bg-black/50 max-sm:mb-0 max-sm:rounded-b-none dark:bg-zinc-900 dark:text-zinc-100">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <button onClick={() => ref.current?.close()} className="rounded-full border px-3 py-1 text-sm">Done</button>
      </div>
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search" autoComplete="off"
        className="my-3 w-full rounded-lg border border-zinc-300 bg-zinc-50 p-2 dark:border-zinc-700 dark:bg-zinc-950" />
      <div className="flex max-h-[50vh] flex-wrap gap-2 overflow-auto">
        {options === null && <p className="text-zinc-500">Loading…</p>}
        {options !== null && shown.length === 0 && <p className="text-zinc-500">Nothing to narrow down here.</p>}
        {shown.map(([label, key]) => (
          <button key={key} onClick={() => onToggle(key)}
            className={`rounded-full border px-3 py-1 text-sm ${selected.includes(key) ? "border-blue-500 bg-blue-500 text-white" : "border-zinc-300 dark:border-zinc-700"}`}>
            {label}
          </button>
        ))}
      </div>
    </dialog>
  );
}
