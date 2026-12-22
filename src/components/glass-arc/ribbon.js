import {S,K,LAYER_FLOATS,geometry,reflect,centreAt,connectedSeamX,updateNormals,deformConnected} from './geometry.js';

// Three tiles cover the current page and either neighbour. Rebase after each
// journey; the mesh is periodic, so this does not change visible geometry.
export const RIBBON_SEGMENTS=3*S;
export const RIBBON_FLOATS=(RIBBON_SEGMENTS+1)*(K+1)*6;
export const RIBBON_INDICES=new Uint16Array(RIBBON_SEGMENTS*K*6);
for(let i=0,k=0;i<RIBBON_SEGMENTS;i++)for(let j=0;j<K;j++){
 const a=i*(K+1)+j,b=a+K+1;
 RIBBON_INDICES.set([a,a+1,b,a+1,b+1,b],k);k+=6;
}
const stride=(K+1)*6,tile=new Float32Array(LAYER_FLOATS);
let deformationScratch;

export function travelDistance(aspect,orientation,direction){
 return direction*2*connectedSeamX(aspect,0,{orientation:direction*orientation,idleAmount:0});
}

function collar(v,aspect,time,cfg){
 // Keep both collars outside the desktop page viewport; the visible original
 // shape stays intact. The last four rows have an exactly matching tangent.
 const start=S-16,end=S-4,span=end-start;
 const a=centreAt(start/S,aspect,time,cfg),b=centreAt(1,aspect,time,cfg);
 const seam=connectedSeamX(aspect,time,cfg),step=(seam-a[0])/(S-start);
 for(let j=0;j<=K;j++)for(let axis=0;axis<3;axis++){
  const at=start*stride+j*6+axis,value=v[at],tangent=(value-v[at-stride])*span;
  const target=axis===0?seam-4*step:value+b[axis]-a[axis],dt=axis===0?step*span:0;
  for(let i=start+1;i<=S;i++){
   const t=(i-start)/span,t2=t*t,t3=t2*t;
   v[i*stride+j*6+axis]=i<=end
    ?(2*t3-3*t2+1)*value+(t3-2*t2+t)*tangent+(-2*t3+3*t2)*target+(t3-t2)*dt
    :target+(axis===0?(i-end)*step:0);
  }
 }
}

export function ribbonGeometry(layer,aspect,time,cfg,out,pointer=null){
 const result=out??new Float32Array(RIBBON_FLOATS);
 const interacting=pointer&&(pointer.force||pointer.trail?.some(p=>p.force));
 // Calculate deformed normals before rounding translated positions to float32.
 // Very thin glass otherwise shimmers when a completed journey is rebased.
 const v=interacting?(deformationScratch??=new Float64Array(RIBBON_FLOATS)):result;
 geometry(layer,aspect,time,cfg,tile);
 collar(tile,aspect,time,cfg);
 reflect(tile);
 collar(tile,aspect,time,{...cfg,orientation:-cfg.orientation});
 reflect(tile);
 updateNormals(tile,S);
 v.set(tile,S*stride);
 const left=travelDistance(aspect,cfg.orientation,-1),right=travelDistance(aspect,cfg.orientation,1);
 for(let i=0;i<=S;i++)for(let j=0;j<=K;j++){
  const src=(S-i)*stride+j*6;
  // Shared seam rows belong to the central tile, without duplicates.
  if(i<S){const at=i*stride+j*6;v[at]=left-tile[src];v[at+1]=tile[src+1];v[at+2]=tile[src+2];v[at+3]=-tile[src+3];v[at+4]=tile[src+4];v[at+5]=tile[src+5];}
  if(i>0){const at=(2*S+i)*stride+j*6;v[at]=right-tile[src];v[at+1]=tile[src+1];v[at+2]=tile[src+2];v[at+3]=-tile[src+3];v[at+4]=tile[src+4];v[at+5]=tile[src+5];}
 }
 if(interacting){deformConnected(v,layer,cfg,pointer);updateNormals(v,RIBBON_SEGMENTS);result.set(v);}
 return {vertices:result,indices:RIBBON_INDICES};
}
