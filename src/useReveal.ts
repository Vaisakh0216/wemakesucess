import { useEffect, type RefObject } from 'react';

/**
 * Landing page motion: fades in every `[data-reveal]` element inside `root` the first time it scrolls into view,
 * and turns on smooth scrolling for in-page links while the page is mounted.
 *
 * Elements start visible. Only once this hook runs (JS loaded, IntersectionObserver available) does the root get
 * `motion-ready`, which is what hides them until they enter the viewport. Reduced motion is handled in CSS.
 */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;

    const html = document.documentElement;
    const prevScroll = html.style.scrollBehavior;
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) html.style.scrollBehavior = 'smooth';

    if (!('IntersectionObserver' in window)) return () => void (html.style.scrollBehavior = prevScroll);

    const targets = Array.from(el.querySelectorAll<HTMLElement>('[data-reveal]'));
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add('in', 'rise');
          io.unobserve(e.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    // Anything already on screen at load shows straight away so the first paint isn't empty.
    const fold = window.innerHeight;
    for (const t of targets) {
      if (t.getBoundingClientRect().top < fold * 0.92) t.classList.add('in');
      else io.observe(t);
    }
    el.classList.add('motion-ready');

    return () => {
      io.disconnect();
      html.style.scrollBehavior = prevScroll;
    };
  }, [root]);
}
