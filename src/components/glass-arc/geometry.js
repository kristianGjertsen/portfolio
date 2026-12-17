export const S=224,K=64;
const TAU=Math.PI*2;
export const INDICES=new Uint16Array(S*K*6);
for(let i=0,k=0;i<S;i++)for(let j=0;j<K;j++){const a=i*(K+1)+j,b=a+K+1;INDICES.set([a,a+1,b,a+1,b+1,b],k);k+=6;}
/**
 * Five glass layers, back to front. `idle` gives each layer its own character in the idle animation:
 * tempo   how fast its waves travel (relative)
 * waves   how many waves fit along the ribbon
 * dir     which way its waves travel (1: towards the right end, -1: towards the left end)
 * amp     how far it moves
 * swell   period factor of its slow alternation between calm and larger swells
 */
export const LAYERS=[
 {w:.78,d:.013,offset:-.42,z:-.150,phase:1.4,idle:{tempo:.46,waves:1.05,dir:1,amp:1.3,swell:.83}},
 {w:.96,d:.017,offset:-.15,z:-.084,phase:.8,idle:{tempo:.58,waves:1.6,dir:-1,amp:1.0,swell:1.17}},
 {w:1.08,d:.060,offset:.02,z:-.020,phase:.2,core:true,idle:{tempo:.34,waves:.8,dir:1,amp:1.0,swell:1}},
 {w:.94,d:.015,offset:.20,z:.067,phase:3.0,idle:{tempo:.66,waves:1.35,dir:-1,amp:1.1,swell:.71}},
 {w:.68,d:.012,offset:.50,z:.130,phase:4.8,idle:{tempo:.52,waves:2.0,dir:1,amp:1.4,swell:1.31}},
];
/** Floats per layer mesh: (S+1)*(K+1) vertices, position + normal. */
export const LAYER_FLOATS=(S+1)*(K+1)*6;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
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
// Local attraction to the pointer; normals follow the deformed centreline.
function curve(t,aspect,time,cfg,pointer){
 const point=original(t,aspect,time,cfg);
 if(pointer?.force){
  const dx=pointer.x-point[0],dy=pointer.y-point[1];
  const force=Math.exp(-(dx*dx+dy*dy)/(cfg.mouseRadius*cfg.mouseRadius))*pointer.force*cfg.mouseStrength;
  const mode=cfg.mouseMode||0;
  const pull=mode===0?.48:mode===2?.25:mode===3?.32:.65;
  point[0]+=dx*force*pull;point[1]+=dy*force*pull;point[2]+=.018*force;
  if(mode===1||mode===3||mode===4){
   const trail=pointer.trail||[];let wx=0,wy=0,total=0;
   for(let i=0;i<trail.length;i++){const p=trail[i],x=p.x-point[0],y=p.y-point[1],r=cfg.mouseRadius*(1-i*.045);const f=Math.exp(-(x*x+y*y)/(r*r))*p.force*(1-i/trail.length);const sign=mode===3?Math.cos(i*.65):1;wx+=x*f*sign;wy+=y*f*sign;total+=f;}
   const gain=cfg.mouseStrength*(mode===3?.65:.55)/Math.max(1,total);point[0]+=wx*gain;point[1]+=wy*gain;
  }
 }
 return point;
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
const line={key:[],t:new Float64Array(S+1),x:new Float64Array(S+1),y:new Float64Array(S+1),z:new Float64Array(S+1),nx:new Float64Array(S+1),ny:new Float64Array(S+1),w:new Float64Array(S+1),tip:new Float64Array(S+1),twist:new Float64Array(S+1)};
function centreline(aspect,time,cfg,pointer){
 const key=[aspect,time,cfg,pointer?.x,pointer?.y,pointer?.force];
 if(key.every((v,i)=>v===line.key[i]))return line;
 line.key=key;
 for(let i=0;i<=S;i++){
  const t=i/S,c=curve(t,aspect,time,cfg,pointer);
  const a=curve(Math.max(0,t-.0008),aspect,time,cfg,pointer),b=curve(Math.min(1,t+.0008),aspect,time,cfg,pointer);
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.sqrt(dx*dx+dy*dy)||1;
  line.t[i]=t;line.x[i]=c[0];line.y[i]=c[1];line.z[i]=c[2];line.nx[i]=-dy/len;line.ny[i]=dx/len;
  line.w[i]=(.070+.056*Math.pow(Math.sin(Math.PI*t),.88)+.025*Math.sin(t*TAU*1.2+.55)+.011*Math.sin(t*TAU*2.3+1.2))*cfg.ribbonWidth;
  // Taper the ends of the resting ribbon.
  line.tip[i]=Math.max(.012,Math.sqrt(clamp(Math.min(t,1-t)/.055)));
  line.twist[i]=.53*Math.sin(t*TAU*1.25-.5)+.32*Math.sin(t*TAU*2.1+.8)+.09*Math.sin(t*TAU+time*.5)*cfg.idleAmount;
 }
 return line;
}

/** Write one idle layer into a reusable vertex buffer. */
export function geometry(layer,aspect,time,cfg,out,pointer=null){
 const L=centreline(aspect,time,cfg,pointer),T=layer.core?SECTION.core:SECTION.blade,phase=layer.phase;
 const arr=out??new Float32Array(LAYER_FLOATS);
 const foldBase=layer.core?.018:.026,twistAmp=layer.core?.10:.17;
 // Every layer has its own tempo, wave length and direction, so the blades never move in lockstep: their
 // waves cross each other, the gaps between them open and close, and each one alternates between calm
 // stretches and larger swells on its own slow rhythm. The core anchors the silhouette with less motion.
 // Tight mobile curves need less independent flex to keep their highlights stable.
 const room=clamp((aspect-.6)/1.0),flex=.2+.8*room*room*(3-2*room),I=layer.idle;
 const swell=.55+.45*Math.sin(time*.19*I.swell+phase*1.3)+.12*Math.sin(time*.47*I.swell+phase*2.1);
 const idle=cfg.idleAmount*(layer.core?.45:1)*I.amp*flex*swell,tempo=I.tempo;
 const drift=time*tempo*I.dir,roll=time*(tempo*.73+.06)*I.dir;
 // Slow opening and closing between the layers: each blade leans away from the core and back again.
 const lean=cfg.idleAmount*flex*layer.offset*.05*Math.sin(time*tempo*.42+phase*1.9);
 for(let i=0;i<=S;i++){
  const t=L.t[i],w=L.w[i],tip=L.tip[i],nx=L.nx[i],ny=L.ny[i];
  const envelope=Math.sin(Math.PI*t)**2;
  const mode=cfg.mouseMode||0,dx=(pointer?.x??0)-L.x[i],dy=(pointer?.y??0)-L.y[i];
  const local=(mode===2||mode===4)?Math.exp(-(dx*dx+dy*dy)/(cfg.mouseRadius*cfg.mouseRadius))*(pointer?.force||0)*cfg.mouseStrength:0;
  const separation=local*layer.offset*.12*envelope;
  const bend=separation+idle*envelope*(.020*Math.sin(t*TAU*I.waves-drift+phase)+.008*Math.sin(t*TAU*I.waves*1.9+drift*.67+phase*1.7))+lean*envelope;
  const twist=L.twist[i]+.12*idle*envelope*Math.sin(t*TAU*1.15-roll+phase);
  const ct=Math.cos(twist),st=Math.sin(twist);
  const breath=idle*envelope*Math.sin(t*TAU*.65+roll*.57+phase);
  const sinP=Math.sin(t*TAU+phase),a1=t*TAU*1.5+phase,sinA1=Math.sin(a1),cosA1=Math.cos(a1);
  let width=w*layer.w*(1+.15*sinP+.08*Math.sin(t*TAU*2+phase*1.2));
  let thick=layer.d*(1+.24*Math.cos(t*TAU+phase));
  let fan=layer.offset*w*(.83+.23*Math.sin(t*TAU+phase*.7));
  width*=tip*(1+.035*breath+local*.12);thick*=tip;fan*=tip*(1+.28*breath);
  const stack=layer.z*tip;
  const localTwist=twistAmp*Math.sin(t*TAU*2+phase),cl=Math.cos(localTwist),sl=Math.sin(localTwist);
  // Glass blade with broad faces, round polished rims and a non-planar folded cross section.
  const fold=foldBase*tip,cx=L.x[i]+nx*bend,cy=L.y[i]+ny*bend,cz=L.z[i]+.003*idle*envelope*Math.sin(t*TAU-drift*.8+phase),row=i*(K+1);
  for(let j=0;j<=K;j++){
   const q=T.q[j],r=T.r[j],u=width*q;
   // sin(q*3.7 + a) expanded with the angle-addition identity: no trig per vertex.
   const v=thick*r+fold*(T.q57[j]*sinP+.44*(T.s37[j]*cosA1+T.c37[j]*sinA1)*T.half[j]);
   const lU=u*cl-v*sl+fan,lV=u*sl+v*cl+stack;
   const offset=lU*ct-lV*st;const z=lU*st+lV*ct;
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
