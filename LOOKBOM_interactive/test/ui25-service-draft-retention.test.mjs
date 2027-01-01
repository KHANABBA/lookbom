import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCard} from '../web/consultation.mjs';

// Invented text and opaque reference IDs only. No media objects or APIs.
const KEY='lookbom-interactive-a3-v1';
const clock={today:'2027-01-02',now:'2027-01-02T03:00:00.000Z'};
const ID='real-confirmed-id',OTHER='other-confirmed-id';
const confirmed=(id,revision)=>normalizeCard({id,revision,customerName:`고객 ${id}`,
  styleId:'bob',styleSelected:true,salonId:'local-salon',salon:'체험 매장',
  status:'confirmed',sent:true,everSent:true,salonApproved:true,customerApproved:true,
  agreedDurationMinutes:60,agreedPrice:'',salonMemo:'기존 canonical 매장 메모',
  serviceRecord:{services:'',resultNote:'',nextVisit:''}});
const fields=id=>({services:`  커트 초안 ${id}  `,resultNote:`  공개 관리 초안 ${id}  `,
  salonMemo:`비공개 매장 초안 ${id}`,nextVisit:'2099-05-10'});
function initial(){return{schemaVersion:3,saved:['bob'],selectedStyle:'bob',hair:{texture:'직모'},
  salonSettings:{id:'local-salon',name:'체험 매장'},salonSelectedConsultationId:ID,
  card:confirmed(ID,3),consultationHistory:[confirmed(OTHER,2)],
  salonServiceDrafts:{[ID]:{...fields('A'),baseRevision:3},[OTHER]:{...fields('B'),baseRevision:2}}};}

async function withStore(seed,run){
  const previous={window:globalThis.window,localStorage:globalThis.localStorage};
  const records=new Map([[KEY,JSON.stringify(seed)]]),operations=[];
  globalThis.window={addEventListener(){}};
  globalThis.localStorage={getItem:key=>records.get(key)??null,
    setItem(key,value){operations.push(JSON.parse(value));records.set(key,value);},
    removeItem:key=>records.delete(key)};
  const reload=()=>import(new URL(`../web/store.js?ui25-service-retention-${crypto.randomUUID()}`,import.meta.url));
  try{
    const store=await reload();
    await run({store,reload,records,operations,
      card:(id=ID,s=store)=>s.getAllConsultations().find(card=>card.id===id),
      draft:(id=ID,s=store)=>s.getState().salonServiceDrafts?.[id],
      persisted:()=>JSON.parse(records.get(KEY))});
  }finally{
    for(const [name,value]of Object.entries(previous)){
      if(value===undefined)delete globalThis[name];else globalThis[name]=value;
    }
  }
}

const options=(h,extra={})=>({...clock,cardId:ID,expectedRevision:h.card().revision,...extra});
const resultPayload={photoId:'invented-result-ref-1',consentScope:'record',consentedAt:clock.now};
function completeFromDraft(h){
  const draft=h.draft();
  return h.store.consultationAction('complete',{
    serviceRecord:{services:draft.services,resultNote:draft.resultNote,nextVisit:draft.nextVisit},
    salonMemo:draft.salonMemo},{...clock,cardId:ID,expectedRevision:draft.baseRevision});
}

test('service text survives customer edit/send/reply/reconfirm with its stale base and needs explicit review before completion',async()=>{
  await withStore(initial(),async h=>{
    const original=structuredClone(h.draft()),other=structuredClone(h.draft(OTHER));
    const steps=[
      ['edit',{clientNote:'고객이 실제로 고친 내용'},{confirmEdit:true},'draft'],
      ['send',{},{} ,'pending'],
      ['reply',{styleId:'bob',note:'다시 확인한 답장',durationMinutes:75,price:''},{},'proposed'],
      ['accept',{},{} ,'confirmed'],
    ];
    for(const [action,payload,extra,status]of steps){
      h.store.consultationAction(action,payload,options(h,extra));
      assert.equal(h.card().status,status);
      assert.deepEqual(h.draft(),original,`${action} retains all four private fields and the original base`);
      assert.deepEqual(h.draft(OTHER),other);
      assert.deepEqual(h.persisted().salonServiceDrafts[ID],original);
      const restored=await h.reload();
      assert.deepEqual(h.draft(ID,restored),original,`${status} restoration does not discard the retained draft`);
      assert.equal(h.card().serviceRecord.resultNote,'','draft public care is not prematurely committed');
      assert.equal(h.card().salonMemo,'기존 canonical 매장 메모');
    }
    assert.equal(h.card().revision,7);assert.equal(h.draft().baseRevision,3);
    const before=structuredClone(h.card());
    assert.throws(()=>completeFromDraft(h),/내용이 바뀌|새 내용을 확인/);
    assert.deepEqual(h.card(),before);assert.deepEqual(h.draft(),original);
    // This is the explicit review/reapply metadata action used by the salon
    // controller, not automatic rebasing caused by a status transition.
    h.store.setState({salonServiceDrafts:{...h.store.getState().salonServiceDrafts,
      [ID]:{...original,baseRevision:h.card().revision}}});
    assert.deepEqual(h.card(),before);
    const writes=h.operations.length;completeFromDraft(h);
    assert.equal(h.operations.length,writes+1);
    assert.equal(h.card().status,'completed');assert.equal(h.draft(),undefined);
    assert.deepEqual(h.card().serviceRecord,{services:original.services.trim(),resultNote:original.resultNote.trim(),nextVisit:original.nextVisit});
    assert.equal(h.card().salonMemo,original.salonMemo);assert.deepEqual(h.draft(OTHER),other);
    assert.equal(h.operations.at(-1).salonServiceDrafts[ID],undefined,'completion and draft cleanup persist atomically');
  });
});

test('only an explicitly bound own result-photo metadata action carries the matching draft base once atomically',async()=>{
  await withStore(initial(),async h=>{
    const original=structuredClone(h.draft()),other=structuredClone(h.draft(OTHER));
    const before=structuredClone(h.card()),writes=h.operations.length,observed=[];
    const unsubscribe=h.store.subscribe(state=>observed.push(structuredClone(state)));
    h.store.consultationAction('result-photo',resultPayload,options(h,{preserveServiceDraft:true}));
    unsubscribe();
    assert.equal(h.card().revision,before.revision+1);assert.equal(h.card().status,'confirmed');
    assert.equal(h.card().resultPhoto.photoId,resultPayload.photoId);
    assert.deepEqual(h.draft(),{...original,baseRevision:4});assert.deepEqual(h.draft(OTHER),other);
    assert.deepEqual(h.card().serviceRecord,before.serviceRecord);assert.equal(h.card().salonMemo,before.salonMemo);
    assert.equal(h.operations.length,writes+1,'canonical reference metadata and base carry use one write');
    assert.ok(observed.length>0);
    for(const state of observed){
      assert.equal(state.card.resultPhoto.photoId,resultPayload.photoId);
      assert.equal(state.salonServiceDrafts[ID].baseRevision,state.card.revision,'no intermediate stale-draft notification');
    }
    assert.equal(h.operations.at(-1).salonServiceDrafts[ID].baseRevision,4);
    const stable=structuredClone(h.store.getState()),noOpWrites=h.operations.length;
    h.store.consultationAction('result-photo',resultPayload,options(h,{preserveServiceDraft:true}));
    assert.deepEqual(h.store.getState(),stable);assert.equal(h.operations.length,noOpWrites,'repeated reference is a true no-op');
  });
});

test('missing provenance, stale bases, unrelated actions and arbitrary updateCard flags cannot carry a service draft',async()=>{
  const cases=[
    {name:'no opt-in',invoke:h=>h.store.consultationAction('result-photo',resultPayload,options(h))},
    {name:'missing explicit cardId',invoke:h=>h.store.consultationAction('result-photo',resultPayload,{...clock,expectedRevision:3,preserveServiceDraft:true})},
    {name:'missing explicit revision',invoke:h=>h.store.consultationAction('result-photo',resultPayload,{...clock,cardId:ID,preserveServiceDraft:true})},
    {name:'stale explicit revision',invoke:h=>h.store.consultationAction('result-photo',resultPayload,{...clock,cardId:ID,expectedRevision:2,preserveServiceDraft:true})},
    {name:'unrelated action',invoke:h=>h.store.consultationAction('save-salon-memo',{salonMemo:'새 canonical 메모'},options(h,{preserveServiceDraft:true}))},
    {name:'arbitrary updateCard flag',invoke:h=>h.store.updateCard({clientNote:'다른 정규 변경'},options(h,{preserveServiceDraft:true}))},
    {name:'stale draft base',staleBase:true,invoke:h=>h.store.consultationAction('result-photo',resultPayload,options(h,{preserveServiceDraft:true}))},
  ];
  for(const entry of cases){
    const data=initial();if(entry.staleBase)data.salonServiceDrafts[ID].baseRevision=2;
    await withStore(data,async h=>{
      const draft=structuredClone(h.draft()),other=structuredClone(h.draft(OTHER)),before=structuredClone(h.card());
      let refused=false;
      try{entry.invoke(h);}catch(error){assert.ok(error instanceof Error);refused=true;}
      assert.deepEqual(h.draft(),draft,`${entry.name} cannot promote or rewrite private service text`);
      assert.deepEqual(h.draft(OTHER),other);
      if(refused)assert.deepEqual(h.card(),before,`${entry.name} refusal is non-mutating`);
      if(h.card().revision!==draft.baseRevision){
        const latest=structuredClone(h.card());assert.throws(()=>completeFromDraft(h));assert.deepEqual(h.card(),latest);
      }
    });
  }
  const data=initial();data.card.resultPhoto={...resultPayload};data.salonServiceDrafts[ID].baseRevision=2;
  await withStore(data,async h=>{
    const before=structuredClone(h.store.getState()),writes=h.operations.length;
    h.store.consultationAction('result-photo',resultPayload,options(h,{preserveServiceDraft:true}));
    assert.deepEqual(h.store.getState(),before,'a no-op cannot heal an already stale base');
    assert.equal(h.operations.length,writes);
  });
});

test('completion and cancellation clean only their own drafts and terminal reference metadata cannot recreate them',async()=>{
  for(const action of ['complete','cancel'])await withStore(initial(),async h=>{
    const other=structuredClone(h.draft(OTHER)),writes=h.operations.length;
    const payload=action==='complete'?{serviceRecord:{services:'확정 후 실제 기록',resultNote:'공개 관리',nextVisit:''},salonMemo:'완료 비공개 메모'}
      :{by:'customer',reason:'이 상담을 취소합니다.',reasonCode:'other'};
    h.store.consultationAction(action,payload,options(h,{preserveServiceDraft:true}));
    assert.equal(h.operations.length,writes+1);assert.equal(h.draft(),undefined);assert.deepEqual(h.draft(OTHER),other);
    const terminal=structuredClone(h.card());
    assert.equal(terminal.status,action==='complete'?'completed':'cancelled');
    assert.equal(h.operations.at(-1).salonServiceDrafts[ID],undefined);
    try{h.store.consultationAction('result-photo',resultPayload,options(h,{preserveServiceDraft:true}));}
    catch(error){assert.ok(error instanceof Error);}
    assert.equal(h.draft(),undefined);assert.deepEqual(h.draft(OTHER),other);
    assert.equal(h.card().status,terminal.status);assert.deepEqual(h.card().serviceRecord,terminal.serviceRecord);
    const restored=await h.reload();assert.equal(h.draft(ID,restored),undefined);
  });
});
