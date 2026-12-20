// Two tabs on one capstone draft (Wave 4 gate): a save numbered past the one this tab expected means another tab
// saved in between; the learner is told, and both versions stay in the history.
import { describe, expect, test } from "bun:test";
import { SAVED_ELSEWHERE, savedElsewhere } from "./draft.ts";
import { draftAnchor, failedLink, keepEdit, pendingEdit, rememberLink, savedEdit } from "./recovery.ts";

describe("interrupted capstone writes", () => {
  const data = new Map<string, string>();
  const store = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
  const anchor = draftAnchor("QA", "a", "sk1", { version: 1, code: "first", createdAt: "then" }, "");
  const newer = draftAnchor("QA", "a", "sk1", { version: 2, code: "second", createdAt: "now" }, "");
  test("a failed session link can only be retried on its original sketch version", () => {
    rememberLink(anchor, "QA.S1", store);
    expect(failedLink(anchor, store)).toBe("QA.S1");
    expect(failedLink(newer, store)).toBeNull();
    rememberLink(newer, null, store);
    expect(failedLink(anchor, store)).toBe("QA.S1");
    rememberLink(anchor, null, store);
    expect(failedLink(anchor, store)).toBeNull();
  });
  test("a closed edit only reopens on the same saved version of the same piece", () => {
    keepEdit(anchor, "unfinished", store);
    expect(pendingEdit(anchor, store)).toBe("unfinished");
    expect(pendingEdit(newer, store)).toBeNull();
    expect(pendingEdit(draftAnchor("QA", "b", null, null, ""), store)).toBeNull();
    expect(
      pendingEdit(draftAnchor("QA", "a", "sk2", { version: 1, code: "first", createdAt: "then" }, ""), store),
    ).toBeNull();
    expect(
      pendingEdit(
        draftAnchor("QA", "a", "sk1", { version: 1, code: "first", createdAt: "later" }, ""),
        store,
      ),
    ).toBeNull();
    expect(pendingEdit(anchor, null)).toBeNull();
    keepEdit(anchor, "first", store);
    expect(data.size).toBe(0);
  });
  test("a slow save keeps newer edits without deleting another tab's work", () => {
    keepEdit(anchor, "third", store);
    savedEdit(anchor, newer, "third", store);
    expect(pendingEdit(newer, store)).toBe("third");
    keepEdit(newer, "other tab", store);
    savedEdit(newer, newer, "third", store);
    expect(pendingEdit(newer, store)).toBe("other tab");
    keepEdit(newer, "second", store);
    expect(data.size).toBe(0);
  });
});

describe("savedElsewhere", () => {
  test("the next version is this tab's own save; a gap means another tab saved", () => {
    expect(savedElsewhere(3, 4)).toBe(false);
    expect(savedElsewhere(3, 5)).toBe(true);
    expect(savedElsewhere(null, 7)).toBe(false);
  });
  test("the notice names this tab's version and says nothing was lost", () => {
    const [title, body] = SAVED_ELSEWHERE(5);
    expect(title).toBe("This draft was also saved in another tab");
    expect(body).toContain("version 5");
    expect(body).toContain("Both are kept");
  });
});
