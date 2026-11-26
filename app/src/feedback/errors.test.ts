import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { installErrorRing, recentErrors } from "./errors.ts";

GlobalRegistrator.register();
let uninstall = () => {};
afterEach(() => uninstall());
afterAll(async () => GlobalRegistrator.unregister());

test("error events and rejections are recorded in order; installation is idempotent", () => {
  uninstall = installErrorRing();
  expect(installErrorRing()).toBe(uninstall);
  const error = new Error("first");
  error.stack = "Error: first\n at somewhere\n at elsewhere";
  window.dispatchEvent(new ErrorEvent("error", { message: "first", error }));
  window.dispatchEvent(new ErrorEvent("error", { message: "second" }));
  const rejection = new Event("unhandledrejection");
  Object.defineProperty(rejection, "reason", { value: new Error("third") });
  window.dispatchEvent(rejection);
  expect(recentErrors().slice(-3)).toEqual(["first\nError: first", "second", "third"]);
});
test("twelve distinct errors retain only the last ten, each bounded", () => {
  uninstall = installErrorRing();
  for (let i = 0; i < 12; i++)
    window.dispatchEvent(new ErrorEvent("error", { message: `${i}:${"x".repeat(2200)}` }));
  expect(recentErrors()).toEqual(
    Array.from({ length: 10 }, (_, i) => `${i + 2}:${"x".repeat(2200)}`.slice(0, 2000)),
  );
});
test("identical messages within one second are deduplicated, then recorded again", () => {
  uninstall = installErrorRing();
  const now = spyOn(Date, "now").mockReturnValue(10_000);
  try {
    const emit = () => window.dispatchEvent(new ErrorEvent("error", { message: "duplicate" }));
    emit();
    now.mockReturnValue(10_999);
    emit();
    expect(recentErrors().filter((x) => x === "duplicate")).toHaveLength(1);
    now.mockReturnValue(11_000);
    emit();
    expect(recentErrors().filter((x) => x === "duplicate")).toHaveLength(2);
  } finally {
    now.mockRestore();
  }
});
test("uninstall stops recording", () => {
  uninstall = installErrorRing();
  uninstall();
  const before = recentErrors();
  window.dispatchEvent(new ErrorEvent("error", { message: "after uninstall" }));
  expect(recentErrors()).toEqual(before);
});
