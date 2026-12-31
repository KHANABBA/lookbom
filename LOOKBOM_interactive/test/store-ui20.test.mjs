import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCard,transitionCard,consultationEditChanged} from '../web/consultation.mjs';

const clock={today:'2027-01-02',now:'2027-01-02T03:00:00.000Z'};
const hair={texture:'직모',thickness:'보통',density:'보통',damage:'적음',time:'5분 이내'};
const card=(extra={})=>normalizeCard({id:'customer-active',customerName:'기존 고객',styleId:'layered',styleSelected:true,salon:'봄결 헤어 성수',status:'pending',sent:true,hairSnapshot:hair,photoId:'original-photo',...extra});
const proposed=extra=>transitionCard(card(extra),'reply',{styleId:'bob',note:'기존 제안을 확인해 주세요.',durationMinutes:60,price:'50,000원'},clock);
let sequence=0;
async function withStore(saved,run){
  const previous={window:globalThis.window,localStorage:globalThis.localStorage};
  const key='lookbom-interactive-a3-v1',records=new Map(saved?[[key,JSON.stringify(saved)]]:[]),handlers=new Map();
  globalThis.window={addEventListener:(type,fn)=>handlers.set(type,fn)};
  globalThis.localStorage={getItem:name=>records.get(name)??null,setItem:(name,value)=>records.set(name,value),removeItem:name=>records.delete(name)};
  try{await run(await import(`../web/store.js?ui20-store-${++sequence}`),records,key,handlers);}
  finally{for(const [name,value]of Object.entries(previous))if(value===undefined)delete globalThis[name];else globalThis[name]=value;}
}

test('new customers start blank and first send requires an entered name without resetting persisted customers',async()=>{
  await withStore(null,async store=>{
    const first=structuredClone(store.getState().card);
    for(const key of ['customerName','wants','avoids','clientNote','preferredDate','preferredTime'])assert.equal(first[key],'',key);
    assert.equal(first.styleSelected,false);
    store.consultationAction('edit',{styleId:'bob'},clock);
    assert.throws(()=>store.consultationAction('send',{},clock),error=>error.code==='CUSTOMER_NAME_REQUIRED');
    store.consultationAction('edit',{customerName:'  내가 적은 이름  '},clock);
    assert.equal(store.consultationAction('send',{},clock).card.customerName,'내가 적은 이름');
  });
  const legacy=card({customerName:'기존 이름',wants:'기존 희망',avoids:'기존 제외',photoRequest:{requestedAt:clock.now,receivedAt:null}});
  await withStore({schemaVersion:2,saved:['bob'],card:legacy,hair,customerNoticeSeen:{'customer-active':'known-event'}},async(store,records,key)=>{
    const migrated=store.getState();assert.equal(migrated.schemaVersion,3);assert.equal(migrated.card.styleSelected,true);
    for(const field of ['id','customerName','wants','avoids','photoId'])assert.equal(migrated.card[field],legacy[field]);
    assert.deepEqual(migrated.card.photoRequest,legacy.photoRequest);assert.deepEqual(migrated.customerNoticeSeen,{'customer-active':'known-event'});
    store.setState({selectedStyle:'wave'});assert.equal(JSON.parse(records.get(key)).card.customerName,'기존 이름');
  });
});

test('resend without a changed draft is a true no-op for replies, questions and confirmed agreements',async()=>{
  const proposal=proposed(),confirmed=transitionCard(proposal,'accept',{},clock);
  for(const original of [card(),proposal,confirmed,transitionCard(proposal,'ask',{note:'길이는 유지할까요?'},clock)]){
    const before=structuredClone(original);
    assert.deepEqual(transitionCard(original,'send',{},clock),before);
    await withStore({saved:[],card:original,hair},async store=>{
      const state=store.getState(),snapshot=structuredClone(state),events=[];store.subscribe(value=>events.push(value));
      assert.equal(store.consultationAction('send',{},clock),state);
      assert.deepEqual(store.getState(),snapshot);assert.equal(events.length,0);
    });
    assert.deepEqual(original,before);
  }
});

test('real edits and hair changes need explicit confirmation; declining preserves proposal and stale revisions fail',async()=>{
  for(const original of [card(),proposed(),transitionCard(proposed(),'accept',{},clock)])await withStore({saved:[],card:original,hair},async store=>{
    const before=structuredClone(store.getState()),events=[];store.subscribe(value=>events.push(value));
    assert.equal(consultationEditChanged(original,{clientNote:original.clientNote}),false);
    assert.equal(consultationEditChanged(original,{clientNote:'명시적으로 바꿀 내용'}),true);
    store.consultationAction('edit',{clientNote:original.clientNote},clock);assert.equal(events.length,0);
    assert.throws(()=>store.consultationAction('edit',{clientNote:'명시적으로 바꿀 내용'},clock),error=>error.code==='EDIT_CONFIRMATION_REQUIRED');
    assert.throws(()=>store.updateHair({texture:'곱슬'}),error=>error.code==='EDIT_CONFIRMATION_REQUIRED');
    assert.deepEqual(store.getState(),before);assert.equal(events.length,0);
    const snapshot=store.getState().card;
    store.consultationAction('edit',{clientNote:'명시적으로 바꿀 내용'},{...clock,confirmEdit:true,cardId:snapshot.id,expectedRevision:snapshot.revision});
    const edited=store.getState().card;assert.equal(edited.status,'draft');assert.equal(edited.customerApproved,false);assert.equal(edited.salonApproved,false);
    assert.deepEqual(edited.messages,snapshot.messages);assert.deepEqual(edited.proposal,snapshot.proposal);assert.equal(edited.revision,snapshot.revision+1);
    assert.throws(()=>store.consultationAction('edit',{wants:'늦은 수정'},{...clock,confirmEdit:true,cardId:snapshot.id,expectedRevision:snapshot.revision}),/내용이 바뀌/);
  });
});

test('accept never silently combines unapproved customer edits with a stored salon proposal',async()=>{
  await withStore({saved:[],card:proposed(),hair},async store=>{
    const before=structuredClone(store.getState());
    assert.throws(()=>store.consultationAction('accept',{edits:{clientNote:'미확인 변경'}},clock),/작성 중인 변경/);
    assert.deepEqual(store.getState(),before);
    const accepted=store.consultationAction('accept',{},clock).card;
    assert.equal(accepted.status,'confirmed');assert.equal(accepted.styleId,'bob');assert.equal(accepted.clientNote,before.card.clientNote);
    assert.equal(accepted.agreedDurationMinutes,60);assert.equal(accepted.agreedPrice,'50,000원');assert.deepEqual(accepted.messages,before.card.messages);
  });
});

test('stable salon identity follows renames for live cards while terminal and unrelated salons retain their labels',async()=>{
  const archived=card({id:'completed-old',status:'completed',customerApproved:true,salonApproved:true,salon:'봄결 헤어 성수',serviceRecord:{services:'보존할 시술'}});
  const other=card({id:'external-card',salon:'다른 매장',salonId:'external-known-id'});
  const unknown=card({id:'unknown-old',salon:'이름만 남은 외부 매장'});
  await withStore({saved:[],card:proposed(),hair,consultationHistory:[archived,other,unknown],salonSettings:{name:'봄결 헤어 성수'}},async store=>{
    assert.equal(store.getState().card.salonId,store.LOCAL_SALON_ID);
    const old=structuredClone(store.getState().card),unknownId=store.getAllConsultations().find(c=>c.id==='unknown-old').salonId;
    assert.equal(unknownId,'legacy-salon:'+encodeURIComponent('이름만 남은 외부 매장'));
    store.setState({salonSettings:{name:'새 매장 이름',responseTime:'1시간 안'}});
    const live=store.getState().card;assert.equal(live.salonId,'local-salon');assert.equal(live.salon,'새 매장 이름');
    for(const field of ['status','revision','proposal','customerApproved','salonApproved','photoId','messages'])assert.deepEqual(live[field],old[field],field);
    const renamedState=store.getState();assert.equal(consultationEditChanged(live,{salonId:'local-salon',salon:'봄결 헤어 성수'}),false);
    assert.equal(store.consultationAction('edit',{salonId:'local-salon',salon:'봄결 헤어 성수'},clock),renamedState);
    assert.equal(consultationEditChanged(live,{salonId:'external-known-id',salon:'다른 매장'}),true);
    const all=store.getAllConsultations();assert.equal(all.find(c=>c.id==='completed-old').salon,'봄결 헤어 성수');
    assert.equal(all.find(c=>c.id==='external-card').salon,'다른 매장');assert.equal(all.find(c=>c.id==='external-card').salonId,'external-known-id');
    assert.equal(all.find(c=>c.id==='unknown-old').salonId,unknownId);assert.equal(all.find(c=>c.id==='unknown-old').salon,'이름만 남은 외부 매장');
    assert.throws(()=>store.setState({salonSettings:{id:'changed-id'}}),/매장 번호/);
    store.startNewConsultation({cardId:'completed-old'});assert.equal(store.getState().card.salonId,'local-salon');assert.equal(store.getState().card.salon,'새 매장 이름');
    assert.deepEqual(store.getAllConsultations().find(c=>c.id==='completed-old').serviceRecord,archived.serviceRecord);
  });
});

test('salon selection and actions cannot swap the customer card, profile or selected style and survive restoration',async()=>{
  const older=card({id:'salon-only',customerName:'다른 고객',styleId:'wave',hairSnapshot:{...hair,texture:'곱슬'}});
  await withStore({schemaVersion:2,saved:[],card:card(),hair,selectedStyle:'bob',consultationHistory:[older]},async(store,records,key,handlers)=>{
    const customer=store.getState().card,before=structuredClone(customer),profile=structuredClone(store.getState().hair);
    store.selectConsultation(older.id,{actor:'salon'});
    assert.equal(store.getState().card,customer);assert.deepEqual(store.getState().card,before);assert.equal(store.getState().selectedStyle,'bob');assert.deepEqual(store.getState().hair,profile);
    assert.equal(store.getState().salonSelectedConsultationId,older.id);assert.equal(store.getSalonConsultation().id,older.id);
    const copy=store.getSalonConsultation();copy.customerName='외부 변경';assert.notEqual(store.getSalonConsultation().customerName,copy.customerName);
    const selected=store.getSalonConsultation();store.consultationAction('reply',{styleId:'wave',note:'매장 선택 카드에만 답장',durationMinutes:90},{...clock,cardId:selected.id,expectedRevision:selected.revision});
    assert.equal(store.getState().card,customer);assert.deepEqual(store.getState().card,before);
    assert.equal(store.getSalonConsultation().status,'proposed');assert.equal(store.getSalonConsultation().revision,selected.revision+1);
    const persisted=JSON.parse(records.get(key));handlers.get('storage')({key,newValue:JSON.stringify(persisted)});
    assert.equal(store.getState().card.id,customer.id);assert.equal(store.getSalonConsultation().id,older.id);assert.equal(store.getAllConsultations().length,2);
    store.selectConsultation(older.id);assert.equal(store.getState().card.id,older.id);assert.equal(store.getState().salonSelectedConsultationId,older.id);
    assert.equal(store.getAllConsultations().find(c=>c.id===customer.id).photoId,'original-photo');
    assert.throws(()=>store.selectConsultation(customer.id,{actor:'unknown'}),/화면/);
  });
});
