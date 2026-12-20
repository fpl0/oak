import { useQuery } from "@tanstack/react-query";
import { apiQuery } from "../lib/queries.ts";

export { useUnlockedSet } from "../lib/unlocked.ts";

/** One metadata-only list. Version histories stay on the server until a sketch is opened. */
export function useSketchListing(view: "covers" | "flavours", enabled = true) {
  return useQuery({ ...apiQuery("sketches.list", { query: { view } }), enabled });
}
