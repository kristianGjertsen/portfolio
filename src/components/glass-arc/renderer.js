import {geometry,LAYERS,INDICES,LAYER_FLOATS} from './geometry.js';
import {fullVS,meshVS,depthFS,backFS,backgroundFS,finalFS,frontFS,copyFS,resampleFS,fxaaFS} from './shaders.js';
import {normalizeConfig,scrollMetrics,clamp01} from './config.js';
import {PAGE_STYLE,makeStory,storyAnchors,DEFAULT_ANCHORS,transformStoryLayer} from './composition.js';
const renderEase=x=>{x=clamp01(x);return x*x*(3-2*x)};

/** Upper bound for internal render pixels (about 4K), e.g. with supersampling on a large Retina screen. */
const MAX_INTERNAL_PIXELS=8.3e6;
/** Upper bound for internal pixels × MSAA samples (about 250 MB of multisampled HDR colour + depth). */
const MAX_MSAA_SAMPLES_TOTAL=21e6;
/** Adaptive resolution steps, relative to the configured internal resolution. */
const QUALITY_STEPS=[1,.85,.72,.6,.5,.42,.35];
/** Adaptive resolution never goes below this many internal pixels per CSS pixel. */
const MIN_ADAPTIVE_RATIO=.75;
/** Frame interval the adaptive resolution aims for (60 fps), and the average that counts as too slow
 *  (below ~55 fps, i.e. regularly dropped frames at 60 Hz) or as having headroom (at the refresh limit). */
const TARGET_FRAME_MS=16.7,SLOW_FRAME_MS=18,FAST_FRAME_MS=17.4;
/** Frames per measurement window, frames ignored after a change, and the wait before stepping back up. */
const PERF_WINDOW=16,PERF_WARMUP=8,STEP_UP_DELAY_MS=12000;
/** The slowest frames of each window that are ignored, so a single hitch (GC, page work) does not count. */
const PERF_TRIM=2;
/** Vertex buffers uploaded in rotation, so a frame never overwrites one the GPU is still reading. */
const VERTEX_RING=3;
/** Settings that change the render targets; changing one restarts the adaptive measurement. */
const RESOLUTION_KEYS=['maxPixelRatio','supersampling','msaaSamples','adaptiveResolution'];

/** Browser-only renderer. No React state updates per animation frame. */
export function mountGlassArc({canvas,stage,hero,config:initialConfig,holdIntro=false,onProgress=()=>{},onStatus=()=>{},onStats=()=>{}}){
 let config=normalizeConfig(initialConfig),disposed=false,introHeld=Boolean(holdIntro),stickyTop=0,raf=0,clock=0,elapsed=0,playing=true,prev=performance.now(),lastProgress=-1,dirty=true;
 let shown=-1,lastDrawProgress=-1,drewLastFrame=false;
 // Adaptive resolution state, see trackFrame().
 let quality=0,lastStepDown=-Infinity,configuredRatio=1;const perf={warmup:PERF_WARMUP*2,times:new Float64Array(PERF_WINDOW),frames:0,fastWindows:0};
 const stats={fps:0,lastReport:0};
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),events=new AbortController(),opts={signal:events.signal};
 const pointer={x:-20,y:-20,force:0},target={...pointer};
 let draw=null,release=()=>{},hasGL=false,describe=()=>'';
 const title=stage.querySelector('.ga-title'),cue=stage.querySelector('.ga-cue');
 // The section that scrolls up over the stage. The separation is synchronised with where it really is.
 const cover=hero.querySelector(':scope > .ga-cover')??hero.parentElement?.querySelector(':scope > .ga-cover')??null;
 const continuous=cover?.parentElement===hero;
 let hover=0,hoverTarget=0,worldScroll=-1,lastWorldScroll=-1,anchors=DEFAULT_ANCHORS,layoutDirty=true;
 const chapters=continuous?Array.from(cover.querySelectorAll('[data-ga-chapter]')):[];
 // The stage may stick below a site header (CSS --ga-offset-top). Progress starts when the stage sticks.
 const readStickyTop=()=>{stickyTop=parseFloat(getComputedStyle(stage).top)||0;};readStickyTop();
 const setMode=mode=>{stage.dataset.gaMode=mode;};
 // Only touch the DOM when a value changes: avoids a style recalculation every frame.
 const written=new Map();
 const writeVar=(name,value)=>{if(written.get(name)!==value){written.set(name,value);stage.style.setProperty(name,value);}};
 const setInert=(el,value)=>{if(el&&el.inert!==value)el.inert=value;};
 function seek(progress){const top=hero.getBoundingClientRect().top+window.scrollY-stickyTop;window.scrollTo({top:top+scrollMetrics(stage.offsetHeight,config).travel*clamp01(progress),behavior:'instant'});}
 // Travel in CSS must use the same stage height as scrollMetrics() in JS.
 function setConfig(next){
  const before=config;config=normalizeConfig(next);
  if(RESOLUTION_KEYS.some(k=>config[k]!==before[k])){quality=0;perf.warmup=PERF_WARMUP*2;perf.frames=0;perf.fastWindows=0;}
  hero.style.setProperty('--ga-travel',`calc(var(--ga-stage-height) * ${config.scrollLength/100})`);layoutDirty=true;dirty=true;
 }
 setConfig(config);
 function onPointer(e){if(e.pointerType==='touch'||e.target.closest?.('[data-ga-controls]')){target.force=0;hoverTarget=0;return;}const r=stage.getBoundingClientRect();target.x=(e.clientX-r.left-r.width*.5)/r.height;target.y=(r.height*.5-(e.clientY-r.top))/r.height;if(!target.force){pointer.x=target.x;pointer.y=target.y;}target.force=1;hoverTarget=PAGE_STYLE==='parallax'&&Boolean(e.target.closest?.('.ga-project-chapter button[aria-haspopup="dialog"]'))?1:0;dirty=true;}
 const stopPointer=()=>{target.force=0;hoverTarget=0;dirty=true;};
 const pointerArea=continuous?hero:stage;
 pointerArea.addEventListener('pointermove',onPointer,opts);pointerArea.addEventListener('pointerleave',stopPointer,opts);window.addEventListener('blur',stopPointer,opts);
 reduced.addEventListener('change',()=>{dirty=true;},opts);
 const observer=new ResizeObserver(()=>{readStickyTop();layoutDirty=true;dirty=true;});observer.observe(stage);
 if(continuous){observer.observe(hero);for(const el of chapters)observer.observe(el);}

 // Frame timing: feeds the stats line and, when enabled, the adaptive resolution.
 // When frames are slow it jumps straight to the step that should reach ~60 fps (cost is roughly
 // proportional to the pixel count), so a slow machine is smooth within a second or two instead of one
 // small step every few seconds. It steps back up one step at a time after sustained frames at the refresh
 // limit, never within STEP_UP_DELAY_MS of a step down, so it cannot oscillate.
 // Configured internal pixels per CSS pixel, limited by the memory budget (n = MSAA samples).
 function baseRatio(n){
  const cw=Math.max(1,canvas.clientWidth),ch=Math.max(1,canvas.clientHeight);
  const ratio=Math.min(devicePixelRatio||1,config.maxPixelRatio)*config.supersampling;
  const budget=Math.min(MAX_INTERNAL_PIXELS,n?MAX_MSAA_SAMPLES_TOTAL/n:Infinity);
  return cw*ch*ratio*ratio>budget?Math.sqrt(budget/(cw*ch)):ratio;
 }
 function lowestStep(){
  const base=configuredRatio;
  let last=0;while(last<QUALITY_STEPS.length-1&&base*QUALITY_STEPS[last+1]>=MIN_ADAPTIVE_RATIO)last++;
  return last;
 }
 function trackFrame(ms,now){
  if(ms<=0||ms>250)return; // Tab switch, debugger pause and similar.
  stats.fps=stats.fps?stats.fps*.9+100/ms:1000/ms;
  if(!config.adaptiveResolution)return;
  if(perf.warmup>0){perf.warmup--;return;}
  perf.times[perf.frames++]=ms;
  if(perf.frames<PERF_WINDOW)return;
  perf.frames=0;perf.times.sort();let sum=0;for(let k=0;k<PERF_WINDOW-PERF_TRIM;k++)sum+=perf.times[k];
  const avg=sum/(PERF_WINDOW-PERF_TRIM);
  const last=lowestStep();
  if(avg>SLOW_FRAME_MS&&quality<last){
   const wanted=QUALITY_STEPS[quality]*Math.sqrt(TARGET_FRAME_MS/avg);
   let next=quality+1;while(next<last&&QUALITY_STEPS[next]>wanted)next++;
   quality=next;lastStepDown=now;perf.warmup=PERF_WARMUP;perf.fastWindows=0;dirty=true;
  }
  else if(avg<FAST_FRAME_MS&&quality>0&&now-lastStepDown>STEP_UP_DELAY_MS){if(++perf.fastWindows>=3){quality--;perf.warmup=PERF_WARMUP;perf.fastWindows=0;dirty=true;}}
  else perf.fastWindows=0;
 }

 try{
 // The canvas only receives full-screen post passes, so it needs no MSAA or depth buffer.
 // Meshes are drawn into the offscreen HDR targets, which have their own (optionally multisampled) depth.
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});
 if(!gl)throw Error('WebGL 2 er ikke tilgjengelig.');
 if(!gl.getExtension('EXT_color_buffer_float'))throw Error('HDR-render targets er ikke tilgjengelige.');
 const maxSize=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
 const supportedSamples=[...(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)||[])].sort((a,b)=>b-a);
 const resources={programs:[],buffers:[],vaos:[]};
 // Render targets. scene: [src, dst, back] at internal size. msaa: multisampled colour+depth at internal size.
 // inter: horizontal resample result (output width × internal height). ldr: tonemapped image for FXAA.
 let scene=[],msaa=null,inter=null,ldr=null,W=0,H=0,OW=0,OH=0,samples=0,capped=false,msaaFailed=false,layoutKey='';
 function removeTarget(a){if(!a)return;gl.deleteFramebuffer(a.f);if(a.t)gl.deleteTexture(a.t);if(a.depthTex)gl.deleteTexture(a.depthTex);for(const rb of a.rbs??[])gl.deleteRenderbuffer(rb);}
 function removeTargets(){for(const a of scene)removeTarget(a);removeTarget(msaa);removeTarget(inter);removeTarget(ldr);scene=[];msaa=inter=ldr=null;}
 release=()=>{removeTargets();for(const p of resources.programs)gl.deleteProgram(p);for(const b of resources.buffers)gl.deleteBuffer(b);for(const v of resources.vaos)gl.deleteVertexArray(v);resources.programs=[];resources.buffers=[];resources.vaos=[];};
 function compile(type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw Error(message);}return sh;}
 function program(v,f){const p=gl.createProgram();resources.programs.push(p);let vs,fs;try{vs=compile(gl.VERTEX_SHADER,v);fs=compile(gl.FRAGMENT_SHADER,f);gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}finally{if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);}}
 const programs={bg:program(fullVS,backgroundFS),final:program(fullVS,finalFS),copy:program(fullVS,copyFS),resample:program(fullVS,resampleFS),fxaa:program(fullVS,fxaaFS),depth:program(meshVS,depthFS),back:program(meshVS,backFS),front:program(meshVS,frontFS)};
 const locations=new Map();function loc(p,n){if(!locations.has(p))locations.set(p,new Map());const m=locations.get(p);if(!m.has(n))m.set(n,gl.getUniformLocation(p,n));return m.get(n);}
 const vf=(p,n,v)=>gl.uniform1f(loc(p,n),v),vi=(p,n,v)=>gl.uniform1i(loc(p,n),v),v2=(p,n,x,y)=>gl.uniform2f(loc(p,n),x,y);
 function tex(p,n,t,slot){gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,t);vi(p,n,slot);}

 // Vertex data for all layers, uploaded once per frame. The CPU-side arrays are allocated once and reused,
 // so drawing produces no garbage. The upload rotates through VERTEX_RING buffers: overwriting a buffer the
 // GPU is still drawing from makes the browser wait for the GPU (measured: >90 % of frame-loop CPU time),
 // so CPU and GPU could never work in parallel. Each ring slot has its own VAO per layer.
 const vertexData=new Float32Array(LAYER_FLOATS*LAYERS.length);
 const meshes=LAYERS.map((_,i)=>({vertices:vertexData.subarray(i*LAYER_FLOATS,(i+1)*LAYER_FLOATS),indices:INDICES}));
 const quad=gl.createVertexArray(),ibo=gl.createBuffer();resources.vaos.push(quad);resources.buffers.push(ibo);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,INDICES,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null);
 const vertexRing=Array.from({length:VERTEX_RING},()=>{
  const vbo=gl.createBuffer();resources.buffers.push(vbo);
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,vertexData.byteLength,gl.DYNAMIC_DRAW);
  const vaos=LAYERS.map((_,i)=>{
   const vao=gl.createVertexArray();resources.vaos.push(vao);const base=i*LAYER_FLOATS*4;
   gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
   gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,base);
   gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,base+12);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);
   return vao;
  });
  gl.bindVertexArray(null);
  return {vbo,vaos};
 });
 let ringSlot=0;

 const complete=()=>gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
 function makeTexture(w,h,{format=gl.RGBA16F,type=gl.HALF_FLOAT,filter=gl.LINEAR,depth=false}={}){
  const f=gl.createFramebuffer(),t=gl.createTexture(),rbs=[];
  gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,gl.RGBA,type,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
  if(depth){const rb=gl.createRenderbuffer();rbs.push(rb);gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);}
  const target={f,t,rbs};if(!complete()){removeTarget(target);throw Error('HDR framebuffer er ikke komplett.');}
  return target;
 }
 // Back faces: (packed normal, coverage) + packed depth (MRT). Cleared texels are all zero, which is what
 // makes hardware bilinear filtering validity-aware (see getBack() in the shader).
 function makeBackTarget(w,h){
  const f=gl.createFramebuffer(),rbs=[],tex2=(format,type)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,format===gl.R16F?gl.RED:gl.RGBA,type,null);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);return t;};
  const t=tex2(gl.RGBA16F,gl.HALF_FLOAT),depthTex=tex2(gl.R16F,gl.HALF_FLOAT);
  gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,depthTex,0);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
  const rb=gl.createRenderbuffer();rbs.push(rb);gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);
  const target={f,t,depthTex,rbs,filter:-1};if(!complete()){removeTarget(target);throw Error('HDR framebuffer er ikke komplett.');}
  return target;
 }
 function setBackFilter(back){
  const filter=config.backFilter>=.5?gl.LINEAR:gl.NEAREST;if(back.filter===filter)return;back.filter=filter;
  for(const t of [back.t,back.depthTex]){gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);}
 }
 function makeMultisample(w,h,n){
  const f=gl.createFramebuffer(),color=gl.createRenderbuffer(),depth=gl.createRenderbuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,f);
  gl.bindRenderbuffer(gl.RENDERBUFFER,color);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.RGBA16F,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,color);
  gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
  const target={f,rbs:[color,depth]};if(!complete()){removeTarget(target);return null;}
  return target;
 }
 // Largest supported sample count that does not exceed the request.
 function pickSamples(requested){if(requested<2||msaaFailed||!supportedSamples.length)return 0;return supportedSamples.find(n=>n<=requested)??supportedSamples[supportedSamples.length-1];}

 function resize(){
  const cw=canvas.clientWidth,ch=canvas.clientHeight,dpr=devicePixelRatio||1;
  // Output is always at device resolution. If the browser had to rescale the canvas (e.g. 1.5x to 2x on
  // Retina), thin highlights would crawl as they move; instead the renderer resamples with a proper filter.
  let ow=Math.max(2,Math.round(cw*dpr)),oh=Math.max(2,Math.round(ch*dpr));
  if(ow>maxSize||oh>maxSize){const k=maxSize/Math.max(ow,oh);ow=Math.max(2,Math.round(ow*k));oh=Math.max(2,Math.round(oh*k));}
  const n=pickSamples(config.msaaSamples);
  // Adaptive steps scale the configured resolution after the memory cap, so every step is a real change.
  let ratio=configuredRatio=baseRatio(n);capped=ratio<Math.min(dpr,config.maxPixelRatio)*config.supersampling;
  if(config.adaptiveResolution)ratio*=QUALITY_STEPS[quality];
  let w=Math.max(2,Math.round(cw*ratio)),h=Math.max(2,Math.round(ch*ratio));
  if(w>maxSize||h>maxSize){const k=maxSize/Math.max(w,h);w=Math.max(2,Math.round(w*k));h=Math.max(2,Math.round(h*k));capped=true;}
  const needInter=(w!==ow||h!==oh)&&config.resampleFilter>=.5,needLdr=config.fxaa>=.5;
  const key=[w,h,ow,oh,n,needInter,needLdr].join();
  if(key===layoutKey)return;
  layoutKey=key;removeTargets();W=w;H=h;OW=canvas.width=ow;OH=canvas.height=oh;
  // With MSAA the depth test happens in the multisampled buffer, so the scene targets need no depth.
  scene=[makeTexture(w,h,{depth:!n}),makeTexture(w,h,{depth:!n}),makeBackTarget(w,h)];
  samples=0;
  if(n){msaa=makeMultisample(w,h,n);if(msaa)samples=n;else{msaaFailed=true;layoutKey='';resize();return;}}
  if(needInter)inter=makeTexture(ow,h);
  if(needLdr)ldr=makeTexture(ow,oh,{format:gl.RGBA8,type:gl.UNSIGNED_BYTE});
  backDirty=null; // New textures start cleared.
 }
 function bindTo(f,w,h){gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.viewport(0,0,w,h);}
 const bind=a=>bindTo(a?a.f:null,W,H);
 function fullscreen(p,source){gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.useProgram(p);if(source)tex(p,'scene',source.t,0);gl.bindVertexArray(quad);gl.drawArrays(gl.TRIANGLES,0,3);}
 function drawMesh(p,aspect,face,vao,depthFunc=gl.LESS){gl.enable(gl.DEPTH_TEST);gl.depthFunc(depthFunc);gl.enable(gl.CULL_FACE);gl.cullFace(face);gl.useProgram(p);vf(p,'aspect',aspect);gl.bindVertexArray(vao);gl.drawElements(gl.TRIANGLES,INDICES.length,gl.UNSIGNED_SHORT,0);}
 // Copy (or resolve) a region between framebuffers. Blits are clipped by the scissor test too.
 function blit(fromF,toF,r){gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fromF);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,toF);scissor(r);gl.blitFramebuffer(r.x0,r.y0,r.x1,r.y1,r.x0,r.y0,r.x1,r.y1,gl.COLOR_BUFFER_BIT,gl.NEAREST);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);}
 // Pixel bounds of each layer. Per-layer clears and copies only touch these regions, which gives
 // exactly the same image as full-screen passes (see the comments in draw()).
 const boxes=LAYERS.map(()=>({x0:0,y0:0,x1:0,y1:0})),full={x0:0,y0:0,x1:0,y1:0};let backDirty=null;
 function measureBoxes(aspect){
  for(let i=0;i<LAYERS.length;i++){
   const v=meshes[i].vertices,b=boxes[i];let lx=Infinity,hx=-Infinity,ly=Infinity,hy=-Infinity;
   for(let k=0;k<v.length;k+=6){const x=v[k],y=v[k+1];if(x<lx)lx=x;if(x>hx)hx=x;if(y<ly)ly=y;if(y>hy)hy=y;}
   b.x0=Math.max(0,Math.floor((lx/aspect+.5)*W)-2);b.x1=Math.min(W,Math.ceil((hx/aspect+.5)*W)+2);
   b.y0=Math.max(0,Math.floor((ly+.5)*H)-2);b.y1=Math.min(H,Math.ceil((hy+.5)*H)+2);
   if(b.x1<b.x0)b.x1=b.x0;if(b.y1<b.y0)b.y1=b.y0;
  }
 }
 const union=(a,b)=>a?{x0:Math.min(a.x0,b.x0),y0:Math.min(a.y0,b.y0),x1:Math.max(a.x1,b.x1),y1:Math.max(a.y1,b.y1)}:b;
 const scissor=r=>gl.scissor(r.x0,r.y0,r.x1-r.x0,r.y1-r.y0);

 // Tonemap the HDR scene into the canvas (or into the LDR target when FXAA follows).
 function present(src){
  const ldrOut=config.fxaa>=.5&&ldr,out=ldrOut?ldr.f:null;
  if(W===OW&&H===OH||!inter){
   // Same size: the original pass, unchanged. Different size without Mitchell: hardware bilinear.
   bindTo(out,OW,OH);fullscreen(programs.final,src);
  }else{
   const r=programs.resample;
   bindTo(inter.f,OW,H);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.useProgram(r);gl.bindVertexArray(quad);
   tex(r,'src',src.t,0);v2(r,'srcSize',W,H);vf(r,'scale',W/OW);vi(r,'axis',0);vi(r,'tonemap',1);vi(r,'gammaOut',0);gl.drawArrays(gl.TRIANGLES,0,3);
   bindTo(out,OW,OH);
   tex(r,'src',inter.t,0);v2(r,'srcSize',OW,H);vf(r,'scale',H/OH);vi(r,'axis',1);vi(r,'tonemap',0);vi(r,'gammaOut',1);gl.drawArrays(gl.TRIANGLES,0,3);
  }
  if(ldrOut){const f=programs.fxaa;bindTo(null,OW,OH);gl.useProgram(f);gl.bindVertexArray(quad);tex(f,'src',ldr.t,0);v2(f,'resolution',OW,OH);gl.drawArrays(gl.TRIANGLES,0,3);}
 }

 draw=(intro,p,coverage)=>{
  resize();const aspect=W/H;let [src,dst,back]=scene;setBackFilter(back);bind(src);fullscreen(programs.bg,null);
  if(intro>.0001){
   const story=continuous?makeStory(reduced.matches?0:Math.max(0,worldScroll),hover,pointer,anchors):null;
   // Keep the original topology, including its intro and idle. No second mesh or curve reconstruction.
   const influence=story?1-.72*renderEase(story.scroll/.8):1;
   const meshPointer={x:pointer.x,y:pointer.y,force:pointer.force*influence};
   for(let i=0;i<LAYERS.length;i++){
    const vertices=meshes[i].vertices;
    geometry(LAYERS[i],aspect,clock,intro,continuous?0:p,meshPointer,config,vertices,coverage);
    if(story)transformStoryLayer(vertices,i,aspect,story,config);
   }
   measureBoxes(aspect);full.x1=W;full.y1=H;
   const slot=vertexRing[ringSlot];ringSlot=(ringSlot+1)%VERTEX_RING;
   gl.bindBuffer(gl.ARRAY_BUFFER,slot.vbo);gl.bufferSubData(gl.ARRAY_BUFFER,0,vertexData);
   const f=programs.front;gl.enable(gl.SCISSOR_TEST);let previousBox=full;
   for(let i=0;i<LAYERS.length;i++){
    const layer=LAYERS[i],vao=slot.vaos[i],box=boxes[i];
    if(box.x1<=box.x0||box.y1<=box.y0)continue;
    // Back faces. Outside the previous layer's box the target is already empty, so clearing the
    // union of both boxes leaves the whole texture exactly as a full clear would.
    bind(back);const clearBox=union(backDirty,box);scissor(clearBox);gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    scissor(box);drawMesh(programs.back,aspect,gl.FRONT,vao);backDirty=box;
    // dst holds the scene from before the previous layer; it only differs from src inside that layer's box.
    // The first layer copies everything (dst still holds last frame).
    blit(src.f,dst.f,previousBox);
    // With MSAA the layer is drawn into the multisampled buffer (pre-filled with the scene inside the box)
    // and resolved into dst afterwards: edges get coverage-based anti-aliasing, the interior is shaded once.
    if(msaa){bind(msaa);scissor(box);fullscreen(programs.copy,src);}else{bind(dst);scissor(box);}
    gl.clear(gl.DEPTH_BUFFER_BIT);
    // Depth pre-pass: afterwards each pixel runs the expensive glass shader once, for the nearest surface only.
    gl.colorMask(false,false,false,false);drawMesh(programs.depth,aspect,gl.BACK,vao);gl.colorMask(true,true,true,true);
    gl.useProgram(f);tex(f,'scene',src.t,0);tex(f,'back',back.t,1);tex(f,'backDepth',back.depthTex,2);v2(f,'resolution',W,H);vf(f,'ior',layer.core?1.49:1.46+.008*(i%4));vf(f,'thickness',layer.d);vf(f,'lightMode',0);vf(f,'layerId',i);vf(f,'materialMode',2);vf(f,'fade',1);
    for(const key of ['blueStrength','goldStrength','punch','chromeStrength','gloss','glassClarity','dispersion','specularAA','backFilter'])vf(f,key,config[key]);
    drawMesh(f,aspect,gl.BACK,vao,gl.EQUAL);
    if(msaa)blit(msaa.f,dst.f,box);
    [src,dst]=[dst,src];previousBox=box;
   }
   gl.disable(gl.SCISSOR_TEST);
  }
  present(src);
 };
 describe=()=>{
  const scale=(W/Math.max(1,canvas.clientWidth)).toFixed(2);
  return [`Intern ${W}×${H} (${scale}x)`,`ut ${OW}×${OH}`,samples?`MSAA ${samples}x`:(config.msaaSamples>=2?'MSAA ikke støttet':'MSAA av'),
   config.adaptiveResolution?`adaptiv ${Math.round(QUALITY_STEPS[quality]*100)} %`:null,capped?'begrenset av minnebudsjett':null,
   stats.fps?`${Math.round(stats.fps)} fps`:null].filter(Boolean).join(' · ');
 };
 function contextLost(e){e.preventDefault();hasGL=false;draw=null;canvas.style.visibility='hidden';setMode('fallback');onStatus('WebGL-kontekst mistet. Last inn siden på nytt.');}
 canvas.addEventListener('webglcontextlost',contextLost,opts);hasGL=true;canvas.style.visibility='visible';setMode('webgl');onStatus('WebGL 2 · HDR Hybrid');
 }catch(e){release();draw=null;canvas.style.visibility='hidden';setMode('fallback');onStatus('Statisk fallback: '+(e.message||e));}

 function frame(now){
  if(disposed)return;raf=requestAnimationFrame(frame);
  const frameMs=now-prev,dt=Math.min(.05,Math.max(0,frameMs/1000));prev=now;
  // Read layout before any style writes below, so the reads never force a synchronous layout.
  if(document.hidden){drewLastFrame=false;return;}
  const rect=hero.getBoundingClientRect(),h=stage.offsetHeight;if(!h)return;
  if(rect.bottom<=0||rect.top>=window.innerHeight){drewLastFrame=false;return;}
  if(continuous){
   if(layoutDirty){
    const bounds=chapters.map(el=>{const r=el.getBoundingClientRect();return [(r.top-rect.top)/h,(r.bottom-rect.top)/h];});
    anchors=storyAnchors(bounds,Math.max(0,rect.height/h-1));layoutDirty=false;dirty=true;
   }
   const raw=Math.max(0,(stickyTop-rect.top)/h);
   const rate=config.scrollSmoothing>0?Math.min(9,config.scrollSmoothing):0;
   if(worldScroll<0||reduced.matches||!rate)worldScroll=raw;
   else{worldScroll+=(raw-worldScroll)*(1-Math.exp(-Math.min(.10,frameMs/1000)*rate));if(Math.abs(raw-worldScroll)<.00015)worldScroll=raw;}
  }
  const coverTop=cover?cover.getBoundingClientRect().top:NaN;
  const metrics=scrollMetrics(h,config),p=clamp01((stickyTop-rect.top)/metrics.travel);
  if(Math.abs(p-lastProgress)>.0001||dirty){onProgress(p,metrics);lastProgress=p;}
  const still=reduced.matches;
  // The separation eases towards the scroll position instead of jumping with each wheel step.
  // Native scrolling and the cover section are untouched; only the rendered shape is smoothed.
  if(shown<0||still||!hasGL||config.scrollSmoothing<=0)shown=p;else{shown+=(p-shown)*(1-Math.exp(-Math.min(.25,frameMs/1000)*config.scrollSmoothing));if(Math.abs(p-shown)<.0002)shown=p;}
  const intro=still||!hasGL?1:Math.max(renderEase(elapsed/config.introDuration),renderEase(shown/.13));
  const titleOpacity=still?1:clamp01((intro-.25)/.75)*(1-renderEase(shown/.48));
  // Hidden hero links must not stay focusable. The raw scroll position counts too, so focus never lags behind.
  setInert(title,titleOpacity<.04||p>=.48||shown>=.48);setInert(cue,!still&&(p>=.20||shown>=.20));
  writeVar('--ga-title-opacity',titleOpacity.toFixed(3));writeVar('--ga-title-y',`${still?0:(-shown*38).toFixed(2)}px`);writeVar('--ga-cue-opacity',(still?1:intro*(1-renderEase(shown/.20))).toFixed(3));
  if(document.hidden||rect.bottom<=0||rect.top>=window.innerHeight||(still&&continuous&&p>=1)||(!continuous&&p>=1&&shown>=1)){drewLastFrame=false;return;}
  if(!still){if(playing)clock+=dt*config.idleSpeed;if(!introHeld)elapsed+=dt;}
  for(const axis of ['x','y'])pointer[axis]+=(target[axis]-pointer[axis])*(1-Math.exp(-dt*10));pointer.force+=(target.force-pointer.force)*(1-Math.exp(-dt*7));if(still)pointer.force=0;
  hover+=(hoverTarget-hover)*(1-Math.exp(-dt*8));if(still)hover=0;
  const animating=!still&&(intro<1||(playing&&config.idleSpeed>0&&config.idleAmount>0)||pointer.force>.001||target.force>0||Math.abs(hover-hoverTarget)>.001);
  let drew=false;
  if(draw&&((animating&&(!introHeld||intro>0))||dirty||shown!==lastDrawProgress||worldScroll!==lastWorldScroll)){
   // How much of the stage the section below covers at the rendered progress. Measured from the real
   // layout (the cover's distance from the hero's top), so the glass follows the actual section.
   const coverOffset=cover?coverTop-rect.top:metrics.travel;
   const coverage=still?0:clamp01((h+shown*metrics.travel-coverOffset)/h);
   try{draw(intro,still?0:shown,coverage);lastDrawProgress=shown;lastWorldScroll=worldScroll;drew=true;}
   catch(e){draw=null;hasGL=false;canvas.style.visibility='hidden';setMode('fallback');release();onStatus('Statisk fallback: '+(e.message||e));}
  }
  // Only consecutive drawn frames say anything about rendering cost.
  if(drew&&drewLastFrame)trackFrame(frameMs,now);
  drewLastFrame=drew;dirty=false;
  if(hasGL&&now-stats.lastReport>500){stats.lastReport=now;onStats(describe());}
 }
 raf=requestAnimationFrame(frame);
 return {setConfig,seek,replay(){introHeld=false;elapsed=0;clock=0;dirty=true;seek(0);},startIntro(){if(!introHeld)return;introHeld=false;elapsed=0;dirty=true;},setPlaying(value){playing=Boolean(value);dirty=true;},dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);events.abort();observer.disconnect();release();}};
}
