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
 return pointerPull(original(t,aspect,time,cfg),cfg,pointer);
}

// The original hover: the pointer moves the shared centreline, never single vertices.
function pointerPull(point,cfg,pointer){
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
function centreline(aspect,time,cfg,pointer,intro,range){
 const key=[aspect,time,cfg.ribbonWidth,cfg.idleAmount,cfg.mouseRadius,cfg.mouseStrength,cfg.mouseMode,pointer?.x,pointer?.y,pointer?.force,intro,range?.[0],range?.[1],
  ...(pointer?.trail??[]).flatMap(p=>[p.x,p.y,p.force])];
 if(key.every((v,i)=>v===line.key[i]))return line;
 line.key=key;
 const widthScale=1-(1-MOBILE_WIDTH)*mobileAmount(aspect);
 const lim=Math.max(.00001,intro);
 for(let i=0;i<=S;i++){
  const t=range?range[0]+i/S*(range[1]-range[0]):i/S*lim,c=curve(t,aspect,time,cfg,pointer);
  const a=curve(Math.max(0,t-.0008),aspect,time,cfg,pointer),b=curve(Math.min(1,t+.0008),aspect,time,cfg,pointer);
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.sqrt(dx*dx+dy*dy)||1;
  line.t[i]=t;line.x[i]=c[0];line.y[i]=c[1];line.z[i]=c[2];line.nx[i]=-dy/len;line.ny[i]=dx/len;
  line.w[i]=(.070+.056*Math.pow(Math.sin(Math.PI*t),.88)+.025*Math.sin(t*TAU*1.2+.55)+.011*Math.sin(t*TAU*2.3+1.2))*cfg.ribbonWidth*widthScale;

  line.tip[i]=Math.max(.012,Math.sqrt(clamp(Math.min(t,lim-t)/.055)));
  line.twist[i]=.53*Math.sin(t*TAU*1.25-.5)+.32*Math.sin(t*TAU*2.1+.8)+.09*Math.sin(t*TAU+time*.5)*cfg.idleAmount;
 }
 return line;
}

function singleGeometry(layer,aspect,time,cfg,out,pointer=null,intro=1,range){
 const L=centreline(aspect,time,cfg,pointer,intro,range),T=layer.core?SECTION.core:SECTION.blade,phase=layer.phase;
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

// Join at the actual valley/crest, not at the long tails beyond them. These
// parameters use the resting centreline so idle motion never changes page pitch.
function turningPoint(lo,hi,sign){
 for(let i=0;i<48;i++){
  const a=lo+(hi-lo)/3,b=hi-(hi-lo)/3;
  if(sign*original(a,1,0,{idleAmount:0})[1]<sign*original(b,1,0,{idleAmount:0})[1])hi=b;
  else lo=a;
 }
 return (lo+hi)/2;
}
export const JOIN_RANGE=Object.freeze([turningPoint(0,.2,1),turningPoint(.5,.7,-1)]);
export const JOIN_ROWS=12;
function hermite(a,b,da,db,t){
 const t2=t*t,t3=t2*t;
 return (2*t3-3*t2+1)*a+(t3-2*t2+t)*da+(-2*t3+3*t2)*b+(t3-t2)*db;
}

// A short local adjustment matches the complete cross-section tangent. The
// final single row interval is straight (sub-pixel to a few pixels on screen),
// rather than adding a bridge or stretching the end of the original arc.
function finishJoin(v,aspect){
 const stride=(K+1)*6,start=S-JOIN_ROWS,end=S-1,span=end-start,seam=aspect/2;
 let centreX=0;
 for(let j=0;j<K;j++)centreX+=v[start*stride+j*6]/K;
 const step=(seam-centreX)/JOIN_ROWS;
 for(let j=0;j<=K;j++)for(let axis=0;axis<3;axis++){
  const at=start*stride+j*6+axis,value=v[at],tangent=(value-v[at-stride])*span;
  const target=axis===0?seam-step:v[S*stride+j*6+axis];
  for(let i=start+1;i<=S;i++){
   v[i*stride+j*6+axis]=i<=end
    ?hermite(value,target,tangent,axis===0?step*span:0,(i-start)/span)
    :axis===0?seam:target;
  }
 }
}

// 0 keeps the uniform fit to one page (flattest arc); 1 restores the original
// arc's slope in the middle. Only applies where the fit stretches the arc
// (desktop). The flat ends take up the difference, so the tile still spans
// exactly one page width.
export const ARC_STEEPNESS=0.8;
// Idle gain for the joined tile; its stretched waves otherwise read calmer.
export const TILE_IDLE=1.2;
function tileFrame(aspect){
 const a=original(JOIN_RANGE[0],aspect,0,{idleAmount:0}),b=original(JOIN_RANGE[1],aspect,0,{idleAmount:0});
 const scale=aspect/(b[0]-a[0]),half=aspect/2,c=1-ARC_STEEPNESS*Math.max(0,1-1/scale),centre=(a[0]+b[0])/2;
 // Odd cubic: f(±1)=±1, slope c<1 in the middle and 3-2c at the turning points.
 return x=>{const u=(x-centre)*scale/half;return half*u*(c+(1-c)*u*u);};
}
const tileCfg=cfg=>({...cfg,idleAmount:cfg.idleAmount*TILE_IDLE});

/** One valley-to-crest tile, fitted to one page width, with no extra seam gap.
 * ribbon.js repeats it, mirrored, for the page transitions.
 * The original standalone geometry() remains unchanged.
 */
export function joinedTileGeometry(layer,aspect,time,cfg,out){
 const v=singleGeometry(layer,aspect,time,tileCfg(cfg),out,null,1,JOIN_RANGE).vertices;
 const fit=tileFrame(aspect);
 for(let at=0;at<v.length;at+=6)v[at]=fit(v[at]);
 finishJoin(v,aspect);
 reflect(v);finishJoin(v,aspect);reflect(v);
 updateNormals(v,S);
 if(cfg.orientation===-1)reflect(v);
 return {vertices:v,indices:INDICES};
}

// The same fitting and seam adjustment as joinedTileGeometry, for the shared
// centreline alone. Every layer of a tile deforms around this one line.
function finishLineJoin(c,aspect){
 const start=S-JOIN_ROWS,end=S-1,span=end-start,seam=aspect/2,step=(seam-c[0][start])/JOIN_ROWS;
 for(let axis=0;axis<3;axis++){
  const a=c[axis],value=a[start],tangent=(value-a[start-1])*span,target=axis===0?seam-step:a[S];
  for(let i=start+1;i<=S;i++)a[i]=i<=end?hermite(value,target,tangent,axis===0?step*span:0,(i-start)/span):axis===0?seam:target;
 }
}
function reverseLine(c){
 for(const a of c)a.reverse();
 for(let i=0;i<=S;i++)c[0][i]=-c[0][i];
}
export function joinedTileCentreline(aspect,time,cfg){
 const L=centreline(aspect,time,tileCfg(cfg),null,1,JOIN_RANGE),fit=tileFrame(aspect);
 const x=Float64Array.from(L.x,fit),y=Float64Array.from(L.y),z=Float64Array.from(L.z),t=Float64Array.from(L.t);
 const c=[x,y,z];
 finishLineJoin(c,aspect);reverseLine(c);finishLineJoin(c,aspect);reverseLine(c);
 if(cfg.orientation===-1){reverseLine(c);t.reverse();}
 return {x,y,z,t};
}

/** Pointer deformation of a joined surface, matching the original single arc:
 * the pointer pulls the shared centreline (curve()), and every cross-section
 * follows it rigidly and turns with its tangent. `line` holds one centreline
 * point and its arc parameter per row, in world coordinates.
 */
export function deformAlongCentreline(v,line,layer,cfg,pointer){
 if(!pointer?.force)return;
 const rows=line.x.length-1,stride=(K+1)*6,mode=cfg.mouseMode||0,radius2=cfg.mouseRadius*cfg.mouseRadius;
 const q=new Float64Array((rows+1)*3);
 for(let i=0;i<=rows;i++){const p=pointerPull([line.x[i],line.y[i],line.z[i]],cfg,pointer);q[i*3]=p[0];q[i*3+1]=p[1];q[i*3+2]=p[2];}
 for(let i=0;i<=rows;i++){
  const im=Math.max(0,i-1),ip=Math.min(rows,i+1);
  const tx=line.x[ip]-line.x[im],ty=line.y[ip]-line.y[im],ux=q[ip*3]-q[im*3],uy=q[ip*3+1]-q[im*3+1];
  const lt=Math.hypot(tx,ty)||1,lu=Math.hypot(ux,uy)||1;
  const cos=(tx*ux+ty*uy)/(lt*lu),sin=(tx*uy-ty*ux)/(lt*lu),nx=-uy/lu,ny=ux/lu;
  const cx=q[i*3],cy=q[i*3+1],dz=q[i*3+2]-line.z[i],row=i*stride;
  let local=0,mean=0;
  if(mode===2||mode===4){
   const dx=pointer.x-cx,dy=pointer.y-cy;
   local=Math.exp(-(dx*dx+dy*dy)/radius2)*pointer.force*cfg.mouseStrength;
   for(let j=0;j<K;j++){const at=row+j*6,ox=v[at]-line.x[i],oy=v[at+1]-line.y[i];mean+=((ox*cos-oy*sin)*nx+(ox*sin+oy*cos)*ny)/K;}
  }
  const separation=local*layer.offset*.12*Math.sin(Math.PI*line.t[i])**2;
  for(let j=0;j<=K;j++){
   const at=row+j*6,ox=v[at]-line.x[i],oy=v[at+1]-line.y[i];
   let rx=ox*cos-oy*sin,ry=ox*sin+oy*cos;
   if(local){const d=(rx*nx+ry*ny-mean)*local*.12+separation;rx+=nx*d;ry+=ny*d;}
   v[at]=cx+rx;v[at+1]=cy+ry;v[at+2]+=dz;
  }
 }
}
