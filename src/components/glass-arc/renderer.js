import {geometry,connectedGeometry,connectedSeamX,blueBoost,LAYERS,INDICES,LAYER_FLOATS,CONNECTED_INDICES,CONNECTED_LAYER_FLOATS} from './geometry.js';
import {fullVS,meshVS,depthFS,backFS,backgroundFS,finalFS,frontFS,copyFS,resampleFS,fxaaFS} from './shaders.js';
import {normalizeConfig} from './config.js';
import {ribbonGeometry,travelDistance,RIBBON_FLOATS,RIBBON_INDICES} from './ribbon.js';

const MAX_INTERNAL_PIXELS=8.3e6;

const MAX_MSAA_SAMPLES_TOTAL=21e6;

const QUALITY_STEPS=[1,.85,.72,.6,.5,.42,.35];

const MIN_ADAPTIVE_RATIO=.75;

const TARGET_FRAME_MS=16.7,SLOW_FRAME_MS=18,FAST_FRAME_MS=17.4;

const PERF_WINDOW=16,PERF_WARMUP=8,STEP_UP_DELAY_MS=12000;

const PERF_TRIM=2;

const VERTEX_RING=3;

const RESOLUTION_KEYS=['maxPixelRatio','supersampling','msaaSamples','adaptiveResolution'];
const clamp01=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp01(x);return x*x*(3-2*x);};

export function mountGlassArc({canvas,stage,config:initialConfig,holdIntro=false,connectedPreview=false,routeBackground=false,onFrame=()=>{},onStatus=()=>{},onStats=()=>{}}){
 const meshIndices=routeBackground?RIBBON_INDICES:connectedPreview?CONNECTED_INDICES:INDICES,layerFloats=routeBackground?RIBBON_FLOATS:connectedPreview?CONNECTED_LAYER_FLOATS:LAYER_FLOATS;
 let travel={orientation:initialConfig?.orientation===-1?-1:1,direction:0,progress:0},cameraX=0;
 let config=normalizeConfig(initialConfig),disposed=false,introHeld=Boolean(holdIntro),raf=0,clock=0,elapsed=0,intro=0,playing=true,prev=performance.now(),dirty=true;
 let drewLastFrame=false;

 let quality=0,lastStepDown=-Infinity,configuredRatio=1;const perf={warmup:PERF_WARMUP*2,times:new Float64Array(PERF_WINDOW),frames:0,fastWindows:0};
 const stats={fps:0,lastReport:0};
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),events=new AbortController(),opts={signal:events.signal};
 let draw=null,release=()=>{},hasGL=false,describe=()=>'';
 const pointer={x:0,y:0,force:0,trail:Array.from({length:8},()=>({x:0,y:0,force:0}))},target={x:0,y:0,force:0};
 const setMode=mode=>{stage.dataset.gaMode=mode;};
 function setConfig(next){
  const before=config;config=normalizeConfig(next);
  if(RESOLUTION_KEYS.some(k=>config[k]!==before[k])){quality=0;perf.warmup=PERF_WARMUP*2;perf.frames=0;perf.fastWindows=0;}
  dirty=true;
 }
 setConfig(config);
 function stopPointer(){target.force=0;dirty=true;}
 function onPointer(event){
  if(event.pointerType==='touch'||reduced.matches){stopPointer();return;}
  const rect=stage.getBoundingClientRect();if(!rect.height)return;
  target.x=(event.clientX-rect.left-rect.width*.5)/rect.height;
  target.y=(rect.height*.5-(event.clientY-rect.top))/rect.height;
  if(!target.force&&!pointer.force){pointer.x=target.x;pointer.y=target.y;for(const p of pointer.trail){p.x=target.x;p.y=target.y;p.force=0;}}
  target.force=1;dirty=true;
 }
 stage.addEventListener('pointermove',onPointer,opts);
 stage.addEventListener('pointerleave',stopPointer,opts);
 stage.addEventListener('pointercancel',stopPointer,opts);
 window.addEventListener('blur',stopPointer,opts);
 reduced.addEventListener('change',()=>{stopPointer();pointer.force=0;},opts);
 const observer=new ResizeObserver(()=>{dirty=true;});observer.observe(stage);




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
  if(ms<=0||ms>250)return;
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

 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});
 if(!gl)throw Error('WebGL 2 er ikke tilgjengelig.');
 if(!gl.getExtension('EXT_color_buffer_float'))throw Error('HDR-render targets er ikke tilgjengelige.');
 const maxSize=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
 const supportedSamples=[...(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)||[])].sort((a,b)=>b-a);
 const resources={programs:[],buffers:[],vaos:[]};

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



 const vertexData=new Float32Array(layerFloats*LAYERS.length);
 const meshes=LAYERS.map((_,i)=>({vertices:vertexData.subarray(i*layerFloats,(i+1)*layerFloats),indices:meshIndices}));
 const quad=gl.createVertexArray(),ibo=gl.createBuffer();resources.vaos.push(quad);resources.buffers.push(ibo);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,meshIndices,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null);
 const vertexRing=Array.from({length:VERTEX_RING},()=>{
  const vbo=gl.createBuffer();resources.buffers.push(vbo);
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,vertexData.byteLength,gl.DYNAMIC_DRAW);
  const vaos=LAYERS.map((_,i)=>{
   const vao=gl.createVertexArray();resources.vaos.push(vao);const base=i*layerFloats*4;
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

 function pickSamples(requested){if(requested<2||msaaFailed||!supportedSamples.length)return 0;return supportedSamples.find(n=>n<=requested)??supportedSamples[supportedSamples.length-1];}

 function resize(){
  const cw=canvas.clientWidth,ch=canvas.clientHeight,dpr=devicePixelRatio||1;

  let ow=Math.max(2,Math.round(cw*dpr)),oh=Math.max(2,Math.round(ch*dpr));
  if(ow>maxSize||oh>maxSize){const k=maxSize/Math.max(ow,oh);ow=Math.max(2,Math.round(ow*k));oh=Math.max(2,Math.round(oh*k));}
  const n=pickSamples(config.msaaSamples);

  let ratio=configuredRatio=baseRatio(n);capped=ratio<Math.min(dpr,config.maxPixelRatio)*config.supersampling;
  if(config.adaptiveResolution)ratio*=QUALITY_STEPS[quality];
  let w=Math.max(2,Math.round(cw*ratio)),h=Math.max(2,Math.round(ch*ratio));
  if(w>maxSize||h>maxSize){const k=maxSize/Math.max(w,h);w=Math.max(2,Math.round(w*k));h=Math.max(2,Math.round(h*k));capped=true;}
  const needInter=(w!==ow||h!==oh)&&config.resampleFilter>=.5,needLdr=config.fxaa>=.5;
  const key=[w,h,ow,oh,n,needInter,needLdr].join();
  if(key===layoutKey)return;
  layoutKey=key;removeTargets();W=w;H=h;OW=canvas.width=ow;OH=canvas.height=oh;

  scene=[makeTexture(w,h,{depth:!n}),makeTexture(w,h,{depth:!n}),makeBackTarget(w,h)];
  samples=0;
  if(n){msaa=makeMultisample(w,h,n);if(msaa)samples=n;else{msaaFailed=true;layoutKey='';resize();return;}}
  if(needInter)inter=makeTexture(ow,h);
  if(needLdr)ldr=makeTexture(ow,oh,{format:gl.RGBA8,type:gl.UNSIGNED_BYTE});
  backDirty=null;
 }
 function bindTo(f,w,h){gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.viewport(0,0,w,h);}
 const bind=a=>bindTo(a?a.f:null,W,H);
 function fullscreen(p,source){gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.useProgram(p);if(source)tex(p,'scene',source.t,0);gl.bindVertexArray(quad);gl.drawArrays(gl.TRIANGLES,0,3);}
 function drawMesh(p,aspect,face,vao,depthFunc=gl.LESS){gl.enable(gl.DEPTH_TEST);gl.depthFunc(depthFunc);gl.enable(gl.CULL_FACE);gl.cullFace(face);gl.useProgram(p);vf(p,'aspect',aspect);vf(p,'cameraX',cameraX);gl.bindVertexArray(vao);gl.drawElements(gl.TRIANGLES,meshIndices.length,gl.UNSIGNED_SHORT,0);}

 function blit(fromF,toF,r){gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fromF);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,toF);scissor(r);gl.blitFramebuffer(r.x0,r.y0,r.x1,r.y1,r.x0,r.y0,r.x1,r.y1,gl.COLOR_BUFFER_BIT,gl.NEAREST);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);}

 const boxes=LAYERS.map(()=>({x0:0,y0:0,x1:0,y1:0})),full={x0:0,y0:0,x1:0,y1:0};let backDirty=null;
 function measureBoxes(aspect){
  for(let i=0;i<LAYERS.length;i++){
   const v=meshes[i].vertices,b=boxes[i];let lx=Infinity,hx=-Infinity,ly=Infinity,hy=-Infinity;
   for(let k=0;k<v.length;k+=6){const x=v[k]-cameraX,y=v[k+1];if(x<lx)lx=x;if(x>hx)hx=x;if(y<ly)ly=y;if(y>hy)hy=y;}
   b.x0=Math.max(0,Math.floor((lx/aspect+.5)*W)-2);b.x1=Math.min(W,Math.ceil((hx/aspect+.5)*W)+2);
   b.y0=Math.max(0,Math.floor((ly+.5)*H)-2);b.y1=Math.min(H,Math.ceil((hy+.5)*H)+2);
   if(b.x1<b.x0)b.x1=b.x0;if(b.y1<b.y0)b.y1=b.y0;
  }
 }
 const union=(a,b)=>a?{x0:Math.min(a.x0,b.x0),y0:Math.min(a.y0,b.y0),x1:Math.max(a.x1,b.x1),y1:Math.max(a.y1,b.y1)}:b;
 const scissor=r=>gl.scissor(r.x0,r.y0,r.x1-r.x0,r.y1-r.y0);

 function present(src){
  const ldrOut=config.fxaa>=.5&&ldr,out=ldrOut?ldr.f:null;
  if(W===OW&&H===OH||!inter){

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

 draw=()=>{
  resize();const aspect=W/H;let [src,dst,back]=scene;setBackFilter(back);bind(src);fullscreen(programs.bg,null);
  const previewScale=connectedPreview?.9*aspect/(2.9*Math.max(aspect,1.7)):1;
  cameraX=routeBackground&&travel.direction?travelDistance(aspect,travel.orientation,travel.direction)*travel.progress:0;
  if(!introHeld&&intro>.0001){
   if(routeBackground){
    const cfg={...config,orientation:travel.orientation};
    const worldPointer={...pointer,x:pointer.x+cameraX,trail:pointer.trail.map(p=>({...p,x:p.x+cameraX}))};
    for(let i=0;i<LAYERS.length;i++)ribbonGeometry(LAYERS[i],aspect,clock,cfg,meshes[i].vertices,worldPointer);
   }else if(connectedPreview){
    // Static framing for the isolated geometry preview; no camera animation.
    const origin=connectedSeamX(aspect,clock,config);
    const worldPointer={...pointer,x:pointer.x/previewScale+origin,y:pointer.y/previewScale,
     trail:pointer.trail.map(p=>({...p,x:p.x/previewScale+origin,y:p.y/previewScale}))};
    for(let i=0;i<LAYERS.length;i++){
     const v=connectedGeometry(LAYERS[i],aspect,clock,config,meshes[i].vertices,worldPointer).vertices;
     for(let at=0;at<v.length;at+=6){v[at]=(v[at]-origin)*previewScale;v[at+1]*=previewScale;v[at+2]*=previewScale;}
    }
   }else for(let i=0;i<LAYERS.length;i++)geometry(LAYERS[i],aspect,clock,config,meshes[i].vertices,pointer,intro);
   measureBoxes(aspect);full.x1=W;full.y1=H;
   const slot=vertexRing[ringSlot];ringSlot=(ringSlot+1)%VERTEX_RING;
   gl.bindBuffer(gl.ARRAY_BUFFER,slot.vbo);gl.bufferSubData(gl.ARRAY_BUFFER,0,vertexData);
   const f=programs.front;gl.enable(gl.SCISSOR_TEST);let previousBox=full;
   for(let i=0;i<LAYERS.length;i++){
    const layer=LAYERS[i],vao=slot.vaos[i],box=boxes[i];
    if(box.x1<=box.x0||box.y1<=box.y0)continue;

    bind(back);const clearBox=union(backDirty,box);scissor(clearBox);gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    scissor(box);drawMesh(programs.back,aspect,gl.FRONT,vao);backDirty=box;

    blit(src.f,dst.f,previousBox);

    if(msaa){bind(msaa);scissor(box);fullscreen(programs.copy,src);}else{bind(dst);scissor(box);}
    gl.clear(gl.DEPTH_BUFFER_BIT);

    gl.colorMask(false,false,false,false);drawMesh(programs.depth,aspect,gl.BACK,vao);gl.colorMask(true,true,true,true);
    gl.useProgram(f);tex(f,'scene',src.t,0);tex(f,'back',back.t,1);tex(f,'backDepth',back.depthTex,2);v2(f,'resolution',W,H);vf(f,'ior',layer.core?1.49:1.46+.008*(i%4));vf(f,'thickness',layer.d*previewScale);vf(f,'lightMode',0);vf(f,'layerId',i);vf(f,'materialMode',2);vf(f,'fade',routeBackground?intro:1);
    vf(f,'blueStrength',config.blueStrength*blueBoost(aspect));
    for(const key of ['goldStrength','punch','chromeStrength','gloss','glassClarity','dispersion','specularAA','backFilter'])vf(f,key,config[key]);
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

  if(document.hidden){drewLastFrame=false;return;}
  const rect=stage.getBoundingClientRect();
  if(!stage.offsetHeight||rect.bottom<=0||rect.top>=window.innerHeight){drewLastFrame=false;return;}

  const still=reduced.matches;
  if(!still&&!introHeld&&intro<1)elapsed+=dt;
  const introRunning=!still&&!introHeld&&intro<1;
  intro=still||!hasGL?1:ease(elapsed/config.introDuration);
  const animating=playing&&!still&&!introHeld&&config.idleSpeed>0&&config.idleAmount>0;
  if(animating)clock+=dt*config.idleSpeed;
  const interacting=pointer.force>0||target.force>0||(config.mouseMode!==0&&pointer.trail.some(p=>p.force>.0001));
  for(const axis of ['x','y'])pointer[axis]+=(target[axis]-pointer[axis])*(1-Math.exp(-dt*10));
  pointer.force+=(target.force-pointer.force)*(1-Math.exp(-dt*7));
  if(reduced.matches||(!target.force&&pointer.force<.0001))pointer.force=0;
  for(let i=0;i<pointer.trail.length;i++){const p=pointer.trail[i],lead=i?pointer.trail[i-1]:pointer;const a=1-Math.exp(-dt*18);p.x+=(lead.x-p.x)*a;p.y+=(lead.y-p.y)*a;p.force+=(lead.force-p.force)*a;if(reduced.matches)p.force=0;}
  // Page content and camera advance on this same animation frame, including
  // fallback mode. The idle clock never resets when a route changes.
  onFrame(now);
  let drew=false;
  if(draw&&(animating||introRunning||interacting||dirty)){
   try{draw();drew=true;}
   catch(e){draw=null;hasGL=false;canvas.style.visibility='hidden';setMode('fallback');release();onStatus('Statisk fallback: '+(e.message||e));}
  }

  if(drew&&drewLastFrame)trackFrame(frameMs,now);
  drewLastFrame=drew;dirty=false;
  if(hasGL&&now-stats.lastReport>500){stats.lastReport=now;onStats(describe());}
 }
 raf=requestAnimationFrame(frame);
 return {setConfig,setTravel(next){travel={...next};dirty=true;},setPlaying(value){playing=Boolean(value);dirty=true;},startIntro(){if(!introHeld)return;introHeld=false;elapsed=0;dirty=true;},replay(){introHeld=false;elapsed=0;intro=0;dirty=true;},dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);events.abort();observer.disconnect();release();}};
}
