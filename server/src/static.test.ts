import { describe, expect, test } from "bun:test";
import { contentType } from "./static.ts";

describe("static contentType", () => {
  test("maps modern image extensions (webp, jpeg, avif) to exact image MIME types for nosniff", () => {
    expect(contentType("/assets/cover.webp")).toBe("image/webp");
    expect(contentType("/assets/COVER.WEBP")).toBe("image/webp");
    expect(contentType("/assets/photo.jpeg")).toBe("image/jpeg");
    expect(contentType("/assets/photo.jpg")).toBe("image/jpeg");
    expect(contentType("/assets/art.avif")).toBe("image/avif");
    expect(contentType("/assets/icon.png")).toBe("image/png");
    expect(contentType("/assets/unknown.bin")).toBe("application/octet-stream");
  });
});
