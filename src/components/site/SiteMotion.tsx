'use client';
import { useLayoutEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { routeOwnsEntrance } from '@/lib/routeMotion';

const revealSelector = [
  '[data-reveal]', '.section-heading-row', '.section-heading', '.section-topline', '.service-explorer',
  '.selected-project', '.editorial-row', '.project-story', '.engagement-paths > *',
  '.contact-form-surface', '.faq-category-heading', '.portfolio-grid > article', '.article-grid > *',
  '.service-scope-grid > *', '.service-process > *', '.service-work > *',
  '.content-grid > *', '.process-grid > *', '.principles-layout > *',
  '.home-faq-layout > *', '.testimonial-feature', '.cta-inner > *', '.work-grid > *',
  '.career-values > *', '.career-job', '.career-process > *', '.plan-grid > *', '.resource-grid > *',
  '.shell.section > h2', '.founder-story-grid > *', '.contact-office > *',
].join(',');
const introSelector = [
  'h1', '.hero-reveal:not(h1)', '.identity-object', '.hero-capabilities',
  '.opening-description', '.opening-actions', '.legal-summary', '.portfolio-contact-sheet',
  '.service-blueprint', '.discipline-map', '.careers-studio-note', '.intro-glass',
].join(',');
const ease = 'cubic-bezier(.22,1,.36,1)';

export default function SiteMotion({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/';
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = root.current;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!node || !Element.prototype.animate) return;
    const animations = new Map<Element, Animation>();
    const animate = (target: Element, frames: Keyframe[], delay: number, duration = 660) => {
      const animation = target.animate(frames, { duration, delay, easing: ease, fill: 'backwards' });
      animations.set(target, animation);
      void animation.finished.then(() => animations.delete(target), () => animations.delete(target));
    };
    // Decide ONCE per committed page. A transient html attribute must never
    // re-enable heading/hero animations after the native transition finishes.
    const mode = media.matches || document.hidden || location.hash ? 'static'
      : routeOwnsEntrance(pathname) ? 'snapshot' : 'entrance';
    node.dataset.pageMotion = mode;
    if (mode === 'entrance') {
      const intros = Array.from(node.querySelectorAll<HTMLElement>(introSelector))
        .filter(target => !target.parentElement?.closest(introSelector))
        .filter(target => {
          const rect = target.getBoundingClientRect();
          return rect.top < window.innerHeight && rect.bottom > 0;
        });
      intros.forEach((target, index) => animate(target, [
        { opacity: target.tagName === 'H1' ? 1 : .65, translate: '20px 0' },
        { opacity: 1, translate: '0 0' },
      ], Math.min(index * 35, 140), 640));
    }

    const targets = Array.from(node.querySelectorAll<HTMLElement>(revealSelector))
      .filter(target => !target.parentElement?.closest(revealSelector));
    const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      let stagger = 0;
      for (const entry of entries) if (entry.isIntersecting) {
        observer?.unobserve(entry.target);
        if (media.matches || document.hidden || entry.boundingClientRect.bottom <= 0) continue;
        const target = entry.target as HTMLElement;
        if (target.contains(document.activeElement)) continue;
        animate(target, [
          { opacity: .4, translate: '0 26px' },
          { opacity: 1, translate: '0 0' },
        ], Math.min(stagger++ * 65, 195), 720);
      }
    }, { threshold: 0, rootMargin: '0px 0px -24px 0px' }) : null;
    // No waiting/hidden styles: content is always available without JavaScript,
    // if the observer fails, and when searching or following an anchor.
    if (!media.matches) for (const target of targets) {
      if (target.getBoundingClientRect().top >= window.innerHeight) observer?.observe(target);
    }
    const stop = () => {
      if (media.matches || document.hidden) {
        animations.forEach(animation => animation.cancel());
        animations.clear();
      }
      if (media.matches) observer?.disconnect();
    };
    const focus = (event: FocusEvent) => {
      for (const [target, animation] of animations) if (event.target instanceof Node && target.contains(event.target)) animation.cancel();
    };
    media.addEventListener('change', stop);
    document.addEventListener('visibilitychange', stop);
    node.addEventListener('focusin', focus);
    return () => {
      observer?.disconnect(); animations.forEach(animation => animation.cancel());
      media.removeEventListener('change', stop);
      document.removeEventListener('visibilitychange', stop);
      node.removeEventListener('focusin', focus);
    };
  }, [pathname]);
  return <div key={pathname} ref={root} className="route-transition">{children}</div>;
}
