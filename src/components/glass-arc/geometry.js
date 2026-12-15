export const S=224,K=64;
const TAU=Math.PI*2;
export const INDICES=new Uint16Array(S*K*6);
for(let i=0,k=0;i<S;i++)for(let j=0;j<K;j++){const a=i*(K+1)+j,b=a+K+1;INDICES.set([a,a+1,b,a+1,b+1,b],k);k+=6;}
export const LAYERS=[{w:.78,d:.013,offset:-.42,z:-.150,phase:1.4},{w:.96,d:.017,offset:-.15,z:-.084,phase:.8},{w:1.08,d:.060,offset:.02,z:-.020,phase:.2,core:true},{w:.94,d:.015,offset:.20,z:.067,phase:3.0},{w:.68,d:.012,offset:.50,z:.130,phase:4.8}];
/** Floats per layer mesh: (S+1)*(K+1) vertices, position + normal. */
export const LAYER_FLOATS=(S+1)*(K+1)*6;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,ease=x=>{x=clamp(x);return x*x*(3-2*x)};
function bez(a,b,c,d,t){let q=1-t;return q*q*q*a+3*q*q*t*b+3*q*t*t*c+t*t*t*d;}
const basePoints=[[-.15,.83],[.04,.88],[.19,.80],[.30,.59],[.42,.36],[.51,.045],[.64,.105],[.80,.179],[.93,.20],[1.15,-.10]];
const BX=basePoints.map(p=>p[0]),BY=basePoints.map(p=>p[1]);

function original(t,aspect,time,cfg){
 let seg=Math.min(2,Math.floor(t*3)),k=t*3-seg,j=seg*3;
 let x=(bez(BX[j],BX[j+1],BX[j+2],BX[j+3],k)-.5)*aspect;
 let y=.5-bez(BY[j],BY[j+1],BY[j+2],BY[j+3],k);
 const motion=Math.sin(Math.PI*t);y+=.010*Math.sin(t*9-time*.8)*motion*cfg.idleAmount;x+=.006*Math.sin(t*7+time*.55)*motion*cfg.idleAmount;
 return [x,y,.030*Math.sin(t*TAU+time*.28)*cfg.idleAmount];
}
/** Everything in curve() that does not depend on t. Computed once per frame, not per point. */
function prepareCurve(m,aspect,time,cfg){
 const start=original(0,aspect,time,cfg),end=original(1,aspect,time,cfg);
 const dx=end[0]-start[0],dy=end[1]-start[1],L0=Math.hypot(dx,dy),rot=Math.atan2(dy,dx)-.22*m;
 const k=TAU*m,radius=mix(L0/TAU,Math.min(.30,aspect*.29),ease(m)),length=radius*TAU;
 return {m,aspect,time,start,end,k,length,cs:Math.cos(rot),sn:Math.sin(rot),
  mcx:mix((start[0]+end[0])*.5,.025,m),mcy:mix((start[1]+end[1])*.5,.025,m),
  bend:m<1e-6?0:length*(1-Math.cos(Math.PI*m))*.5/k,shape:ease(m/.8)*cfg.irregularity,residual:(1-m)*(1-m)};
}
function evalCurve(C,t,ptr,cfg){
 const {m,start,end,k,length,shape}=C,o=original(t,C.aspect,C.time,cfg);
 const u=t-.5+m*(.025*Math.sin(TAU*t)+.008*Math.sin(2.*TAU*t));
 const a=k*u;
 let X=m<1e-6?length*u:length*Math.sin(a)/k;
 let Y=m<1e-6?0:length*(1-Math.cos(a))/k;
 Y-=C.bend;
 const theta=TAU*t;
 X+=shape*(.050*Math.cos(2*theta+.65)+.012*Math.sin(3*theta+.4));
 Y+=shape*(.057*Math.sin(2*theta+.4)+.018*Math.cos(3*theta-.5));
 X*=1+.10*shape;Y*=1-.13*shape;
 let x=C.mcx+C.cs*X-C.sn*Y+C.residual*(o[0]-mix(start[0],end[0],t));
 let y=C.mcy+C.sn*X+C.cs*Y+C.residual*(o[1]-mix(start[1],end[1],t));
 let z=o[2]*(1-m)+shape*(.030*Math.sin(theta+.45)+.019*Math.sin(2*theta-.7));
 if(ptr&&ptr.force){let dx=ptr.x-x,dy=ptr.y-y,f=Math.exp(-(dx*dx+dy*dy)/(cfg.mouseRadius*cfg.mouseRadius))*ptr.force*(1-m)*cfg.mouseStrength;x+=dx*f*.48;y+=dy*f*.48;z+=.018*f;}
 return [x,y,z];
}
export function curve(t,m,aspect,time,ptr,cfg){return evalCurve(prepareCurve(m,aspect,time,cfg),t,ptr,cfg);}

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
const line={key:[],t:new Float64Array(S+1),x:new Float64Array(S+1),y:new Float64Array(S+1),z:new Float64Array(S+1),nx:new Float64Array(S+1),ny:new Float64Array(S+1),w:new Float64Array(S+1),tip:new Float64Array(S+1),ct:new Float64Array(S+1),st:new Float64Array(S+1),m:0,close:false};
function centreline(aspect,time,intro,p,ptr,cfg){
 const key=[aspect,time,intro,p,ptr?ptr.x:0,ptr?ptr.y:0,ptr?ptr.force:0,cfg];
 if(key.every((v,i)=>v===line.key[i]))return line;
 line.key=key;
 const m=p>=cfg.joinAt?1:ease(p/cfg.joinAt),close=m===1&&intro>=.999999,lim=Math.max(.00001,intro);
 const C=prepareCurve(m,aspect,time,cfg);line.m=m;line.close=close;
 for(let i=0;i<=S;i++){
  const t=i/S*lim,c=evalCurve(C,t,ptr,cfg);
  // At a closed seam both ends use the same wrapped neighbours, so the normals match.
  const seam=close&&(i===0||i===S);
  const a=evalCurve(C,seam?.9992:Math.max(0,t-.0008),ptr,cfg),b=evalCurve(C,seam?.0008:Math.min(1,t+.0008),ptr,cfg);
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.sqrt(dx*dx+dy*dy)||1;
  line.t[i]=t;line.x[i]=c[0];line.y[i]=c[1];line.z[i]=c[2];line.nx[i]=-dy/len;line.ny[i]=dx/len;
  const w0=.070+.056*Math.pow(Math.sin(Math.PI*t),.88)+.025*Math.sin(t*TAU*1.2+.55)+.011*Math.sin(t*TAU*2.3+1.2);
  line.w[i]=mix(w0,.061,m)*cfg.ribbonWidth;
  // Smoothly rounded leading tip. Tapered exposed ends widen to a matching seam before joining.
  const openTaper=intro<.99999?Math.sqrt(clamp((lim-t)/.042)):mix(Math.max(.012,Math.sqrt(clamp(Math.min(t,1-t)/.055))),1,ease((m-.78)/.22));
  line.tip[i]=Math.max(.0008,openTaper);
  const mainTwist=(.53*Math.sin(t*TAU*1.25-.5)+.32*Math.sin(t*TAU*2.1+.8)+.09*Math.sin(t*TAU+time*.5)*cfg.idleAmount)*(1-m)+.22*Math.sin(t*TAU)*m;
  line.ct[i]=Math.cos(mainTwist);line.st[i]=Math.sin(mainTwist);
 }
 return line;
}
/**
 * Mesh for one layer. Pass `out` (LAYER_FLOATS long) to write into an existing buffer;
 * the renderer reuses its buffers so no garbage is produced per frame.
 */
export function geometry(layer,aspect,time,intro,p,ptr,cfg,out){
 const L=centreline(aspect,time,intro,p,ptr,cfg),{m,close}=L,T=layer.core?SECTION.core:SECTION.blade,phase=layer.phase;
 const arr=out??new Float32Array(LAYER_FLOATS);
 const foldBase=(layer.core?.018:.026)*(1-.55*m),twistAmp=(layer.core?.10:.17)*(.80+.20*(1-m));
 for(let i=0;i<=S;i++){
  const t=L.t[i],w=L.w[i],tip=L.tip[i],nx=L.nx[i],ny=L.ny[i],ct=L.ct[i],st=L.st[i];
  const sinP=Math.sin(t*TAU+phase),cosP=Math.cos(t*TAU+phase),a1=t*TAU*1.5+phase,sinA1=Math.sin(a1),cosA1=Math.cos(a1);
  let width=w*layer.w*(1+.15*sinP+.08*Math.sin(t*TAU*2+phase*1.2));
  let thick=layer.d*(1+.24*Math.cos(t*TAU+phase));
  let fan=layer.offset*w*(.83+.23*Math.sin(t*TAU+phase*.7));
  width*=tip;thick*=tip;const endFan=mix(tip,1,m);fan*=endFan;
  const stack=layer.z*endFan;
  const localTwist=twistAmp*Math.sin(t*TAU*2+phase),cl=Math.cos(localTwist),sl=Math.sin(localTwist);
  // Glass blade with broad faces, round polished rims and a non-planar folded cross section.
  const fold=foldBase*tip,cx=L.x[i],cy=L.y[i],cz=L.z[i],row=i*(K+1);
  for(let j=0;j<=K;j++){
   const q=T.q[j],r=T.r[j],u=width*q;
   // sin(q*3.7 + a) expanded with the angle-addition identity: no trig per vertex.
   let v=thick*r+fold*(T.q57[j]*sinP+.44*(T.s37[j]*cosA1+T.c37[j]*sinA1)*T.half[j]);
   // Periodic layer geometry at the weld: avoid non-periodic fold mismatch.
   if(m>0){const periodic=fold*(T.q57[j]*sinP+.44*(T.s37[j]*cosP+T.c37[j]*sinP)*T.half[j]);v=mix(v,thick*r+periodic,m);}
   const lU=u*cl-v*sl+fan,lV=u*sl+v*cl+stack;
   const offset=lU*ct-lV*st,z=lU*st+lV*ct;
   const at=(row+j)*6;arr[at]=cx+nx*offset;arr[at+1]=cy+ny*offset;arr[at+2]=cz+z;
  }
 }
 // Normals from true surface derivatives, including the folds and twist.
 for(let i=0;i<=S;i++){
  const im=i===0?(close?S-1:0):i-1,ip=i===S?(close?1:S):i+1;
  for(let j=0;j<=K;j++){
   const jm=(j+K-1)%K,jp=(j+1)%K,ia=(im*(K+1)+j)*6,ib=(ip*(K+1)+j)*6,ja=(i*(K+1)+jm)*6,jb=(i*(K+1)+jp)*6,at=(i*(K+1)+j)*6;
   const ax=arr[ib]-arr[ia],ay=arr[ib+1]-arr[ia+1],az=arr[ib+2]-arr[ia+2],bx=arr[jb]-arr[ja],by=arr[jb+1]-arr[ja+1],bz=arr[jb+2]-arr[ja+2];
   const x=by*az-bz*ay,y=bz*ax-bx*az,z=bx*ay-by*ax,l=Math.sqrt(x*x+y*y+z*z)||1;arr[at+3]=x/l;arr[at+4]=y/l;arr[at+5]=z/l;
  }
 }
 return {vertices:arr,indices:INDICES};
}
export function fitGeometry(meshes,aspect,p){
 const blend=ease((p-.008)/.12);if(blend===0)return meshes;
 let loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity;
 for(const g of meshes){const v=g.vertices;for(let i=0;i<v.length;i+=6){const x=v[i],y=v[i+1];if(x<loX)loX=x;if(x>hiX)hiX=x;if(y<loY)loY=y;if(y>hiY)hiY=y;}}
 const marginX=Math.min(.055,aspect*.065),marginY=.055,cx=(loX+hiX)/2,cy=(loY+hiY)/2;
 const scale=Math.min(1,(aspect-2*marginX)/Math.max(.001,hiX-loX),(1-2*marginY)/Math.max(.001,hiY-loY));
 const hw=(hiX-loX)*scale/2,hh=(hiY-loY)*scale/2;
 const nx=clamp(cx,-aspect/2+marginX+hw,aspect/2-marginX-hw),ny=clamp(cy,-.5+marginY+hh,.5-marginY-hh);
 for(const g of meshes){const v=g.vertices;for(let i=0;i<v.length;i+=6){v[i]=mix(v[i],nx+(v[i]-cx)*scale,blend);v[i+1]=mix(v[i+1],ny+(v[i+1]-cy)*scale,blend);v[i+2]*=mix(1,scale,blend);}}
 return meshes;
}
