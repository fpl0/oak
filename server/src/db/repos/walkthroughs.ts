import { type Db, get, run } from "../index.ts";

export interface WalkthroughProgressRow {
  walkthrough_id: string;
  sketch_id: string;
  step: number;
  started_at: string;
  finished_at: string | null;
  updated_at: string;
}

export class WalkthroughsRepo {
  constructor(private readonly db: Db) {}

  progress(id: string): WalkthroughProgressRow | null {
    return get(this.db, "SELECT * FROM walkthrough_progress WHERE walkthrough_id = ?", id);
  }

  start(id: string, sketchId: string, at: string): void {
    run(
      this.db,
      "INSERT INTO walkthrough_progress (walkthrough_id, sketch_id, step, started_at, updated_at) VALUES (?, ?, 1, ?, ?)",
      id,
      sketchId,
      at,
      at,
    );
  }

  step(id: string, step: number, at: string): void {
    run(
      this.db,
      "UPDATE walkthrough_progress SET step = ?, updated_at = ? WHERE walkthrough_id = ?",
      step,
      at,
      id,
    );
  }

  finish(id: string, at: string): void {
    run(
      this.db,
      "UPDATE walkthrough_progress SET finished_at = ?, updated_at = ? WHERE walkthrough_id = ? AND finished_at IS NULL",
      at,
      at,
      id,
    );
  }

  track(id: string): string | null {
    return (
      get<{ track_id: string }>(
        this.db,
        "SELECT track_id FROM walkthrough_tracks WHERE walkthrough_id = ? ORDER BY track_id LIMIT 1",
        id,
      )?.track_id ?? null
    );
  }

  linkTrack(id: string, trackId: string): void {
    run(this.db, "INSERT INTO walkthrough_tracks (track_id, walkthrough_id) VALUES (?, ?)", trackId, id);
  }
}
