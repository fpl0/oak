/** Keep only the newest edit, and allow it to leave with the learner on blur or in-app navigation. */
export function deferredSave(delayMs: number) {
  let action: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  function cancel() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    action = null;
  }
  function flush() {
    const save = action;
    cancel();
    save?.();
  }
  return {
    cancel,
    flush,
    get pending() {
      return action !== null;
    },
    schedule(save: () => void) {
      cancel();
      action = save;
      timer = setTimeout(flush, delayMs);
    },
  };
}
