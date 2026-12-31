import { describe, it, expect } from 'vitest';
import {
  getYouTubeThumbnailUrl,
  handleYouTubeThumbnailError,
} from '../../src/utils/youtubeThumb';

const VIDEO_ID = 'dQw4w9WgXcQ';
const OTHER_ID = 'aqz-KE-bpKQ';

function fakeImgEvent(src: string) {
  const img = document.createElement('img');
  img.src = src;
  return { currentTarget: img } as React.SyntheticEvent<HTMLImageElement>;
}

describe('youtubeThumb fallback', () => {
  it('steps down past the already-failing hqdefault URL', () => {
    const event = fakeImgEvent(`https://i.ytimg.com/vi/${VIDEO_ID}/hqdefault.jpg`);
    handleYouTubeThumbnailError(event, VIDEO_ID);
    expect(event.currentTarget.src).toBe(
      `https://i.ytimg.com/vi/${VIDEO_ID}/mqdefault.jpg`
    );
  });

  it('continues to default.jpg on the next error, then stops', () => {
    const event = fakeImgEvent(`https://i.ytimg.com/vi/${VIDEO_ID}/hqdefault.jpg`);
    handleYouTubeThumbnailError(event, VIDEO_ID);
    handleYouTubeThumbnailError(event, VIDEO_ID);
    expect(event.currentTarget.src).toBe(
      `https://i.ytimg.com/vi/${VIDEO_ID}/default.jpg`
    );
    handleYouTubeThumbnailError(event, VIDEO_ID);
    expect(event.currentTarget.src).toBe(
      `https://i.ytimg.com/vi/${VIDEO_ID}/default.jpg`
    );
  });

  it('does not reuse a preferred thumbnail belonging to another video', () => {
    expect(
      getYouTubeThumbnailUrl(
        VIDEO_ID,
        `https://i.ytimg.com/vi/${OTHER_ID}/hqdefault.jpg`
      )
    ).toBe(`https://i.ytimg.com/vi/${VIDEO_ID}/hqdefault.jpg`);
  });

  it('reuses a preferred thumbnail for the same video', () => {
    const preferred = `https://i.ytimg.com/vi/${VIDEO_ID}/mqdefault.jpg`;
    expect(getYouTubeThumbnailUrl(VIDEO_ID, preferred)).toBe(preferred);
  });
});
