import test from 'node:test';
import assert from 'node:assert/strict';

const empty={texture:'',thickness:'',density:'',damage:'',time:''};
const known={texture:'직모',thickness:'가는',density:'많음',damage:'적음',time:'5분 이내'};
const clock={today:'2027-01-03',now:'2027-01-03T03:00:00.000Z'};
const card=(extra={})=>({id:'current',customerName:'보존할 고객',styleId:'bob',styleSelected:true,status:'draft',sent:false,salonId:'local-salon',salon:'저장 매장',photoId:'source-photo',...extra});
let next=0;
async function withStore(saved,run){
  const before={window:globalThis.window,localStorage:globalThis.localStorage},key='lookbom-interactive-a3-v1';
  const records=new Map(saved?[[key,JSON.stringify(saved)]]:[]),listeners=new Map();
  globalThis.window={addEventListener:(name,fn)=>listeners.set(name,fn)};
  globalThis.localStorage={getItem:name=>records.get(name)??null,setItem:(name,value)=>records.set(name,value),removeItem:name=>records.delete(name)};
  try{await run(await import(`../web/store.js?ui21-profile-${++next}`),records,key,listeners);}
  finally{for(const [name,value]of Object.entries(before))if(value===undefined)delete globalThis[name];else globalThis[name]=value;}
}

test('brand-new profiles/bookmarks are unselected and first send may retain an honestly unknown profile',async()=>{
  await withStore(null,async store=>{
    assert.deepEqual(store.getState().hair,empty);assert.deepEqual(store.getState().saved,[]);
    assert.equal(store.getState().card.customerName,'');assert.equal(store.getState().card.styleSelected,false);
    store.consultationAction('edit',{customerName:'직접 적은 이름',styleId:'bob'},clock);
    const sent=store.consultationAction('send',{},clock).card;
    assert.equal(sent.status,'pending');assert.deepEqual(sent.hairSnapshot,empty);
    assert.equal(sent.photoId,null);assert.equal(sent.salonId,'local-salon');
  });
});

test('restoration preserves selected profile/bookmarks/history and never fills missing hair fields with guesses',async()=>{
  const archived=card({id:'history',status:'completed',sent:true,customerApproved:true,salonApproved:true,hairSnapshot:known,resultPhoto:{photoId:'service',consentScope:'promotion',consentedAt:clock.now,promotionRevokedAt:clock.now},serviceRecord:{services:'옛 시술'}});
  const seed={schemaVersion:3,saved:['color','wave'],hair:{texture:'곱슬'},card:card({hairSnapshot:{thickness:'굵은'}}),consultationHistory:[archived],salonSettings:{id:'local-salon',name:'저장 매장',templates:['기존 답장']},salonSelectedConsultationId:'history',customerNoticeSeen:{history:'old-event'},salonAccount:{mode:'signed-out',status:'pending'}};
  await withStore(seed,async(store,records,key,listeners)=>{
    assert.deepEqual(store.getState().hair,{...empty,texture:'곱슬'});assert.deepEqual(store.getState().saved,['color','wave']);
    assert.deepEqual(store.getState().card.hairSnapshot,{...empty,thickness:'굵은'});
    const old=structuredClone(store.getAllConsultations().find(c=>c.id==='history'));
    assert.deepEqual(old.hairSnapshot,known);assert.equal(old.resultPhoto.photoId,'service');assert.equal(old.resultPhoto.promotionRevokedAt,clock.now);
    store.setState({selectedStyle:'wave'});const persisted=JSON.parse(records.get(key));
    listeners.get('storage')({key,newValue:JSON.stringify(persisted)});
    assert.deepEqual(store.getState().saved,seed.saved);assert.deepEqual(store.getState().salonSettings.templates,['기존 답장']);
    assert.deepEqual(store.getState().salonAccount,seed.salonAccount);assert.deepEqual(store.getState().customerNoticeSeen,seed.customerNoticeSeen);
    assert.equal(store.getSalonConsultation().id,'history');assert.deepEqual(store.getAllConsultations().find(c=>c.id==='history'),old);
    assert.equal(store.getState().card.photoId,'source-photo');
  });
  await withStore({saved:['bob'],hair:known,card:card()},async store=>{
    assert.deepEqual(store.getState().hair,known);assert.deepEqual(store.getState().card.hairSnapshot,known);assert.deepEqual(store.getState().saved,['bob']);
  });
  await withStore({saved:['bob'],hair:{...known,thickness:'가는 편'},card:card({hairSnapshot:{...known,thickness:'가는 편'}})},async store=>{
    const before=structuredClone(store.getState());store.updateHair({texture:'직모'});
    assert.deepEqual(store.getState(),before);assert.equal(store.getState().hair.thickness,'가는 편');
  });
  await withStore({hair:{texture:'반곱슬'},card:card(),consultationHistory:[archived],salonSettings:seed.salonSettings},async store=>{
    assert.equal(store.getState().card.id,'current');assert.equal(store.getState().card.customerName,'보존할 고객');
    assert.deepEqual(store.getState().hair,{...empty,texture:'반곱슬'});assert.deepEqual(store.getState().saved,[]);
    assert.equal(store.getAllConsultations().find(c=>c.id==='history').resultPhoto.photoId,'service');
  });
});

test('partial known selection is valid, wholly unselected forms and invalid choices fail without notifications or mutations',async()=>{
  await withStore(null,async store=>{
    const initial=structuredClone(store.getState()),events=[];store.subscribe(value=>events.push(value));
    for(const input of [{},empty,{texture:''}])assert.throws(()=>store.updateHair(input),error=>error.code==='HAIR_SELECTION_REQUIRED');
    for(const input of [null,[],{texture:'새 값'},{texture:1},{unknown:'직모'},{texture:null}])assert.throws(()=>store.updateHair(input),error=>error.code==='HAIR_SELECTION_INVALID');
    assert.deepEqual(store.getState(),initial);assert.equal(events.length,0);
    const selected={...empty,texture:'직모'},before=structuredClone(selected);
    store.updateHair(selected);assert.deepEqual(selected,before);assert.equal(events.length,1);
    assert.deepEqual(store.getState().hair,selected);assert.deepEqual(store.getState().card.hairSnapshot,selected);
    const revision=store.getState().card.revision;store.updateHair({texture:'직모'});assert.equal(events.length,1);assert.equal(store.getState().card.revision,revision);
    store.updateHair({texture:'',density:'많음'});assert.deepEqual(store.getState().hair,{...empty,density:'많음'});
    assert.deepEqual(store.getState().card.hairSnapshot,{...empty,density:'많음'});
  });
});

test('unknown-profile edits retain sent-card confirmation and terminal snapshots/independent salon selection',async()=>{
  const archived=card({id:'history',status:'cancelled',sent:true,hairSnapshot:known,cancellation:{by:'customer',at:clock.now,reason:'이전 일정'}});
  await withStore({saved:['bob'],hair:{texture:'직모'},card:card({status:'confirmed',sent:true,customerApproved:true,salonApproved:true,hairSnapshot:{texture:'직모'}}),consultationHistory:[archived],salonSelectedConsultationId:'history'},async store=>{
    const before=structuredClone(store.getState()),history=structuredClone(store.getSalonConsultation());
    assert.throws(()=>store.updateHair({texture:'',density:'많음'}),error=>error.code==='EDIT_CONFIRMATION_REQUIRED');assert.deepEqual(store.getState(),before);
    store.updateHair({texture:'',density:'많음'},{confirmEdit:true});
    assert.equal(store.getState().card.status,'draft');assert.equal(store.getState().card.revision,before.card.revision+1);
    assert.deepEqual(store.getState().card.hairSnapshot,{...empty,density:'많음'});assert.deepEqual(store.getSalonConsultation(),history);
    store.selectConsultation('history');const terminal=structuredClone(store.getState().card);
    store.updateHair({texture:'반곱슬',density:''});assert.deepEqual(store.getState().card,terminal);
    store.startNewConsultation({retry:true,clearDate:true});assert.equal(store.getState().card.hairSnapshot.texture,'반곱슬');
    assert.deepEqual(store.getAllConsultations().find(c=>c.id==='history'),terminal);assert.equal(store.getState().salonSelectedConsultationId,'history');
  });
});

test('a new send forwards selected values only without rewriting legacy unknown state or old snapshots',async()=>{
  const prior=card({id:'old',status:'completed',sent:true,hairSnapshot:{...known,texture:'저장된 옛 표기'}});
  await withStore({saved:[],hair:{texture:'알 수 없는 옛 표기',thickness:'가는 편',density:'많음'},card:card(),consultationHistory:[prior]},async store=>{
    const old=structuredClone(store.getAllConsultations().find(c=>c.id==='old'));
    store.consultationAction('send',{},clock);
    assert.deepEqual(store.getState().card.hairSnapshot,{...empty,thickness:'가는',density:'많음'});
    assert.equal(store.getState().hair.texture,'알 수 없는 옛 표기');assert.equal(store.getState().hair.thickness,'가는 편');assert.deepEqual(store.getAllConsultations().find(c=>c.id==='old'),old);
  });
});
