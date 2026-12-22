import test from 'node:test';
import assert from 'node:assert/strict';
import {geometry,connectedGeometry,LAYERS,S,K,LAYER_FLOATS,CONNECTED_S,CONNECTED_INDICES,CONNECTED_LAYER_FLOATS} from './geometry.js';
import {DEFAULT_CONFIG,normalizeConfig} from './config.js';

const stride=(K+1)*6;
const close=(a,b,tolerance=2e-6)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);
const pointer={x:.3,y:.08,force:.7,trail:[{x:.28,y:.1,force:.6},{x:.24,y:.14,force:.4}]};
const mirrorPointer=p=>({...p,x:-p.x,trail:p.trail.map(q=>({...q,x:-q.x}))});

function validNormals(vertices){
 for(let at=0;at<vertices.length;at+=6){
  for(let k=0;k<6;k++)assert.ok(Number.isFinite(vertices[at+k]));
  close(Math.hypot(...vertices.subarray(at+3,at+6)),1);
 }
}

test('orientation is a validated discrete config option',()=>{
 assert.equal(normalizeConfig().orientation,1);
 assert.equal(normalizeConfig({orientation:-1}).orientation,-1);
 for(const orientation of [0,2,NaN,'-1'])assert.equal(normalizeConfig({orientation}).orientation,1);
});

test('mirror preserves winding and transforms every position, normal and pointer mode',()=>{
 for(const aspect of [.6,1.8])for(const intro of [.15,1])for(let mouseMode=0;mouseMode<=4;mouseMode++)for(const layer of LAYERS){
  const cfg={...DEFAULT_CONFIG,mouseMode};
  const a=geometry(layer,aspect,2.3,cfg,undefined,pointer,intro);
  const b=geometry(layer,aspect,2.3,{...cfg,orientation:-1},undefined,mirrorPointer(pointer),intro);
  assert.equal(a.indices,b.indices);
  assert.equal(b.vertices.length,LAYER_FLOATS);
  for(let i=0;i<=S;i++)for(let j=0;j<=K;j++)for(let axis=0;axis<6;axis++){
   close(a.vertices[i*stride+j*6+axis]*(axis===0||axis===3?-1:1),b.vertices[(S-i)*stride+j*6+axis]);
  }
 }
});

test('connected topology uses one shared seam ring and stays within 16-bit indices',()=>{
 assert.equal(CONNECTED_INDICES.length,CONNECTED_S*K*6);
 const seamStart=S*(K+1),seamEnd=(S+1)*(K+1)-1;
 const left=new Set(CONNECTED_INDICES.subarray((S-1)*K*6,S*K*6));
 const right=new Set(CONNECTED_INDICES.subarray(S*K*6,(S+1)*K*6));
 for(let i=seamStart;i<=seamEnd;i++)assert.ok(left.has(i)&&right.has(i));
 for(const index of CONNECTED_INDICES)assert.ok(index<(CONNECTED_S+1)*(K+1)&&index<65536);
});

test('idle and mobile variants have matching full cross-sections, tangents and seam normals',()=>{
 for(const aspect of [.55,.8,1.8,2.4])for(const orientation of [1,-1])for(const time of [0,4.7])for(const layer of LAYERS){
  const cfg={...DEFAULT_CONFIG,orientation,idleAmount:2};
  const {vertices:v,seamX}=connectedGeometry(layer,aspect,time,cfg);
  assert.equal(v.length,CONNECTED_LAYER_FLOATS);
  validNormals(v);
  for(let j=0;j<=K;j++){
   const at=S*stride+j*6;
   close(v[at],seamX);
   for(let axis=0;axis<3;axis++)close(v[at+axis]-v[at-stride+axis],v[at+stride+axis]-v[at+axis]);
   close(v[at+3],0);
   for(let axis=3;axis<6;axis++)close(v[at-stride+axis],v[at+stride+axis]);
  }
  // The join has full thickness, unlike the original tapered end.
  const span=Math.hypot(v[S*stride]-v[S*stride+K/2*6],v[S*stride+1]-v[S*stride+K/2*6+1],v[S*stride+2]-v[S*stride+K/2*6+2]);
  assert.ok(span>.015);
  // No changes to the main body positions before the collar.
  const original=geometry(layer,aspect,time,cfg).vertices;
  for(let at=0;at<(S-40)*stride;at+=6)for(let k=0;k<3;k++)assert.equal(v[at+k],original[at+k]);
 }
});

test('mouse deformations stay smooth across the seam for all five modes',()=>{
 for(const orientation of [1,-1])for(let mouseMode=0;mouseMode<=4;mouseMode++){
  const layer=LAYERS[2],cfg={...DEFAULT_CONFIG,orientation,mouseMode};
  const base=connectedGeometry(layer,1.8,1,cfg);
  const at=S*stride,p={...pointer,x:base.seamX+.05,y:base.vertices[at+1]+.02};
  const {vertices:v}=connectedGeometry(layer,1.8,1,cfg,undefined,p);
  validNormals(v);
  assert.notEqual(v[at+2],base.vertices[at+2]);
  for(let j=0;j<=K;j++){
   const offset=at+j*6;
   const left=[],right=[];
   for(let axis=0;axis<3;axis++){
    left.push(v[offset+axis]-v[offset-stride+axis]);
    right.push(v[offset+stride+axis]-v[offset+axis]);
   }
   const dot=left.reduce((sum,x,i)=>sum+x*right[i],0)/(Math.hypot(...left)*Math.hypot(...right));
   assert.ok(dot>.999,'Pointer introduced a seam kink');
  }
 }
});

test('stationary idle time does not leave pointer trails or width changes cached',()=>{
 const cfg={...DEFAULT_CONFIG,mouseMode:1},p=structuredClone(pointer);
 const before=geometry(LAYERS[2],1.8,0,cfg,undefined,p).vertices;
 p.trail[0].x+=.1;
 const moved=geometry(LAYERS[2],1.8,0,cfg,undefined,p).vertices;
 assert.notDeepEqual(before,moved);
 cfg.ribbonWidth=.7;
 assert.notDeepEqual(moved,geometry(LAYERS[2],1.8,0,cfg,undefined,p).vertices);
});
