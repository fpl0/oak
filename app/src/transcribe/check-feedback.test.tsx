import { describe, expect, mock, test } from "bun:test";
import type { GradeResult } from "@oak/content-kit";
import { renderToStaticMarkup } from "react-dom/server";
import { TransportBar } from "../ui/kit/Transport.tsx";

mock.module("./bar-practice.ts", () => ({}));
mock.module("./HearBoth.tsx", () => ({ HearBoth: () => null }));

const { CheckFeedback } = await import("./CheckFeedback.tsx");

describe("CheckFeedback inline code formatting", () => {
  test("renders backticked tokens inside check lines as <code> instead of literal backticks", () => {
    const result: GradeResult = {
      status: "fail",
      score: 0.5,
      dimensions: {},
      messages: [
        {
          id: "pitch.wrong",
          level: "error",
          text: "Bar 2: check `.scale()` and `c4` on beat 1.",
          bar: 2,
          beat: 1,
        },
      ],
      assist: { rung: 2, revealed: false },
      evidence: [],
      mode: "transcribe",
    };
    const html = renderToStaticMarkup(<CheckFeedback result={result} pass={0.85} />);
    expect(html).toContain("<code");
    expect(html).toContain(".scale()</code>");
    expect(html).toContain("c4</code>");
    expect(html).not.toContain("`.scale()`");
    expect(html).not.toContain("`c4`");
  });
});

describe("TransportBar speed readout separation", () => {
  test("separates speed percentage from shortcut key hints so text never concatenates into '100 %,.'", () => {
    const html = renderToStaticMarkup(
      <TransportBar
        playing={false}
        onPlayToggle={() => {}}
        rate={{ value: 1, onChange: () => {}, keys: [",", "."] }}
      />,
    );
    const plain = html.replace(/<[^>]+>/g, "");
    expect(plain).toContain("100 %");
    expect(plain).not.toContain("100 %,.");
    expect(plain).not.toContain(",.");
  });
});
