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
const folds=v=>{let n=0;for(let i=1;i<S;i++){const cm=((i-1)*(K+1)+K/4)*6,cp=((i+1)*(K+1)+K/4)*6,tx=v[cp]-v[cm],ty=v[cp+1]-v[cm+1];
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

import {chapterAt,makeTrack,sampleTrack,makeStory,storyPoint,storySeparation,storyBlend,storyOpening,PAGE_STYLE} from '../../src/components/glass-arc/composition.js';
const track=makeTrack([[1.15,2.1],[2.1,3.2],[3.2,4],[4,4.8]]);
assert.equal(storySeparation(0),0);assert.equal(storySeparation(.3),.3);assert.equal(storySeparation(1),0);
assert.ok(storySeparation(.43)>.4);assert.equal(storyBlend(0),0);assert.equal(storyBlend(1),1);
assert.equal(chapterAt([0,1,2,3],1.5),1.5);
assert.ok(sampleTrack(track,2.6).w>sampleTrack(track,1.6).w);
let storyChecks=0,maxStoryStep=0;
function storyBuild(p,ch,scroll,aspect,ptr=null,hover=0){
 const story=makeStory(p,ch,scroll,track,hover,ptr);
 return LAYERS.map(l=>geometry(l,aspect,.5,1,storySeparation(p),ptr,c,new Float32Array(LAYER_FLOATS),coverageFromProgress(p,c),story).vertices);
}
for(const aspect of [.6,1,1.8,2.5]){
 const rest=build(0,aspect);assert.equal(maxDiff(rest,storyBuild(0,0,0,aspect)),0);
 assert.ok(spread(storyBuild(.43,0,.5,aspect))>spread(rest)*1.05,'hero layers must peel');
 for(const p of [0,.25,.43,.53,.65,.8,.96,1]){
  const ch=0,scroll=p*1.15,a=storyBuild(p,ch,scroll,aspect),b=storyBuild(Math.min(1,p+.001),ch,scroll+.00115,aspect);
  for(const v of a){assert.ok(v.every(Number.isFinite));for(let k=2;k<v.length;k+=6)assert.ok(Math.abs(v[k])<.6);storyChecks++;}
  const step=maxDiff(a,b,0,3);maxStoryStep=Math.max(maxStoryStep,step);assert.ok(step<.05,'story jump '+step+' p='+p+' aspect='+aspect);
 }
 for(const ch of [0,.5,1,1.5,2,2.5,3]){
  const a=storyBuild(1,ch,1.15+ch,aspect),b=storyBuild(1,ch,1.15+ch,aspect);
  assert.equal(maxDiff(a,b),0);
  for(const v of a){assert.ok(v.every(Number.isFinite));for(let k=3;k<v.length;k+=6)assert.ok(Math.hypot(v[k],v[k+1],v[k+2])<1.001);storyChecks++;}
 }
}
if(PAGE_STYLE==='parallax'){
 const t=.5,delta=.1,st0=makeStory(1,0,2,track),st1=makeStory(1,0,2+delta,track),cfg={...c,idleAmount:0};
 const a=storyPoint(t,1.8,0,cfg,st0),b=storyPoint(t+delta/1.54,1.8,0,cfg,st1);assert.ok(Math.abs(a.x-b.x)<1e-9);
}else{
 const a=storyPoint(.5,1.8,0,c,makeStory(1,.99999,2,track)),b=storyPoint(.5,1.8,0,c,makeStory(1,1.00001,2,track));assert.ok(Math.abs(a.x-b.x)<.001);
}
console.log(storyChecks+' cohesive arc checks passed ('+PAGE_STYLE+'); max position step '+maxStoryStep.toFixed(4));

const openingStory=makeStory(1,1,2,track);
const apertures=Array.from({length:101},(_,i)=>storyOpening(openingStory,i/100,4,c));
assert.ok(Math.min(...apertures)>0);
assert.ok(Math.max(...apertures)>Math.min(...apertures)*2);
assert.equal(storyOpening(openingStory,.5,2,c),0);
assert.equal(storyOpening(makeStory(0,0,0,track),.5,4,c),0);
assert.equal(storyOpening(openingStory,.5,4,{...c,separationStrength:0}),0);
const closed=storyBuild(1,1,2,1.8);
const shut=LAYERS.map(l=>geometry(l,1.8,.5,1,0,null,{...c,separationStrength:0},new Float32Array(LAYER_FLOATS),1,openingStory).vertices);
assert.ok(maxDiff(closed,shut,0,3)>.02);
console.log('Recurring separation checks passed');
