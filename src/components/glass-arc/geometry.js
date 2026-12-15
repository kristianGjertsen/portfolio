import {coverageFromProgress} from './config.js';
import {storyPoint,storyDrift,storyOpening} from './composition.js';
export const S=224,K=64;
const TAU=Math.PI*2,DEG=Math.PI/180;
export const INDICES=new Uint16Array(S*K*6);
for(let i=0,k=0;i<S;i++)for(let j=0;j<K;j++){const a=i*(K+1)+j,b=a+K+1;INDICES.set([a,a+1,b,a+1,b+1,b],k);k+=6;}
/**
 * The five glass layers, back to front. `sep` describes how each layer peels away while scrolling:
 * angle   direction of travel in degrees (0 = right, 90 = up), before the spread-direction tilt
 * speed   share of the full travel distance
 * arc     how much the direction turns while the layer travels (radians), so the path is curved
 * rotate  in-plane rotation around `pivot` (radians) and extra twist along the ribbon
 * bend    bow along the ribbon's normal, in stage heights
 * lead    0: the left end peels first, 1: the right end peels first
 * pivot   position along the ribbon (0–1) the layer rotates around
 * order   share of the layer-delay slider this layer waits before it starts
 * lift    how strongly the incoming section pushes the layer upwards
 * phase   phase of the organic wobble
 */
export const LAYERS=[
 {w:.78,d:.013,offset:-.42,z:-.150,phase:1.4,sep:{angle:152,speed:.92,arc:.50,rotate:-.20,bend:.10,lead:0,pivot:.78,order:.25,lift:.90,phase:.7}},
 {w:.96,d:.017,offset:-.15,z:-.084,phase:.8,sep:{angle:124,speed:.66,arc:.34,rotate:-.11,bend:-.07,lead:0,pivot:.70,order:.60,lift:.70,phase:2.1}},
 {w:1.08,d:.060,offset:.02,z:-.020,phase:.2,core:true,sep:{angle:94,speed:.42,arc:-.18,rotate:.05,bend:.05,lead:1,pivot:.50,order:1,lift:.50,phase:3.6}},
 {w:.94,d:.015,offset:.20,z:.067,phase:3.0,sep:{angle:60,speed:.74,arc:-.38,rotate:.12,bend:-.08,lead:1,pivot:.30,order:.45,lift:.75,phase:4.4}},
 {w:.68,d:.012,offset:.50,z:.130,phase:4.8,sep:{angle:34,speed:.98,arc:-.55,rotate:.21,bend:.11,lead:1,pivot:.22,order:0,lift:.95,phase:5.5}},
];
/** Floats per layer mesh: (S+1)*(K+1) vertices, position + normal. */
export const LAYER_FLOATS=(S+1)*(K+1)*6;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,ease=x=>{x=clamp(x);return x*x*(3-2*x)};
/** Full separation travel in stage heights (before speed and strength). */
const TRAVEL=.75;
/** Share of a layer's own progress over which the peel runs from its leading to its trailing end. */
const PEEL=.35;
/** Offsets on the inside of a bend start to be compressed at FOLD_SOFT·radius and never reach FOLD_MAX·radius. */
const FOLD_SOFT=.35,FOLD_MAX=.7;
function bez(a,b,c,d,t){let q=1-t;return q*q*q*a+3*q*q*t*b+3*q*t*t*c+t*t*t*d;}
// Control points (x across the stage, y down from the top), three cubic segments. The last segment eases
// down to the right edge after the crest instead of leaving through the top-right corner.
const basePoints=[[-.15,.83],[.04,.88],[.19,.80],[.30,.59],[.42,.36],[.51,.075],[.64,.13],[.80,.198],[.95,.31],[1.15,.27]];
const BX=basePoints.map(p=>p[0]),BY=basePoints.map(p=>p[1]);

function original(t,aspect,time,cfg){
 let seg=Math.min(2,Math.floor(t*3)),k=t*3-seg,j=seg*3;
 let x=(bez(BX[j],BX[j+1],BX[j+2],BX[j+3],k)-.5)*aspect;
 let y=.5-bez(BY[j],BY[j+1],BY[j+2],BY[j+3],k);
 const motion=Math.sin(Math.PI*t);y+=.010*Math.sin(t*9-time*.8)*motion*cfg.idleAmount;x+=.006*Math.sin(t*7+time*.55)*motion*cfg.idleAmount;
 return [x,y,.030*Math.sin(t*TAU+time*.28)*cfg.idleAmount];
}
/** Overall separation progress 0–1 for a scroll progress, from the start/end sliders. */
export function separationProgress(p,cfg){
 const start=cfg.separationStart,end=Math.max(start+.05,cfg.separationEnd);
 return clamp((p-start)/(end-start));
}
/** The shared ribbon centreline: the hero curve plus idle motion and the pointer, which fades out while the layers separate. */
export function curve(t,aspect,time,ptr,cfg,mouse=1,story=null){
 const o=original(t,aspect,time,cfg);let [x,y,z]=o;
 if(story?.weight){const q=storyPoint(t,aspect,time,cfg,story);x=mix(x,q.x,story.weight);y=mix(y,q.y,story.weight);z=mix(z,q.z,story.weight);}
 if(ptr&&ptr.force){const dx=ptr.x-x,dy=ptr.y-y,f=Math.exp(-(dx*dx+dy*dy)/(cfg.mouseRadius*cfg.mouseRadius))*ptr.force*cfg.mouseStrength*mouse;x+=dx*f*.48;y+=dy*f*.48;z+=.018*f;}
 return [x,y,z];
}

// Cross-section tables: depend only on j and on whether the layer is the core.
function sectionTable(core){
 const T={q:new Float64Array(K+1),r:new Float64Array(K+1),q57:new Float64Array(K+1),half:new Float64Array(K+1),s37:new Float64Array(K+1),c37:new Float64Array(K+1)};
 for(let j=0;j<=K;j++){
  const theta=TAU*j/K,co=Math.cos(theta),si=Math.sin(theta);
  const q=Math.sign(co)*Math.pow(Math.abs(co),core?.88:.72),r=Math.sign(si)*Math.pow(Math.abs(si),core?.93:.76);
  T.q[j]=q;T.r[j]=r;T.q57[j]=.57*(q*q-.30);T.half[j]=Math.sin(Math.PI*(q+1)*.5);T.s37[j]=Math.sin(q*3.7);T.c37[j]=Math.cos(q*3.7);
 }
 return T;
}
const SECTION={core:sectionTable(true),blade:sectionTable(false)};

// Centreline data shared by all five layers of one frame (it does not depend on the layer).
const line={key:[],t:new Float64Array(S+1),x:new Float64Array(S+1),y:new Float64Array(S+1),z:new Float64Array(S+1),nx:new Float64Array(S+1),ny:new Float64Array(S+1),w:new Float64Array(S+1),tip:new Float64Array(S+1),twist:new Float64Array(S+1),g:0};
function centreline(aspect,time,intro,p,ptr,cfg,story){
 const key=[aspect,time,intro,p,ptr?ptr.x:0,ptr?ptr.y:0,ptr?ptr.force:0,cfg,story];
 if(key.every((v,i)=>v===line.key[i]))return line;
 line.key=key;
 const g=separationProgress(p,cfg),mouse=mix(1,cfg.separationMouse,ease(g)),lim=Math.max(.00001,intro);line.g=g;
 for(let i=0;i<=S;i++){
  const t=i/S*lim,c=curve(t,aspect,time,ptr,cfg,mouse,story);
  const a=curve(Math.max(0,t-.0008),aspect,time,ptr,cfg,mouse,story),b=curve(Math.min(1,t+.0008),aspect,time,ptr,cfg,mouse,story);
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.sqrt(dx*dx+dy*dy)||1;
  line.t[i]=t;line.x[i]=c[0];line.y[i]=c[1];line.z[i]=c[2];line.nx[i]=-dy/len;line.ny[i]=dx/len;
  line.w[i]=(.070+.056*Math.pow(Math.sin(Math.PI*t),.88)+.025*Math.sin(t*TAU*1.2+.55)+.011*Math.sin(t*TAU*2.3+1.2))*cfg.ribbonWidth;
  if(story?.weight)line.w[i]*=mix(1,storyPoint(t,aspect,time,cfg,story).width,story.weight);
  // Smoothly rounded leading tip while the intro draws the ribbon, tapered ends afterwards.
  line.tip[i]=Math.max(.0008,intro<.99999?Math.sqrt(clamp((lim-t)/.042)):Math.max(.012,Math.sqrt(clamp(Math.min(t,1-t)/.055))));
  line.twist[i]=.53*Math.sin(t*TAU*1.25-.5)+.32*Math.sin(t*TAU*2.1+.8)+.09*Math.sin(t*TAU+time*.5)*cfg.idleAmount;
 }
 return line;
}

// Per-layer scratch: the separated centreline of the layer currently being built.
const sep={x:new Float64Array(S+1),y:new Float64Array(S+1),z:new Float64Array(S+1),nx:new Float64Array(S+1),ny:new Float64Array(S+1),twist:new Float64Array(S+1),kPos:new Float64Array(S+1),kNeg:new Float64Array(S+1)};
const wrap=a=>a-TAU*Math.round(a/TAU);
const bendTurn=new Float64Array(S+1),bendK=new Float64Array(S+1),smoothed=new Float64Array(S+1),TURN_RADIUS=10;
/** In-place moving average over ±r rows, clamped at the ends. Exactly zero input stays exactly zero. */
function smooth(a,r){
 let sum=0;for(let k=-r;k<=r;k++)sum+=a[clamp(k,0,S)];
 for(let i=0;i<=S;i++){smoothed[i]=sum/(2*r+1);sum+=a[Math.min(S,i+r+1)]-a[Math.max(0,i-r)];}
 a.set(smoothed);
}
/**
 * Moves one layer's centreline away from the shared one. Everything is a smooth function of scroll
 * progress, so scrolling back retraces the same motion exactly. At progress 0 nothing changes.
 */
function separate(L,s,aspect,time,cfg,coverage){
 const strength=cfg.separationStrength,gl=clamp((L.g-cfg.layerDelay*s.order)/Math.max(.05,1-cfg.layerDelay*s.order)),E=ease(gl);
 const narrow=mix(.7,1,clamp((aspect-.5)/1.1)),hx=cfg.horizontalMovement*narrow,vy=cfg.verticalMovement;
 // Spread direction tilts the whole fan: negative towards the upper left, positive towards the upper right.
 const dir=(s.angle-cfg.spreadDirection*35)*DEG;
 const lift=vy*s.lift*.22*strength*ease(coverage)*E,organic=cfg.organicVariation*strength,turn=cfg.layerRotation*strength;
 for(let i=0;i<=S;i++){
  const t=L.t[i],nx=L.nx[i],ny=L.ny[i];
  // Each point starts moving a little later than the one before it: the layer peels from its leading end.
  const e=ease((gl-PEEL*(s.lead?1-t:t))/(1-PEEL)),a=dir+s.arc*cfg.curvature*e,travel=TRAVEL*strength*s.speed*e,arch=Math.sin(Math.PI*t);
  const wobble=organic*e*(.030*Math.sin(TAU*1.3*t+s.phase)+.018*Math.sin(TAU*2.4*t+1.7*s.phase)+.012*Math.sin(TAU*1.7*t+time*.45+s.phase));
  const bow=cfg.curvature*s.bend*strength*E*arch+wobble;
  sep.x[i]=L.x[i]+Math.cos(a)*travel*hx+nx*bow;
  sep.y[i]=L.y[i]+Math.sin(a)*travel*vy+lift+ny*bow;
  sep.z[i]=L.z[i]+organic*.018*e*Math.sin(TAU*.8*t+s.phase);
  sep.twist[i]=L.twist[i]+turn*s.rotate*2.8*e*arch+organic*.25*e*Math.sin(TAU*t+s.phase);
 }
 // In-plane rotation around a point of the moved layer.
 const R=turn*s.rotate*E;
 if(R!==0){
  const c=Math.cos(R),sn=Math.sin(R),k=Math.round(s.pivot*S),px=sep.x[k],py=sep.y[k];
  for(let i=0;i<=S;i++){const dx=sep.x[i]-px,dy=sep.y[i]-py;sep.x[i]=px+dx*c-dy*sn;sep.y[i]=py+dx*sn+dy*c;}
 }
 // Normals follow the bent centreline: turn the shared normal by the change in the row-to-row direction.
 for(let i=0;i<=S;i++){
  const i0=i===0?0:i-1,i1=i===S?S:i+1;
  // Weighted towards 0 as the direction approaches a reversal, where ±π would flip from frame to frame.
  const d=wrap(Math.atan2(sep.y[i1]-sep.y[i0],sep.x[i1]-sep.x[i0])-Math.atan2(L.y[i1]-L.y[i0],L.x[i1]-L.x[i0])),w=.5+.5*Math.cos(d);
  bendTurn[i]=d*w*w;
 }
 // Spread that turn along the ribbon (two box passes ≈ a triangle filter). Where peeling tightens a bend,
 // the cross-sections then turn gradually and do not cross each other on the inside of the bend.
 smooth(bendTurn,TURN_RADIUS);smooth(bendTurn,TURN_RADIUS);
 for(let i=0;i<=S;i++){const c=Math.cos(bendTurn[i]),sn=Math.sin(bendTurn[i]);sep.nx[i]=L.nx[i]*c-L.ny[i]*sn;sep.ny[i]=L.nx[i]*sn+L.ny[i]*c;}
 // How fast the normal turns per unit length (signed curvature). Used to keep offsets on the inside of a
 // bend from crossing over each other. Each row takes the strongest bend of itself and its neighbours,
 // because curvature can change several-fold from one row to the next in the tightest turns. Left and
 // right bends are kept apart, so the estimate stays continuous when the bend changes direction.
 for(let i=0;i<=S;i++){
  const i0=i===0?0:i-1,i1=i===S?S:i+1,tx=sep.x[i1]-sep.x[i0],ty=sep.y[i1]-sep.y[i0],l2=tx*tx+ty*ty;
  bendK[i]=l2>1e-14?-((sep.nx[i1]-sep.nx[i0])*tx+(sep.ny[i1]-sep.ny[i0])*ty)/l2:0;
 }
 for(let i=0;i<=S;i++){let hi=0,lo=0;for(let n=i-2;n<=i+2;n++){const v=bendK[clamp(n,0,S)];if(v>hi)hi=v;if(v<lo)lo=v;}sep.kPos[i]=hi;sep.kNeg[i]=lo;}
 // The fold limiter is only used where the resting ribbon is itself fold-free (wide stages). On narrow
 // stages the original already folds in its top bend, and limiting there would make the bend jumpy.
 return {unfold:E*Math.min(1,strength)*clamp((aspect-1.2)/.15),depth:1+.6*strength*E};
}
/**
 * Mesh for one layer. Pass `out` (LAYER_FLOATS long) to write into an existing buffer;
 * the renderer reuses its buffers so no garbage is produced per frame.
 * `coverage` is how much of the stage the incoming section covers (0–1); by default it is derived from p.
 */
export function geometry(layer,aspect,time,intro,p,ptr,cfg,out,coverage=coverageFromProgress(p,cfg),story=null){
 const L=centreline(aspect,time,intro,p,ptr,cfg,story),T=layer.core?SECTION.core:SECTION.blade,phase=layer.phase;
 const {unfold,depth}=separate(L,layer.sep,aspect,time,cfg,coverage);
 const safeUnfold=Math.max(unfold,(story?.weight??0)*.95);
 const index=LAYERS.indexOf(layer),arr=out??new Float32Array(LAYER_FLOATS),drift=storyDrift(story,index);
 const foldBase=layer.core?.018:.026,twistAmp=layer.core?.10:.17;
 for(let i=0;i<=S;i++){
  const t=L.t[i],w=L.w[i],tip=L.tip[i],nx=sep.nx[i],ny=sep.ny[i],ct=Math.cos(sep.twist[i]),st=Math.sin(sep.twist[i]);
  const sinP=Math.sin(t*TAU+phase),a1=t*TAU*1.5+phase,sinA1=Math.sin(a1),cosA1=Math.cos(a1);
  let width=w*layer.w*(1+.15*sinP+.08*Math.sin(t*TAU*2+phase*1.2));
  let thick=layer.d*(1+.24*Math.cos(t*TAU+phase));
  let fan=layer.offset*w*(.83+.23*Math.sin(t*TAU+phase*.7));
  width*=tip;thick*=tip;fan*=tip;
  const stack=layer.z*tip*depth;
  const opening=storyOpening(story,t,index,cfg)*tip;
  const localTwist=twistAmp*Math.sin(t*TAU*2+phase),cl=Math.cos(localTwist),sl=Math.sin(localTwist);
  // Glass blade with broad faces, round polished rims and a non-planar folded cross section.
  const fold=foldBase*tip,cx=sep.x[i]+drift[0],cy=sep.y[i]+drift[1],cz=sep.z[i],kPos=sep.kPos[i],kNeg=sep.kNeg[i],row=i*(K+1);
  for(let j=0;j<=K;j++){
   const q=T.q[j],r=T.r[j],u=width*q;
   // sin(q*3.7 + a) expanded with the angle-addition identity: no trig per vertex.
   const v=thick*r+fold*(T.q57[j]*sinP+.44*(T.s37[j]*cosA1+T.c37[j]*sinA1)*T.half[j]);
   const lU=u*cl-v*sl+fan,lV=u*sl+v*cl+stack;
   let offset=lU*ct-lV*st+opening;const z=lU*st+lV*ct;
   // A point offset by o along the normal of a curve with curvature k folds back when k*o > 1. While the
   // layer separates, compress offsets beyond FOLD_SOFT smoothly towards FOLD_MAX. Faded in with the
   // layer's progress, so the resting hero is exactly the original shape.
   const k=offset>0?kPos:kNeg,bendIn=k*offset;
   if(safeUnfold>0&&bendIn>FOLD_SOFT)offset+=safeUnfold*((FOLD_SOFT+(FOLD_MAX-FOLD_SOFT)*Math.tanh((bendIn-FOLD_SOFT)/(FOLD_MAX-FOLD_SOFT)))/k-offset);
   const at=(row+j)*6;arr[at]=cx+nx*offset;arr[at+1]=cy+ny*offset;arr[at+2]=cz+z;
  }
 }
 // Normals from true surface derivatives, including the folds and twist.
 for(let i=0;i<=S;i++){
  const im=i===0?0:i-1,ip=i===S?S:i+1;
  for(let j=0;j<=K;j++){
   const jm=(j+K-1)%K,jp=(j+1)%K,ia=(im*(K+1)+j)*6,ib=(ip*(K+1)+j)*6,ja=(i*(K+1)+jm)*6,jb=(i*(K+1)+jp)*6,at=(i*(K+1)+j)*6;
   const ax=arr[ib]-arr[ia],ay=arr[ib+1]-arr[ia+1],az=arr[ib+2]-arr[ia+2],bx=arr[jb]-arr[ja],by=arr[jb+1]-arr[ja+1],bz=arr[jb+2]-arr[ja+2];
   const x=by*az-bz*ay,y=bz*ax-bx*az,z=bx*ay-by*ax,l=Math.sqrt(x*x+y*y+z*z)||1;arr[at+3]=x/l;arr[at+4]=y/l;arr[at+5]=z/l;
  }
 }
 return {vertices:arr,indices:INDICES};
}
