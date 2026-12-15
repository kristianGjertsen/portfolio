import { useEffect, useRef, type ReactNode } from 'react';
import { DEFAULT_CONFIG, type GlassArcConfig } from './config.js';
import { mountGlassArc, type GlassArcController } from './renderer.js';
import { mountGlassControls } from './controls.js';
import './glass-arc.css';
import { PAGE_STYLE } from './composition.js';

export interface GlassArcProps {
  /** Custom React content over the hero; keep the site's existing typography and actions. */
  heroContent: ReactNode;
  /** The actual next page section, not a visual copy or screenshot. */
  children: ReactNode;
  config?: Partial<GlassArcConfig>;
  /** Enable only during development. */
  debug?: boolean;
  /** Must be unique when mounting multiple instances. */
  sectionId?: string;
  scrollLabel?: string;
  /** Static content shown instead of the ribbon when WebGL 2 is unavailable or lost. */
  fallback?: ReactNode;
  /** Keep the ribbon undrawn until this becomes true, e.g. while an intro overlay fades out. */
  startIntro?: boolean;
  className?: string;
}

export function GlassArc({
  heroContent,
  children,
  config = DEFAULT_CONFIG,
  debug = false,
  sectionId = 'selected-projects',
  scrollLabel = 'Scroll for å utforske ↓',
  fallback,
  startIntro = true,
  className = '',
}: GlassArcProps) {
  const root = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const controller = useRef<GlassArcController | null>(null);
  const panelRef = useRef<ReturnType<typeof mountGlassControls> | null>(null);
  const configRef = useRef(config);
  const startIntroRef = useRef(startIntro);

  useEffect(() => {
    configRef.current = config;
    if (panelRef.current) panelRef.current.setConfig(config);
    else controller.current?.setConfig(config);
  }, [config]);

  useEffect(() => {
    startIntroRef.current = startIntro;
    if (startIntro) controller.current?.startIntro();
  }, [startIntro]);

  useEffect(() => {
    if (!root.current || !hero.current || !stage.current || !canvas.current) return;
    const panel = debug ? mountGlassControls(root.current, stage.current, configRef.current) : null;
    panelRef.current = panel;
    const instance = mountGlassArc({
      hero: hero.current,
      stage: stage.current,
      canvas: canvas.current,
      config: configRef.current,
      holdIntro: !startIntroRef.current,
      onProgress: panel?.setProgress,
      onStatus: panel?.setStatus,
      onStats: panel?.setStats,
    });
    controller.current = instance;
    panel?.connect(instance);
    return () => {
      instance.dispose();
      panel?.dispose();
      controller.current = null;
      panelRef.current = null;
    };
  }, [debug]);

  return (
    <div ref={root} className={`ga-layout ga-continuous ga-${PAGE_STYLE} ${className}`}>
      <div ref={hero} className="ga-hero">
        <div ref={stage} className="ga-stage">
          {fallback && <div className="ga-fallback" aria-hidden="true">{fallback}</div>}
          <canvas ref={canvas} className="ga-canvas" aria-hidden="true" />
          <div className="ga-title">{heroContent}</div>
          {scrollLabel && <a className="ga-cue" href={`#${sectionId}`}>{scrollLabel}</a>}
        </div>
        <section className="ga-cover" id={sectionId}>{children}</section>
      </div>
    </div>
  );
}

export default GlassArc;
