import { existsSync, readFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS build script
import { PAGES, build, pageHTML, sitemapXML } from '../scripts/seo-pages.mjs';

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
    for (const f of ['og-image.png', 'favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'icon-512.png', 'site.webmanifest', 'robots.txt'])
      expect(existsSync(`public/${f}`), f).toBe(true);
    expect(readFileSync('public/robots.txt', 'utf8')).toContain('Sitemap: https://www.aibuildcv.com/sitemap.xml');
    JSON.parse(readFileSync('public/site.webmanifest', 'utf8'));
  });
});

describe('guide pages for search', () => {
  it('each page has a unique title, description, canonical and valid structured data', () => {
    const titles = new Set<string>();
    for (const p of PAGES) {
      const html = pageHTML(p);
      expect(html).toContain(`<link rel="canonical" href="https://www.aibuildcv.com/${p.slug}">`);
      expect(p.description.length).toBeLessThanOrEqual(170);
      expect(p.title.length).toBeLessThanOrEqual(90);
      titles.add(p.title);
      const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
      expect(ld['@graph'].map((n: { '@type': string }) => n['@type'])).toEqual(['WebPage', 'BreadcrumbList', 'FAQPage']);
      expect(html).toContain('href="/new"');
      expect(html.toLowerCase()).not.toMatch(/\bfree\b/);
    }
    expect(titles.size).toBe(PAGES.length);
  });
  it('writes every page and a sitemap that lists them', () => {
    const dir = mkdtempSync(join(tmpdir(), 'seo-'));
    expect(build(dir)).toBe(PAGES.length);
    const map = readFileSync(join(dir, 'sitemap.xml'), 'utf8');
    for (const p of PAGES) {
      expect(existsSync(join(dir, `${p.slug}.html`))).toBe(true);
      expect(map).toContain(`<loc>https://www.aibuildcv.com/${p.slug}</loc>`);
    }
    expect(sitemapXML()).toContain('<loc>https://www.aibuildcv.com/</loc>');
  });
});

describe('vercel routing', () => {
  it('sends app routes to the app without a .html destination, which cleanUrls breaks', () => {
    const cfg = JSON.parse(readFileSync('vercel.json', 'utf8'));
    for (const r of cfg.rewrites) expect(r.destination).not.toMatch(/\.html$/);
    expect(cfg.rewrites.some((r: { destination: string }) => r.destination === '/')).toBe(true);
  });
});
