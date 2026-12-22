import {S,K,LAYER_FLOATS,joinedTileGeometry,joinedTileCentreline,updateNormals,deformAlongCentreline} from './geometry.js';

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

export function travelDistance(aspect,_orientation,direction){return direction*aspect;}

// The shared centreline of all three tiles, laid out exactly like the vertices.
function ribbonCentreline(aspect,time,cfg){
 const tile=joinedTileCentreline(aspect,time,cfg),line={};
 const left=travelDistance(aspect,cfg.orientation,-1),right=travelDistance(aspect,cfg.orientation,1);
 for(const key of ['x','y','z','t']){
  const a=line[key]=new Float64Array(RIBBON_SEGMENTS+1),src=tile[key];a.set(src,S);
  for(let i=0;i<=S;i++){
   const value=src[S-i];
   if(i<S)a[i]=key==='x'?left-value:value;
   if(i>0)a[2*S+i]=key==='x'?right-value:value;
  }
 }
 return line;
}

export function ribbonGeometry(layer,aspect,time,cfg,out,pointer=null){
 const result=out??new Float32Array(RIBBON_FLOATS);
 const interacting=Boolean(pointer?.force);
 // Calculate deformed normals before rounding translated positions to float32.
 // Very thin glass otherwise shimmers when a completed journey is rebased.
 const v=interacting?(deformationScratch??=new Float64Array(RIBBON_FLOATS)):result;
 joinedTileGeometry(layer,aspect,time,cfg,tile);
 v.set(tile,S*stride);
 const left=travelDistance(aspect,cfg.orientation,-1),right=travelDistance(aspect,cfg.orientation,1);
 for(let i=0;i<=S;i++)for(let j=0;j<=K;j++){
  const src=(S-i)*stride+j*6;
  // Shared seam rows belong to the central tile, without duplicates.
  if(i<S){const at=i*stride+j*6;v[at]=left-tile[src];v[at+1]=tile[src+1];v[at+2]=tile[src+2];v[at+3]=-tile[src+3];v[at+4]=tile[src+4];v[at+5]=tile[src+5];}
  if(i>0){const at=(2*S+i)*stride+j*6;v[at]=right-tile[src];v[at+1]=tile[src+1];v[at+2]=tile[src+2];v[at+3]=-tile[src+3];v[at+4]=tile[src+4];v[at+5]=tile[src+5];}
 }
 if(interacting){
  deformAlongCentreline(v,ribbonCentreline(aspect,time,cfg),layer,cfg,pointer);
  updateNormals(v,RIBBON_SEGMENTS);result.set(v);
 }
 return {vertices:result,indices:RIBBON_INDICES};
}
