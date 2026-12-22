import test from 'node:test';
import assert from 'node:assert/strict';
import {joinedTileGeometry,LAYERS,S,K,LAYER_FLOATS} from './geometry.js';
import {DEFAULT_CONFIG,normalizeConfig} from './config.js';

const stride=(K+1)*6;
const close=(a,b,tolerance=2e-6)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);

test('orientation is a validated discrete config option',()=>{
 assert.equal(normalizeConfig().orientation,1);
 assert.equal(normalizeConfig({orientation:-1}).orientation,-1);
 for(const orientation of [0,2,NaN,'-1'])assert.equal(normalizeConfig({orientation}).orientation,1);
});

test('numeric settings are clamped to their range',()=>{
 assert.equal(normalizeConfig({mouseRadius:5}).mouseRadius,.4);
 assert.equal(normalizeConfig({idleAmount:-1}).idleAmount,0);
 assert.equal(normalizeConfig({gloss:NaN}).gloss,DEFAULT_CONFIG.gloss);
});

test('the mirrored tile reverses rows and reflects every position and normal',()=>{
 for(const aspect of [.6,1.8])for(const layer of LAYERS){
  const a=joinedTileGeometry(layer,aspect,2.3,DEFAULT_CONFIG).slice();
  const b=joinedTileGeometry(layer,aspect,2.3,{...DEFAULT_CONFIG,orientation:-1});
  assert.equal(b.length,LAYER_FLOATS);
  for(let i=0;i<=S;i++)for(let j=0;j<=K;j++)for(let axis=0;axis<6;axis++){
   close(a[i*stride+j*6+axis]*(axis===0||axis===3?-1:1),b[(S-i)*stride+j*6+axis]);
  }
 }
});

test('the cached centreline follows width and idle changes',()=>{
 const cfg={...DEFAULT_CONFIG};
 const before=joinedTileGeometry(LAYERS[2],1.8,0,cfg).slice();
 cfg.ribbonWidth=.7;
 const narrow=joinedTileGeometry(LAYERS[2],1.8,0,cfg).slice();
 assert.notDeepEqual(before,narrow);
 cfg.idleAmount=0;
 assert.notDeepEqual(narrow,joinedTileGeometry(LAYERS[2],1.8,0,cfg));
});
