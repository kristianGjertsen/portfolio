import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, type Location } from 'react-router-dom';
import Header from '../pageSections/Header';
import { PageTransitionContext } from './context';
import { HISTORY_KEY, restoreHistory, serializeHistory, visit, type PageHistory, type Orientation } from './history.js';
import type { GlassArcController } from '../glass-arc/renderer.js';
import config from '../../Pages/FrontPage/glassArcConfig.json';
import background from '../../assets/back3_overlay_fill.png';
import lines from '../../assets/back3LineOnly.png';
import './page-transitions.css';

interface PageView { id: number; location: Location; orientation: Orientation; scroll: number }
interface Journey {
  from: PageView; to: PageView; next: PageHistory; direction: -1 | 1; start: number | null;
}
const DURATION = 620;
const ease = (t: number) => t * t * t * (10 + t * (-15 + 6 * t));
function load(path: string) {
  try { return restoreHistory(sessionStorage.getItem(HISTORY_KEY), path); }
  catch { return restoreHistory(null, path); }
}
function save(history: PageHistory) {
  try { sessionStorage.setItem(HISTORY_KEY, serializeHistory(history)); } catch { /* Storage is optional. */ }
}

export default function PageTransitions({ children }: { children: (location: Location) => ReactNode }) {
  const location = useLocation();
  const [initial] = useState(() => load(location.pathname));
  const history = useRef(initial);
  const [views, setViews] = useState<PageView[]>(() => [{ id: 0, location, orientation: initial.orientation, scroll: initial.tail.scroll }]);
  const sequence = useRef(0);
  const viewport = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const panes = useRef(new Map<number, HTMLDivElement>());
  const controller = useRef<GlassArcController | null>(null);
  const journey = useRef<Journey | null>(null);
  const frame = useRef<(now: number) => void>(() => {});
  const ready = useRef(location.pathname !== '/');
  const motion = useRef<MediaQueryList | null>(null);
  const startIntro = useCallback(() => { ready.current = true; controller.current?.startIntro(); }, []);
  const [context] = useState(() => ({ startIntro }));

  const focusPage = (view: PageView) => {
    const pane = panes.current.get(view.id);
    if (!pane) return;
    let hashTarget: HTMLElement | null = null;
    try {
      const id = decodeURIComponent(view.location.hash.slice(1));
      if (id) hashTarget = [...pane.querySelectorAll<HTMLElement>('[id]')].find(el => el.id === id) ?? null;
    } catch { /* Ignore malformed URL fragments. */ }
    const target = hashTarget ?? pane.querySelector<HTMLElement>('h1') ?? pane.querySelector<HTMLElement>('main') ?? pane;
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
    hashTarget?.scrollIntoView({ block: 'start', behavior: 'instant' });
  };

  frame.current = now => {
    const active = journey.current;
    if (!active) return;
    const from = panes.current.get(active.from.id), to = panes.current.get(active.to.id);
    if (!from || !to) return;
    if (active.start === null) { active.start = now; to.scrollTop = active.to.scroll; }
    const t = motion.current?.matches ? 1 : Math.min(1, (now - active.start) / DURATION);
    const progress = ease(t);
    from.style.transform = `translate3d(${-active.direction * progress * 100}%,0,0)`;
    to.style.transform = `translate3d(${active.direction * (1 - progress) * 100}%,0,0)`;
    controller.current?.setTravel({ orientation: active.from.orientation, direction: active.direction, progress });
    if (t < 1) return;
    // Rebase the periodic ribbon in the same frame that the old page disappears.
    controller.current?.setTravel({ orientation: active.to.orientation, direction: 0, progress: 0 });
    history.current = active.next;
    journey.current = null;
    save(active.next);
    from.style.visibility = 'hidden';
    to.inert = false;
    focusPage(active.to);
    setViews([active.to]);
  };

  useLayoutEffect(() => {
    if (journey.current) return; // Latest URL is picked up after completion.
    const current = views[views.length - 1];
    if (current.location.key === location.key && current.location.pathname === location.pathname && current.location.search === location.search && current.location.hash === location.hash) return;
    const pane = panes.current.get(current.id);
    history.current.tail.scroll = pane?.scrollTop ?? 0;
    const next = visit(history.current, location.pathname);
    if (!next.direction) {
      const updated = { ...current, location };
      setViews([updated]);
      if (location.hash) requestAnimationFrame(() => focusPage(updated));
      return;
    }
    const to: PageView = { id: ++sequence.current, location, orientation: next.state.orientation, scroll: next.state.tail.scroll };
    journey.current = { from: current, to, next: next.state, direction: next.direction, start: null };
    startIntro();
    setViews([current, to]);
  }, [location, views, startIntro]);

  useLayoutEffect(() => {
    document.documentElement.classList.add('with-page-transitions');
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    panes.current.get(0)?.scrollTo(0, initial.tail.scroll);
    if (location.hash) focusPage(views[0]);
    return () => {
      document.documentElement.classList.remove('with-page-transitions');
      window.history.scrollRestoration = previousRestoration;
    };
    // Initial scroll only; subsequent pages restore their own pane scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    motion.current = matchMedia('(prefers-reduced-motion: reduce)');
    let disposed = false, fallbackFrame = 0;
    import('../glass-arc/renderer.js').then(({ mountGlassArc }) => {
      if (disposed || !viewport.current || !canvas.current) return;
      controller.current = mountGlassArc({
        stage: viewport.current, canvas: canvas.current,
        config: { ...config, orientation: history.current.orientation },
        routeBackground: true, holdIntro: !ready.current,
        onFrame: now => frame.current(now),
      });
    }).catch(() => {
      if (disposed) return;
      if (viewport.current) viewport.current.dataset.gaMode = 'fallback';
      const tick = (now: number) => { frame.current(now); fallbackFrame = requestAnimationFrame(tick); };
      fallbackFrame = requestAnimationFrame(tick);
    });
    const persist = () => save(journey.current?.next ?? history.current);
    window.addEventListener('pagehide', persist);
    return () => {
      disposed = true;
      cancelAnimationFrame(fallbackFrame);
      window.removeEventListener('pagehide', persist);
      controller.current?.dispose();
      controller.current = null;
    };
  }, []);

  return (
    <PageTransitionContext.Provider value={context}>
      <div className="page-shell" data-page-orientation={views[views.length - 1].orientation} data-transition-direction={journey.current?.direction ?? 0}>
        <Header />
        <div ref={viewport} className="page-viewport">
          <canvas ref={canvas} className="page-background" aria-hidden="true" />
          {views.map(view => {
            const active = journey.current;
            const incoming = active?.to.id === view.id;
            return (
              <div key={view.id} ref={element => { if (element) panes.current.set(view.id, element); else panes.current.delete(view.id); }}
                className="page-panel" data-page-path={view.location.pathname}
                inert={Boolean(active)} aria-hidden={active?.from.id === view.id || undefined}
                style={{ transform: incoming ? `translate3d(${active!.direction * 100}%,0,0)` : 'translate3d(0,0,0)' }}
                onScroll={event => { if (!journey.current) history.current.tail.scroll = event.currentTarget.scrollTop; }}>
                <div className="page-fallback" aria-hidden="true" style={{ backgroundImage: `url(${lines}),url(${background})`, transform: `scaleX(${view.orientation})` }} />
                <div className="page-content">{children(view.location)}</div>
              </div>
            );
          })}
        </div>
      </div>
    </PageTransitionContext.Provider>
  );
}
