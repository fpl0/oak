import type { EditorHandle, MuteMap } from "@oak/strudel";
import type { RefObject } from "react";
import type { WorkbenchListening } from "../workbench/Workbench.tsx";
import { crowdingHaps, erasableParts, withPartMuted } from "./erase.ts";

/** One listening pass belongs to the editor and draft it started on. A version
 * switch must never restore the old mix into a newly mounted editor. */
export class ErasePlayback {
  private readonly before: MuteMap;
  readonly parts: string[];
  private startedHere = false;
  private closed = false;

  constructor(
    readonly editor: EditorHandle,
    readonly code: string,
    private readonly listeningRef?: RefObject<WorkbenchListening | null>,
  ) {
    this.before = editor.getMutes();
    const region = this.player?.region;
    const model = this.player?.model;
    const heard =
      region && model?.code === code
        ? new Set(
            model.events
              .filter((e) => e.onset >= region.from && e.onset < region.from + region.bars)
              .map((e) => e.track),
          )
        : null;
    this.parts = erasableParts(code).filter(
      (label) => !this.before.muted.has(label) && (!heard || heard.has(label)),
    );
  }

  private get player() {
    const ref = this.listeningRef?.current;
    return ref?.editor === this.editor ? ref : null;
  }

  get playing() {
    return this.player?.playing ?? this.editor.playing;
  }

  get needsStart() {
    const player = this.player;
    return !this.playing || (player !== null && player.playedCode !== this.code);
  }

  /** After an external Stop the next Play belongs to whoever pressed it. */
  observePlaying() {
    const on = this.playing;
    if (!on) this.startedHere = false;
    return on;
  }

  get mixChanged() {
    return this.player?.temporaryMix === null;
  }

  get solo() {
    return this.before.solo;
  }

  get current() {
    return (
      !this.editor.disposed &&
      this.editor.getCode() === this.code &&
      (!this.listeningRef || this.player !== null)
    );
  }

  /** Lift solo for both sides. A track the learner muted themselves stays muted throughout. */
  compare(without: string | null) {
    if (this.closed || !this.current) return;
    const mix = withPartMuted({ ...this.before, solo: null }, without);
    if (this.player) this.player.mix(mix);
    else this.editor.setMutes(mix);
  }

  async play() {
    if (!this.current || this.closed || this.player?.busy) return false;
    this.startedHere = !this.playing;
    try {
      if (this.player) return await this.player.play();
      const outcome = await this.editor.play();
      return outcome.ok && this.editor.playing;
    } catch {
      return false;
    } finally {
      // Hide, Jam or a changed draft can end the pass before samples finish loading.
      if (this.closed && this.startedHere) this.stop();
    }
  }

  stop() {
    this.startedHere = false;
    if (this.editor.disposed) return;
    if (this.player) this.player.stop();
    else this.editor.stop();
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    if (this.editor.disposed) return;
    if (this.player) this.player.mix(null);
    else this.editor.setMutes(this.before);
    if (this.startedHere && this.playing) this.stop();
  }

  /** Read the score before the temporary filter. The editor's live haps exclude muted
   * tracks and can still describe a different Run while the loop player is in use. */
  notes(bars: number) {
    if (!this.current) return [];
    const player = this.player;
    if (player?.model?.code === this.code) {
      const { from, bars: length } = player.region ?? { from: 0, bars: player.model.bars };
      return player.model.events
        .filter((e) => e.onset >= from && e.onset < from + length && this.parts.includes(e.track))
        .map((e) => ({ track: e.track, begin: e.onset, end: e.end, midi: e.midi }));
    }
    if (player?.region) return [];
    const mix = this.editor.getMutes();
    try {
      this.editor.setMutes({ ...this.before, solo: null });
      return crowdingHaps(this.editor.queryHaps(0, bars)).filter((e) => this.parts.includes(e.track));
    } catch {
      // Some live patterns can play but fail when queried over a longer passage.
      // The listener's answers and the transport must still reach the end of the pass.
      return [];
    } finally {
      this.editor.setMutes(mix);
    }
  }
}
