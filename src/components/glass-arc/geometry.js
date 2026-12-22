export const S=224,K=64;
const TAU=Math.PI*2;
export const INDICES=new Uint16Array(S*K*6);
for(let i=0,k=0;i<S;i++)for(let j=0;j<K;j++){const a=i*(K+1)+j,b=a+K+1;INDICES.set([a,a+1,b,a+1,b+1,b],k);k+=6;}

export const LAYERS=[
 {w:.78,d:.013,offset:-.42,z:-.150,phase:1.4,idle:{tempo:.46,waves:1.05,dir:1,amp:1.3,swell:.83}},
 {w:.96,d:.017,offset:-.15,z:-.084,phase:.8,idle:{tempo:.58,waves:1.6,dir:-1,amp:1.0,swell:1.17}},
 {w:1.08,d:.060,offset:.02,z:-.020,phase:.2,core:true,idle:{tempo:.34,waves:.8,dir:1,amp:1.0,swell:1}},
 {w:.94,d:.015,offset:.20,z:.067,phase:3.0,idle:{tempo:.66,waves:1.35,dir:-1,amp:1.1,swell:.71}},
 {w:.68,d:.012,offset:.50,z:.130,phase:4.8,idle:{tempo:.52,waves:2.0,dir:1,amp:1.4,swell:1.31}},
];

export const LAYER_FLOATS=(S+1)*(K+1)*6;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
function bez(a,b,c,d,t){let q=1-t;return q*q*q*a+3*q*q*t*b+3*q*t*t*c+t*t*t*d;}

const basePoints=[[-.15,.83],[.04,.88],[.19,.80],[.30,.59],[.42,.36],[.51,.075],[.64,.13],[.80,.198],[.95,.31],[1.15,.27]];
const BX=basePoints.map(p=>p[0]),BY=basePoints.map(p=>p[1]);

const MOBILE_SPREAD=1.3,MOBILE_WIDTH=.55,MOBILE_STRETCH=1.35,MOBILE_ANCHOR=.3,MOBILE_SHIFT=.1,MOBILE_BLUE=1.4,CREST_DROP=.12,CREST_X=.58,CREST_WIDTH=.21;

export function mobileAmount(aspect){const n=clamp((aspect-.7)/.2);return 1-n*n*(3-2*n);}
export function blueBoost(aspect){return 1+(MOBILE_BLUE-1)*mobileAmount(aspect);}
function original(t,aspect,time,cfg){
 let seg=Math.min(2,Math.floor(t*3)),k=t*3-seg,j=seg*3;
 const bx=bez(BX[j],BX[j+1],BX[j+2],BX[j+3],k),crest=(bx-CREST_X)/CREST_WIDTH;
 const mobile=mobileAmount(aspect),spread=aspect+(Math.max(aspect,MOBILE_SPREAD)-aspect)*mobile;
 let x=(bx-.5)*spread+MOBILE_SHIFT*mobile;
 let y=.5-bez(BY[j],BY[j+1],BY[j+2],BY[j+3],k)-CREST_DROP*Math.exp(-crest*crest);
 y=MOBILE_ANCHOR+(y-MOBILE_ANCHOR)*(1+(MOBILE_STRETCH-1)*mobile);
 const motion=Math.sin(Math.PI*t);y+=.010*Math.sin(t*9-time*.8)*motion*cfg.idleAmount;x+=.006*Math.sin(t*7+time*.55)*motion*cfg.idleAmount;
 return [x,y,.030*Math.sin(t*TAU+time*.28)*cfg.idleAmount];
}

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

const line={key:[],t:new Float64Array(S+1),x:new Float64Array(S+1),y:new Float64Array(S+1),z:new Float64Array(S+1),nx:new Float64Array(S+1),ny:new Float64Array(S+1),w:new Float64Array(S+1),tip:new Float64Array(S+1),twist:new Float64Array(S+1)};
function centreline(aspect,time,cfg,pointer,intro){
 const key=[aspect,time,cfg.ribbonWidth,cfg.idleAmount,cfg.mouseRadius,cfg.mouseStrength,cfg.mouseMode,pointer?.x,pointer?.y,pointer?.force,intro,
  ...(pointer?.trail??[]).flatMap(p=>[p.x,p.y,p.force])];
 if(key.every((v,i)=>v===line.key[i]))return line;
 line.key=key;
 const widthScale=1-(1-MOBILE_WIDTH)*mobileAmount(aspect);
 const lim=Math.max(.00001,intro);
 for(let i=0;i<=S;i++){
  const t=i/S*lim,c=curve(t,aspect,time,cfg,pointer);
  const a=curve(Math.max(0,t-.0008),aspect,time,cfg,pointer),b=curve(Math.min(1,t+.0008),aspect,time,cfg,pointer);
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.sqrt(dx*dx+dy*dy)||1;
  line.t[i]=t;line.x[i]=c[0];line.y[i]=c[1];line.z[i]=c[2];line.nx[i]=-dy/len;line.ny[i]=dx/len;
  line.w[i]=(.070+.056*Math.pow(Math.sin(Math.PI*t),.88)+.025*Math.sin(t*TAU*1.2+.55)+.011*Math.sin(t*TAU*2.3+1.2))*cfg.ribbonWidth*widthScale;

  line.tip[i]=Math.max(.012,Math.sqrt(clamp(Math.min(t,lim-t)/.055)));
  line.twist[i]=.53*Math.sin(t*TAU*1.25-.5)+.32*Math.sin(t*TAU*2.1+.8)+.09*Math.sin(t*TAU+time*.5)*cfg.idleAmount;
 }
 return line;
}

function singleGeometry(layer,aspect,time,cfg,out,pointer=null,intro=1){
 const L=centreline(aspect,time,cfg,pointer,intro),T=layer.core?SECTION.core:SECTION.blade,phase=layer.phase;
 const arr=out??new Float32Array(LAYER_FLOATS);
 const foldBase=layer.core?.018:.026,twistAmp=layer.core?.10:.17;


 const room=clamp((aspect-.6)/1.0),flex=.2+.8*room*room*(3-2*room),I=layer.idle;
 const swell=.55+.45*Math.sin(time*.19*I.swell+phase*1.3)+.12*Math.sin(time*.47*I.swell+phase*2.1);
 const idle=cfg.idleAmount*(layer.core?.45:1)*I.amp*flex*swell,tempo=I.tempo;
 const drift=time*tempo*I.dir,roll=time*(tempo*.73+.06)*I.dir;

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

  const fold=foldBase*tip,cx=L.x[i]+nx*bend,cy=L.y[i]+ny*bend,cz=L.z[i]+.003*idle*envelope*Math.sin(t*TAU-drift*.8+phase),row=i*(K+1);
  for(let j=0;j<=K;j++){
   const q=T.q[j],r=T.r[j],u=width*q;

   const v=thick*r+fold*(T.q57[j]*sinP+.44*(T.s37[j]*cosA1+T.c37[j]*sinA1)*T.half[j]);
   const lU=u*cl-v*sl+fan,lV=u*sl+v*cl+stack;
   const offset=lU*ct-lV*st;const z=lU*st+lV*ct;
   const at=(row+j)*6;arr[at]=cx+nx*offset;arr[at+1]=cy+ny*offset;arr[at+2]=cz+z;
  }
 }

 updateNormals(arr,S);
 return {vertices:arr,indices:INDICES};
}

export function updateNormals(arr,segments){
 for(let i=0;i<=segments;i++){
  const im=i===0?0:i-1,ip=i===segments?segments:i+1;
  for(let j=0;j<=K;j++){
   const jm=(j+K-1)%K,jp=(j+1)%K,ia=(im*(K+1)+j)*6,ib=(ip*(K+1)+j)*6,ja=(i*(K+1)+jm)*6,jb=(i*(K+1)+jp)*6,at=(i*(K+1)+j)*6;
   const ax=arr[ib]-arr[ia],ay=arr[ib+1]-arr[ia+1],az=arr[ib+2]-arr[ia+2],bx=arr[jb]-arr[ja],by=arr[jb+1]-arr[ja+1],bz=arr[jb+2]-arr[ja+2];
   const x=by*az-bz*ay,y=bz*ax-bx*az,z=bx*ay-by*ax,l=Math.sqrt(x*x+y*y+z*z)||1;arr[at+3]=x/l;arr[at+4]=y/l;arr[at+5]=z/l;
  }
 }
}

// Reverse the longitudinal parameter as well as reflecting X. This preserves
// triangle winding, so front/back refraction passes can keep the same indices.
export function reflect(vertices){
 const rows=vertices.length/((K+1)*6),stride=(K+1)*6;
 for(let i=0;i<Math.ceil(rows/2);i++){
  const other=rows-1-i;
  for(let j=0;j<stride;j++){
   const a=i*stride+j,b=other*stride+j,sign=j%6===0||j%6===3?-1:1;
   const value=vertices[a];vertices[a]=vertices[b]*sign;vertices[b]=value*sign;
  }
 }
}

export function geometry(layer,aspect,time,cfg,out,pointer=null,intro=1){
 const mirrored=cfg.orientation===-1;
 const localPointer=mirrored&&pointer?{
  ...pointer,x:-pointer.x,trail:pointer.trail?.map(p=>({...p,x:-p.x})),
 }:pointer;
 const mesh=singleGeometry(layer,aspect,time,cfg,out,localPointer,intro);
 if(mirrored)reflect(mesh.vertices);
 return mesh;
}

export const CONNECTED_S=S*2;
export const CONNECTED_LAYER_FLOATS=(CONNECTED_S+1)*(K+1)*6;
export const CONNECTED_INDICES=new Uint16Array(CONNECTED_S*K*6);
for(let i=0,k=0;i<CONNECTED_S;i++)for(let j=0;j<K;j++){
 const a=i*(K+1)+j,b=a+K+1;
 CONNECTED_INDICES.set([a,a+1,b,a+1,b+1,b],k);k+=6;
}

// The last part of each arc becomes a Hermite collar, followed by four straight
// rows. Its reflected continuation shares the SAME seam row, including normals.
// This matches the full surface tangent, not only the centreline tangent.
const COLLAR_START=S-40,STRAIGHT_ROWS=4;
const connectedScratch=new Float32Array(LAYER_FLOATS);
export function centreAt(t,aspect,time,cfg){
 const p=original(cfg.orientation===-1?1-t:t,aspect,time,cfg);
 if(cfg.orientation===-1)p[0]=-p[0];
 return p;
}
function hermite(a,b,da,db,t){
 const t2=t*t,t3=t2*t;
 return (2*t3-3*t2+1)*a+(t3-2*t2+t)*da+(-2*t3+3*t2)*b+(t3-t2)*db;
}

export function connectedSeamX(aspect,time,cfg){
 return centreAt(1,aspect,time,cfg)[0]+.12*Math.max(aspect,.7);
}

/** Two opposite arcs, one indexed surface per glass layer. Only outer ends taper.
 * `orientation` describes the first (left) arc. Pointer coordinates are world
 * coordinates; deformation happens after welding, so a pointer never jumps or
 * acts on both arcs at once merely because they are mirrored.
 * This isolated geometry has no reveal/intro or navigation state.
 */
export function connectedGeometry(layer,aspect,time,cfg,out,pointer=null){
 const vertices=out??new Float32Array(CONNECTED_LAYER_FLOATS);
 if(vertices.length!==CONNECTED_LAYER_FLOATS)throw new RangeError('Invalid connected vertex buffer size');
 geometry(layer,aspect,time,cfg,connectedScratch);
 vertices.set(connectedScratch);
 const stride=(K+1)*6,start=COLLAR_START,end=S-STRAIGHT_ROWS,span=end-start;
 const a=centreAt(start/S,aspect,time,cfg),b=centreAt(1,aspect,time,cfg);
 const seamX=connectedSeamX(aspect,time,cfg);
 const step=(seamX-a[0])/(S-start),endX=seamX-STRAIGHT_ROWS*step;
 for(let j=0;j<=K;j++){
  const at=start*stride+j*6,previous=at-stride;
  for(let axis=0;axis<3;axis++){
   const value=vertices[at+axis],tangent=(value-vertices[previous+axis])*span;
   const target=axis===0?endX:value+b[axis]-a[axis],endTangent=axis===0?step*span:0;
   for(let i=start+1;i<=S;i++){
    vertices[i*stride+j*6+axis]=i<=end
     ?hermite(value,target,tangent,endTangent,(i-start)/span)
     :target+(axis===0?(i-end)*step:0);
   }
  }
 }
 // Mirror about the seam and reverse row order; the seam itself is not copied.
 for(let i=S+1;i<=CONNECTED_S;i++)for(let j=0;j<=K;j++){
  const src=(CONNECTED_S-i)*stride+j*6,dst=i*stride+j*6;
  vertices[dst]=2*seamX-vertices[src];
  vertices[dst+1]=vertices[src+1];vertices[dst+2]=vertices[src+2];
 }
 if(pointer?.force)deformConnected(vertices,layer,cfg,pointer);
 updateNormals(vertices,CONNECTED_S);
 return {vertices,indices:CONNECTED_INDICES,seamX};
}

export function deformConnected(vertices,layer,cfg,pointer){
 const mode=cfg.mouseMode||0,radius2=cfg.mouseRadius*cfg.mouseRadius;
 const pull=mode===0?.48:mode===2?.25:mode===3?.32:.65;
 // A smooth world-space field preserves the welded surface and its tangent.
 for(let at=0;at<vertices.length;at+=6){
  const dx=pointer.x-vertices[at],dy=pointer.y-vertices[at+1];
  const force=Math.exp(-(dx*dx+dy*dy)/radius2)*pointer.force*cfg.mouseStrength;
  vertices[at]+=dx*force*pull;vertices[at+1]+=dy*force*pull;vertices[at+2]+=.018*force;
  if(mode===1||mode===3||mode===4){
   const trail=pointer.trail||[];let wx=0,wy=0,total=0;
   for(let i=0;i<trail.length;i++){
    const p=trail[i],x=p.x-vertices[at],y=p.y-vertices[at+1],r=cfg.mouseRadius*(1-i*.045);
    const f=Math.exp(-(x*x+y*y)/(r*r))*p.force*(1-i/trail.length),sign=mode===3?Math.cos(i*.65):1;
    wx+=x*f*sign;wy+=y*f*sign;total+=f;
   }
   const gain=cfg.mouseStrength*(mode===3?.65:.55)/Math.max(1,total);
   vertices[at]+=wx*gain;vertices[at+1]+=wy*gain;
  }
  if(mode===2||mode===4)vertices[at+2]+=force*layer.offset*.12;
 }
}
