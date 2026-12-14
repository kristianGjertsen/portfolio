import {geometry,fitGeometry,LAYERS,INDICES} from './geometry.js';
import {fullVS,meshVS,backFS,backgroundFS,copyFS,finalFS,frontFS} from './shaders.js';
import {normalizeConfig,scrollMetrics,clamp01} from './config.js';
const renderEase=x=>{x=clamp01(x);return x*x*(3-2*x)};
/** Browser-only renderer. No React state updates per animation frame. */
export function mountGlassArc({canvas,stage,hero,config:initialConfig,holdIntro=false,onProgress=()=>{},onStatus=()=>{}}){
 let config=normalizeConfig(initialConfig),disposed=false,introHeld=Boolean(holdIntro),stickyTop=0,raf=0,clock=0,elapsed=0,playing=true,prev=performance.now(),lastProgress=-1,dirty=true;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),events=new AbortController(),opts={signal:events.signal};
 const pointer={x:-20,y:-20,force:0},target={...pointer};
 let draw=null,release=()=>{},hasGL=false;
 const title=stage.querySelector('.ga-title'),cue=stage.querySelector('.ga-cue');
 // The stage may stick below a site header (CSS --ga-offset-top). Progress starts when the stage sticks.
 const readStickyTop=()=>{stickyTop=parseFloat(getComputedStyle(stage).top)||0;};readStickyTop();
 const setMode=mode=>{stage.dataset.gaMode=mode;};
 function seek(progress){const top=hero.getBoundingClientRect().top+window.scrollY-stickyTop;window.scrollTo({top:top+scrollMetrics(stage.offsetHeight,config).travel*clamp01(progress),behavior:'instant'});}
 function setConfig(next){config=normalizeConfig(next);hero.style.setProperty('--ga-travel',`calc(var(--ga-stage-height) * ${config.scrollLength/100})`);dirty=true;}
 setConfig(config);
 function onPointer(e){if(e.pointerType==='touch'||e.target.closest?.('[data-ga-controls]')){target.force=0;return;}const r=stage.getBoundingClientRect();target.x=(e.clientX-r.left-r.width*.5)/r.height;target.y=(r.height*.5-(e.clientY-r.top))/r.height;if(!target.force){pointer.x=target.x;pointer.y=target.y;}target.force=1;dirty=true;}
 const stopPointer=()=>{target.force=0;dirty=true;};
 stage.addEventListener('pointermove',onPointer,opts);stage.addEventListener('pointerleave',stopPointer,opts);window.addEventListener('blur',stopPointer,opts);
 reduced.addEventListener('change',()=>{dirty=true;},opts);
 const observer=new ResizeObserver(()=>{readStickyTop();dirty=true;});observer.observe(stage);
 try{const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true,preserveDrawingBuffer:false});
 if(!gl)throw Error('WebGL 2 er ikke tilgjengelig.');
 if(!gl.getExtension('EXT_color_buffer_float'))throw Error('HDR-render targets er ikke tilgjengelige.');
 const resources={programs:[],buffers:[],vaos:[]};let targets=[],W=0,H=0;
 function removeTarget(a){gl.deleteFramebuffer(a.f);gl.deleteTexture(a.t);if(a.rb)gl.deleteRenderbuffer(a.rb);}
 release=()=>{for(const a of targets)removeTarget(a);targets=[];for(const p of resources.programs)gl.deleteProgram(p);for(const b of resources.buffers)gl.deleteBuffer(b);for(const v of resources.vaos)gl.deleteVertexArray(v);resources.programs=[];resources.buffers=[];resources.vaos=[];};
 function compile(type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw Error(message);}return sh;}
 function program(v,f){const p=gl.createProgram();resources.programs.push(p);let vs,fs;try{vs=compile(gl.VERTEX_SHADER,v);fs=compile(gl.FRAGMENT_SHADER,f);gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}finally{if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);}}
 const programs={bg:program(fullVS,backgroundFS),copy:program(fullVS,copyFS),final:program(fullVS,finalFS),back:program(meshVS,backFS),front:program(meshVS,frontFS)};
 const locations=new Map();function loc(p,n){if(!locations.has(p))locations.set(p,new Map());const m=locations.get(p);if(!m.has(n))m.set(n,gl.getUniformLocation(p,n));return m.get(n);}
 const vf=(p,n,v)=>gl.uniform1f(loc(p,n),v),vi=(p,n,v)=>gl.uniform1i(loc(p,n),v),v2=(p,n,x,y)=>gl.uniform2f(loc(p,n),x,y);
 function tex(p,n,t,slot){gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,t);vi(p,n,slot);}
 const quad=gl.createVertexArray(),mesh=gl.createVertexArray(),vbo=gl.createBuffer(),ibo=gl.createBuffer();resources.vaos.push(quad,mesh);resources.buffers.push(vbo,ibo);
 gl.bindVertexArray(mesh);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,INDICES,gl.STATIC_DRAW);gl.bindVertexArray(null);
 function makeTarget(w,h,filter){const f=gl.createFramebuffer(),t=gl.createTexture(),rb=gl.createRenderbuffer();const a={f,t,rb};targets.push(a);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.HALF_FLOAT,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('HDR framebuffer er ikke komplett.');}
 function resize(){let w=Math.max(2,Math.round(canvas.clientWidth*(devicePixelRatio||1))),h=Math.max(2,Math.round(canvas.clientHeight*(devicePixelRatio||1)));const max=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));if(w>max||h>max){const scale=max/Math.max(w,h);w=Math.max(2,Math.round(w*scale));h=Math.max(2,Math.round(h*scale));}if(w===W&&h===H)return;for(const a of targets)removeTarget(a);targets=[];W=canvas.width=w;H=canvas.height=h;makeTarget(w,h,gl.LINEAR);makeTarget(w,h,gl.LINEAR);makeTarget(w,h,gl.NEAREST);}
 function bind(a){gl.bindFramebuffer(gl.FRAMEBUFFER,a?.f??null);gl.viewport(0,0,W,H);}
 function fullscreen(p,source){gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.useProgram(p);if(source)tex(p,'scene',source.t,0);gl.bindVertexArray(quad);gl.drawArrays(gl.TRIANGLES,0,3);}
 function drawMesh(p,aspect,face){gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.enable(gl.CULL_FACE);gl.cullFace(face);gl.useProgram(p);vf(p,'aspect',aspect);gl.bindVertexArray(mesh);gl.drawElements(gl.TRIANGLES,INDICES.length,gl.UNSIGNED_SHORT,0);}
 draw=(intro,p)=>{resize();const aspect=W/H;let [src,dst,back]=targets;bind(src);fullscreen(programs.bg,null);
 if(intro>.0001){const meshes=fitGeometry(LAYERS.map(layer=>geometry(layer,aspect,clock,intro,p,pointer,config)),aspect,p);
 for(let i=0;i<LAYERS.length;i++){const layer=LAYERS[i];gl.bindVertexArray(mesh);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,meshes[i].vertices,gl.DYNAMIC_DRAW);
 bind(back);gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);drawMesh(programs.back,aspect,gl.FRONT);
 bind(dst);fullscreen(programs.copy,src);gl.clear(gl.DEPTH_BUFFER_BIT);const f=programs.front;gl.useProgram(f);tex(f,'scene',src.t,0);tex(f,'back',back.t,1);v2(f,'resolution',W,H);vf(f,'ior',layer.core?1.49:1.46+.008*(i%4));vf(f,'thickness',layer.d);vf(f,'lightMode',0);vf(f,'layerId',i);vf(f,'materialMode',2);vf(f,'fade',1);for(const key of ['blueStrength','goldStrength','punch','chromeStrength','gloss','glassClarity','dispersion'])vf(f,key,config[key]);drawMesh(f,aspect,gl.BACK);[src,dst]=[dst,src];}}
 bind(null);fullscreen(programs.final,src);};
 function contextLost(e){e.preventDefault();hasGL=false;draw=null;canvas.style.visibility='hidden';setMode('fallback');onStatus('WebGL-kontekst mistet. Last inn siden på nytt.');}
 canvas.addEventListener('webglcontextlost',contextLost,opts);hasGL=true;canvas.style.visibility='visible';setMode('webgl');onStatus('WebGL 2 · HDR Hybrid');
 }catch(e){release();draw=null;canvas.style.visibility='hidden';setMode('fallback');onStatus('Statisk fallback: '+(e.message||e));}
 function frame(now){if(disposed)return;raf=requestAnimationFrame(frame);const dt=Math.min(.05,Math.max(0,(now-prev)/1000));prev=now;const rect=hero.getBoundingClientRect(),h=stage.offsetHeight;if(!h)return;
 const metrics=scrollMetrics(h,config),p=clamp01((stickyTop-rect.top)/metrics.travel);if(Math.abs(p-lastProgress)>.0001||dirty){onProgress(p,metrics);lastProgress=p;}
 const still=reduced.matches;const intro=still||!hasGL?1:Math.max(renderEase(elapsed/config.introDuration),renderEase(p/.13));
 const titleOpacity=still?1:clamp01((intro-.25)/.75)*(1-renderEase(p/.48));
 if(title)title.inert=titleOpacity<.04||p>=.48; if(cue)cue.inert=!still&&p>=.20;
 stage.style.setProperty('--ga-title-opacity',String(titleOpacity));stage.style.setProperty('--ga-title-y',`${still?0:-p*38}px`);stage.style.setProperty('--ga-cue-opacity',String(still?1:intro*(1-renderEase(p/.20))));
 if(document.hidden||rect.bottom<=0||rect.top>=window.innerHeight||p>=1){return;}
 if(!still){if(playing)clock+=dt*config.idleSpeed;if(!introHeld)elapsed+=dt;}
 for(const axis of ['x','y'])pointer[axis]+=(target[axis]-pointer[axis])*(1-Math.exp(-dt*10));pointer.force+=(target.force-pointer.force)*(1-Math.exp(-dt*7));if(still)pointer.force=0;
 const animating=!still&&(intro<1||(playing&&config.idleSpeed>0&&config.idleAmount>0)||pointer.force>.001||target.force>0);
 if(draw&&(animating||dirty||p!==lastDrawProgress)){try{draw(intro,still?0:p);lastDrawProgress=p;}catch(e){draw=null;hasGL=false;canvas.style.visibility='hidden';setMode('fallback');release();onStatus('Statisk fallback: '+(e.message||e));}}
 dirty=false;
 }
 let lastDrawProgress=-1;raf=requestAnimationFrame(frame);
 return {setConfig,seek,replay(){introHeld=false;elapsed=0;clock=0;dirty=true;seek(0);},startIntro(){if(!introHeld)return;introHeld=false;elapsed=0;dirty=true;},setPlaying(value){playing=Boolean(value);dirty=true;},dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);events.abort();observer.disconnect();release();}};
}
