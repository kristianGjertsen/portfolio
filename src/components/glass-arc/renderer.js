import {geometry,fitGeometry,LAYERS,INDICES,LAYER_FLOATS} from './geometry.js';
import {fullVS,meshVS,depthFS,backFS,backgroundFS,finalFS,frontFS} from './shaders.js';
import {normalizeConfig,scrollMetrics,clamp01} from './config.js';
const renderEase=x=>{x=clamp01(x);return x*x*(3-2*x)};

/** Upper bound for render-target pixels, so very large retina screens do not shade 10+ MP per pass. */
const MAX_RENDER_PIXELS=4.5e6;
/** Adaptive resolution steps, relative to config.maxPixelRatio. Steps down only after sustained slow frames. */
const QUALITY_STEPS=[1,.85,.72,.6];
/** Average frame interval (ms) that counts as too slow (below ~48 fps). */
const SLOW_FRAME_MS=21;

/** Browser-only renderer. No React state updates per animation frame. */
export function mountGlassArc({canvas,stage,hero,config:initialConfig,holdIntro=false,onProgress=()=>{},onStatus=()=>{}}){
 let config=normalizeConfig(initialConfig),disposed=false,introHeld=Boolean(holdIntro),stickyTop=0,raf=0,clock=0,elapsed=0,playing=true,prev=performance.now(),lastProgress=-1,dirty=true;
 let shown=-1,lastDrawProgress=-1,drewLastFrame=false;
 let quality=0;const perf={warmup:20,frames:0,sum:0}; // Adaptive resolution state, see trackFrame().
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),events=new AbortController(),opts={signal:events.signal};
 const pointer={x:-20,y:-20,force:0},target={...pointer};
 let draw=null,release=()=>{},hasGL=false;
 const title=stage.querySelector('.ga-title'),cue=stage.querySelector('.ga-cue');
 // The stage may stick below a site header (CSS --ga-offset-top). Progress starts when the stage sticks.
 const readStickyTop=()=>{stickyTop=parseFloat(getComputedStyle(stage).top)||0;};readStickyTop();
 const setMode=mode=>{stage.dataset.gaMode=mode;};
 // Only touch the DOM when a value changes: avoids a style recalculation every frame.
 const written=new Map();
 const writeVar=(name,value)=>{if(written.get(name)!==value){written.set(name,value);stage.style.setProperty(name,value);}};
 const setInert=(el,value)=>{if(el&&el.inert!==value)el.inert=value;};
 function seek(progress){const top=hero.getBoundingClientRect().top+window.scrollY-stickyTop;window.scrollTo({top:top+scrollMetrics(stage.offsetHeight,config).travel*clamp01(progress),behavior:'instant'});}
 // Travel in CSS must use the same stage height as scrollMetrics() in JS.
 function setConfig(next){const before=config.maxPixelRatio;config=normalizeConfig(next);if(config.maxPixelRatio!==before){quality=0;perf.warmup=20;}hero.style.setProperty('--ga-travel',`calc(var(--ga-stage-height) * ${config.scrollLength/100})`);dirty=true;}
 setConfig(config);
 function onPointer(e){if(e.pointerType==='touch'||e.target.closest?.('[data-ga-controls]')){target.force=0;return;}const r=stage.getBoundingClientRect();target.x=(e.clientX-r.left-r.width*.5)/r.height;target.y=(r.height*.5-(e.clientY-r.top))/r.height;if(!target.force){pointer.x=target.x;pointer.y=target.y;}target.force=1;dirty=true;}
 const stopPointer=()=>{target.force=0;dirty=true;};
 stage.addEventListener('pointermove',onPointer,opts);stage.addEventListener('pointerleave',stopPointer,opts);window.addEventListener('blur',stopPointer,opts);
 reduced.addEventListener('change',()=>{dirty=true;},opts);
 const observer=new ResizeObserver(()=>{readStickyTop();dirty=true;});observer.observe(stage);

 // Adaptive resolution: watch real frame intervals while drawing and step down if they stay slow.
 function trackFrame(ms){
  if(perf.warmup>0){perf.warmup--;return;}
  if(ms>250)return; // Tab switch, debugger pause and similar.
  perf.sum+=ms;perf.frames++;
  if(perf.frames<30)return;
  const avg=perf.sum/perf.frames;perf.sum=0;perf.frames=0;
  if(avg>SLOW_FRAME_MS&&quality<QUALITY_STEPS.length-1){quality++;perf.warmup=15;dirty=true;}
 }

 try{
 // The canvas only receives one full-screen tonemap pass, so it needs no MSAA or depth buffer.
 // All meshes are drawn into the offscreen HDR targets, which have their own depth buffers.
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});
 if(!gl)throw Error('WebGL 2 er ikke tilgjengelig.');
 if(!gl.getExtension('EXT_color_buffer_float'))throw Error('HDR-render targets er ikke tilgjengelige.');
 const maxSize=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
 const resources={programs:[],buffers:[],vaos:[]};let targets=[],W=0,H=0;
 function removeTarget(a){gl.deleteFramebuffer(a.f);gl.deleteTexture(a.t);if(a.rb)gl.deleteRenderbuffer(a.rb);}
 release=()=>{for(const a of targets)removeTarget(a);targets=[];for(const p of resources.programs)gl.deleteProgram(p);for(const b of resources.buffers)gl.deleteBuffer(b);for(const v of resources.vaos)gl.deleteVertexArray(v);resources.programs=[];resources.buffers=[];resources.vaos=[];};
 function compile(type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw Error(message);}return sh;}
 function program(v,f){const p=gl.createProgram();resources.programs.push(p);let vs,fs;try{vs=compile(gl.VERTEX_SHADER,v);fs=compile(gl.FRAGMENT_SHADER,f);gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}finally{if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);}}
 const programs={bg:program(fullVS,backgroundFS),final:program(fullVS,finalFS),depth:program(meshVS,depthFS),back:program(meshVS,backFS),front:program(meshVS,frontFS)};
 const locations=new Map();function loc(p,n){if(!locations.has(p))locations.set(p,new Map());const m=locations.get(p);if(!m.has(n))m.set(n,gl.getUniformLocation(p,n));return m.get(n);}
 const vf=(p,n,v)=>gl.uniform1f(loc(p,n),v),vi=(p,n,v)=>gl.uniform1i(loc(p,n),v),v2=(p,n,x,y)=>gl.uniform2f(loc(p,n),x,y);
 function tex(p,n,t,slot){gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,t);vi(p,n,slot);}

 // One vertex buffer for all layers, uploaded once per frame. Each layer has a VAO pointing at its slice.
 // The CPU-side arrays are allocated once and reused, so drawing produces no garbage.
 const vertexData=new Float32Array(LAYER_FLOATS*LAYERS.length);
 const meshes=LAYERS.map((_,i)=>({vertices:vertexData.subarray(i*LAYER_FLOATS,(i+1)*LAYER_FLOATS),indices:INDICES}));
 const quad=gl.createVertexArray(),vbo=gl.createBuffer(),ibo=gl.createBuffer();resources.vaos.push(quad);resources.buffers.push(vbo,ibo);
 gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,vertexData.byteLength,gl.DYNAMIC_DRAW);
 const layerVaos=LAYERS.map((_,i)=>{
  const vao=gl.createVertexArray();resources.vaos.push(vao);const base=i*LAYER_FLOATS*4;
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,base);
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,base+12);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);if(i===0)gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,INDICES,gl.STATIC_DRAW);
  return vao;
 });
 gl.bindVertexArray(null);

 function makeTarget(w,h,filter){const f=gl.createFramebuffer(),t=gl.createTexture(),rb=gl.createRenderbuffer();const a={f,t,rb};targets.push(a);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.HALF_FLOAT,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('HDR framebuffer er ikke komplett.');}
 function resize(){
  const cw=canvas.clientWidth,ch=canvas.clientHeight;
  let ratio=Math.min(devicePixelRatio||1,config.maxPixelRatio)*QUALITY_STEPS[quality];
  if(cw*ch*ratio*ratio>MAX_RENDER_PIXELS)ratio=Math.sqrt(MAX_RENDER_PIXELS/(cw*ch));
  let w=Math.max(2,Math.round(cw*ratio)),h=Math.max(2,Math.round(ch*ratio));
  if(w>maxSize||h>maxSize){const scale=maxSize/Math.max(w,h);w=Math.max(2,Math.round(w*scale));h=Math.max(2,Math.round(h*scale));}
  if(w===W&&h===H)return;
  for(const a of targets)removeTarget(a);targets=[];W=canvas.width=w;H=canvas.height=h;makeTarget(w,h,gl.LINEAR);makeTarget(w,h,gl.LINEAR);makeTarget(w,h,gl.NEAREST);
  backDirty=null; // New textures start cleared.
 }
 function bind(a){gl.bindFramebuffer(gl.FRAMEBUFFER,a?.f??null);gl.viewport(0,0,W,H);}
 function fullscreen(p,source){gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.useProgram(p);if(source)tex(p,'scene',source.t,0);gl.bindVertexArray(quad);gl.drawArrays(gl.TRIANGLES,0,3);}
 function drawMesh(p,aspect,face,vao,depthFunc=gl.LESS){gl.enable(gl.DEPTH_TEST);gl.depthFunc(depthFunc);gl.enable(gl.CULL_FACE);gl.cullFace(face);gl.useProgram(p);vf(p,'aspect',aspect);gl.bindVertexArray(vao);gl.drawElements(gl.TRIANGLES,INDICES.length,gl.UNSIGNED_SHORT,0);}
 // Copy a region of the scene into the other ping-pong target. A framebuffer blit is cheaper than a shader pass.
 function copyScene(from,to,r){gl.bindFramebuffer(gl.READ_FRAMEBUFFER,from.f);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,to.f);scissor(r);gl.blitFramebuffer(r.x0,r.y0,r.x1,r.y1,r.x0,r.y0,r.x1,r.y1,gl.COLOR_BUFFER_BIT,gl.NEAREST);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);} // Blits are clipped by the scissor test too.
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
 draw=(intro,p)=>{
  resize();const aspect=W/H;let [src,dst,back]=targets;bind(src);fullscreen(programs.bg,null);
  if(intro>.0001){
   for(let i=0;i<LAYERS.length;i++)geometry(LAYERS[i],aspect,clock,intro,p,pointer,config,meshes[i].vertices);
   fitGeometry(meshes,aspect,p);measureBoxes(aspect);full.x1=W;full.y1=H;
   gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferSubData(gl.ARRAY_BUFFER,0,vertexData);
   const f=programs.front;gl.enable(gl.SCISSOR_TEST);
   for(let i=0;i<LAYERS.length;i++){
    const layer=LAYERS[i],vao=layerVaos[i],box=boxes[i];
    // Back faces. Outside the previous layer's box the target is already empty, so clearing the
    // union of both boxes leaves the whole texture exactly as a full clear would.
    bind(back);const clearBox=union(backDirty,box);scissor(clearBox);gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    scissor(box);drawMesh(programs.back,aspect,gl.FRONT,vao);backDirty=box;
    // dst holds the scene from before the previous layer; it only differs from src inside that layer's box.
    // The first layer copies everything (dst still holds last frame).
    copyScene(src,dst,i===0?full:boxes[i-1]);
    bind(dst);scissor(box);gl.clear(gl.DEPTH_BUFFER_BIT);
    // Depth pre-pass: afterwards each pixel runs the expensive glass shader once, for the nearest surface only.
    gl.colorMask(false,false,false,false);drawMesh(programs.depth,aspect,gl.BACK,vao);gl.colorMask(true,true,true,true);
    gl.useProgram(f);tex(f,'scene',src.t,0);tex(f,'back',back.t,1);v2(f,'resolution',W,H);vf(f,'ior',layer.core?1.49:1.46+.008*(i%4));vf(f,'thickness',layer.d);vf(f,'lightMode',0);vf(f,'layerId',i);vf(f,'materialMode',2);vf(f,'fade',1);
    for(const key of ['blueStrength','goldStrength','punch','chromeStrength','gloss','glassClarity','dispersion'])vf(f,key,config[key]);
    drawMesh(f,aspect,gl.BACK,vao,gl.EQUAL);[src,dst]=[dst,src];
   }
   gl.disable(gl.SCISSOR_TEST);
  }
  bind(null);fullscreen(programs.final,src);
 };
 function contextLost(e){e.preventDefault();hasGL=false;draw=null;canvas.style.visibility='hidden';setMode('fallback');onStatus('WebGL-kontekst mistet. Last inn siden på nytt.');}
 canvas.addEventListener('webglcontextlost',contextLost,opts);hasGL=true;canvas.style.visibility='visible';setMode('webgl');onStatus('WebGL 2 · HDR Hybrid');
 }catch(e){release();draw=null;canvas.style.visibility='hidden';setMode('fallback');onStatus('Statisk fallback: '+(e.message||e));}

 function frame(now){
  if(disposed)return;raf=requestAnimationFrame(frame);
  const frameMs=now-prev,dt=Math.min(.05,Math.max(0,frameMs/1000));prev=now;
  const rect=hero.getBoundingClientRect(),h=stage.offsetHeight;if(!h)return;
  const metrics=scrollMetrics(h,config),p=clamp01((stickyTop-rect.top)/metrics.travel);
  if(Math.abs(p-lastProgress)>.0001||dirty){onProgress(p,metrics);lastProgress=p;}
  const still=reduced.matches;
  // The morph eases towards the scroll position instead of jumping with each wheel step.
  // Native scrolling and the cover section are untouched; only the rendered shape is smoothed.
  if(shown<0||still||!hasGL||config.scrollSmoothing<=0)shown=p;else{shown+=(p-shown)*(1-Math.exp(-Math.min(.25,frameMs/1000)*config.scrollSmoothing));if(Math.abs(p-shown)<.0002)shown=p;}
  const intro=still||!hasGL?1:Math.max(renderEase(elapsed/config.introDuration),renderEase(shown/.13));
  const titleOpacity=still?1:clamp01((intro-.25)/.75)*(1-renderEase(shown/.48));
  // Hidden hero links must not stay focusable. The raw scroll position counts too, so focus never lags behind.
  setInert(title,titleOpacity<.04||p>=.48||shown>=.48);setInert(cue,!still&&(p>=.20||shown>=.20));
  writeVar('--ga-title-opacity',titleOpacity.toFixed(3));writeVar('--ga-title-y',`${still?0:(-shown*38).toFixed(2)}px`);writeVar('--ga-cue-opacity',(still?1:intro*(1-renderEase(shown/.20))).toFixed(3));
  if(document.hidden||rect.bottom<=0||rect.top>=window.innerHeight||(p>=1&&shown>=1)){drewLastFrame=false;return;}
  if(!still){if(playing)clock+=dt*config.idleSpeed;if(!introHeld)elapsed+=dt;}
  for(const axis of ['x','y'])pointer[axis]+=(target[axis]-pointer[axis])*(1-Math.exp(-dt*10));pointer.force+=(target.force-pointer.force)*(1-Math.exp(-dt*7));if(still)pointer.force=0;
  const animating=!still&&(intro<1||(playing&&config.idleSpeed>0&&config.idleAmount>0)||pointer.force>.001||target.force>0);
  let drew=false;
  if(draw&&(animating||dirty||shown!==lastDrawProgress)){
   try{draw(intro,still?0:shown);lastDrawProgress=shown;drew=true;}
   catch(e){draw=null;hasGL=false;canvas.style.visibility='hidden';setMode('fallback');release();onStatus('Statisk fallback: '+(e.message||e));}
  }
  // Only consecutive drawn frames say anything about rendering cost.
  if(drew&&drewLastFrame)trackFrame(frameMs);
  drewLastFrame=drew;dirty=false;
 }
 raf=requestAnimationFrame(frame);
 return {setConfig,seek,replay(){introHeld=false;elapsed=0;clock=0;dirty=true;seek(0);},startIntro(){if(!introHeld)return;introHeld=false;elapsed=0;dirty=true;},setPlaying(value){playing=Boolean(value);dirty=true;},dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);events.abort();observer.disconnect();release();}};
}
