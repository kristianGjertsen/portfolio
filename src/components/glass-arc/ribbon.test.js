import test from 'node:test';
import assert from 'node:assert/strict';
import {S,K,LAYERS,geometry} from './geometry.js';
import {ribbonGeometry,travelDistance,RIBBON_INDICES,RIBBON_FLOATS} from './ribbon.js';
import {DEFAULT_CONFIG} from './config.js';
const stride=(K+1)*6;
const close=(a,b,tolerance=4e-5)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);

test('rebasing after either travel direction preserves visible positions and normals',()=>{
 for(const aspect of [.55,.8,1.8])for(const orientation of [1,-1])for(const direction of [1,-1])for(const time of [0,3.7])for(const layer of LAYERS){
  const cfg={...DEFAULT_CONFIG,orientation};
  const current=ribbonGeometry(layer,aspect,time,cfg).vertices;
  const arrived=ribbonGeometry(layer,aspect,time,{...cfg,orientation:-orientation}).vertices;
  const distance=travelDistance(aspect,orientation,direction);
  for(let i=2;i<S-2;i++)for(let j=0;j<=K;j++)for(let axis=0;axis<6;axis++){
   const a=(S*(1+direction)+i)*stride+j*6+axis,b=(S+i)*stride+j*6+axis;
   close(current[a]-(axis===0?distance:0),arrived[b],axis<3?2e-6:4e-4);
  }
 }
});
test('both seams share straight cross-sections and finite unit normals',()=>{
 for(const orientation of [1,-1])for(const layer of LAYERS){
  const {vertices:v}=ribbonGeometry(layer,1.8,2,{...DEFAULT_CONFIG,orientation});
  assert.equal(v.length,RIBBON_FLOATS);
  for(const i of [S,2*S])for(let j=0;j<=K;j++){
   const at=i*stride+j*6;
   for(let axis=0;axis<3;axis++)close(v[at+axis]-v[at-stride+axis],v[at+stride+axis]-v[at+axis],2e-6);
  }
  for(let at=0;at<v.length;at+=6){for(let k=0;k<6;k++)assert.ok(Number.isFinite(v[at+k]));close(Math.hypot(...v.subarray(at+3,at+6)),1);}
 }
 for(const index of RIBBON_INDICES)assert.ok(index<RIBBON_FLOATS/6&&index<65536);
});
test('the central body retains the original glass shape',()=>{
 for(const orientation of [1,-1])for(const layer of LAYERS){
  const cfg={...DEFAULT_CONFIG,orientation};
  const original=geometry(layer,1.8,1,cfg).vertices;
  const ribbon=ribbonGeometry(layer,1.8,1,cfg).vertices;
  for(let i=17;i<S-17;i++)for(let j=0;j<=K;j++)for(let axis=0;axis<6;axis++)close(original[i*stride+j*6+axis],ribbon[(S+i)*stride+j*6+axis]);
 }
});

test('rebasing also preserves a live pointer and its trail',()=>{
 for(const direction of [1,-1])for(const orientation of [1,-1])for(const mouseMode of [0,2,4]){
  const aspect=1.8,cfg={...DEFAULT_CONFIG,orientation,mouseMode},layer=LAYERS[2];
  const distance=travelDistance(aspect,orientation,direction);
  const pointer={x:.2,y:.1,force:.6,trail:[{x:.1,y:.15,force:.4}]};
  const translated={...pointer,x:pointer.x+distance,trail:pointer.trail.map(p=>({...p,x:p.x+distance}))};
  const a=ribbonGeometry(layer,aspect,2,cfg,undefined,translated).vertices;
  const b=ribbonGeometry(layer,aspect,2,{...cfg,orientation:-orientation},undefined,pointer).vertices;
  for(let i=17;i<S-17;i++)for(let j=0;j<=K;j++)for(let axis=0;axis<6;axis++){
   close(a[(S*(1+direction)+i)*stride+j*6+axis]-(axis===0?distance:0),b[(S+i)*stride+j*6+axis],axis<3?2e-6:4e-4);
  }
 }
});
