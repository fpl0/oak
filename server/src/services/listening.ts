import { type ListeningRecall, type ListeningResult, type ListeningTake, WRITING_SUPPORTS } from "@oak/api";
import { all, type Db, get, run, tx } from "../db/index.ts";
import { addDays } from "../lib/days.ts";

type Row = Omit<ListeningRecall, "take" | "supports" | "setup"> & {
  startMode: NonNullable<ListeningResult["setup"]> | null;
  take: number | null;
  mask: number | null;
};

const encode = (used: ListeningResult["supports"]) =>
  used?.reduce((mask, item) => mask | (1 << WRITING_SUPPORTS.indexOf(item)), 0) ?? null;
const detail = (mask: number | null) =>
  mask === null ? {} : { supports: WRITING_SUPPORTS.filter((_, i) => mask & (1 << i)) };
const fromRow = ({ take, mask, startMode, ...row }: Row): ListeningRecall =>
  take === null ? row : { ...row, take, ...(startMode ? { setup: startMode } : {}), ...detail(mask) };
const columns =
  "unit, take, last_day AS lastDay, next_day AS nextDay, last_result AS result, level, supports_mask AS mask,start_mode AS startMode";
export function listeningHistory(db: Db) {
  return all<Row>(db, `SELECT ${columns} FROM listening_recall ORDER BY next_day, unit, task`).map(fromRow);
}

type TakeRow = Omit<ListeningTake, "supports" | "setup"> & Pick<Row, "mask" | "startMode">;

export function listeningTakes(db: Db): ListeningTake[] {
  return all<TakeRow>(
    db,
    "SELECT unit,take,first_day AS firstDay,matched_day AS matchedDay,result,supports_mask AS mask,start_mode AS startMode FROM listening_takes ORDER BY unit, take",
  ).map(({ mask, startMode, ...row }) => ({
    ...row,
    ...detail(mask),
    ...(startMode && { setup: startMode }),
  }));
}

const usedHelp = (attempt: ListeningResult) =>
  attempt.supports?.some((s) => s === "tip" || s === "example" || s === "correction");

function mergeSupport(previous: number | null, current: number | null) {
  return previous === null || current === null ? null : previous | current;
}

function mergeStart(previous: Row["startMode"], current: Row["startMode"]) {
  if (previous === "starter" || current === "starter") return "starter";
  return previous && current ? "blank" : null;
}

// Once a line matches, another tab, retry or later review cannot rewrite
// the circumstances of that first match. A new line gets its own evidence.
function recordTake(
  db: Db,
  today: string,
  attempt: ListeningResult,
  mask: number | null,
  setup: Row["startMode"],
) {
  const { unit, take } = attempt;
  if (take === undefined) return;
  const before = get<Pick<TakeRow, "mask" | "startMode" | "result" | "firstDay">>(
    db,
    "SELECT result, first_day AS firstDay,supports_mask AS mask,start_mode AS startMode FROM listening_takes WHERE unit=? AND take=?",
    unit,
    take,
  );
  if (before && before.result !== "retry") return;
  const retry = attempt.result === "retry";
  const result = retry ? "retry" : before || usedHelp(attempt) ? "guided" : attempt.result;
  const combined = {
    mask: before ? mergeSupport(before.mask, mask) : mask,
    startMode: before ? mergeStart(before.startMode, setup) : setup,
  };
  run(
    db,
    `INSERT INTO listening_takes (unit,take,first_day,matched_day,result,supports_mask,start_mode) VALUES (?,?,?,?,?,?,?)
     ON CONFLICT(unit,take) DO UPDATE SET matched_day=excluded.matched_day,result=excluded.result,supports_mask=excluded.supports_mask,start_mode=excluded.start_mode`,
    unit,
    take,
    before?.firstDay ?? today,
    retry ? null : today,
    result,
    combined.mask,
    combined.startMode,
  );
  // An extra take can be the one that is due next. Its unresolved help
  // follows it, even when a different take owns the last review date.
  return before ? combined : undefined;
}

/** Independent means no tip, example or correction. Isolating a part or slowing
 * it down is still work by ear. Report those supports separately, and space
 * only the first result on each scheduled day. */
export function remember(db: Db, today: string, attempt: ListeningResult): ListeningRecall {
  return tx(db, () => {
    const { unit, take } = attempt;
    const task = take === undefined ? "rebuild" : "write";
    const row = get<Row>(
      db,
      `SELECT ${columns} FROM listening_recall WHERE unit = ? AND task = ?`,
      unit,
      task,
    );
    const previous = row && fromRow(row);
    const current = { mask: encode(attempt.supports), startMode: attempt.setup ?? null };
    const resumed = recordTake(db, today, attempt, current.mask, current.startMode);
    const carryingRetry =
      take !== undefined &&
      row !== null &&
      previous !== null &&
      previous.result === "retry" &&
      previous.take === take;
    const base = resumed ?? current;
    const mask = carryingRetry ? mergeSupport(row.mask, base.mask) : base.mask;
    const startMode = carryingRetry ? mergeStart(row.startMode, base.startMode) : base.startMode;
    if (previous && today < previous.nextDay) {
      if (row && previous.lastDay === today && previous.result === "retry") {
        // Merge help on a single unfinished take. A stale tab cannot clear
        // earlier hints or import them into an unrelated part.
        // An extra exercise can show transfer without converting an
        // unfinished scheduled take into a match on a different line.
        if (previous.take !== take) return previous;
        const merged = mergeSupport(row.mask, mask);
        // Opening the starter never becomes a blank start by retrying in a
        // different tab. An unknown legacy attempt stays unclassified.
        const combined = mergeStart(row.startMode, startMode);
        const result = attempt.result === "retry" ? "retry" : "guided";
        run(
          db,
          "UPDATE listening_recall SET last_result = ?, take = ?, supports_mask = ?, start_mode = ? WHERE unit = ? AND task = ?",
          result,
          take ?? null,
          merged,
          combined,
          unit,
          task,
        );
        return fromRow({ ...row, take: take ?? null, result, mask: merged, startMode: combined });
      }
      return previous;
    }
    // A repeat of the very same written line is still useful practice. The next interval
    // needs a different example, even when a stale tab hands in yesterday's correct code.
    const guided = resumed !== undefined || carryingRetry || usedHelp(attempt);
    const result =
      take !== undefined && (guided || previous?.take === take) && attempt.result === "independent"
        ? "guided"
        : attempt.result;
    const level = result === "independent" ? Math.min((previous?.level ?? 0) + 1, 4) : 0;
    const nextDay = addDays(today, [1, 1, 3, 7, 14][level] ?? 1);
    run(
      db,
      `INSERT INTO listening_recall(unit,task,take,last_day,next_day,last_result,level,supports_mask,start_mode) VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(unit,task) DO UPDATE SET last_day=excluded.last_day, next_day=excluded.next_day,
      last_result=excluded.last_result, level=excluded.level, take=excluded.take, supports_mask=excluded.supports_mask, start_mode=excluded.start_mode`,
      unit,
      task,
      take ?? null,
      today,
      nextDay,
      result,
      level,
      mask,
      startMode,
    );
    return fromRow({ unit, startMode, take: take ?? null, mask, result, lastDay: today, nextDay, level });
  });
}
