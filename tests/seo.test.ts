import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync('index.html', 'utf8');
const meta = (attr: string, key: string) => html.match(new RegExp(`<meta\\s+${attr}="${key}"\\s+content="([^"]*)"`, 's'))?.[1];

describe('search and link-preview tags', () => {
  it('has a title, description, canonical and social preview tags', () => {
    expect(html).toMatch(/<title>aiBuildCV: AI Resume Builder/);
    expect(meta('name', 'description')!.length).toBeLessThanOrEqual(200);
    expect(html).toContain('<link rel="canonical" href="https://www.aibuildcv.com/" />');
    for (const k of ['og:title', 'og:description', 'og:image', 'og:url']) expect(meta('property', k)).toBeTruthy();
    expect(meta('name', 'twitter:card')).toBe('summary_large_image');
  });
  it('has valid structured data', () => {
    const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1];
    const types = JSON.parse(ld)['@graph'].map((n: { '@type': string }) => n['@type']);
    expect(types).toEqual(['Organization', 'WebSite', 'WebApplication']);
  });
  it('ships the files the tags point to, plus robots and sitemap', () => {
    for (const f of ['og-image.png', 'favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'icon-512.png', 'site.webmanifest', 'robots.txt', 'sitemap.xml'])
      expect(existsSync(`public/${f}`), f).toBe(true);
    expect(readFileSync('public/robots.txt', 'utf8')).toContain('Sitemap: https://www.aibuildcv.com/sitemap.xml');
    JSON.parse(readFileSync('public/site.webmanifest', 'utf8'));
  });
});
