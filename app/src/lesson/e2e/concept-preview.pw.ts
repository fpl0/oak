import { expect, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("an authored chord preview plays both halves of a bar before the tools unlock", async ({ page }) => {
  await seed(page, "after U05.L04");
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    const played: number[] = [];
    Object.assign(window, { played });
    AudioNode.prototype.connect = function (this: AudioNode, ...args: Parameters<typeof connect>) {
      if (args[0] instanceof AudioDestinationNode) {
        const analyzer = this.context.createAnalyser();
        Reflect.apply(connect, this, [analyzer]);
        const samples = new Float32Array(analyzer.fftSize);
        const measure = () => {
          analyzer.getFloatTimeDomainData(samples);
          if (samples.some((v) => Math.abs(v) > 0.003)) played.push(this.context.currentTime);
          requestAnimationFrame(measure);
        };
        requestAnimationFrame(measure);
      }
      return connect.apply(this, args);
    } as typeof connect;
  });
  await page.goto("/learn/U05.L09?step=S3");
  await stepIs(page, "S3");
  await expect(page.locator(".cm-content")).toHaveAttribute("aria-readonly", "true");
  await expect(page.getByText(/Code didn't run/)).toHaveCount(0);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const times = (window as Window & typeof globalThis & { played: number[] }).played;
          const first = times[0];
          return first !== undefined && times.some((t) => t - first > 1.35 && t - first < 1.95);
        }),
      { timeout: 4800 },
    )
    .toBe(true);
});
