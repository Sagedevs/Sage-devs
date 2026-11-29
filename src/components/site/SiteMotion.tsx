'use client';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

const revealSelector = [
  '[data-reveal]', '.section-heading-row', '.section-heading', '.section-topline', '.service-explorer',
  '.selected-project', '.editorial-row', '.project-story', '.engagement-paths > *',
  '.contact-form-surface', '.faq-entry', '.portfolio-grid > article', '.article-grid > *',
  '.service-scope-grid > *', '.service-process > *', '.service-work > *',
  '.content-grid > *', '.process-grid > *', '.principles-layout > *',
  '.home-faq-layout > *', '.testimonial-feature', '.cta-panel > *', '.cta-inner > *', '.work-grid > *',
  '.careers-values > *', '.career-role', '.plan-grid > *', '.resource-grid > *',
  '.shell.section > h2', '.founder-story-grid > *', '.contact-office > *',
].join(',');

export default function SiteMotion({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = root.current;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!node || !('IntersectionObserver' in window) || !Element.prototype.animate) return;
    const animations = new Map<Element, Animation>();
    // Only animate the outer target when nested selectors overlap.
    const targets = Array.from(node.querySelectorAll<HTMLElement>(revealSelector))
      .filter(target => !target.parentElement?.closest(revealSelector));
    const observer = new IntersectionObserver(entries => {
      let stagger = 0;
      for (const entry of entries) if (entry.isIntersecting) {
        observer.unobserve(entry.target);
        if (media.matches || document.hidden || entry.boundingClientRect.bottom <= 0) continue;
        const target = entry.target as HTMLElement;
        // Focused controls must be immediately visible, including keyboard jumps.
        if (target.contains(document.activeElement)) continue;
        const animation = target.animate([
          { opacity: .35, translate: '0 22px' },
          { opacity: 1, translate: '0 0' },
        ], { duration: 620, delay: Math.min(stagger++ * 55, 165), easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
        animations.set(target, animation);
        void animation.finished.then(() => animations.delete(target), () => animations.delete(target));
      }
    }, { threshold: 0, rootMargin: '0px 0px -24px 0px' });
    // No waiting/hidden state: content remains readable before JS, without JS,
    // after an observer error, and while searching the page or jumping to an ID.
    if (!media.matches) for (const target of targets) {
      if (target.getBoundingClientRect().top >= window.innerHeight) observer.observe(target);
    }
    const stop = () => {
      if (media.matches || document.hidden) {
        animations.forEach(animation => animation.cancel());
        animations.clear();
      }
      if (media.matches) observer.disconnect();
    };
    const focus = (event: FocusEvent) => {
      for (const [target, animation] of animations) if (event.target instanceof Node && target.contains(event.target)) animation.cancel();
    };
    media.addEventListener('change', stop);
    document.addEventListener('visibilitychange', stop);
    node.addEventListener('focusin', focus);
    return () => {
      observer.disconnect(); animations.forEach(animation => animation.cancel());
      media.removeEventListener('change', stop);
      document.removeEventListener('visibilitychange', stop);
      node.removeEventListener('focusin', focus);
    };
  }, [pathname]);
  return <div key={pathname} ref={root} className="route-transition">{children}</div>;
}
