// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fromEditorDOM, toEditorHTML } from '../src/richDom';
import { coverHTML, coverFromResume } from '../src/shared/cover';
import { commaHTML, commaItems, commaPlain, plainItems, richHTML, richPlain } from '../src/shared/rich';
import { plainText, resumeHTML } from '../src/shared/render';
import { atsChecks } from '../src/shared/ats';
import { SAMPLE } from '../src/shared/resume';

const dom = (html: string) => {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
};

describe('rich text markup', () => {
  it('renders bold, italic, underline and links as semantic HTML', () => {
    expect(richHTML('**Led** a *small* __team__ at [Acme](acme.com)')).toBe(
      '<p><strong>Led</strong> a <em>small</em> <u>team</u> at <a href="https://acme.com">Acme</a></p>',
    );
  });

  it('keeps old plain text unchanged and escapes HTML', () => {
    expect(richHTML('Rated 5* hotel & 4* resort <b>')).toBe('<p>Rated 5* hotel &amp; 4* resort &lt;b&gt;</p>');
    expect(richHTML('Line one\nLine two\n\nNext paragraph')).toBe('<p>Line one<br>Line two</p><p>Next paragraph</p>');
  });

  it('turns list lines into ul and ol', () => {
    expect(richHTML('Intro\n- one\n- two\n1. first\n2. second')).toBe(
      '<p>Intro</p><ul><li>one</li><li>two</li></ul><ol><li>first</li><li>second</li></ol>',
    );
  });

  it('treats every line as a bullet in list mode, like before', () => {
    expect(richHTML('• Built X\n- Cut Y\nShipped Z', true)).toBe('<ul><li>Built X</li><li>Cut Y</li><li>Shipped Z</li></ul>');
    expect(richHTML('1. A\n2. B', true)).toBe('<ol><li>A</li><li>B</li></ol>');
  });

  it('refuses unsafe links', () => {
    expect(richHTML('[x](javascript:alert(1))')).not.toContain('href');
    expect(richHTML('[x](https://a.com/?q="><script>)')).not.toContain('<script>');
  });

  it('strips markup for plain text, ATS checks and AI', () => {
    expect(richPlain('**Led** *a* __b__ [c](https://c.com) 5\\* \\_x')).toBe('Led a b c 5* _x');
    expect(plainItems('**Led** team\n1. *Cut* cost')).toEqual(['Led team', 'Cut cost']);
  });
});

describe('skills', () => {
  it('keeps a plain comma list exactly as before', () => {
    expect(commaHTML('Java, Go\nPayments (UPI, cards)', 'skills')).toBe('<p class="skills">Java, Go, Payments (UPI, cards)</p>');
    expect(commaItems('Java, Go\nPayments (UPI, cards)')).toEqual(['Java', 'Go', 'Payments (UPI, cards)']);
  });
  it('formats within the list, even across commas', () => {
    expect(commaHTML('**Java, Go**, *SQL*')).toBe('<p><strong>Java, Go</strong>, <em>SQL</em></p>');
    expect(commaItems('**Java, Go**, *SQL*')).toEqual(['Java', 'Go', 'SQL']);
  });
  it('keeps grouped lines and lists', () => {
    const g = '**Languages:** Java, Go\n**Tools:** Docker';
    expect(commaHTML(g)).toBe('<p><strong>Languages:</strong> Java, Go<br><strong>Tools:</strong> Docker</p>');
    expect(commaPlain(g)).toBe('Languages: Java, Go\nTools: Docker');
    expect(commaItems(g).length).toBe(3);
    expect(commaHTML('- Java\n- Go')).toBe('<ul><li>Java</li><li>Go</li></ul>');
    expect(commaItems('- Java\n- Go, SQL')).toEqual(['Java', 'Go', 'SQL']);
  });
});

describe('editor DOM round trip', () => {
  it('reads formatting back from browser editing markup', () => {
    const el = dom('<div>Hello <b>bold</b> <i>it</i> <u>un</u> <a href="https://x.com">x</a></div><div><br></div><div>Next</div>');
    expect(fromEditorDOM(el, false)).toBe('Hello **bold** *it* __un__ [x](https://x.com)\n\nNext');
  });

  it('reads CSS-styled spans and keeps spaces outside markers', () => {
    const el = dom('<div>a<span style="font-weight: bold;"> b </span>c</div>');
    expect(fromEditorDOM(el, false)).toBe('a **b** c');
  });

  it('escapes literal markup characters so they survive', () => {
    const el = dom('<div>5* rating, snake_case, [draft]</div><div>1. not a list</div>');
    const md = fromEditorDOM(el, false);
    expect(richHTML(md)).toBe('<p>5* rating, snake_case, [draft]<br>1. not a list</p>');
  });

  it('nests bold and italic correctly', () => {
    expect(richHTML(fromEditorDOM(dom('<div><b><i>x</i></b> and <i>y <b>z</b></i></div>'), false))).toBe(
      '<p><strong><em>x</em></strong> and <em>y <strong>z</strong></em></p>',
    );
  });

  it('stores list fields as one line per item', () => {
    const el = dom('<ul><li><b>Led</b> 5</li><li>Cut 10%</li></ul><ol><li>Won</li></ol>');
    expect(fromEditorDOM(el, true)).toBe('**Led** 5\nCut 10%\n1. Won');
    expect(fromEditorDOM(dom('<ul><li>a</li></ul><ol><li>b</li></ol>'), false)).toBe('- a\n1. b');
  });

  it('round-trips every sample field', () => {
    const vals = [SAMPLE.summary, ...SAMPLE.experience.map((e) => e.bullets), '**a** *b* __c__ [d](https://d.com)\n\n- x\n- y'];
    for (const v of vals) {
      for (const list of [false, true]) {
        const back = fromEditorDOM(dom(toEditorHTML(v, list)), list);
        expect(richHTML(back, list)).toBe(richHTML(v, list));
      }
    }
  });
});

describe('random formatting survives a save and reload', () => {
  // Per-character [char, bold, italic, underline] of a DOM, ignoring formatting on spaces.
  const fmt = (root: Node) => {
    const out: string[] = [];
    const walk = (n: Node, b: boolean, i: boolean, u: boolean) => {
      if (n.nodeType === 3) for (const ch of n.textContent || '') if (!/\s/.test(ch)) out.push(`${ch}${+b}${+i}${+u}`);
      n.childNodes.forEach((c) => {
        const t = (c as Element).tagName;
        walk(c, b || t === 'B' || t === 'STRONG', i || t === 'I' || t === 'EM', u || t === 'U');
      });
    };
    walk(root, false, false, false);
    return out.join('|');
  };
  it('round-trips 300 random lines', () => {
    let seed = 7;
    const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed % n);
    const words = ['Led', 'a', '5*', 'C++', 'snake_case', '[x]', 'team', '\\', '20%', ' ', '*', '_'];
    for (let t = 0; t < 300; t++) {
      let html = '';
      for (let k = rnd(6) + 1; k--; ) {
        let w = words[rnd(words.length)] + (rnd(2) ? ' ' : '');
        w = w.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        if (rnd(3) === 0) w = `<u>${w}</u>`;
        if (rnd(3) === 0) w = `<i>${w}</i>`;
        if (rnd(3) === 0) w = `<b>${w}</b>`;
        html += w;
      }
      const src = dom(`<div>${html}</div>`);
      const md = fromEditorDOM(src, false);
      const back = dom(richHTML(md));
      expect(fmt(back).trim(), `${html} -> ${md}`).toBe(fmt(src).trim());
    }
  });
});

describe('templates', () => {
  it('renders formatting in resume, plain text and cover letter', () => {
    const r = structuredClone(SAMPLE);
    r.summary = 'Analyst with **5 years** in *fintech*.';
    r.experience[0].bullets = '**Led** migration\nCut cost by 20%';
    const html = resumeHTML(r);
    expect(html).toContain('<strong>5 years</strong>');
    expect(html).toContain('<li><strong>Led</strong> migration</li>');
    expect(plainText(r)).toContain('Analyst with 5 years in fintech.');
    expect(plainText(r)).toContain('- Led migration');
    expect(atsChecks(r).find((c) => c.pass.includes('action verbs'))?.ok).toBe(true);
    const c = coverFromResume(r);
    c.body = 'Dear team,\n\nI **shipped** this:\n- one\n- two';
    expect(coverHTML(c)).toContain('<p>I <strong>shipped</strong> this:</p><ul><li>one</li><li>two</li></ul>');
  });
});
