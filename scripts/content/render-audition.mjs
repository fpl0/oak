// Node + Playwright, against the offline Strudel test page only. No account or Oak server.
// Call with a fresh directory after changing the engine or sample pack. A second run
// resumes failed or interrupted renders. Run the tests on the served build too.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const out = process.env.OAK_AUDITION;
if (!out) throw new Error("Set OAK_AUDITION to the score manifest directory.");
const dir = `${out}/pcm`;
const port = Number(process.env.OAK_AUDITION_PORT ?? 7077);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new RangeError("Invalid local port");
mkdirSync(dir, { recursive: true });
const scores = JSON.parse(readFileSync(`${out}/scores.json`, "utf8"));
const resultOf = (s) => JSON.parse(readFileSync(`${dir}/${s.hash}.json`, "utf8"));
function invalid(r) {
  return r.error || r.missing.length || !(r.rms > 0.00001 && r.peak < 1);
}
const jobs = scores.filter((s) => !existsSync(`${dir}/${s.hash}.json`) || resultOf(s).error);
let b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] }),
  i = 0;
async function render() {
  let page;
  for (let j = 0; jobs.length; j++) {
    if (j % 85 === 0) {
      if (page) await page.close();
      page = await b.newPage();
      await page.routeWebSocket(/.*/, () => {});
      await page.goto(`http://127.0.0.1:${port}/offline-test.html`);
      await page.waitForFunction(() => window.__offline?.oak);
      await page.evaluate(() => window.__offline.oak.ready);
    }
    const s = jobs.shift();
    if (!s) break;
    const save = s.uses[0].startsWith("piece-");
    const result = await page.evaluate(
      async ({ obj, save }) => {
        try {
          const r = await window.__offline.renderPiece({ ...obj, sampleRate: 24000, timeoutMs: 90000 });
          const barSec = r.pieceDurationS / r.bars;
          const levels = window.__offline.envelope(r.left, r.right, r.sampleRate, barSec, r.bars);
          let wav = "";
          if (save) {
            const samples = new Uint8Array(r.wav());
            for (let n = 0; n < samples.length; n += 30000)
              wav += btoa(String.fromCharCode(...samples.subarray(n, n + 30000)));
          }
          return { peak: r.peak, rms: r.rms, missing: r.missingSounds, bars: r.bars, levels, wav };
        } catch (e) {
          return { error: String(e) };
        }
      },
      { obj: s.obj, save },
    );
    if (result.wav) writeFileSync(`${dir}/${s.uses[0]}.wav`, Buffer.from(result.wav, "base64"));
    delete result.wav;
    writeFileSync(`${dir}/${s.hash}.json`, JSON.stringify(result));
    if (invalid(result)) console.log("CHECK", s.uses[0], JSON.stringify(result).slice(0, 160));
    if (++i % 50 === 0) console.log(i, "remaining", jobs.length);
  }
  if (page) await page.close();
}
try {
  await Promise.all([render(), render(), render()]);
} finally {
  await b.close();
}
let failures = 0,
  bars = 0,
  peak = 0;
for (const s of scores) {
  const r = resultOf(s);
  if (invalid(r)) {
    console.error(s.uses.join(", "), r.error ?? r.missing, r.rms, r.peak);
    failures++;
  }
  if (r.error) continue;
  bars += r.bars;
  peak = Math.max(peak, r.peak);
  // A rest can be intentional. Check these by ear before changing any music.
  if (r.levels.some((v) => v < 0.00001)) console.log("Quiet bar", s.uses.join(", "));
}
console.log(`${scores.length} distinct scores, ${bars} bars, peak ${peak}, ${failures} to investigate`);
if (failures) process.exitCode = 1;
