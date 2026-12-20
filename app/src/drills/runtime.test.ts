import { describe, expect, mock, test } from "bun:test";

// The content loader uses Vite's `import.meta.glob`, which Bun does not provide.
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({ data: null }),
  contentQueryOptions: () => ({}),
  loadContent: async () => null,
}));

const { micMessage } = await import("./runtime.ts");

describe("drills runtime micMessage", () => {
  test("branches denied guidance between web browser and Oak Desktop", () => {
    const prevNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    try {
      Object.defineProperty(globalThis, "navigator", {
        value: { userAgent: "Mozilla/5.0 Electron/35.0.0" },
        configurable: true,
      });
      const desktopMsg = micMessage({ reason: "denied" });
      expect(desktopMsg).toContain("System Settings › Privacy & Security › Microphone");
      expect(desktopMsg).not.toContain("in the browser");

      Object.defineProperty(globalThis, "navigator", {
        value: { userAgent: "Mozilla/5.0 Chrome/130.0.0.0" },
        configurable: true,
      });
      const webMsg = micMessage({ reason: "denied" });
      expect(webMsg).toContain("in the browser");
      expect(webMsg).not.toContain("System Settings");
    } finally {
      if (prevNav) Object.defineProperty(globalThis, "navigator", prevNav);
      else Reflect.deleteProperty(globalThis, "navigator");
    }
  });

  test("handles no-device and generic mic errors", () => {
    expect(micMessage({ reason: "no-device" })).toContain("Settings › Voice");
    expect(micMessage(new Error("boom"))).toContain("Shift+S");
  });
});
