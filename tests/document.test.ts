import { describe, expect, it } from 'vitest';
import { coverDocument, resumeDocument } from '../src/shared/document';
import { coverFromResume } from '../src/shared/cover';
import { RESUME_CSS } from '../src/shared/resumeCss';
import { cloneResume, SAMPLE } from '../src/shared/resume';

// Browsers draw their print header (date, title) and footer (URL, page number) in the
// @page margin. A zero margin leaves no room for them; the document draws the margins.
describe('print documents', () => {
  it('leave no @page margin for a browser header or footer', () => {
    const docs = [resumeDocument(SAMPLE, RESUME_CSS), coverDocument(coverFromResume(SAMPLE), RESUME_CSS)];
    for (const html of docs) {
      const margins = [...html.matchAll(/@page\{[^}]*\}/g)].map((m) => m[0]);
      expect(margins.length).toBeGreaterThan(0);
      for (const m of margins) expect(m).toContain('margin:0');
    }
  });

  it('draws the chosen margins inside the page instead', () => {
    const r = cloneResume(SAMPLE);
    r.layout.margin = 12;
    const html = resumeDocument(r, RESUME_CSS);
    expect(html).toContain('.pg .pg-m{height:12mm}');
    expect(html).toContain('.pg .pg-c{padding:0 13mm}');
    expect(html).toContain('<table class="pg" role="presentation">');
  });
});
