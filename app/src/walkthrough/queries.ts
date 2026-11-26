import type { WalkthroughStatus } from "@oak/api";
import type { WalkthroughDef } from "@oak/content-kit";
import { useQuery } from "@tanstack/react-query";
import { apiQuery } from "../lib/queries.ts";

export const useWalkthroughs = () => useQuery(apiQuery("walkthroughs.list"));

/** No local files means hidden, whether never fetched or fully deleted, regardless of progress. */
export function hasWalkthroughFiles(status: WalkthroughStatus, def: WalkthroughDef): boolean {
  return (
    status.fetched ||
    status.corrupt.length > 0 ||
    (status.missing.length > 0 && status.missing.length < def.files.length)
  );
}
