import { useRef } from "react";

// Leave room for the phrase controls and a legible score even with the tutor docked.
export function studioSplit(width: number, preferred: number) {
  const available = Math.max(1, width - 16);
  const min = Math.max(34, Math.ceil(41000 / available));
  const max = Math.min(72, 100 - Math.ceil(37400 / available));
  const clamp = (value: number) => Math.min(max, Math.max(min, Math.round(value)));
  const value = clamp(preferred);
  return { min, max, value, clamp, codeWidth: Math.round((available * value) / 100) };
}

export function StudioDivider({
  width,
  preferred,
  onChange,
  reset,
}: {
  width: number;
  preferred: number;
  onChange: (value: number) => void;
  reset: () => void;
}) {
  const start = useRef<{ x: number; value: number } | null>(null);
  const { min, max, value, clamp } = studioSplit(width, preferred);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a vertical splitter has no native element.
    <div
      role="separator"
      className="studio-divider"
      aria-label="Resize code and score"
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`Code ${value}%, score ${100 - value}%`}
      title="Drag or use the arrow keys to resize. Double-click to reset."
      tabIndex={0}
      onDoubleClick={reset}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, value };
      }}
      onPointerMove={(e) => {
        if (!start.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        onChange(clamp(start.current.value + ((e.clientX - start.current.x) * 100) / (width - 16)));
      }}
      onLostPointerCapture={() => {
        start.current = null;
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 5 : 1;
        switch (e.key) {
          case "ArrowLeft":
            onChange(clamp(value - step));
            break;
          case "ArrowRight":
            onChange(clamp(value + step));
            break;
          case "Home":
            onChange(min);
            break;
          case "End":
            onChange(max);
            break;
          case "Enter":
            reset();
            break;
          default:
            return;
        }
        e.preventDefault();
        e.stopPropagation();
      }}
    />
  );
}
