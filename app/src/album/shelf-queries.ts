import { useApiMutation } from "../lib/queries.ts";

/** Move a track between the album and the Shelf. */
export const useAlbumPatchTrack = () => useApiMutation("album.patchTrack", ["album.get", "album.track"]);

/** Studio saves the checked performance first. Create its B-side directly on the Shelf. */
export const useShelveSketch = () =>
  useApiMutation("album.createTrack", ["album.get", "sketches.get", "sketches.list", "scraps.list"]);
