import { useEffect, useRef, type ReactNode } from 'react';
import { DEFAULT_CONFIG, type GlassArcConfig } from './config.js';
import type { GlassArcController } from './renderer.js';
import './glass-arc.css';

export interface GlassArcProps {
  heroContent: ReactNode;
  config?: Partial<GlassArcConfig>;
  fallback?: ReactNode;
  startIntro?: boolean;
  className?: string;
}

function afterPageLoad(callback: () => void) {
  let idle = 0, timer = 0;
  const run = () => {
    if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(callback, { timeout: 1500 });
    else timer = window.setTimeout(callback, 0);
  };
  if (document.readyState === 'complete') run();
  else window.addEventListener('load', run, { once: true });
  return () => {
    window.removeEventListener('load', run);
    if (idle) window.cancelIdleCallback(idle);
    if (timer) window.clearTimeout(timer);
  };
}

export function GlassArc({heroContent,config=DEFAULT_CONFIG,fallback,startIntro=true,className=''}:GlassArcProps) {
  const stage=useRef<HTMLDivElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const controller=useRef<GlassArcController|null>(null);
  const configRef=useRef(config);
  const startIntroRef=useRef(startIntro);

  useEffect(()=>{
    configRef.current=config;
    controller.current?.setConfig(config);
  },[config]);
  useEffect(()=>{
    startIntroRef.current=startIntro;
    if(startIntro)controller.current?.startIntro();
  },[startIntro]);
  useEffect(()=>{
    let disposed=false;
    const cancel=afterPageLoad(()=>{
      import('./renderer.js').then(({mountGlassArc})=>{
        if(disposed||!stage.current||!canvas.current)return;
        controller.current=mountGlassArc({stage:stage.current,canvas:canvas.current,config:configRef.current,holdIntro:!startIntroRef.current});
      }).catch(()=>{
        if(!disposed&&stage.current)stage.current.dataset.gaMode='fallback';
      });
    });
    return ()=>{disposed=true;cancel();controller.current?.dispose();controller.current=null;};
  },[]);

  return (
    <div className={`ga-layout ${className}`}>
      <div ref={stage} className="ga-stage">
        {fallback&&<div className="ga-fallback" aria-hidden="true">{fallback}</div>}
        <canvas ref={canvas} className="ga-canvas" aria-hidden="true" />
        <div className="ga-title">{heroContent}</div>
      </div>
    </div>
  );
}
export default GlassArc;
