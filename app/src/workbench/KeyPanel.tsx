// The key-signature panel (tb.feature.keysig, unlocked at U03.L06; ux §3.4 panels): the key the piece is in
// (the bar that plays, for a patterned `.scale()`), its signature on a small staff with the scale written under
// it (the signature covers every sharp or flat, so none is written again), the scale spelled with its degrees,
// and its neighbours on the circle: a fifth up, a fifth down, the relative and the parallel key. A neighbour can
// be heard in place (the same code in that key; the editor is untouched).
import type { KeySpec } from "@oak/content-kit";
import { renderStaff } from "@oak/notation/render";
import { characteristicTonesOf, keyDisplay, keySignature, signatureOf } from "@oak/theory";
import { useEffect, useRef, useState } from "react";
import { type KeyExtras, LentChords, LIFT_LESSON, LiftRow, ModeList } from "./KeyExtras.tsx";
import { modeSentence } from "./key-extras.ts";
import {
  glyph,
  hasStandardSignature,
  keyName,
  neighbours,
  sameKey,
  signatureText,
  spelledScale,
} from "./key-tools.ts";
import { degreeStyle, type ThemeName, themeOf } from "./palette.ts";
import type { KeyPreview } from "./use-key-preview.ts";

/** ABC of the key's signature and its scale, one octave up from the tonic, written as the signature implies. */
export function signatureAbc(k: KeySpec): string {
  // Blues modes are written in their tonic's major key signature (matching @oak/notation `signatureKey` & StaffView),
  // with the blue notes marked inline as accidentals.
  const sigKey: KeySpec = /blues/i.test(k.mode) ? { tonic: k.tonic, mode: "major" } : k;
  const ks = keySignature(sigKey);
  const nonStandardSig = !Number.isInteger(ks.accidentals) || Math.abs(ks.accidentals) > 7;
  const sig = nonStandardSig ? null : signatureOf(sigKey);
  const altered = new Map<string, string>();
  if (sig && sig.sharps.length + sig.flats.length <= 7) {
    for (const s of sig.sharps) altered.set(s[0] as string, "#");
    for (const f of sig.flats) altered.set(f[0] as string, "b");
  }
  const names = spelledScale(k).map((n) => n.name.replace(/♯/g, "#").replace(/♭/g, "b"));
  const letters = "CDEFGAB";
  const start = letters.indexOf((names[0] ?? "C")[0] as string);
  const startOctave = start >= 5 ? 3 : 4;
  let octave = startOctave;
  let prevLetterIdx = start;
  const barAcc = new Map<string, string>();
  const all = [...names, names[0] as string];
  const notes = all.map((n, i) => {
    const letter = n[0] as string;
    const acc = n.slice(1);
    const letterIdx = letters.indexOf(letter);
    const isLast = i === all.length - 1;
    if (isLast) {
      octave = startOctave + 1;
    } else if (i > 0 && letterIdx < prevLetterIdx) {
      octave += 1;
    }
    prevLetterIdx = letterIdx;
    const accKey = `${letter}:${octave}`;
    const want = barAcc.get(accKey) ?? altered.get(letter) ?? "";
    const mark =
      acc === want
        ? ""
        : acc === "#"
          ? "^"
          : acc === "##"
            ? "^^"
            : acc === "b"
              ? "_"
              : acc === "bb"
                ? "__"
                : "=";
    if (mark !== "") barAcc.set(accKey, acc);
    const abcLetter =
      octave >= 5 ? letter.toLowerCase() + "'".repeat(octave - 5) : letter + ",".repeat(4 - octave);
    return `${mark}${abcLetter}`;
  });
  const abcK = nonStandardSig ? "C" : ks.abcK;
  return `X:1\nM:none\nL:1/4\nK:${abcK} clef=treble\n${notes.join(" ")} |]\n`;
}

function SignatureStaff({ k }: { k: KeySpec }) {
  const host = useRef<HTMLDivElement>(null);
  const abc = signatureAbc(k);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let live = true;
    void renderStaff(el, abc, {
      params: { staffwidth: 300, scale: 0.85, paddingtop: 0, paddingbottom: 0 } as never,
    })
      .then(() => {
        if (live) el.dataset.ready = "1";
      })
      .catch(() => {
        if (live) el.textContent = signatureText(k);
      });
    return () => {
      live = false;
      el.replaceChildren();
    };
  }, [abc, k]);
  return (
    <div
      ref={host}
      className="oak-keysig-staff"
      role="img"
      aria-label={`${keyName(k)}: ${signatureText(k)}, then its scale from ${glyph(k.tonic)}`}
      data-testid="keysig-staff"
    />
  );
}

export interface KeyPanelProps {
  /** The key now (the playing bar's, else the piece's first). */
  current: KeySpec | null;
  /** Every key of the piece, in order. */
  keys: readonly KeySpec[];
  preview: KeyPreview | null;
  /**
   * Wave 6: what the learner has been taught, for the modes on this tonic (U14), the borrowed chords (U16) and
   * the lift by a step (U17.L02). Absent: none of the three is offered.
   */
  extras?: KeyExtras;
}

export function KeyPanel({ current, keys, preview, extras }: KeyPanelProps) {
  const [theme, setTheme] = useState<ThemeName>(() =>
    themeOf(typeof document === "undefined" ? null : document.documentElement),
  );
  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
    const mo = new MutationObserver(() => setTheme(themeOf(document.documentElement)));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  if (!current)
    return (
      <section className="oak-wb-panel oak-key-panel" aria-label="Key signature" data-testid="key-panel">
        <h3 className="oak-wb-panel-title">Key signature</h3>
        <p className="oak-muted">
          No key yet. Write the notes as degrees with <code>n("0 2 4").scale("D4:major")</code> and the panel
          shows that key's signature.
        </p>
      </section>
    );
  const standardSig = hasStandardSignature(current);
  const sig = standardSig ? signatureOf(current) : null;
  const order = sig?.sharps.length ? "F C G D A E B" : sig?.flats.length ? "B E A D G C F" : null;
  // Wave 6: a mode is named as a mode ("G Mixolydian") and its colour note is marked in the scale row.
  const modeText = modeSentence(current);
  const colour = modeText ? new Set(characteristicTonesOf(current).map((t) => t.n + 1)) : new Set<number>();
  return (
    <section
      className="oak-wb-panel oak-key-panel"
      aria-label="Key signature"
      data-testid="key-panel"
      data-key={keyName(current)}
    >
      <h3 className="oak-wb-panel-title">
        <span className="oak-muted">Key</span>{" "}
        <span data-testid="key-panel-name">{modeText ? keyDisplay(current) : keyName(current)}</span>
      </h3>
      {modeText ? (
        <p className="oak-wb-panel-note" data-testid="key-panel-mode">
          {modeText}
        </p>
      ) : null}
      {keys.length > 1 ? (
        <p className="oak-muted oak-wb-panel-note">
          This piece moves through {keys.map(keyName).join(" → ")}; the panel follows the bar that plays.
        </p>
      ) : null}
      <SignatureStaff k={current} />
      <p data-testid="key-panel-signature">
        {signatureText(current).replace(/^./, (c) => c.toUpperCase())}
        {order ? <span className="oak-muted"> · always written in the order {order}</span> : null}
      </p>
      <ol className="oak-scale-row" aria-label={`${keyName(current)} scale`} data-testid="key-panel-scale">
        {spelledScale(current).map((n, i) => {
          const st = degreeStyle(n.rawDegree, theme);
          const isColour = colour.has(i + 1);
          return (
            <li key={n.degree} data-colour={isColour ? "1" : undefined}>
              <span className="oak-scale-deg" style={{ background: st.fill, color: st.label }} aria-hidden>
                {n.degree}
              </span>
              <span>{n.name}</span>
              <span className="sr-only">
                , degree {n.degree}
                {isColour ? ", the colour note of the mode" : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <ul className="oak-neighbours" aria-label="Neighbouring keys">
        {neighbours(current).map((nb) => {
          const on = preview?.playing && sameKey(preview.playing, nb.key);
          // Wave 5: the relative and parallel keys preview too (the same degrees heard in the twin's mode).
          const can = preview?.movable;
          return (
            <li key={nb.label}>
              <span className="oak-muted">{nb.label}</span>{" "}
              {can && preview ? (
                <button
                  type="button"
                  className="oak-link-button"
                  aria-pressed={on ? true : undefined}
                  onClick={() => (on ? preview.stop() : preview.preview(nb.key))}
                  title={on ? "Stop" : `Hear this code in ${keyName(nb.key)}`}
                >
                  {keyName(nb.key)}
                  {preview.pending && sameKey(preview.pending, nb.key) ? " …" : on ? " ■" : " ▶"}
                </button>
              ) : (
                <strong>{keyName(nb.key)}</strong>
              )}{" "}
              <span className="oak-muted">({nb.hint})</span>
            </li>
          );
        })}
      </ul>
      {extras ? (
        <>
          <ModeList current={current} extras={extras} preview={preview} />
          <LentChords current={current} extras={extras} />
          {extras.taught(LIFT_LESSON) ? <LiftRow current={current} preview={preview} /> : null}
        </>
      ) : null}
    </section>
  );
}
