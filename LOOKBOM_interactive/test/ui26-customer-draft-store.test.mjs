import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCard} from '../web/consultation.mjs';

const KEY='lookbom-interactive-a3-v1';
const clock={today:'2027-01-02',now:'2027-01-02T03:00:00.000Z'};
const clearVisit={preferredDate:false,preferredTime:false};
const makeCard=(id,revision,status='draft')=>normalizeCard({id,revision,status,
  customerName:`고객 ${id}`,styleId:'bob',styleSelected:true,salonId:'local-salon',salon:'체험 매장',
  clientNote:`정규 내용 ${id}`,hairSnapshot:{texture:'직모'},
  ...(['completed','cancelled'].includes(status)?{sent:true,everSent:true,
    salonApproved:true,customerApproved:true,serviceRecord:{services:'보존할 기록',resultNote:'관리 안내',nextVisit:''}}:{})});
function seed(){return{schemaVersion:3,saved:['bob'],selectedStyle:'bob',hair:{texture:'직모'},
  salonSettings:{id:'local-salon',name:'체험 매장'},salonSelectedConsultationId:'card-B',
  card:makeCard('card-A',7),consultationHistory:[makeCard('card-B',4),makeCard('done-C',9,'completed'),makeCard('cancel-D',6,'cancelled')],
  customerCardDrafts:{
    'done-C':{baseRevision:2,fields:{clientNote:'예전에 남은 완료 카드 초안'},unfinishedVisit:{...clearVisit}},
    'cancel-D':{baseRevision:3,fields:{wants:'예전에 남은 취소 카드 초안'},unfinishedVisit:{...clearVisit}}
  }};}

async function withStore(initial,run){
  const previous={window:globalThis.window,localStorage:globalThis.localStorage};
  const records=new Map([[KEY,JSON.stringify(initial)]]),handlers=new Map(),operations=[];
  const control={failSet:false};
  globalThis.window={addEventListener:(type,fn)=>handlers.set(type,fn)};
  globalThis.localStorage={getItem:key=>records.get(key)??null,
    setItem(key,value){operations.push({operation:'set',key,value});
      if(control.failSet)throw Object.assign(new Error('invented storage refusal'),{name:'QuotaExceededError'});
      records.set(key,value);},removeItem:key=>records.delete(key)};
  const reload=()=>import(new URL(`../web/store.js?ui26-customer-draft-${crypto.randomUUID()}`,import.meta.url));
  try{
    const store=await reload();
    for(const name of ['getCustomerDraft','saveCustomerDraft','rebaseCustomerDraft','dropCustomerDraft'])
      assert.equal(typeof store[name],'function',`${name} is an explicit private draft API`);
    await run({store,reload,records,operations,control,persisted:()=>JSON.parse(records.get(KEY)),
      card:(id,s=store)=>s.getAllConsultations().find(card=>card.id===id)});
  }finally{
    for(const [name,value]of Object.entries(previous)){
      if(value===undefined)delete globalThis[name];else globalThis[name]=value;
    }
  }
}

const canonical=store=>store.getAllConsultations().sort((a,b)=>a.id.localeCompare(b.id));
const save=(store,id,fields,baseRevision,unfinishedVisit=clearVisit)=>
  store.saveCustomerDraft(id,fields,{baseRevision,unfinishedVisit:{...unfinishedVisit}});

test('private sparse customer text survives reload and selection without changing canonical cards, with owned per-card getters',async()=>{
  await withStore(seed(),async h=>{
    const {store}=h,before=structuredClone(canonical(store));
    const profile=structuredClone(store.getState().hair),salonSelection=store.getState().salonSelectedConsultationId;
    const fields={clientNote:'  아직 전달하지 않은 <고객 메모>  ',preferredDate:'2027-0',preferredTime:'1'};
    save(store,'card-A',fields,7,{preferredDate:true,preferredTime:true});
    save(store,'card-B',{wants:'B 카드에서만 작성'},4);
    fields.clientNote='호출 뒤 바꾼 입력';
    assert.deepEqual(canonical(store),before,'typing is private metadata, not canonical/history/revision mutation');
    assert.deepEqual(store.getState().hair,profile);assert.equal(store.getState().salonSelectedConsultationId,salonSelection);
    assert.equal(store.getState().selectedStyle,'bob');
    assert.deepEqual(store.getCustomerDraft('card-A'),{baseRevision:7,
      fields:{clientNote:'  아직 전달하지 않은 <고객 메모>  ',preferredDate:'2027-0',preferredTime:'1'},
      unfinishedVisit:{preferredDate:true,preferredTime:true}});
    assert.deepEqual(store.getCustomerDraft('card-B').fields,{wants:'B 카드에서만 작성'});
    assert.equal(store.getCustomerDraft('unknown-card'),null);
    const owned=store.getCustomerDraft('card-A');
    try{owned.fields.clientNote='getter 변조';owned.unfinishedVisit.preferredDate=false;}catch(error){assert.ok(error instanceof TypeError);}
    assert.equal(store.getCustomerDraft('card-A').fields.clientNote,'  아직 전달하지 않은 <고객 메모>  ');
    assert.equal(store.getCustomerDraft('card-A').unfinishedVisit.preferredDate,true);
    store.selectConsultation('card-B');store.selectConsultation('card-A');
    assert.deepEqual(canonical(store),before);
    const reloaded=await h.reload();
    assert.deepEqual(reloaded.getCustomerDraft('card-A'),store.getCustomerDraft('card-A'));
    assert.deepEqual(reloaded.getCustomerDraft('card-B'),store.getCustomerDraft('card-B'));
    assert.deepEqual(canonical(reloaded),before);
    assert.deepEqual(h.persisted().customerCardDrafts['card-A'],store.getCustomerDraft('card-A'));
  });
});

test('private draft whitelist, field caps and types reject before any mutation while retaining explicit empty sparse values',async()=>{
  await withStore(seed(),async h=>{
    const {store}=h;
    save(store,'card-A',{clientNote:'',customerName:'이름',treatmentHistory:'기록'},7);
    assert.deepEqual(store.getCustomerDraft('card-A').fields,{clientNote:'',customerName:'이름',treatmentHistory:'기록'});
    save(store,'card-A',{wants:'새 희망'},7);
    assert.deepEqual(store.getCustomerDraft('card-A').fields,{clientNote:'',customerName:'이름',treatmentHistory:'기록',wants:'새 희망'});
    const forbidden=['salon','styleId','hair','photoId','aiSourceId','aiResultId','status','salonApproved','customerApproved','provider'];
    const invalid=[null,[],{clientNote:null},{clientNote:1},{clientNote:{}},
      ...forbidden.map(key=>({[key]:'보관하면 안 되는 값'})),
      JSON.parse('{"__proto__":{"polluted":true}}')];
    for(const fields of invalid){
      const before=structuredClone(store.getState()),writes=h.operations.length;
      assert.throws(()=>save(store,'card-A',fields,7));
      assert.deepEqual(store.getState(),before);assert.equal(h.operations.length,writes);
    }
    const caps={customerName:4000,wants:4000,avoids:4000,clientNote:4000,salonId:4000,treatmentHistory:4000,preferredDate:10,preferredTime:5};
    for(const [field,cap]of Object.entries(caps)){
      const before=structuredClone(store.getState()),writes=h.operations.length;
      assert.throws(()=>save(store,'card-A',{[field]:'x'.repeat(cap+1)},7));
      assert.deepEqual(store.getState(),before);assert.equal(h.operations.length,writes);
    }
    save(store,'card-A',{clientNote:'가'.repeat(4000)},7);
    assert.equal(store.getCustomerDraft('card-A').fields.clientNote.length,4000);
    for(const baseRevision of [-1,1.5,true,'7',undefined]){
      const before=structuredClone(store.getState());
      assert.throws(()=>store.saveCustomerDraft('card-A',{clientNote:'틀린 기준'},{baseRevision,unfinishedVisit:{...clearVisit}}));
      assert.deepEqual(store.getState(),before);
    }
    const before=structuredClone(store.getState());
    assert.throws(()=>store.saveCustomerDraft('card-A',{clientNote:'잘못된 marker'},
      {baseRevision:7,unfinishedVisit:{preferredDate:'yes',preferredTime:false}}));
    assert.deepEqual(store.getState(),before);
  });
});

test('canonical update and edit consume only matching finished drafts atomically, including same-value metadata-only consumption',async()=>{
  for(const route of ['updateCard','consultationAction'])await withStore(seed(),async h=>{
    const {store}=h;
    save(store,'card-B',{clientNote:'다른 카드 초안'},4);
    save(store,'card-A',{clientNote:'반영할 고객 메모'},7,{preferredDate:true,preferredTime:false});
    const apply=(patch,revision)=>route==='updateCard'
      ?store.updateCard(patch,{...clock,cardId:'card-A',expectedRevision:revision,consumeCustomerDraft:true})
      :store.consultationAction('edit',patch,{...clock,cardId:'card-A',expectedRevision:revision,consumeCustomerDraft:true});
    const unfinished=structuredClone(store.getState());
    assert.throws(()=>apply({clientNote:'반영할 고객 메모'},7),'unfinished native input requires re-entry before commit');
    assert.deepEqual(store.getState(),unfinished);
    save(store,'card-A',{},7);
    if(route==='consultationAction'){
      const before=structuredClone(store.getState());
      assert.throws(()=>apply({preferredDate:'not-a-date'},7));
      assert.deepEqual(store.getState(),before,'invalid canonical transition cannot consume the private draft');
    }
    const writes=h.operations.length;
    apply({clientNote:'반영할 고객 메모'},7);
    assert.equal(h.operations.length,writes+1,'card change and draft removal use one persistence write');
    assert.equal(h.card('card-A').clientNote,'반영할 고객 메모');assert.equal(h.card('card-A').revision,8);
    assert.equal(store.getCustomerDraft('card-A'),null);
    assert.equal(store.getCustomerDraft('card-B').fields.clientNote,'다른 카드 초안');
    const disk=h.persisted();
    assert.equal(disk.card.clientNote,'반영할 고객 메모');assert.equal(disk.customerCardDrafts['card-A'],undefined);
    const unchanged=structuredClone(h.card('card-A'));
    save(store,'card-A',{clientNote:unchanged.clientNote},8);
    const noOpWrites=h.operations.length;
    apply({clientNote:unchanged.clientNote},8);
    assert.equal(h.operations.length,noOpWrites+1);
    assert.deepEqual(h.card('card-A'),unchanged,'same-value consume does not bump revision/status/updatedAt');
    assert.equal(store.getCustomerDraft('card-A'),null);
  });
});

test('stale drafts need guarded explicit rebase/drop, while terminal drafts remain readable and discardable only',async()=>{
  await withStore(seed(),async h=>{
    const {store}=h;
    save(store,'card-A',{clientNote:'기존 기준에 작성한 초안'},7);
    store.updateCard({wants:'정규 내용이 따로 바뀜'},{cardId:'card-A',expectedRevision:7});
    const stale=structuredClone(store.getState());
    const staleWrites=h.operations.length;
    for(const suppliedBase of [7,8]){
      assert.throws(()=>save(store,'card-A',{clientNote:'늦게 온 저장으로 덮으면 안 됨'},suppliedBase));
      assert.deepEqual(store.getState(),stale,'stale save cannot overwrite text or silently adopt the new revision');
      assert.equal(h.operations.length,staleWrites);
    }
    assert.throws(()=>store.updateCard({clientNote:'기존 기준에 작성한 초안'},
      {cardId:'card-A',expectedRevision:8,consumeCustomerDraft:true}));
    assert.deepEqual(store.getState(),stale);
    for(const guard of [{expectedRevision:7,expectedBaseRevision:7},{expectedRevision:8,expectedBaseRevision:6}]){
      assert.throws(()=>store.rebaseCustomerDraft('card-A',guard));assert.deepEqual(store.getState(),stale);
    }
    const fields=structuredClone(store.getCustomerDraft('card-A').fields);
    store.rebaseCustomerDraft('card-A',{expectedRevision:8,expectedBaseRevision:7});
    assert.equal(store.getCustomerDraft('card-A').baseRevision,8);
    assert.deepEqual(store.getCustomerDraft('card-A').fields,fields);
    save(store,'card-A',{avoids:'명시적으로 재검토한 뒤 추가'},8);
    assert.equal(store.getCustomerDraft('card-A').fields.clientNote,fields.clientNote);
    assert.equal(store.getCustomerDraft('card-A').fields.avoids,'명시적으로 재검토한 뒤 추가');
    const rebased=structuredClone(store.getState());
    assert.throws(()=>store.dropCustomerDraft('card-A',{expectedBaseRevision:7}));assert.deepEqual(store.getState(),rebased);
    store.dropCustomerDraft('card-A',{expectedBaseRevision:8});assert.equal(store.getCustomerDraft('card-A'),null);
    for(const [id,baseRevision]of [['done-C',2],['cancel-D',3]]){
      const terminal=structuredClone(h.card(id)),entry=structuredClone(store.getCustomerDraft(id));
      assert.ok(entry,'restoration retains an existing terminal draft');
      assert.throws(()=>save(store,id,{clientNote:'종료 카드에 새로 작성'},terminal.revision));
      assert.throws(()=>store.rebaseCustomerDraft(id,{expectedRevision:terminal.revision,expectedBaseRevision:baseRevision}));
      assert.deepEqual(store.getCustomerDraft(id),entry);assert.deepEqual(h.card(id),terminal);
      store.dropCustomerDraft(id,{expectedBaseRevision:baseRevision});
      assert.equal(store.getCustomerDraft(id),null);assert.deepEqual(h.card(id),terminal);
      assert.throws(()=>save(store,id,{clientNote:'종료 카드 새 초안'},terminal.revision));
    }
  });
});

test('failed draft writes preserve the latest private memory and UI24 retry stores the newest entry without canonical changes',async()=>{
  await withStore(seed(),async h=>{
    const {store}=h,before=structuredClone(canonical(store)),diskBefore=h.records.get(KEY);
    h.control.failSet=true;
    save(store,'card-A',{clientNote:'첫 미저장 초안'},7);
    save(store,'card-A',{clientNote:'가장 최신의 미저장 초안',avoids:'아직 확정하지 않은 내용'},7);
    assert.equal(store.getPersistenceState().pending,true);assert.equal(store.getPersistenceState().operation,'set');
    assert.equal(h.records.get(KEY),diskBefore);
    assert.equal(store.getCustomerDraft('card-A').fields.clientNote,'가장 최신의 미저장 초안');
    assert.deepEqual(canonical(store),before);
    const latest=structuredClone(store.getCustomerDraft('card-A'));
    h.control.failSet=false;store.retryPersistence();
    assert.equal(store.getPersistenceState().pending,false);
    assert.deepEqual(h.persisted().customerCardDrafts['card-A'],latest);
    assert.deepEqual(canonical(store),before);
    const restored=await h.reload();assert.deepEqual(restored.getCustomerDraft('card-A'),latest);
    assert.deepEqual(canonical(restored),before);
  });
});

test('atomic consume requires an explicit exact target and revision and cannot attach to an unrelated domain action',async()=>{
  await withStore(seed(),async h=>{
    const {store}=h;save(store,'card-A',{clientNote:'명시적으로 반영할 초안'},7);
    const attempts=[
      ()=>store.updateCard({clientNote:'반영'}, {expectedRevision:7,consumeCustomerDraft:true}),
      ()=>store.updateCard({clientNote:'반영'}, {cardId:'card-A',consumeCustomerDraft:true}),
      ()=>store.updateCard({clientNote:'반영'}, {cardId:'card-A',expectedRevision:6,consumeCustomerDraft:true}),
      ()=>store.updateCard({clientNote:'반영'}, {cardId:'unknown-card',expectedRevision:7,consumeCustomerDraft:true}),
      ()=>store.updateCard({clientNote:'반영'}, {cardId:'card-B',expectedRevision:4,consumeCustomerDraft:true}),
      ()=>store.consultationAction('send',{}, {...clock,cardId:'card-A',expectedRevision:7,consumeCustomerDraft:true}),
    ];
    for(const attempt of attempts){
      const before=structuredClone(store.getState()),writes=h.operations.length;
      assert.throws(attempt);assert.deepEqual(store.getState(),before);assert.equal(h.operations.length,writes);
    }
    assert.throws(()=>store.saveCustomerDraft('unknown-card',{clientNote:'알 수 없는 카드'},
      {baseRevision:0,unfinishedVisit:{...clearVisit}}));
    assert.throws(()=>store.rebaseCustomerDraft('unknown-card',{expectedRevision:0,expectedBaseRevision:0}));
    assert.throws(()=>store.dropCustomerDraft('unknown-card'));
    const writes=h.operations.length;store.dropCustomerDraft('card-B');assert.equal(h.operations.length,writes);
    assert.throws(()=>store.dropCustomerDraft('card-B',{expectedBaseRevision:4}));
  });
});

test('public edit consent failure retains private text and the complete prior agreement before an explicit commit',async()=>{
  for(const route of ['updateCard','consultationAction']){
    const data=seed();data.card=normalizeCard({...data.card,status:'confirmed',sent:true,everSent:true,
      salonApproved:true,customerApproved:true,agreedDurationMinutes:60,agreedPrice:'합의한 가격'});
    await withStore(data,async h=>{
      const {store}=h;save(store,'card-A',{clientNote:'새로 작성했지만 아직 미동의인 내용'},7);
      const apply=confirmEdit=>route==='updateCard'
        ?store.updateCard({clientNote:'새로 작성했지만 아직 미동의인 내용'},
          {...clock,cardId:'card-A',expectedRevision:7,consumeCustomerDraft:true,...(confirmEdit?{confirmEdit:true}:{})})
        :store.consultationAction('edit',{clientNote:'새로 작성했지만 아직 미동의인 내용'},
          {...clock,cardId:'card-A',expectedRevision:7,consumeCustomerDraft:true,...(confirmEdit?{confirmEdit:true}:{})});
      const before=structuredClone(store.getState()),writes=h.operations.length;
      assert.throws(()=>apply(false),error=>error.code==='EDIT_CONFIRMATION_REQUIRED');
      assert.deepEqual(store.getState(),before);assert.equal(h.operations.length,writes);
      assert.equal(store.getCustomerDraft('card-A').fields.clientNote,'새로 작성했지만 아직 미동의인 내용');
      apply(true);
      assert.equal(h.card('card-A').clientNote,'새로 작성했지만 아직 미동의인 내용');
      assert.equal(h.card('card-A').status,'draft','new public text cannot inherit an earlier agreement');
      assert.equal(h.card('card-A').salonApproved,false);assert.equal(h.card('card-A').customerApproved,false);
      assert.equal(store.getCustomerDraft('card-A'),null);
    });
  }
});

test('restoration prunes invalid draft records and unsafe fields while retaining valid terminal history without prototype pollution',async()=>{
  const data=seed();
  data.consultationHistory.push(makeCard('extra-record',5),makeCard('proto-record',1));
  data.customerCardDrafts['card-A']={baseRevision:7,fields:{styleId:'wave'},unfinishedVisit:{...clearVisit}};
  data.customerCardDrafts['card-B']={baseRevision:5,fields:{clientNote:'초과한 기준'},unfinishedVisit:{...clearVisit}};
  data.customerCardDrafts['extra-record']={baseRevision:5,fields:{clientNote:'추가키'},unfinishedVisit:{...clearVisit},provider:'not-allowed'};
  data.customerCardDrafts['proto-record']={baseRevision:1,fields:JSON.parse('{"__proto__":{"ui26Injected":true}}'),unfinishedVisit:{...clearVisit}};
  data.customerCardDrafts['ghost-record']={baseRevision:0,fields:{clientNote:'없는 상담'},unfinishedVisit:{...clearVisit}};
  Object.defineProperty(data.customerCardDrafts,'__proto__',{enumerable:true,value:{baseRevision:0,fields:{clientNote:'없는 ID'},unfinishedVisit:{...clearVisit}}});
  await withStore(data,async h=>{
    const {store}=h;
    for(const id of ['card-A','card-B','extra-record','proto-record','ghost-record','__proto__','constructor','toString'])
      assert.equal(store.getCustomerDraft(id),null,id);
    assert.equal(Object.hasOwn(Object.prototype,'ui26Injected'),false);
    assert.ok([Object.prototype,null].includes(Object.getPrototypeOf(store.getState().customerCardDrafts)));
    assert.equal(Object.hasOwn(store.getState().customerCardDrafts,'__proto__'),false);
    assert.equal(store.getCustomerDraft('done-C').fields.clientNote,'예전에 남은 완료 카드 초안');
    assert.equal(store.getCustomerDraft('cancel-D').fields.wants,'예전에 남은 취소 카드 초안');
    assert.equal(h.card('done-C').status,'completed');assert.equal(h.card('cancel-D').status,'cancelled');
    const inherited=Object.create({clientNote:'상속한 값'});
    assert.throws(()=>save(store,'card-A',inherited,7));
    const symbolPatch={clientNote:'정상 글', [Symbol('forbidden')]:'숨은 키'};
    assert.throws(()=>save(store,'card-A',symbolPatch,7));
    const nullPrototype=Object.create(null);nullPrototype.clientNote='직접 소유한 sparse 글';
    save(store,'card-A',nullPrototype,7);
    assert.deepEqual(store.getCustomerDraft('card-A').fields,{clientNote:'직접 소유한 sparse 글'});
    assert.equal(Object.hasOwn(Object.prototype,'ui26Injected'),false);
  });
});
