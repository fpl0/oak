import { describe, expect, test } from "bun:test";
import { METERS } from "@oak/theory";
import { renderToStaticMarkup } from "react-dom/server";
import { TransportBar, type TransportBarProps, type TransportChipMeta } from "./TransportBar.tsx";

const props = (o: Partial<TransportBarProps> = {}): TransportBarProps =>
  ({
    playing: false,
    onToggle() {},
    clock: { get: () => ({ playing: false, audibleCycle: 0 }), subscribe: () => () => {} },
    meter: METERS["4/4"],
    cps: 0.5,
    loopBars: 4,
    keySpec: { tonic: "C", mode: "major" },
    tracks: ["drums", "band.bass"],
    mutes: { muted: new Set(), solo: null },
    onMute() {},
    onSolo() {},
    practiceTempo: 1,
    onPracticeTempo() {},
    readOnly: true,
    ...o,
  }) as TransportBarProps;

describe("the minimal transport (onboarding's first loop)", () => {
  test("the beginner count mirrors the meter without adding a metronome or changing pickups", () => {
    const render = (o: Partial<TransportBarProps>) =>
      renderToStaticMarkup(<TransportBar {...props({ minimal: true, playText: true, ...o })} />);
    expect(render({})).toContain("Bar 1 · Beat 1 of 4");
    expect(render({})).toContain("<i>1</i><i>2</i><i>3</i><i>4</i>");
    expect(render({ meter: METERS["6/8"] })).toContain("<i>1</i><i>2</i></span>");
    expect(render({})).not.toContain("metronome-toggle");
    for (const other of [{ pickup: true }, { minimal: false }, { playText: false }])
      expect(render(other)).not.toContain('data-testid="count-along"');
  });

  test("keeps play, the bar counter and the mute chips; leaves out tempo, key, practice, solo and the badge", () => {
    const full = renderToStaticMarkup(<TransportBar {...props()} />);
    const min = renderToStaticMarkup(<TransportBar {...props({ minimal: true })} />);
    for (const html of [full, min]) {
      expect(html).toContain('data-testid="play-toggle"');
      expect(html).toContain('data-testid="bar-counter"');
      expect(html).toContain('data-testid="mute-drums"');
      expect(html).toContain("Bass (Oak)");
    }
    // The full transport has every one of them, so their absence below is the variant's doing.
    for (const hook of ['data-testid="tempo"', "Practice 100%", 'data-testid="solo-drums"', "read-only"]) {
      expect(full).toContain(hook);
      expect(min).not.toContain(hook);
    }
  });
});

describe("grouped song mix chips and loop wrapping", () => {
  const songMeta = new Map<string, TransportChipMeta>([
    ["chords", { shortLabel: "Chords", role: "Today", group: "today" }],
    ["mel", { shortLabel: "Tune", role: "Today", group: "today" }],
    ["part:chords", { shortLabel: "Chords", role: "Yours", group: "song" }],
    ["part:bass", { shortLabel: "Bass", role: "Yours", group: "song" }],
    ["part:kick", { shortLabel: "Kick", role: "Oak", group: "song" }],
  ]);
  const fullLabels: Record<string, string> = {
    chords: "Chords (today's code)",
    mel: "Tune (today's code)",
    "part:chords": "Chords (yours and Oak)",
    "part:bass": "Bass (yours and Oak)",
    "part:kick": "Kick (Oak)",
  };

  test("keeps today's tracks on the primary row and collapses backing song parts behind Song mix (N)", () => {
    const html = renderToStaticMarkup(
      <TransportBar
        {...props({
          tracks: Object.keys(fullLabels),
          trackLabel: (id) => fullLabels[id] ?? id,
          chipMeta: songMeta,
        })}
      />,
    );
    expect(html).toContain('data-testid="primary-chips"');
    expect(html).toContain('data-testid="mute-chords"');
    expect(html).toContain('aria-label="Mute Chords (today&#x27;s code)"');
    expect(html).toContain('<span class="oak-chip-role" aria-hidden="true">Today</span>');
    expect(html).toContain('data-testid="song-mix-toggle"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Song mix (3)");
    // Backing chips stay collapsed by default so the Piano Roll stays above the fold.
    expect(html).not.toContain('data-testid="song-mix-panel"');
    expect(html).not.toContain('data-testid="mute-part:kick"');
  });

  test("shows muted and solo counts on the collapsed Song mix toggle badge", () => {
    const html = renderToStaticMarkup(
      <TransportBar
        {...props({
          tracks: Object.keys(fullLabels),
          trackLabel: (id) => fullLabels[id] ?? id,
          chipMeta: songMeta,
          mutes: { muted: new Set(["part:bass"]), solo: "part:kick" },
          onClearSolo() {},
        })}
      />,
    );
    expect(html).toContain('data-testid="song-mix-status"');
    expect(html).toContain("1 solo · 1 muted");
    expect(html).toContain('data-testid="clear-solo"');
  });

  test("groups loop step buttons together so they wrap cleanly inside narrow transport bars", () => {
    const html = renderToStaticMarkup(
      <TransportBar
        {...props({
          loop: {
            on: false,
            label: "bars 1–8",
            onToggle() {},
            onStep() {},
            can: { shrink: true, extend: false, earlier: false, later: true },
          },
        })}
      />,
    );
    expect(html).toContain('class="oak-loop-step"');
    expect(html).toContain('class="oak-loop-buttons"');
  });

  test("adds an explanatory tooltip on (Oak) backing stem chips", () => {
    const html = renderToStaticMarkup(<TransportBar {...props()} />);
    expect(html).toContain('title="Oak backing track — plays with your code; click to mute"');
    expect(html).toContain('title="Mute Drums"');
  });

  test("play button stays clickable to cancel while busy preloading, and marks aria-disabled only when disabled", () => {
    const busyHtml = renderToStaticMarkup(<TransportBar {...props({ busy: true, playText: true })} />);
    expect(busyHtml).toContain('aria-busy="true"');
    expect(busyHtml).toContain('aria-label="Stop"');
    expect(busyHtml).not.toContain('aria-disabled="true"');
    expect(busyHtml).toContain("Starting…");

    const disabledHtml = renderToStaticMarkup(<TransportBar {...props({ disabled: true })} />);
    expect(disabledHtml).toContain('aria-disabled="true"');
  });
});
