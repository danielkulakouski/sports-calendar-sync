type Props = {
  name: string;
  tokens: string[] | undefined; // undefined = sport not followed
  labelFor: (key: string) => string;
  onToggle: (on: boolean) => void;
  onRemove: (key: string) => void;
  onNarrow: () => void;
};

const chip = "rounded-full border px-3 py-1 text-sm";

export function SportCard({ name, tokens, labelFor, onToggle, onRemove, onNarrow }: Props) {
  const on = tokens !== undefined;
  return (
    <div className={`rounded-2xl border bg-white p-4 dark:bg-zinc-900 ${on ? "border-blue-500" : "border-zinc-200 dark:border-zinc-800"}`}>
      <label className="flex cursor-pointer items-center justify-between gap-2 font-semibold">
        {name}
        <input type="checkbox" role="switch" checked={on} onChange={e => onToggle(e.target.checked)}
          className="peer sr-only" />
        <span className="relative h-6 w-10 rounded-full bg-zinc-300 transition peer-checked:bg-blue-500 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-400 dark:bg-zinc-700
          after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4" />
      </label>
      {on && (
        <div className="mt-3 flex flex-wrap gap-2">
          {tokens.map(key => (
            <button key={key} onClick={() => onRemove(key)} className={`${chip} border-blue-500 bg-blue-500 text-white`}>
              {labelFor(key)} ✕
            </button>
          ))}
          <button onClick={onNarrow} className={`${chip} border-dashed border-blue-500 text-blue-600 dark:text-blue-400`}>
            + Narrow down
          </button>
          {tokens.length === 0 && <p className="w-full text-sm text-zinc-500">Following everything.</p>}
        </div>
      )}
    </div>
  );
}
