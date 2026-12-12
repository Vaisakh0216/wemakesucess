import { describe, expect, it } from 'vitest';
import { linkedinHTML, resumeHTML } from '../src/shared/render.js';
import { sampleFor } from '../src/shared/resume.js';

describe('LinkedIn contact link', () => {
  it('adds https:// when the URL has no scheme', () => {
    expect(linkedinHTML('linkedin.com/in/ananya')).toBe('<a href="https://linkedin.com/in/ananya">LinkedIn</a>');
  });
  it('keeps a full URL as typed', () => {
    expect(linkedinHTML(' https://www.linkedin.com/in/a-b/ ')).toBe('<a href="https://www.linkedin.com/in/a-b/">LinkedIn</a>');
  });
  it('shows text that is not a web address as typed and never links unsafe schemes', () => {
    expect(linkedinHTML('Ananya K')).toBe('Ananya K');
    expect(linkedinHTML('javascript:alert(1)')).not.toContain('href');
    expect(linkedinHTML('')).toBe('');
  });
  it('the resume shows the word LinkedIn, not the URL', () => {
    const html = resumeHTML(sampleFor('in'));
    expect(html).toContain('>LinkedIn</a>');
    expect(html).not.toContain('>linkedin.com/');
  });
});

describe('cover letter header', () => {
  it('uses the same LinkedIn link', async () => {
    const { coverFromResume, coverHTML } = await import('../src/shared/cover.js');
    expect(coverHTML(coverFromResume(sampleFor('in')))).toContain('<a href="https://linkedin.com/in/ananya-k-example">LinkedIn</a>');
  });
});
