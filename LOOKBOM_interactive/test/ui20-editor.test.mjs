import test from 'node:test';
import assert from 'node:assert/strict';
import {createCustomerEditor} from '../web/customer-edit.mjs';
import {normalizeCard} from '../web/consultation.mjs';
import {publicConsultationDetails} from '../web/consultation-export.mjs';

function harness(status='confirmed') {
  let card=normalizeCard({id:'editor-card',revision:4,status,sent:status!=='draft',styleId:'bob',customerName:'테스트',clientNote:'원래 요청'});
  const actions=[],toasts=[],buttons=new Map();let closed=0,opened=0;
  const ctx={getState:()=>({card}),toast:text=>toasts.push(text),closeModal:()=>closed++,
    consultationAction:(...args)=>actions.push(args),openModal:(html,{onMount})=>{opened++;onMount({querySelector:selector=>({addEventListener:(name,handler)=>buttons.set(selector,handler)})});}};
  return {edit:createCustomerEditor(ctx),actions,toasts,get opened(){return opened;},get closed(){return closed;},
    setCard:next=>{card={...card,...next};},click:selector=>buttons.get(selector)?.({currentTarget:{disabled:false}})};
}

test('outside-panel draft changes apply immediately, while a locked card waits for explicit confirmation',()=>{
  const a=harness('draft');assert.equal(a.edit({clientNote:'새 요청'}),true);assert.equal(a.actions.length,1);assert.equal(a.opened,0);
  const b=harness();let notified=0;assert.equal(b.edit({clientNote:'새 요청'},{onApplied:()=>notified++}),false);
  assert.equal(b.actions.length,0);b.click('[data-customer-edit-confirm]');
  assert.deepEqual(b.actions[0],['edit',{clientNote:'새 요청'},{cardId:'editor-card',expectedRevision:4,confirmEdit:true}]);
  assert.equal(notified,1);b.click('[data-customer-edit-confirm]');assert.equal(b.actions.length,1);
});

test('declining an outside-panel edit or changing the card/revision before confirmation never mutates the consultation',()=>{
  const a=harness();a.edit({clientNote:'새 요청'});a.click('[data-customer-edit-cancel]');a.click('[data-customer-edit-confirm]');assert.equal(a.actions.length,0);
  for(const change of [{revision:5},{id:'different-card'}]){
    const b=harness();b.edit({clientNote:'새 요청'});b.setCard(change);b.click('[data-customer-edit-confirm]');assert.equal(b.actions.length,0);assert.equal(b.toasts.length,1);
  }
});

test('terminal cards and no-op AI analysis attachments never reopen or rewrite historical consultations',()=>{
  for(const status of ['completed','cancelled']){const a=harness(status);assert.equal(a.edit({clientNote:'새 요청'}),false);assert.equal(a.actions.length,0);assert.equal(a.opened,0);}
  const a=harness();assert.equal(a.edit({clientNote:'원래 요청'}),false);assert.equal(a.actions.length,0);assert.equal(a.opened,0);
});

test('public export can omit unentered fields while preserving explicit none, price guidance and private memo exclusion',()=>{
  const rows=publicConsultationDetails({wants:'',avoids:'없음',clientNote:'',salonMemo:'매장만 보는 메모',proposal:{styleId:'bob',durationMinutes:60,price:''}},{},[],{omitEmpty:true});
  assert.equal(rows.some(([label])=>label==='원하는 점'),false);assert.equal(rows.some(([label])=>label==='방문 희망일'),false);
  assert.deepEqual(rows.find(([label])=>label==='피하고 싶은 점'),['피하고 싶은 점','없음']);
  assert.deepEqual(rows.find(([label])=>label==='예상 가격'),['예상 가격','매장에서 안내']);assert.equal(JSON.stringify(rows).includes('매장만 보는 메모'),false);
});
