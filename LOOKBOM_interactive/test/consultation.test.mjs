import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCard, transitionCard, isCalendarDate, localCalendarDate} from '../web/consultation.mjs';

const clock = {today:'2026-12-28',now:'2026-12-28T03:00:00.000Z'};
const base = () => ({id:'LB-TEST', customerName:'테스트', styleId:'layered', wants:'층을 가볍게', avoids:'짧은 길이', salon:'테스트 미용실', sent:false, status:'draft', designerNote:'', clientNote:'손질이 쉬우면 좋아요.', preferredDate:'2026-12-28', treatmentHistory:'2026-08 염색', photoId:'source-photo', aiSourceId:'legacy-original', aiResultId:'generated-layered', aiModel:'LOOKBOM WebAR', aiGeneratedAt:'2026-12-28T01:00:00Z', salonMemo:'고객에게 보여주지 않는 매장 메모'});
const step = (card, action, payload={}) => transitionCard(card, action, payload, clock);
const proposed = (card=base(), styleId='bob') => step(step(card,'send'),'propose',{styleId,note:'턱선 아래로 길이를 맞춰요.'});
const confirmed = () => step(proposed(),'accept');

test('v6 final and proposed cards migrate without losing source IDs or public/private note distinctions',()=>{
  for(const status of ['confirmed','completed']){
    const legacy={...base(),status};delete legacy.customerApproved;delete legacy.salonApproved;delete legacy.photoId;
    const result=normalizeCard(legacy);
    assert.equal(result.customerApproved,true);assert.equal(result.salonApproved,true);
    assert.equal(result.aiSourceId,'legacy-original');assert.equal(result.photoId,null);
    assert.equal(result.designerNote,'');assert.equal(result.salonMemo,legacy.salonMemo);
    assert.deepEqual(result.serviceRecord,{services:'',resultNote:'',nextVisit:''});
  }
  const legacy={...base(),status:'proposed',sent:true,designerNote:'가벼운 단발을 제안해요.'};
  delete legacy.proposal;
  const result=normalizeCard(legacy);
  assert.deepEqual(result.proposal,{styleId:'layered',note:legacy.designerNote,durationMinutes:null,price:''});
  assert.equal(result.salonApproved,true);assert.equal(result.customerApproved,false);
  assert.equal(step(result,'accept').status,'confirmed');
});

test('explicit v7 non-approved final data is not silently granted legacy approval',()=>{
  const card=normalizeCard({...base(),status:'confirmed',customerApproved:false,salonApproved:true});
  assert.equal(card.customerApproved,false);
  assert.throws(()=>step(card,'complete',{services:'커트'}),/함께 확정/);
});

test('a salon proposal preserves the requested style and all photo links until customer acceptance',()=>{
  const original=base(),snapshot=structuredClone(original);
  const result=proposed(original,'wave');
  assert.deepEqual(original,snapshot);
  assert.equal(result.styleId,'layered');assert.equal(result.photoId,'source-photo');
  assert.equal(result.aiSourceId,'legacy-original');assert.equal(result.aiResultId,'generated-layered');
  assert.deepEqual(result.proposal,{styleId:'wave',note:'턱선 아래로 길이를 맞춰요.',durationMinutes:null,price:''});
  assert.equal(result.status,'proposed');assert.equal(result.customerApproved,false);assert.equal(result.salonApproved,true);
  assert.equal(result.salonMemo,original.salonMemo);
});

test('accepting a different style clears its obsolete generated result while keeping both original source routes',()=>{
  const card=proposed(),snapshot=structuredClone(card),result=step(card,'accept');
  assert.deepEqual(card,snapshot);
  assert.equal(result.styleId,'bob');assert.equal(result.status,'confirmed');
  assert.equal(result.customerApproved,true);assert.equal(result.salonApproved,true);
  assert.equal(result.photoId,'source-photo');assert.equal(result.aiSourceId,'legacy-original');
  assert.equal(result.aiResultId,null);assert.equal(result.aiModel,null);assert.equal(result.aiGeneratedAt,null);
  assert.equal(result.proposal,null);assert.equal(result.designerNote,card.proposal.note);
  assert.equal(result.salonMemo,card.salonMemo);
});

test('accepting the same requested style keeps the matching generated result',()=>{
  const result=step(proposed(base(),'layered'),'accept');
  assert.equal(result.aiResultId,'generated-layered');assert.equal(result.aiModel,'LOOKBOM WebAR');
  assert.equal(result.styleId,'layered');assert.equal(result.status,'confirmed');
});

test('a salon cannot confirm unilaterally; it sends the original style back for customer confirmation',()=>{
  const result=step(step(base(),'send'),'confirm',{note:'선택하신 스타일로 진행할지 확인해 주세요.'});
  assert.equal(result.status,'proposed');assert.equal(result.customerApproved,false);assert.equal(result.salonApproved,true);
  assert.equal(result.styleId,'layered');assert.equal(result.proposal.styleId,'layered');
  assert.throws(()=>step(result,'complete',{services:'커트'}),/함께 확정/);
  assert.equal(step(step(result,'accept'),'complete',{services:'커트'}).status,'completed');
});

test('keeping the original or asking a question cancels approval without discarding photos',()=>{
  const card=proposed(),kept=step(card,'keep-original');
  assert.equal(kept.status,'asked');assert.equal(kept.proposal,null);assert.equal(kept.styleId,'layered');
  assert.equal(kept.customerApproved,false);assert.equal(kept.salonApproved,false);
  assert.equal(kept.aiSourceId,card.aiSourceId);assert.equal(kept.photoId,card.photoId);
  const asked=step(card,'ask',{note:'묶을 수 있는 길이인가요?'});
  assert.equal(asked.status,'asked');assert.equal(asked.customerApproved,false);assert.equal(asked.salonApproved,false);
  assert.equal(asked.clientNote,'손질이 쉬우면 좋아요.\n[질문] 묶을 수 있는 길이인가요?');
  assert.deepEqual(asked.proposal,card.proposal);assert.equal(asked.photoId,card.photoId);
  assert.throws(()=>step(card,'ask',{note:'   '}),/물어볼 내용/);
});

test('saving unchanged fields preserves a confirmed agreement; a real public edit or hair change invalidates it',()=>{
  const card=confirmed();
  const unchanged=step(card,'edit',{customerName:card.customerName,preferredDate:card.preferredDate,treatmentHistory:card.treatmentHistory,hairChanged:false});
  assert.equal(unchanged.status,'confirmed');assert.equal(unchanged.customerApproved,true);assert.equal(unchanged.salonApproved,true);
  const edited=step(card,'edit',{wants:'조금 더 긴 길이'});
  assert.equal(edited.status,'draft');assert.equal(edited.sent,false);assert.equal(edited.customerApproved,false);assert.equal(edited.salonApproved,false);
  assert.equal(edited.photoId,card.photoId);assert.equal(edited.salonMemo,card.salonMemo);
  const hair=step(card,'edit',{hairChanged:true});
  assert.equal(hair.status,'draft');assert.equal(own(hair,'hairChanged'),false);
  assert.throws(()=>step(card,'edit',{customerApproved:true}),/수정할 수 없는/);
});
const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);

test('editing the requested style invalidates only the generated preview and not uploaded or legacy original photos',()=>{
  const result=step(base(),'edit',{styleId:'softbob'});
  assert.equal(result.styleId,'softbob');assert.equal(result.aiResultId,null);
  assert.equal(result.photoId,'source-photo');assert.equal(result.aiSourceId,'legacy-original');
  assert.equal(result.status,'draft');assert.equal(result.proposal,null);
});

test('new matching AI and six-style WebAR result pairs survive an explicit card edit while stale pairs do not',()=>{
  for(const styleId of ['layered','bob','parting','softbob','wave','color']){
    const mediaId='new-render-'+styleId;
    const result=step(base(),'edit',{styleId,aiResultId:mediaId,aiSourceId:mediaId,aiModel:'LOOKBOM WebAR',aiGeneratedAt:'2026-12-28T02:00:00Z',photoId:null});
    assert.equal(result.styleId,styleId);assert.equal(result.aiResultId,mediaId);assert.equal(result.aiSourceId,mediaId);
    assert.equal(result.aiModel,'LOOKBOM WebAR');assert.equal(result.photoId,null);assert.equal(result.status,'draft');
  }
  const mismatch=step(base(),'edit',{styleId:'bob',aiResultId:'render-bob',aiSourceId:'unmatched-source'});
  assert.equal(mismatch.aiResultId,null);assert.equal(mismatch.aiSourceId,'unmatched-source');
  const stale=step(base(),'edit',{styleId:'wave'});
  assert.equal(stale.aiResultId,null);assert.equal(stale.aiSourceId,'legacy-original');
});

test('calendar checks cover leap years, impossible dates and local-day formatting without UTC slicing',()=>{
  assert.equal(isCalendarDate('2028-02-29'),true);assert.equal(isCalendarDate('2026-02-29'),false);
  for(const value of ['2026-02-30','2026-04-31','2026-13-01','2026-00-01','0000-01-01','2026-1-01','2026-12-28extra'])assert.equal(isCalendarDate(value),false);
  assert.equal(localCalendarDate(new Date(2026,11,28,0,5)),'2026-12-28');
  assert.equal(step({...base(),preferredDate:''},'send').status,'pending');
  assert.equal(step({...base(),preferredDate:'2026-12-28'},'send').status,'pending');
  assert.equal(step({...base(),preferredDate:'2027-01-01'},'send').status,'pending');
  assert.throws(()=>step({...base(),preferredDate:'2026-12-27'},'send'),/오늘 또는 이후/);
  assert.throws(()=>step({...base(),preferredDate:'2026-02-30'},'send'),/올바른 날짜/);
  const draft=step(base(),'edit',{preferredDate:'2026-12-01'});
  assert.equal(draft.preferredDate,'2026-12-01');assert.throws(()=>step(draft,'send'),/오늘 또는 이후/);
});

test('completion stores performed service, result and next-visit request only after mutual agreement',()=>{
  const result=step(confirmed(),'complete',{serviceRecord:{services:'커트 · 클리닉',resultNote:'끝선을 부드럽게 정리함',nextVisit:'2027-02-01'}});
  assert.equal(result.status,'completed');assert.deepEqual(result.serviceRecord,{services:'커트 · 클리닉',resultNote:'끝선을 부드럽게 정리함',nextVisit:'2027-02-01'});
  assert.equal(result.salonMemo,'고객에게 보여주지 않는 매장 메모');
  // Development revision 16 permits an empty service summary after mutual confirmation.
  assert.equal(step(confirmed(),'complete',{services:''}).status,'completed');
  assert.throws(()=>step(confirmed(),'complete',{services:'커트',nextVisit:'2026-12-01'}),/오늘 또는 이후/);
  assert.throws(()=>step(result,'propose',{styleId:'color',note:'다른 컬러'}),/새 상담/);
  assert.throws(()=>step(result,'confirm'),/새 상담/);
  assert.throws(()=>step(result,'reopen'),/새 상담/,'completed history is terminal; retry creates another card');
});

test('unknown operations, invalid proposal styles and accidental empty accept fail without mutating the input',()=>{
  const card=base(),snapshot=structuredClone(card);
  assert.throws(()=>step(card,'unsupported'),/지원하지 않는/);
  assert.throws(()=>step(card,'propose',{styleId:'unknown',note:'제안'}),/스타일/);
  assert.throws(()=>step(card,'propose',{styleId:'bob',note:''}),/제안 내용/);
  assert.throws(()=>step(card,'accept'),/제안/);
  assert.deepEqual(card,snapshot);
});

let storeImport = 0;
async function browserStore(saved, run) {
  const savedWindow = globalThis.window, savedStorage = globalThis.localStorage;
  const key = 'lookbom-interactive-a3-v1', records = new Map(saved ? [[key,JSON.stringify(saved)]] : []), listeners = new Map();
  globalThis.window = {addEventListener(type,callback){listeners.set(type,callback);}};
  globalThis.localStorage = {getItem(name){return records.get(name) ?? null;},setItem(name,value){records.set(name,String(value));},removeItem(name){records.delete(name);}};
  try { await run(await import('../web/store.js?consultation-test='+ ++storeImport),records,listeners,key); }
  finally { if(savedWindow === undefined)delete globalThis.window;else globalThis.window=savedWindow;if(savedStorage === undefined)delete globalThis.localStorage;else globalThis.localStorage=savedStorage; }
}

test('browser storage restores legacy agreement/source links and all five hair properties',async()=>{
  const legacy={saved:['bob'],selectedStyle:'bob',hair:{texture:'직모',density:'많음'},card:{...base(),status:'confirmed',sent:true}};
  await browserStore(legacy,async(store,records,listeners,key)=>{
    const card=store.getState().card;
    assert.equal(card.status,'confirmed');assert.equal(card.customerApproved,true);assert.equal(card.salonApproved,true);
    assert.equal(card.aiSourceId,'legacy-original');assert.equal(card.photoId,'source-photo');
    assert.deepEqual(Object.keys(store.getState().hair).sort(),['damage','density','texture','thickness','time']);
    store.setState({hair:{damage:'많음'}});
    assert.equal(store.getState().hair.texture,'직모');assert.equal(store.getState().hair.density,'많음');
    const external={...legacy,card:{...legacy.card,status:'proposed',designerNote:'같은 스타일로 확인해 주세요.'}};
    records.set(key,JSON.stringify(external));
    listeners.get('storage')({key,newValue:JSON.stringify(external)});
    assert.equal(store.getState().card.proposal.styleId,'layered');assert.equal(store.getState().card.salonApproved,true);
  });
});

test('store consultation actions persist the complete agreement while no-change saves retain approval',async()=>{
  await browserStore(null,async(store,records,listeners,key)=>{
    store.consultationAction('edit',{styleId:'layered',customerName:'테스트'});
    store.consultationAction('send');
    store.consultationAction('propose',{styleId:'bob',note:'가벼운 끝선으로 진행해요.'});
    const accepted=store.consultationAction('accept');
    assert.equal(accepted.card.styleId,'bob');assert.equal(accepted.card.status,'confirmed');
    const same=store.consultationAction('edit',{customerName:accepted.card.customerName});
    assert.equal(same.card.customerApproved,true);assert.equal(same.card.salonApproved,true);
    const persisted=JSON.parse(records.get(key));
    assert.equal(persisted.card.status,'confirmed');assert.equal(persisted.card.customerApproved,true);
    const changed=store.consultationAction('edit',{wants:'기장은 더 길게'},{confirmEdit:true});
    assert.equal(changed.card.status,'draft');assert.equal(changed.card.sent,false);
    assert.equal(JSON.parse(records.get(key)).card.customerApproved,false);
  });
});
