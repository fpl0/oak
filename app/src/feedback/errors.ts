const ring: { message: string; at: number }[] = [];
const installations = new WeakMap<Window, () => void>();

function record(message: string): void {
  const at = Date.now();
  const text = message.slice(0, 2000);
  if (ring.some((entry) => entry.message === text && at - entry.at < 1000)) return;
  ring.push({ message: text, at });
  if (ring.length > 10) ring.shift();
}

export function recentErrors(): string[] {
  return ring.map((entry) => entry.message);
}

export function installErrorRing(target: Window = window): () => void {
  const existing = installations.get(target);
  if (existing) return existing;
  const onError = (event: ErrorEvent) => {
    const stack = typeof event.error?.stack === "string" ? event.error.stack.split("\n")[0] : "";
    record([event.message, stack].filter(Boolean).join("\n"));
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    const reason: unknown = event.reason;
    record(
      reason && typeof reason === "object" && "message" in reason ? String(reason.message) : String(reason),
    );
  };
  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onRejection);
  const uninstall = () => {
    if (installations.get(target) !== uninstall) return;
    target.removeEventListener("error", onError);
    target.removeEventListener("unhandledrejection", onRejection);
    installations.delete(target);
  };
  installations.set(target, uninstall);
  return uninstall;
}
