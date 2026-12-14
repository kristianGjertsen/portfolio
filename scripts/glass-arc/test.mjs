import assert from 'node:assert/strict';
import {DEFAULT_CONFIG,normalizeConfig,scrollMetrics} from '../../src/components/glass-arc/config.js';
import {geometry,fitGeometry,LAYERS,S,K} from '../../src/components/glass-arc/geometry.js';
const c=normalizeConfig();assert.deepEqual(c,DEFAULT_CONFIG);
assert.equal(normalizeConfig({blueStrength:99}).blueStrength,2.5);
const m=scrollMetrics(1000,c);assert.equal(m.travel,1150);assert.equal(m.coverStart,150);assert.ok(m.coverageAtJoin>.45&&m.coverageAtJoin<.55);
let tested=0,maxSeam=0;
for(const aspect of [.6,1,1.8,2.5])for(const p of [0,.1,.25,.4,c.joinAt,.8]){
 const meshes=fitGeometry(LAYERS.map(l=>geometry(l,aspect,.5,1,p,null,c)),aspect,p);
 for(const {vertices,indices} of meshes){assert.ok(vertices.every(Number.isFinite));assert.ok(indices.every(i=>i<vertices.length/6));tested++;
 if(p>=c.joinAt){for(let j=0;j<=K;j++){const a=j*6,b=(S*(K+1)+j)*6;const d=Math.hypot(vertices[a]-vertices[b],vertices[a+1]-vertices[b+1],vertices[a+2]-vertices[b+2]);maxSeam=Math.max(d,maxSeam);assert.ok(d<1e-5,`seam: ${d}`);}}
 if(p>=.25)for(let j=0;j<vertices.length;j+=6){assert.ok(Math.abs(vertices[j])<=aspect/2+1e-5);assert.ok(Math.abs(vertices[j+1])<=.5+1e-5);}
 }
}
console.log(`${tested} geometry checks passed; maximum welded seam gap ${maxSeam}; cover at join ${Math.round(m.coverageAtJoin*100)}%.`);
