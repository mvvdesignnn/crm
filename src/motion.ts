import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

export function useWorkspaceMotion(view: RefObject<HTMLElement | null>, screen: string) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const mouse = useMediaQuery('(pointer: fine)');
  useEffect(() => {
    if (reduced || !mouse) return;
    const scroll = new Lenis({
      lerp: 0.135,
      smoothWheel: true,
      anchors: false,
      prevent: (element) => !!element.closest('[data-lenis-prevent], .board, .table-wrap, .sidebar'),
    });
    const tick = (time: number) => scroll.raf(time * 1000);
    const unsubscribe = scroll.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      unsubscribe();
      scroll.destroy();
    };
  }, [reduced, mouse]);
  useLayoutEffect(() => {
    if (reduced || !view.current) return;
    const motion = gsap.context(() => {
      for (const section of gsap.utils.toArray<HTMLElement>('[data-scroll-enter]')) {
        if (!section.getClientRects().length || section.getBoundingClientRect().top < innerHeight) continue;
        gsap.from(section, {
          y: 6, opacity: 0.78, duration: 0.32, ease: 'power3.out',
          scrollTrigger: { trigger: section, start: 'top 98%', once: true },
        });
      }
    }, view.current);
    return () => motion.revert();
  }, [reduced, screen, view]);
  return reduced;
}
