import test from 'node:test';
import assert from 'node:assert/strict';
import {S,K,LAYERS,JOIN_RANGE} from './geometry.js';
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
test('tiles are one page wide, so camera travel matches the content slide',()=>{
 for(const aspect of [.55,1.8])for(const orientation of [1,-1])for(const direction of [-1,1]){
  assert.equal(travelDistance(aspect,orientation,direction),direction*aspect);
 }
});

test('idle and mobile seams have full cross-sections, matching tangents and mirrored normals',()=>{
 for(const aspect of [.55,.8,1.8,2.4])for(const orientation of [1,-1])for(const time of [0,4.7])for(const layer of LAYERS){
  const {vertices:v}=ribbonGeometry(layer,aspect,time,{...DEFAULT_CONFIG,orientation,idleAmount:2});
  for(const [row,seamX] of [[S,-aspect/2],[2*S,aspect/2]]){
   for(let j=0;j<=K;j++){
    const at=row*stride+j*6;
    close(v[at],seamX,2e-6);
    for(let axis=0;axis<3;axis++)close(v[at+axis]-v[at-stride+axis],v[at+stride+axis]-v[at+axis],2e-6);
    close(v[at+3],0);
    for(let axis=3;axis<6;axis++)close(v[at-stride+axis]*(axis===3?-1:1),v[at+stride+axis]);
   }
   // The join has full thickness, unlike the original tapered end.
   const at=row*stride,mid=at+K/2*6;
   assert.ok(Math.hypot(v[at]-v[mid],v[at+1]-v[mid+1],v[at+2]-v[mid+2])>.015);
  }
 }
});

test('the seam is a compact turning point, without the original flat tails',()=>{
 assert.ok(JOIN_RANGE[0]>0 && JOIN_RANGE[0]<.2);
 assert.ok(JOIN_RANGE[1]>.5 && JOIN_RANGE[1]<.7);
 const {vertices:v}=ribbonGeometry(LAYERS[2],1.8,0,{...DEFAULT_CONFIG,idleAmount:0});
 const meanY=i=>Array.from({length:K},(_,j)=>v[i*stride+j*6+1]).reduce((a,b)=>a+b,0)/K;
 assert.ok(meanY(2*S)-meanY(S+Math.round(S*.8))>.025,'The join has become a long flat plateau');
 // Exactly one page between adjacent tile centres.
 close(v[S*stride],-.9);close(v[2*S*stride],.9);close(v[3*S*stride],2.7);
});

test('mouse deformations stay smooth across the seam for all five modes',()=>{
 const pointer={x:.3,y:.08,force:.7,trail:[{x:.28,y:.1,force:.6},{x:.24,y:.14,force:.4}]};
 for(const orientation of [1,-1])for(let mouseMode=0;mouseMode<=4;mouseMode++){
  const layer=LAYERS[2],cfg={...DEFAULT_CONFIG,orientation,mouseMode},at=2*S*stride;
  const base=ribbonGeometry(layer,1.8,1,cfg).vertices.slice();
  const p={...pointer,x:.9+.05,y:base[at+1]+.02};
  const {vertices:v}=ribbonGeometry(layer,1.8,1,cfg,undefined,p);
  for(let k=0;k<v.length;k+=6){for(let n=0;n<6;n++)assert.ok(Number.isFinite(v[k+n]));close(Math.hypot(...v.subarray(k+3,k+6)),1);}
  assert.notEqual(v[at+2],base[at+2]);
  for(let j=0;j<=K;j++){
   const offset=at+j*6,left=[],right=[];
   for(let axis=0;axis<3;axis++){left.push(v[offset+axis]-v[offset-stride+axis]);right.push(v[offset+stride+axis]-v[offset+axis]);}
   const dot=left.reduce((sum,x,i)=>sum+x*right[i],0)/(Math.hypot(...left)*Math.hypot(...right));
   assert.ok(dot>.999,'Pointer introduced a seam kink');
  }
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
