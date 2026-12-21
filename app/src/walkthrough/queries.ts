import type { WalkthroughStatus } from "@oak/api";
import type { WalkthroughDef } from "@oak/content-kit";
import { useQuery } from "@tanstack/react-query";
import { apiQuery } from "../lib/queries.ts";
import { fileWords } from "./compare.ts";

export const useWalkthroughs = () => useQuery(apiQuery("walkthroughs.list"));

/** No local files means hidden, whether never fetched or fully deleted, regardless of progress. */
export function hasWalkthroughFiles(status: WalkthroughStatus, def: WalkthroughDef): boolean {
  return (
    status.fetched ||
    status.corrupt.length > 0 ||
    (status.missing.length > 0 && status.missing.length < def.files.length)
  );
}

/** The media route takes the entire relative path in ONE encoded segment. */
export function walkthroughFileUrl(id: string, path: string): string {
  return `/api/walkthroughs/${encodeURIComponent(id)}/files/${encodeURIComponent(path)}`;
}

export async function readWalkthroughFile(id: string, path: string, signal?: AbortSignal): Promise<string> {
  const response = await fetch(walkthroughFileUrl(id, path), {
    ...(signal ? { signal } : {}),
    cache: "no-store",
  });
  if (!response.ok) {
    const error = new Error(fileWords(path, false));
    error.name = "WalkthroughFileError";
    throw error;
  }
  return response.text();
}

export const useWalkthroughFile = (id: string, path: string) =>
  useQuery({
    queryKey: ["walkthrough-file", id, path],
    queryFn: ({ signal }) => readWalkthroughFile(id, path, signal),
    retry: false,
    staleTime: 0,
  });
