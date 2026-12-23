import { OakApiError } from "@oak/api";
import { QueryClient } from "@tanstack/react-query";

/** No retry for answers that will not change on a retry (server down, missing item, contract mismatch). */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (
    error instanceof OakApiError &&
    ["network", "not_found", "contract", "forbidden", "bad_request", "not_implemented"].includes(error.code)
  )
    return false;
  return failureCount < 2;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      // Oak talks to the local server and workers. A browser offline event
      // must not suspend loading a lesson or saving a take on this machine.
      queries: {
        networkMode: "always",
        retry: shouldRetry,
        staleTime: 10_000,
        refetchOnWindowFocus: true,
      },
      mutations: { networkMode: "always", retry: false },
    },
  });
}
