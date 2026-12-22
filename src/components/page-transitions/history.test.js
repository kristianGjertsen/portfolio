import test from 'node:test';
import assert from 'node:assert/strict';
import {createHistory,visit,serializeHistory,restoreHistory} from './history.js';
const paths=state=>JSON.parse(serializeHistory(state)).pages.map(p=>p.path);

test('new pages append right and alternate orientation on every arrival',()=>{
 let state=createHistory('/');
 for(const [path,orientation] of [['/projects',-1],['/about',1],['/contact',-1]]){
  const next=visit(state,path);
  assert.equal(next.direction,1);assert.equal(next.state.orientation,orientation);state=next.state;
 }
 assert.deepEqual(paths(state),['/','/projects','/about','/contact']);
});
test('jumping back truncates the whole suffix and keeps the actual ancestor node',()=>{
 let state=createHistory('/');
 state=visit(state,'/projects').state;
 const ancestor=state.tail;ancestor.scroll=320;
 state=visit(state,'/about').state;
 state=visit(state,'/contact').state;
 const back=visit(state,'/projects');
 assert.equal(back.direction,-1);assert.equal(back.state.tail,ancestor);
 assert.equal(back.state.tail.scroll,320);
 assert.deepEqual(paths(back.state),['/','/projects']);
 assert.equal(back.state.orientation,1); // Was -1 on the previous visit to projects.
 const forward=visit(back.state,'/contact');
 assert.equal(forward.direction,1);assert.equal(forward.state.orientation,-1);
 assert.deepEqual(paths(forward.state),['/','/projects','/contact']);
});
test('same page and trailing slash are no-ops',()=>{
 const state=createHistory('/about');
 assert.deepEqual(visit(state,'/about/'),{state,direction:0});
});
test('browser back and forward use the same visited-stack rule',()=>{
 let state=createHistory('/');
 for(const p of ['/about','/cv','/contact'])state=visit(state,p).state;
 let result=visit(state,'/cv');assert.equal(result.direction,-1);
 result=visit(result.state,'/about');assert.equal(result.direction,-1);
 result=visit(result.state,'/cv');assert.equal(result.direction,1);
 assert.deepEqual(paths(result.state),['/','/about','/cv']);
});
test('reload restores the stack, orientation and scroll; direct links start clean',()=>{
 let state=visit(createHistory('/'),'/about').state;state.tail.scroll=170;
 const serialized=serializeHistory(state);
 assert.deepEqual(restoreHistory(serialized,'/about'),state);
 assert.deepEqual(restoreHistory(serialized,'/contact'),createHistory('/contact'));
 for(const broken of [null,'bad','{}','{"version":1,"pages":[],"orientation":1}'])assert.deepEqual(restoreHistory(broken,'/cv'),createHistory('/cv'));
});
