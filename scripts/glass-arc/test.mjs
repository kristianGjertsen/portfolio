import assert from 'node:assert/strict';
import {DEFAULT_CONFIG,normalizeConfig,scrollMetrics,coverageFromProgress} from '../../src/components/glass-arc/config.js';
import {geometry,separationProgress,LAYERS,LAYER_FLOATS,S,K} from '../../src/components/glass-arc/geometry.js';
const c=normalizeConfig();assert.deepEqual(c,DEFAULT_CONFIG);
assert.equal(normalizeConfig({blueStrength:99}).blueStrength,2.5);
const m=scrollMetrics(1000,c);assert.equal(m.travel,1150);assert.equal(m.coverStart,150);
assert.ok(Math.abs(coverageFromProgress(m.coverStartProgress,c))<1e-9&&coverageFromProgress(1,c)===1&&coverageFromProgress(0,c)===0);

const build=(p,aspect,cfg=c,ptr=null,time=.5)=>LAYERS.map(l=>geometry(l,aspect,time,1,p,ptr,cfg,new Float32Array(LAYER_FLOATS)).vertices);
const maxDiff=(a,b,from=0,to=6)=>{let d=0;for(let k=0;k<a.length;k++)for(let j=0;j<a[k].length;j+=6)for(let q=from;q<to;q++)d=Math.max(d,Math.abs(a[k][j+q]-b[k][j+q]));return d;};
const centroid=v=>{let x=0,y=0,n=0;for(let j=0;j<v.length;j+=6){x+=v[j];y+=v[j+1];n++;}return [x/n,y/n];};
const spread=layers=>{const cs=layers.map(centroid);let s=0;for(let a=0;a<cs.length;a++)for(let b=a+1;b<cs.length;b++)s+=Math.hypot(cs[a][0]-cs[b][0],cs[a][1]-cs[b][1]);return s;};
// Rows where a rim runs backwards against the ribbon: the surface folds over itself there.
const folds=(v,ends=1)=>{let n=0;for(let i=ends;i<=S-ends;i++){const cm=((i-1)*(K+1)+K/4)*6,cp=((i+1)*(K+1)+K/4)*6,tx=v[cp]-v[cm],ty=v[cp+1]-v[cm+1];
 for(let j=0;j<K;j++){const a=((i-1)*(K+1)+j)*6,b=((i+1)*(K+1)+j)*6;if((v[b]-v[a])*tx+(v[b+1]-v[a+1])*ty<0)n++;}}return n;};
let tested=0,maxStep=0,maxTurn=0;
for(const aspect of [.6,1,1.6,1.8,2.5]){
 const rest=build(0,aspect);
 // Nothing moves before the separation starts, and with strength 0 scrolling changes nothing.
 assert.equal(maxDiff(rest,build(c.separationStart*.5,aspect)),0);
 assert.equal(maxDiff(rest,build(.7,aspect,{...c,separationStrength:0})),0);
 let lastSpread=spread(rest);
 for(let p=0;p<=1.0001;p+=.05){
  const layers=build(p,aspect);
  for(const v of layers){
   assert.ok(v.every(Number.isFinite));
   // Orthographic projection: |z| must stay well inside the clip range.
   for(let j=2;j<v.length;j+=6)assert.ok(Math.abs(v[j])<.6,`z ${v[j]}`);
   tested++;
  }
  // Depth order of the layers is preserved, so the stacking never flips.
  const meanZ=layers.map(v=>{let z=0;for(let j=2;j<v.length;j+=6)z+=v[j];return z/(v.length/6);});
  for(let k=1;k<meanZ.length;k++)assert.ok(meanZ[k]>meanZ[k-1],`z order at p=${p}`);
  // The layers only move further apart while scrolling down (the cover's lift may even out a hair at the end).
  const s=spread(layers);assert.ok(s>=lastSpread*.995,`spread shrinks at p=${p.toFixed(2)}: ${s} < ${lastSpread}`);lastSpread=s;
  // Continuous: a tiny scroll step gives a tiny change.
  const next=build(p+.002,aspect),step=maxDiff(layers,next,0,3);maxStep=Math.max(maxStep,step);
  assert.ok(step<.012,`jump ${step} at p=${p}`);
  // Desktop formats: the resting ribbon has no folds, and the separation must not create any. The normals
  // (and with them the reflections) then also change smoothly. Narrow formats keep the original's own folds.
  if(aspect>=1.6){
   for(const v of layers)assert.equal(folds(v),0,`fold at aspect ${aspect}, p=${p.toFixed(2)}`);
   const turn=maxDiff(layers,next,3,6);maxTurn=Math.max(maxTurn,turn);assert.ok(turn<.08,`normal jump ${turn} at p=${p}`);
  }
 }
 assert.ok(lastSpread>spread(rest)*1.5,'layers separate clearly');
}
// Deterministic and reversible: the same progress always gives the same mesh, whichever way we got there.
const there=build(.6,1.8);build(.9,1.8);build(.2,1.8);assert.equal(maxDiff(there,build(.6,1.8)),0);
// The pointer fades out during the separation.
const ptr={x:0,y:0,force:1},pull=p=>maxDiff(build(p,1.8,c,ptr),build(p,1.8,c,null));
assert.ok(pull(1)<pull(0)*.5,`pointer ${pull(1)} vs ${pull(0)}`);
assert.equal(separationProgress(c.separationStart,c),0);assert.equal(separationProgress(c.separationEnd,c),1);
console.log(`${tested} geometry checks passed; largest change per 0.2 % scroll ${maxStep.toFixed(4)} (normals ${maxTurn.toFixed(3)}); cover starts at ${Math.round(m.coverStartProgress*100)} % scroll.`);

import {makeStory,transformStoryLayer,PAGE_STYLE} from '../../src/components/glass-arc/composition.js';
function storyBuild(scroll,aspect){
 const pose=makeStory(scroll);
 return LAYERS.map((l,i)=>transformStoryLayer(geometry(l,aspect,.5,1,0,null,c,new Float32Array(LAYER_FLOATS),0).vertices,i,aspect,pose,c));
}
let storyChecks=0,maxStoryStep=0,maxStoryNormal=0,maxFold=0;
for(const aspect of [.6,1,1.6,1.8,2.5]){
 const rest=build(0,aspect);assert.equal(maxDiff(rest,storyBuild(0,aspect)),0);
 for(let k=0;k<=60;k++){
  const scroll=k*.1,a=storyBuild(scroll,aspect),b=storyBuild(scroll+.001,aspect);
  const step=maxDiff(a,b,0,3),turn=maxDiff(a,b,3,6);
  maxStoryStep=Math.max(maxStoryStep,step);maxStoryNormal=Math.max(maxStoryNormal,turn);
  assert.ok(step<.004,'position step '+step+' at '+scroll);
  assert.ok(turn<.01,'normal step '+turn+' at '+scroll+' aspect '+aspect);
  for(let i=0;i<a.length;i++){
   const v=a[i];assert.ok(v.every(Number.isFinite));for(let j=2;j<v.length;j+=6)assert.ok(Math.abs(v[j])<.6);
   // The rounded end caps turn by design and lie outside the stage on desktop, so they are not checked here.
   if(aspect>=1.6){const n=folds(v,4);maxFold=Math.max(maxFold,n);assert.equal(n,0,'fold at '+scroll+' aspect '+aspect);}
   storyChecks++;
  }
 }
 const a=storyBuild(2,aspect);storyBuild(4,aspect);assert.equal(maxDiff(a,storyBuild(2,aspect)),0);
 assert.ok(maxDiff(rest,storyBuild(1.2,aspect),0,3)>.03,'visible movement');
}
// Opening remains smooth even though the layers now travel visibly apart.
assert.ok(maxStoryStep<.0015,'story motion too fast '+maxStoryStep);
if(PAGE_STYLE==='parallax'){
 // Test relative layer spacing, not just overall movement of the ribbon.
 for(const aspect of [.6,1,1.8,2.5]){
  const rest=storyBuild(0,aspect),opened=storyBuild(1.1,aspect),closed=storyBuild(2.8,aspect),again=storyBuild(3.9,aspect);
  // Screen-space clearance: compare the actual top/bottom edges in vertical screen strips.
  // Centroid distance alone can pass while wide glass surfaces still overlap.
  const bins=opened.map(v=>{
   const strips=Array.from({length:20},()=>[Infinity,-Infinity]);
   for(let k=0;k<v.length;k+=6){
    const n=Math.floor((v[k]/aspect+.5)*20);
    if(n>=0&&n<20){strips[n][0]=Math.min(strips[n][0],v[k+1]);strips[n][1]=Math.max(strips[n][1],v[k+1]);}
   }
   return strips;
  });
  for(let layer=1;layer<5;layer++)for(let strip=2;strip<18;strip++){
   const gap=bins[layer][strip][0]-bins[layer-1][strip][1];
   assert.ok(Number.isFinite(gap)&&gap>.025,'visible gap '+gap+' at aspect '+aspect);
  }
  assert.ok(maxDiff(opened,storyBuild(1.25,aspect),0,3)>.008,'open layers keep flowing with scroll');
  assert.ok(spread(opened)>spread(rest)*2,'clear splitting at aspect '+aspect);
  assert.ok(spread(again)>spread(rest)*2,'opening repeats at aspect '+aspect);
  assert.ok(maxDiff(rest,closed)<1e-6,'layers fully reassemble');
  // The unfurl/gather phases stay directional; the open pose now keeps flowing.
  let previous=spread(rest);
  for(let step=1;step<=8;step++){
   const current=spread(storyBuild(step*.1,aspect));
   assert.ok(current>=previous-1e-5,'opening must not rock backwards');previous=current;
  }
  previous=spread(storyBuild(1.5,aspect));
  for(let step=16;step<=28;step++){
   const current=spread(storyBuild(step*.1,aspect));
   assert.ok(current<=previous+1e-5,'gathering must not reopen');previous=current;
  }
 }

}else{
 for(let k=0;k<=60;k++)assert.equal(makeStory(k*.1).open,0);
}
console.log(storyChecks+' transformed arc checks passed; max position step '+maxStoryStep.toFixed(5)+', normal step '+maxStoryNormal.toFixed(5)+', desktop folds '+maxFold);
