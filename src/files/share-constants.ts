// Shared by the app (share-target.ts) and the service worker (src/sw.ts).

export const SHARE_ACTION = 'share-target';
export const SHARE_FIELD = 'file';
export const SHARE_CACHE = 'rigpoint-array-sheet-share-target';
export const SHARE_KEY = 'shared-file';
export const SHARE_PARAM = 'shared';
export const SHARE_NAME_HEADER = 'X-Shared-File-Name';

/** The longest file name kept with a shared file. */
export const SHARE_NAME_MAX = 200;
/** What a shared file is called when its name cannot be kept. */
export const SHARE_NAME_FALLBACK = 'shared';

/**
 * A file name as it is kept in the header beside a shared file: cut to SHARE_NAME_MAX, then percent-encoded. A name with a lone
 * surrogate cannot be encoded, so it falls back to SHARE_NAME_FALLBACK instead of failing the share.
 */
export function shareNameToHeader(name: string): string {
  try {
    return encodeURIComponent(name.slice(0, SHARE_NAME_MAX));
  } catch {
    return encodeURIComponent(SHARE_NAME_FALLBACK);
  }
}

/** The file name from that header, or SHARE_NAME_FALLBACK when it is missing or cannot be read back. */
export function shareNameFromHeader(header: string | null): string {
  if (header === null) return SHARE_NAME_FALLBACK;
  try {
    return decodeURIComponent(header).slice(0, SHARE_NAME_MAX) || SHARE_NAME_FALLBACK;
  } catch {
    return SHARE_NAME_FALLBACK;
  }
}

/** What the share form may weigh beyond the file itself: the other form parts and the multipart framing. */
export const SHARE_FORM_OVERHEAD_BYTES = 64 * 1024;
