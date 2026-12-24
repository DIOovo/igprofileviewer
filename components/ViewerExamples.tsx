type Example = { label: string; value: string };

export const publicAccountExamples = ["nasa", "nasahubble", "nasawebb"].map((username) => ({
  label: `@${username}`, value: username,
}));

export default function ViewerExamples({
  label,
  examples,
  onSelect,
  disabled,
}: {
  label: string;
  examples: readonly Example[];
  onSelect: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
      <span className="text-sm text-slate-600">{label}</span>
      {examples.map(({ label, value }) => (
        <button
          key={value}
          type="button"
          onClick={() => onSelect(value)}
          disabled={disabled}
          className="min-h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
