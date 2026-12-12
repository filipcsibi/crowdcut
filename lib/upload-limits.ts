/** Supabase's default per-file limit is 50 MB. Raise both together if you change the bucket limit. */
export const MAX_UPLOAD_MB =
  Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB) || 50;
/** Files a fan can add to one aftermovie. */
export const MAX_FILES = 5;
export const VIDEO_EXTENSIONS = ["mp4", "mov", "m4v", "webm"];
