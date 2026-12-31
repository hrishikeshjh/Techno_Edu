/**
 * Helpers to guarantee video thumbnails are loaded strictly from YouTube's CDN
 * (i.ytimg.com) with graceful resolution fallback when a higher-res frame 404s.
 */

const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YT_THUMB_HOST_RE = /^https:\/\/(?:i\.ytimg\.com|img\.youtube\.com)\/vi\/([A-Za-z0-9_-]{11})\//;

const YT_QUALITY_LADDER = ['hqdefault.jpg', 'mqdefault.jpg', 'default.jpg'] as const;

export function extractYouTubeVideoId(input?: string | null): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (YT_ID_RE.test(trimmed)) return trimmed;

  const thumbMatch = YT_THUMB_HOST_RE.exec(trimmed);
  if (thumbMatch) return thumbMatch[1];

  const watchMatch = trimmed.match(/[?&]v=([A-Za-z0-9_-]{11})/);
  if (watchMatch) return watchMatch[1];

  const shortMatch = trimmed.match(/(?:youtu\.be|embed|shorts)\/([A-Za-z0-9_-]{11})/);
  if (shortMatch) return shortMatch[1];

  return null;
}

export function getYouTubeThumbnailUrl(
  videoIdOrUrl?: string | null,
  preferredUrl?: string | null,
  quality: (typeof YT_QUALITY_LADDER)[number] = 'hqdefault.jpg'
): string {
  const idFromPreferred = extractYouTubeVideoId(preferredUrl);
  const id = extractYouTubeVideoId(videoIdOrUrl) || idFromPreferred;
  if (id) {
    // Only reuse the preferred URL if it is served from YouTube's thumbnail
    // CDN *and* belongs to this video; a stale thumbnail for a different
    // video would otherwise be shown as this video's thumbnail.
    if (preferredUrl && idFromPreferred === id && YT_THUMB_HOST_RE.test(preferredUrl)) {
      return preferredUrl;
    }
    return `https://i.ytimg.com/vi/${id}/${quality}`;
  }
  return '';
}

/**
 * Fallback handler for <img> onError: steps down strictly across YouTube's CDN
 * thumbnail sizes (hqdefault -> mqdefault -> default).
 */
export function handleYouTubeThumbnailError(
  event: React.SyntheticEvent<HTMLImageElement>,
  videoId?: string | null
): void {
  const img = event.currentTarget;
  const id = extractYouTubeVideoId(videoId) || extractYouTubeVideoId(img.currentSrc || img.src);
  if (!id) return;

  // Skip ladder entries that equal the URL that just failed. The default
  // thumbnail is already hqdefault, so retrying it would leave img.src
  // unchanged, fire no further error event, and strand the broken image
  // instead of stepping down to mqdefault.
  let step = Number(img.dataset.ytFallbackStep || '0');
  let nextSrc = '';
  while (step < YT_QUALITY_LADDER.length) {
    nextSrc = `https://i.ytimg.com/vi/${id}/${YT_QUALITY_LADDER[step]}`;
    if (nextSrc !== img.src && nextSrc !== img.currentSrc) break;
    step++;
  }
  if (step >= YT_QUALITY_LADDER.length) return;

  img.dataset.ytFallbackStep = String(step + 1);
  img.src = nextSrc;
}
