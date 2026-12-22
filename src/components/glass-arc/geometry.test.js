import test from 'node:test';
import assert from 'node:assert/strict';
import {geometry,LAYERS,S,K,LAYER_FLOATS} from './geometry.js';
import {DEFAULT_CONFIG,normalizeConfig} from './config.js';

const stride=(K+1)*6;
const close=(a,b,tolerance=2e-6)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);
const pointer={x:.3,y:.08,force:.7,trail:[{x:.28,y:.1,force:.6},{x:.24,y:.14,force:.4}]};
const mirrorPointer=p=>({...p,x:-p.x,trail:p.trail.map(q=>({...q,x:-q.x}))});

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

test('stationary idle time does not leave pointer trails or width changes cached',()=>{
 const cfg={...DEFAULT_CONFIG,mouseMode:1},p=structuredClone(pointer);
 const before=geometry(LAYERS[2],1.8,0,cfg,undefined,p).vertices;
 p.trail[0].x+=.1;
 const moved=geometry(LAYERS[2],1.8,0,cfg,undefined,p).vertices;
 assert.notDeepEqual(before,moved);
 cfg.ribbonWidth=.7;
 assert.notDeepEqual(moved,geometry(LAYERS[2],1.8,0,cfg,undefined,p).vertices);
});
