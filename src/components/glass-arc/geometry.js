export const S=224,K=64;
const TAU=Math.PI*2;
export const INDICES=new Uint16Array(S*K*6);
for(let i=0,k=0;i<S;i++)for(let j=0;j<K;j++){const a=i*(K+1)+j,b=a+K+1;INDICES.set([a,a+1,b,a+1,b+1,b],k);k+=6;}
export const LAYERS=[{w:.78,d:.013,offset:-.42,z:-.150,phase:1.4},{w:.96,d:.017,offset:-.15,z:-.084,phase:.8},{w:1.08,d:.060,offset:.02,z:-.020,phase:.2,core:true},{w:.94,d:.015,offset:.20,z:.067,phase:3.0},{w:.68,d:.012,offset:.50,z:.130,phase:4.8}];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,ease=x=>{x=clamp(x);return x*x*(3-2*x)};
function bez(a,b,c,d,t){let q=1-t;return q*q*q*a+3*q*q*t*b+3*q*t*t*c+t*t*t*d;}
const basePoints=[[-.15,.83],[.04,.88],[.19,.80],[.30,.59],[.42,.36],[.51,.045],[.64,.105],[.80,.179],[.93,.20],[1.15,-.10]];

function original(t,aspect,time,cfg){
 let seg=Math.min(2,Math.floor(t*3)),k=t*3-seg,j=seg*3;
 let x=(bez(...basePoints.slice(j,j+4).map(p=>p[0]),k)-.5)*aspect;
 let y=.5-bez(...basePoints.slice(j,j+4).map(p=>p[1]),k);
 const motion=Math.sin(Math.PI*t);y+=.010*Math.sin(t*9-time*.8)*motion*cfg.idleAmount;x+=.006*Math.sin(t*7+time*.55)*motion*cfg.idleAmount;
 return [x,y,.030*Math.sin(t*TAU+time*.28)*cfg.idleAmount];
}
export function curve(t,m,aspect,time,ptr,cfg){
 const o=original(t,aspect,time,cfg),start=original(0,aspect,time,cfg),end=original(1,aspect,time,cfg);
 const dx=end[0]-start[0],dy=end[1]-start[1],L0=Math.hypot(dx,dy),rot=Math.atan2(dy,dx)-.22*m;
 const cs=Math.cos(rot),sn=Math.sin(rot),cx=(start[0]+end[0])*.5,cy=(start[1]+end[1])*.5;
 const u=t-.5+m*(.025*Math.sin(TAU*t)+.008*Math.sin(2.*TAU*t));
 const a=TAU*m*u,k=TAU*m,radius=mix(L0/TAU,Math.min(.30,aspect*.29),ease(m)),length=radius*TAU;
 let X=m<1e-6?length*u:length*Math.sin(a)/k;
 let Y=m<1e-6?0:length*(1-Math.cos(a))/k;
 Y-=m<1e-6?0:length*(1-Math.cos(Math.PI*m))*.5/k;
 const shape=ease(m/.8)*cfg.irregularity,theta=TAU*t;
 X+=shape*(.050*Math.cos(2*theta+.65)+.012*Math.sin(3*theta+.4));
 Y+=shape*(.057*Math.sin(2*theta+.4)+.018*Math.cos(3*theta-.5));
 X*=1+.10*shape;Y*=1-.13*shape;
 const residual=(1-m)*(1-m);
 let x=mix(cx,.025,m)+cs*X-sn*Y+residual*(o[0]-mix(start[0],end[0],t));
 let y=mix(cy,.025,m)+sn*X+cs*Y+residual*(o[1]-mix(start[1],end[1],t));
 let z=o[2]*(1-m)+shape*(.030*Math.sin(theta+.45)+.019*Math.sin(2*theta-.7));
 if(ptr&&ptr.force){let dx=ptr.x-x,dy=ptr.y-y,f=Math.exp(-(dx*dx+dy*dy)/(cfg.mouseRadius*cfg.mouseRadius))*ptr.force*(1-m)*cfg.mouseStrength;x+=dx*f*.48;y+=dy*f*.48;z+=.018*f;}
 return [x,y,z];
}
export function geometry(layer,aspect,time,intro,p,ptr,cfg){
 const m=p>=cfg.joinAt?1:ease(p/cfg.joinAt),close=m===1&&intro>=.999999,scale=1,lim=Math.max(.00001,intro);
 const arr=new Float32Array((S+1)*(K+1)*6);
 for(let i=0;i<=S;i++){
  const t=i/S*lim,c=curve(t,m,aspect,time,ptr,cfg),a=curve(Math.max(0,t-.0008),m,aspect,time,ptr,cfg),b=curve(Math.min(1,t+.0008),m,aspect,time,ptr,cfg);
  if(close&&(i===0||i===S)){a.splice(0,3,...curve(.9992,m,aspect,time,ptr,cfg));b.splice(0,3,...curve(.0008,m,aspect,time,ptr,cfg));}
  let dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
  const w0=.070+.056*Math.pow(Math.sin(Math.PI*t),.88)+.025*Math.sin(t*TAU*1.2+.55)+.011*Math.sin(t*TAU*2.3+1.2);
  const w=mix(w0,.061,m)*cfg.ribbonWidth,phase=layer.phase;
  let width=w*layer.w*(1+.15*Math.sin(t*TAU+phase)+.08*Math.sin(t*TAU*2+phase*1.2));
  let thick=layer.d*(1+.24*Math.cos(t*TAU+phase));
  let fan=layer.offset*w*(.83+.23*Math.sin(t*TAU+phase*.7));
  // Smoothly rounded leading tip. Tapered exposed ends widen to a matching seam before joining.
  const openTaper=intro<.99999?Math.sqrt(clamp((lim-t)/.042)):mix(Math.max(.012,Math.sqrt(clamp(Math.min(t,1-t)/.055))),1,ease((m-.78)/.22));
  const tip=Math.max(.0008,openTaper); width*=tip;thick*=tip;fan*=mix(tip,1,m);
  const endFan=mix(tip,1,m);let stack=layer.z*endFan;
  const mainTwist=(.53*Math.sin(t*TAU*1.25-.5)+.32*Math.sin(t*TAU*2.1+.8)+.09*Math.sin(t*TAU+time*.5)*cfg.idleAmount)*(1-m)+.22*Math.sin(t*TAU)*m;
  const localTwist=(layer.core?.10:.17)*Math.sin(t*TAU*2+phase)*(.80+.20*(1-m));
  const ct=Math.cos(mainTwist),st=Math.sin(mainTwist),cl=Math.cos(localTwist),sl=Math.sin(localTwist);
  for(let j=0;j<=K;j++){
   const theta=TAU*j/K,co=Math.cos(theta),si=Math.sin(theta);
   // Glass blade with broad faces, round polished rims and a non-planar folded cross section.
   let q=Math.sign(co)*Math.pow(Math.abs(co),layer.core?.88:.72),r=Math.sign(si)*Math.pow(Math.abs(si),layer.core?.93:.76);
   let u=width*q,v=thick*r;
   const fold=(layer.core?.018:.026)*(1-.55*m)*tip;
   v+=fold*(.57*(q*q-.30)*Math.sin(t*TAU+phase)+.44*Math.sin(q*3.7+t*TAU*1.5+phase)*Math.sin(Math.PI*(q+1)*.5));
   // Periodic layer geometry at the weld: avoid non-periodic fold mismatch.
   if(m>.0){const periodic=fold*(.57*(q*q-.30)*Math.sin(t*TAU+phase)+.44*Math.sin(q*3.7+t*TAU+phase)*Math.sin(Math.PI*(q+1)*.5));v=mix(v,thick*r+periodic,m);}
   const lU=u*cl-v*sl+fan,lV=u*sl+v*cl+stack;
   let offset=lU*ct-lV*st,z=lU*st+lV*ct;
   const at=(i*(K+1)+j)*6;arr[at]=(c[0]+nx*offset)*scale;arr[at+1]=.035+(c[1]+ny*offset-.035)*scale;arr[at+2]=(c[2]+z)*scale;
  }
 }
 // Normals from true surface derivatives, including the folds and twist.
 for(let i=0;i<=S;i++)for(let j=0;j<=K;j++){
  const im=i===0?(close?S-1:0):i-1,ip=i===S?(close?1:S):i+1,jm=(j+K-1)%K,jp=(j+1)%K,ia=(im*(K+1)+j)*6,ib=(ip*(K+1)+j)*6,ja=(i*(K+1)+jm)*6,jb=(i*(K+1)+jp)*6,at=(i*(K+1)+j)*6;
  const ax=arr[ib]-arr[ia],ay=arr[ib+1]-arr[ia+1],az=arr[ib+2]-arr[ia+2],bx=arr[jb]-arr[ja],by=arr[jb+1]-arr[ja+1],bz=arr[jb+2]-arr[ja+2];
  let x=by*az-bz*ay,y=bz*ax-bx*az,z=bx*ay-by*ax,l=Math.hypot(x,y,z)||1;arr[at+3]=x/l;arr[at+4]=y/l;arr[at+5]=z/l;
 }
 return {vertices:arr,indices:INDICES};
}
export function fitGeometry(meshes,aspect,p){
 const blend=ease((p-.008)/.12);if(blend===0)return meshes;
 let loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity;
 for(const g of meshes)for(let i=0;i<g.vertices.length;i+=6){const x=g.vertices[i],y=g.vertices[i+1];loX=Math.min(loX,x);hiX=Math.max(hiX,x);loY=Math.min(loY,y);hiY=Math.max(hiY,y);}
 const marginX=Math.min(.055,aspect*.065),marginY=.055,cx=(loX+hiX)/2,cy=(loY+hiY)/2;
 const scale=Math.min(1,(aspect-2*marginX)/Math.max(.001,hiX-loX),(1-2*marginY)/Math.max(.001,hiY-loY));
 const hw=(hiX-loX)*scale/2,hh=(hiY-loY)*scale/2;
 const nx=clamp(cx,-aspect/2+marginX+hw,aspect/2-marginX-hw),ny=clamp(cy,-.5+marginY+hh,.5-marginY-hh);
 for(const g of meshes)for(let i=0;i<g.vertices.length;i+=6){const v=g.vertices;v[i]=mix(v[i],nx+(v[i]-cx)*scale,blend);v[i+1]=mix(v[i+1],ny+(v[i+1]-cy)*scale,blend);v[i+2]*=mix(1,scale,blend);}
 return meshes;
}
