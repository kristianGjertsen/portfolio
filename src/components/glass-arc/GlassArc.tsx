import { useEffect, useRef, type ReactNode } from 'react';
import { DEFAULT_CONFIG, type GlassArcConfig } from './config.js';
import { mountGlassArc, type GlassArcController } from './renderer.js';
import { mountGlassControls } from './controls.js';
import './glass-arc.css';

export interface GlassArcProps {
  heroContent: ReactNode;
  config?: Partial<GlassArcConfig>;
  /** Show parameter controls during development. */
  debug?: boolean;
  fallback?: ReactNode;
  /** Reveal the idle ribbon after the page intro overlay has finished. */
  startIntro?: boolean;
  className?: string;
}

export function GlassArc({heroContent,config=DEFAULT_CONFIG,debug=false,fallback,startIntro=true,className=''}:GlassArcProps) {
  const root=useRef<HTMLDivElement>(null);
  const panelRef=useRef<ReturnType<typeof mountGlassControls>|null>(null);
  const stage=useRef<HTMLDivElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const controller=useRef<GlassArcController|null>(null);
  const configRef=useRef(config);
  const startIntroRef=useRef(startIntro);

  useEffect(()=>{
    configRef.current=config;
    if(panelRef.current)panelRef.current.setConfig(config);
    else controller.current?.setConfig(config);
  },[config]);
  useEffect(()=>{
    startIntroRef.current=startIntro;
    if(startIntro)controller.current?.startIntro();
  },[startIntro]);
  useEffect(()=>{
    if(!root.current||!stage.current||!canvas.current)return;
    const panel=debug?mountGlassControls(root.current,configRef.current):null;
    panelRef.current=panel;
    const instance=mountGlassArc({stage:stage.current,canvas:canvas.current,config:configRef.current,holdIntro:!startIntroRef.current,onStatus:panel?.setStatus,onStats:panel?.setStats});
    panel?.connect(instance);
    controller.current=instance;
    return ()=>{instance.dispose();panel?.dispose();panelRef.current=null;controller.current=null;};
  },[debug]);

  return (
    <div ref={root} className={`ga-layout ${className}`}>
      <div ref={stage} className="ga-stage">
        {fallback&&<div className="ga-fallback" aria-hidden="true">{fallback}</div>}
        <canvas ref={canvas} className="ga-canvas" aria-hidden="true" />
        <div className="ga-title">{heroContent}</div>
      </div>
    </div>
  );
}
export default GlassArc;
