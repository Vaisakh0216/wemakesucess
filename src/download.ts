import { RESUME_CSS } from './shared/resumeCss';
import { coverDocument, resumeDocument } from './shared/document';
import { coverFileName, type CoverLetter } from './shared/cover';
import { fileName } from './shared/render';
import type { Resume } from './shared/resume';
import { esc } from './shared/text';

/**
 * Test-mode download: prints the resume from a hidden frame so the browser's
 * "Save as PDF" produces a text-based PDF. The paid flow replaces this with a
 * server-rendered PDF that is only issued after a verified payment.
 */
export function printResume(r: Resume): void {
  printHtml(resumeDocument(r, RESUME_CSS, location.origin), fileName(r));
}

export function printCover(c: CoverLetter): void {
  printHtml(coverDocument(c, RESUME_CSS, location.origin), coverFileName(c));
}

function printHtml(html: string, name: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(html.replace(/<title>.*?<\/title>/, `<title>${esc(name.replace(/\.pdf$/, ''))}</title>`));
  doc.close();
  // Browsers name the saved PDF after a page title; some use the frame's, some the page's.
  // Set both to the person's name, and put the page title back afterwards.
  const title = name.replace(/\.pdf$/, '');
  const go = () => {
    const before = document.title;
    document.title = title;
    let done = false;
    const restore = () => {
      if (done) return;
      done = true;
      document.title = before;
      frame.remove();
    };
    frame.contentWindow?.addEventListener('afterprint', () => setTimeout(restore, 100));
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    // print() blocks in most browsers; this covers the ones where it returns at once.
    setTimeout(restore, 60_000);
  };
  const fonts = (doc as Document).fonts;
  if (fonts?.ready) fonts.ready.then(() => setTimeout(go, 50));
  else setTimeout(go, 500);
}
