/** Safe learner-facing detail shared by playback and export. Never surface arbitrary read errors. */
export class ReleaseReviewError extends Error {
  constructor() {
    super("This backup’s arrangement failed Oak’s safety check. Try another release or open the song.");
  }
}
