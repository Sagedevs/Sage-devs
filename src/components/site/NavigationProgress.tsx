'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { cancelRouteMotion, completeRouteMotion, isPageNavigation, startRouteMotion } from '@/lib/routeMotion';

export default function NavigationProgress() {
  const pathname = usePathname() ?? '/';
  const currentPath = useRef(pathname);
  const [state, setState] = useState<'idle' | 'loading' | 'complete'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useLayoutEffect(() => {
    completeRouteMotion(pathname);
    currentPath.current = pathname;
    setState(current => current === 'loading' ? 'complete' : 'idle');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 240);
  }, [pathname]);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self') || link.dataset.transition === 'off' || !isPageNavigation(link.href, location.href)) return;
      startRouteMotion(currentPath.current, new URL(link.href).pathname);
      setState('loading');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setState('idle'), 10000);

    };
    const history = (event: PopStateEvent) => {
      // Safari back-swipe may already supply its own visual transition.
      if ((event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) { cancelRouteMotion(); return; }
      if (location.pathname !== currentPath.current) startRouteMotion(currentPath.current, location.pathname, true);
    };
    const stop = () => { if (preference.matches || document.hidden) cancelRouteMotion(); };
    const restore = () => { cancelRouteMotion(); setState('idle'); };
    document.addEventListener('click', click, true);
    window.addEventListener('popstate', history);
    window.addEventListener('pageshow', restore);
    document.addEventListener('visibilitychange', stop);
    preference.addEventListener('change', stop);
    return () => {
      document.removeEventListener('click', click, true);
      window.removeEventListener('popstate', history);
      window.removeEventListener('pageshow', restore);
      document.removeEventListener('visibilitychange', stop);
      preference.removeEventListener('change', stop);
      if (timer.current) clearTimeout(timer.current);
      cancelRouteMotion();
    };
  }, []);
  return <div aria-hidden="true" className={`navigation-progress is-${state}`}><span /></div>;
}
