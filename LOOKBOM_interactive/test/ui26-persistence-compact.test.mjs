import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPersistenceNotice} from '../web/persistence-notice.mjs';

// Synthetic host: validates compact eligibility and explicit destructive/conflict
// wording, not a browser viewport, keyboard, CSS layout or native dialog.
test('only ordinary unsaved writes are compact-eligible; conflict and removal retain explicit action wording',()=>{
 let status={pending:true,operation:'set',conflict:false},change,click;
 const attrs=new Map(),calls=[],button={closest:()=>button};
 const root={hidden:true,innerHTML:'',setAttribute:(k,v)=>attrs.set(k,v),contains:x=>x===button,
  addEventListener:(name,fn)=>{click=fn;},removeEventListener(){},replaceChildren(){this.innerHTML='';}};
 const store={getPersistenceState:()=>status,subscribePersistence:fn=>{change=fn;return()=>{};},
  retryPersistence:options=>calls.push(options)};
 const dispose=mountPersistenceNotice(root,store,{lifecycle:null});
 assert.equal(attrs.get('data-persistence-caution'),'false');
 assert.match(root.innerHTML,/persistence-title-compact" aria-hidden="true">아직 저장하지 못했어요/);
 assert.match(root.innerHTML,/창을 닫거나 새로고침하기 전에 다시 저장/,'full recovery instructions remain available to assistive reading');
 assert.match(root.innerHTML,/>다시 저장<\/button>/);
 status={...status,conflict:true};change();
 assert.equal(attrs.get('data-persistence-caution'),'true');
 assert.match(root.innerHTML,/다른 탭에서 저장한 내용.*이 화면의 내용으로 덮어써/s);
 assert.match(root.innerHTML,/>이 화면 내용으로 덮어쓰기<\/button>/);
 click({target:button});assert.deepEqual(calls,[{overwrite:true}]);
 status={pending:true,operation:'remove',conflict:false};change();
 assert.equal(attrs.get('data-persistence-caution'),'true');
 assert.match(root.innerHTML,/이전 기록이 다시 나타날 수 있어요/);
 assert.match(root.innerHTML,/>이 기기의 기록 다시 지우기<\/button>/);
 status={pending:false};change();assert.equal(root.hidden,true);assert.equal(root.innerHTML,'');dispose();
});
