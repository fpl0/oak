// A close can cancel the final request before it reaches the server. Keep just the pending
// text against its exact starting version. A different sketch or a newer save wins on reload.
import { hashSeed } from "@oak/api";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function local(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function draftAnchor(
  id: string,
  part: "a" | "b" | undefined,
  sketchId: string | null,
  latest: { version: number; code: string; createdAt: string } | null,
  initialCode: string,
) {
  const code = latest?.code ?? initialCode;
  return {
    key: `oak.capstone.draft.${id}.${part ?? "single"}`,
    base: hashSeed(sketchId ?? "", latest?.version ?? 0, latest?.createdAt ?? "", code),
    code,
  };
}
type Anchor = ReturnType<typeof draftAnchor>;

/** A sketch can reach the server but fail to link to the capstone session in the next request. */
export function failedLink(anchor: Anchor, store: Store | null = local()): string | null {
  try {
    const data = JSON.parse(store?.getItem(`${anchor.key}.link`) ?? "{}");
    return data?.base === anchor.base && typeof data.session === "string" ? data.session : null;
  } catch {
    return null;
  }
}

export function rememberLink(anchor: Anchor, session: string | null, store: Store | null = local()) {
  try {
    const key = `${anchor.key}.link`;
    if (session) store?.setItem(key, JSON.stringify({ base: anchor.base, session }));
    else if (failedLink(anchor, store)) store?.removeItem(key);
  } catch {
    // The open tab can still retry without local storage.
  }
}

export function pendingEdit(anchor: Anchor, store: Store | null = local()): string | null {
  try {
    const edit = JSON.parse(store?.getItem(anchor.key) ?? "{}");
    return edit?.base === anchor.base && typeof edit.code === "string" && edit.code !== anchor.code
      ? edit.code
      : null;
  } catch {
    return null;
  }
}

export function keepEdit(anchor: Anchor, code: string, store: Store | null = local()): void {
  try {
    if (code !== anchor.code) store?.setItem(anchor.key, JSON.stringify({ base: anchor.base, code }));
    else if (pendingEdit(anchor, store) !== null) store?.removeItem(anchor.key);
  } catch {
    // Private or full storage leaves the regular save path in place.
  }
}

/** Rebase edits made while saving. A different pending edit belongs to another window. */
export function savedEdit(
  before: Anchor,
  after: Anchor,
  current: string | null,
  store: Store | null = local(),
) {
  if (current === null || pendingEdit(before, store) !== current) return;
  if (current === after.code) keepEdit(before, before.code, store);
  else keepEdit(after, current, store);
}
