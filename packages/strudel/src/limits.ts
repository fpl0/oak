// Zero-dependency limiter constants, exported via `@oak/strudel/limits` so UI routes (e.g. Settings › Audio)
// can display the limiter threshold without dragging the Strudel audio engine into the initial bundle.
export const LIMITER = { threshold: -3, knee: 0, ratio: 20, attack: 0.003, release: 0.1 } as const;
