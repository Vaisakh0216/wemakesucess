import { describe, expect, it } from 'vitest';
import { clampCrop, NO_CROP } from '../src/components/PhotoCropper';
import { resumeHTML } from '../src/shared/render';
import { normalizeLayout, normalizeResume, SAMPLE } from '../src/shared/resume';

const photo = 'data:image/jpeg;base64,AAAA';

describe('photo shape and size', () => {
  it('defaults to a medium circle and rejects bad values', () => {
    expect(normalizeLayout({})).toMatchObject({ photoShape: 'circle', photoSize: 84 });
    expect(normalizeLayout({ photoShape: 'star', photoSize: 999 })).toMatchObject({ photoShape: 'circle', photoSize: 120 });
    expect(normalizeLayout({ photoShape: 'square', photoSize: 68 })).toMatchObject({ photoShape: 'square', photoSize: 68 });
  });
  it('draws the chosen shape and size on the resume', () => {
    const r = normalizeResume({ ...SAMPLE, photo, layout: { ...SAMPLE.layout, photoShape: 'rounded', photoSize: 104 } });
    expect(resumeHTML(r)).toContain('class="photo ph-rounded"');
    expect(resumeHTML(r)).toContain('width:104px;height:104px');
  });
});

describe('photo crop', () => {
  const wide = { w: 900, h: 600 };
  it('never leaves an empty edge', () => {
    expect(clampCrop({ ...NO_CROP, x: 5, y: 5 }, wide)).toMatchObject({ x: 0.25, y: 0 });
    expect(clampCrop({ ...NO_CROP, zoom: 2, x: -5, y: 5 }, wide)).toMatchObject({ x: -1, y: 0.5 });
  });
  it('keeps zoom between 1x and 4x and swaps sides when rotated', () => {
    expect(clampCrop({ ...NO_CROP, zoom: 9 }, wide).zoom).toBe(4);
    expect(clampCrop({ ...NO_CROP, zoom: 0.2 }, wide).zoom).toBe(1);
    expect(clampCrop({ ...NO_CROP, rot: 90, x: 5, y: 5 }, wide)).toMatchObject({ x: 0, y: 0.25 });
  });
});
