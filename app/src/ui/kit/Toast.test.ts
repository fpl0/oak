import { afterEach, expect, test } from "bun:test";
import { toast, useToasts } from "./Toast.tsx";

afterEach(() => {
  useToasts.setState({ items: [] });
});

test("a successful retry replaces a stale save error and an earlier confirmation only for the same project", () => {
  toast.replace("save:1", "success", "Saved v1");
  const other = toast.replace("save:2", "success", "Saved v3");
  toast.info("Tap a pulse");
  const error = toast.replace("save:1", "error", "Could not save");
  const latest = toast.replace("save:1", "success", "Saved v2");
  useToasts.getState().dismiss(error);
  const items = useToasts.getState().items;
  expect(items.map((i) => i.title)).toEqual(["Saved v3", "Tap a pulse", "Saved v2"]);
  expect(items.at(0)?.id).toBe(other);
  expect(items.at(-1)?.id).toBe(latest);
});
