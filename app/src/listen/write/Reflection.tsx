export function Reflection({ note, change }: { note: string; change(note: string): void }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="font-medium text-text">What did you keep, and why?</span>
      <textarea
        className="w-full rounded-control border border-control-border bg-control p-2 text-text"
        rows={2}
        placeholder="Optional · Your note goes with the version you save in Studio."
        maxLength={400}
        value={note}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
