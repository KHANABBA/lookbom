import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {normalizeCard,transitionCard,consultationPhotoAccess,calendarDatePlusDays,formatVisitDate,visitTimeExpired,VISIT_TIME_SLOTS} from '../web/consultation.mjs';
import {cardContent} from '../web/customer-v5.mjs';
import {publicConsultationDetails} from '../web/consultation-export.mjs';
import {photoReceiptArrivals} from '../web/salon.js';

const clock={today:'2026-12-29',now:'2026-12-29T03:00:00.000Z'};
const next={...clock,now:'2026-12-29T04:00:00.000Z'};
const base=()=>normalizeCard({id:'original-card',customerName:'고객',styleId:'layered',salon:'로컬매장',status:'pending',sent:true,wants:'가벼운 층',avoids:'짧은 앞머리',clientNote:'기존 요청',salonMemo:'PRIVATE SALON MEMO',preferredDate:'2027-01-02'});
const act=(card,action,payload={},options=clock)=>transitionCard(card,action,payload,options);
const agreed=()=>act(act(base(),'reply',{styleId:'bob',note:'턱선 아래로 맞춰요',durationMinutes:60,price:''}),'accept');

test('photo request is once per card; attaching only a photo preserves confirmed content and approvals',()=>{
  const original=agreed(),before=structuredClone(original),requested=act(original,'request-photo');
  assert.deepEqual(original,before);assert.equal(requested.photoRequest.requestedAt,clock.now);
  assert.throws(()=>act(requested,'request-photo'),/이미 사진을 요청/);
  const attached=act(requested,'attach-photo',{photoId:'photo-only'},next);
  for(const key of Object.keys(requested))if(!['photoId','photoRequest'].includes(key))assert.deepEqual(attached[key],requested[key],key);
  assert.equal(attached.status,'confirmed');assert.equal(attached.customerApproved,true);assert.equal(attached.salonApproved,true);
  assert.deepEqual(attached.photoRequest,{requestedAt:clock.now,receivedAt:next.now});
  assert.throws(()=>act(attached,'attach-photo',{photoId:'second'}),/이미 보냈/);
  assert.throws(()=>act(requested,'attach-photo',{photoId:'second',styleId:'wave'}),/사진만/);
  const removed=act(attached,'edit',{photoId:null});assert.equal(removed.photoRequest.requestedAt,clock.now);
  assert.throws(()=>act(removed,'request-photo'),/이미 사진을 요청/);
  assert.throws(()=>act({...base(),photoId:'already'},'request-photo'),/이미 사진/);
  assert.throws(()=>act(base(),'attach-photo',{photoId:'unsolicited'}),/요청을 먼저/);
});

test('cancelled and completed cards remain terminal while media rights and private memo keep service history',()=>{
  const completed=act(agreed(),'complete',{serviceRecord:{services:'',resultNote:'공개 기록',nextVisit:''},salonMemo:'새 PRIVATE 메모'});
  const cancelled=act(base(),'cancel',{by:'salon',reason:'방문 날짜에 시술이 어려워요.',reasonCode:'date'});
  assert.equal(completed.serviceRecord.services,'');assert.equal(completed.salonMemo,'새 PRIVATE 메모');
  assert.throws(()=>act(base(),'cancel',{by:'salon',reason:''}),/취소 사유/);
  for(const card of [completed,cancelled]){
    const before=structuredClone(card);
    for(const action of ['edit','send','ask','propose','confirm','accept','reopen','cancel','request-photo','attach-photo'])assert.throws(()=>act(card,action,{styleId:'wave',note:'변경',photoId:'new',by:'customer'}),/새 상담/);
    const memo=act(card,'save-salon-memo',{salonMemo:'분리된 내부 메모'});assert.equal(memo.status,card.status);assert.deepEqual(memo.serviceRecord,card.serviceRecord);
    assert.deepEqual(card,before);
  }
});

test('reply requires message and duration; original choice and prior replies survive acceptance and edits',()=>{
  for(const payload of [{styleId:'bob',note:'',durationMinutes:60},{styleId:'bob',note:'설명'},{styleId:'bob',note:'설명',durationMinutes:0}])assert.throws(()=>act(base(),'reply',payload));
  const first=act(base(),'reply',{styleId:'bob',note:'첫 답장',durationMinutes:60,price:'50,000원'});
  const second=act(first,'reply',{styleId:'wave',note:'수정한 답장',durationMinutes:90,price:''},next);
  assert.deepEqual(second.messages.map(message=>message.text),['첫 답장','수정한 답장']);
  const accepted=act(second,'accept');assert.equal(accepted.styleId,'wave');assert.equal(accepted.originalStyleId,'layered');assert.equal(accepted.requestedStyleId,'layered');assert.equal(accepted.agreedDurationMinutes,90);
  const editing=act(second,'edit',{wants:'조금 더 길게'});assert.equal(editing.status,'draft');assert.equal(editing.everSent,true);assert.deepEqual(editing.proposal,second.proposal);assert.deepEqual(editing.messages,second.messages);
  const together=act(first,'confirm-together',{styleId:'bob'});assert.equal(together.confirmedVia,'salon-together');assert.equal(together.customerApproved,true);assert.equal(together.salonApproved,true);assert.equal(together.originalStyleId,'layered');
});

test('result-photo consent is explicit; withdraw retains pixels, delete retains service and promotion takedown audit',()=>{
  const completed=act(agreed(),'complete',{services:'커트',resultNote:'남겨야 하는 기록'});
  assert.throws(()=>act(completed,'result-photo',{photoId:'service'}),/사용 범위/);
  for(const scope of ['record','promotion']){
    const attached=act(completed,'result-photo',{photoId:`service-${scope}`,consentScope:scope,consentedAt:clock.now});
    if(scope==='promotion'){
      const withdrawn=act(attached,'withdraw-promotion',{},next);assert.equal(withdrawn.resultPhoto.photoId,attached.resultPhoto.photoId);assert.equal(withdrawn.resultPhoto.promotionRevokedAt,next.now);
      assert.deepEqual(act(withdrawn,'withdraw-promotion'),withdrawn);
      assert.throws(()=>act(withdrawn,'result-photo',{photoId:attached.resultPhoto.photoId,consentScope:'record',consentedAt:next.now}),/기존 결과 사진/);
    }else assert.throws(()=>act(attached,'withdraw-promotion'),/홍보에 동의/);
    const deleted=act(attached,'delete-result-photo',{},next);assert.equal(deleted.resultPhoto.photoId,null);assert.equal(deleted.resultPhoto.deletedAt,next.now);assert.equal(deleted.status,'completed');assert.deepEqual(deleted.serviceRecord,completed.serviceRecord);assert.equal(deleted.salonMemo,completed.salonMemo);
    if(scope==='promotion'){assert.equal(deleted.resultPhoto.takedownRequestedAt,next.now);const done=act(deleted,'confirm-takedown');assert.equal(done.resultPhoto.takedownConfirmedAt,clock.now);}
    else{assert.equal(deleted.resultPhoto.takedownRequestedAt,null);assert.throws(()=>act(deleted,'confirm-takedown'),/요청이 없어요/);}
  }
});

test('local photo access uses actual known basis, calendar day boundaries and leaves unknown legacy dates unknown',()=>{
  assert.equal(calendarDatePlusDays('2024-02-01',30),'2024-03-02');assert.equal(calendarDatePlusDays('2026-12-29',30),'2027-01-28');
  const completed={...base(),status:'completed',completedOn:'2026-12-29',completedAt:'2026-12-28T15:10:00.000Z'};
  assert.deepEqual(consultationPhotoAccess(completed,{today:'2027-01-28'}),{known:true,expiresOn:'2027-01-28',expired:false,basis:'completed'});
  assert.equal(consultationPhotoAccess(completed,{today:'2027-01-29'}).expired,true);
  assert.equal(consultationPhotoAccess({...base(),status:'cancelled'},{today:'2026-12-29'}).expiresOn,'2027-02-01');
  const noDate={...base(),preferredDate:'',sentOn:'2026-12-29',sentAt:'2026-12-28T15:10:00.000Z'};assert.equal(consultationPhotoAccess(noDate,clock).expiresOn,'2027-01-28');
  assert.equal(consultationPhotoAccess({...noDate,preferredDate:'2027-01-05'},clock).expiresOn,'2027-02-04');
  assert.deepEqual(consultationPhotoAccess({...base(),status:'completed',updatedAt:clock.now},clock),{known:false,expiresOn:null,expired:false,basis:'unknown'});
  assert.equal(normalizeCard({...base(),preferredDate:'2099-03-01'}).preferredDate,'2099-03-01');
  assert.equal(act({...base(),status:'draft',sent:false,preferredDate:'2027-01-11'},'send').status,'pending');
  assert.throws(()=>act({...base(),status:'draft',sent:false,preferredDate:'2027-01-12'},'send'),/14일/);
});

test('structured style options replace values without appending notes and exports use card-specific hair',()=>{
  const card=act(base(),'edit',{styleOptions:{bangs:'커튼 뱅',tone:'초코 브라운'}});
  const changed=act(card,'edit',{styleOptions:{bangs:'앞머리 없음',tone:'애쉬 브라운'}});
  assert.equal(changed.clientNote,'기존 요청');assert.equal(changed.bangs,'앞머리 없음');assert.deepEqual(changed.styleOptions,{bangs:'앞머리 없음',tone:'애쉬 브라운'});
  const rows=publicConsultationDetails({...changed,hairSnapshot:{texture:'과거모질',thickness:'과거굵기'},salonMemo:'PRIVATE'}, {texture:'현재모질'}, []),json=JSON.stringify(rows);
  assert.ok(json.includes('과거모질'));assert.ok(!json.includes('현재모질'));assert.ok(!json.includes('PRIVATE'));
});

let storeId=0;
async function browserStore(saved,run){
  const old={window:globalThis.window,localStorage:globalThis.localStorage};const key='lookbom-interactive-a3-v1',storage=new Map([[key,JSON.stringify(saved)]]);
  globalThis.window={addEventListener(){}};globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  try{await run(await import(`../web/store.js?v5-review-${++storeId}`),storage,key);}finally{Object.assign(globalThis,old);}
}

test('one-card migration preserves IDs and source links; cancelled retry archives the original and creates unique IDs',async()=>{
  const cancelled=act({...base(),photoId:'kept-source',treatmentHistory:'염색'},'cancel',{by:'salon',reason:'날짜 변경 필요',reasonCode:'date'});
  await browserStore({saved:['bob'],hair:{texture:'직모',thickness:'가는',density:'많음',damage:'적음',time:'5분'},card:cancelled,salonAccount:{status:'pending'},salonSaved:['wave']},async(store,storage,key)=>{
    assert.equal(store.getState().card.id,'original-card');assert.deepEqual(store.getState().salonSaved,['wave']);assert.equal(store.getState().salonAccount.status,'pending');
    const before=store.getAllConsultations()[0],fresh=store.startNewConsultation({retry:true,clearDate:true}).card;
    assert.notEqual(fresh.id,before.id);assert.equal(fresh.status,'draft');assert.equal(fresh.photoId,'kept-source');assert.equal(fresh.preferredDate,'');assert.equal(fresh.wants,before.wants);assert.equal(fresh.treatmentHistory,'염색');assert.equal(fresh.photoRequest.requestedAt,null);
    assert.deepEqual(store.getAllConsultations().find(card=>card.id===before.id),before);
    store.selectConsultation(before.id);assert.equal(store.getState().card.status,'cancelled');assert.ok(store.getAllConsultations().some(card=>card.id===fresh.id));
    const second=store.startNewConsultation({retry:true}).card;assert.notEqual(second.id,fresh.id);assert.equal(store.getAllConsultations().length,3);
    const persisted=JSON.parse(storage.get(key));assert.equal(persisted.schemaVersion,3);assert.equal(persisted.consultationHistory.length,2);
  });
});

test('completed new consultation selectively carries profile/media only; stale photo commits cannot mutate another card',async()=>{
  const completed=act({...agreed(),photoId:'source',treatmentHistory:'펌'},'complete',{services:'커트'});
  await browserStore({saved:[],hair:{texture:'직모'},card:completed},async store=>{
    const old=store.getState().card,fresh=store.startNewConsultation().card;
    for(const key of ['wants','avoids','clientNote','preferredDate','bangs','tone'])assert.equal(fresh[key],'');
    assert.equal(fresh.styleSelected,false);assert.equal(fresh.photoId,'source');assert.equal(fresh.treatmentHistory,'펌');assert.deepEqual(store.getAllConsultations().find(card=>card.id===old.id).serviceRecord,old.serviceRecord);
    assert.throws(()=>store.consultationAction('send',{},clock),/스타일/);
    store.consultationAction('edit',{styleId:'bob'});store.consultationAction('send',{},clock);
    const current=store.getState().card;store.consultationAction('edit',{photoId:null},{confirmEdit:true});store.consultationAction('request-photo');
    const snapshot=store.getState().card;store.consultationAction('cancel',{by:'customer'});
    assert.throws(()=>store.consultationAction('attach-photo',{photoId:'late'},{cardId:snapshot.id,expectedRevision:snapshot.revision}),/内容|내용이 바뀌/);
    assert.equal(store.getState().card.status,'cancelled');assert.equal(store.getState().card.photoId,null);
    assert.equal(store.getAllConsultations().find(card=>card.id===old.id).status,'completed');
  });
});

test('atomic hair update stores the new snapshot and invalidates agreement in one notification',async()=>{
  const oldHair={texture:'직모',thickness:'보통',density:'보통',damage:'적음',time:'5분 이내'},newHair={...oldHair,texture:'곱슬',damage:'많음'};
  await browserStore({saved:[],hair:oldHair,card:{...agreed(),hairSnapshot:oldHair}},async store=>{
    const before=store.getState().card,events=[];store.subscribe(value=>events.push(structuredClone(value)));
    store.updateHair(newHair,{confirmEdit:true});assert.equal(events.length,1);assert.deepEqual(events[0].hair,newHair);assert.deepEqual(events[0].card.hairSnapshot,newHair);assert.equal(events[0].card.status,'draft');assert.equal(events[0].card.customerApproved,false);assert.equal(events[0].card.revision,before.revision+1);
    assert.deepEqual(events[0].card.messages,before.messages);store.updateHair(newHair);assert.equal(events.length,1);
    const snapshot=structuredClone(store.getState());for(const value of [null,{},[],{texture:'unknown'},{privateFlag:true}])assert.throws(()=>store.updateHair(value),/모질/);assert.deepEqual(store.getState(),snapshot);
  });
});

test('terminal hair-profile updates preserve historical snapshots and only the next consultation carries the new profile',async()=>{
  const oldHair={texture:'직모',thickness:'보통',density:'보통',damage:'적음',time:'5분 이내'},newHair={...oldHair,texture:'반곱슬'};
  for(const status of ['completed','cancelled'])await browserStore({saved:[],hair:oldHair,card:{...agreed(),status,hairSnapshot:oldHair}},async store=>{
    const before=structuredClone(store.getState().card);store.updateHair(newHair);assert.deepEqual(store.getState().card,before);assert.deepEqual(store.getState().hair,newHair);
    store.startNewConsultation({retry:status==='cancelled'});assert.deepEqual(store.getState().card.hairSnapshot,newHair);assert.deepEqual(store.getAllConsultations().find(card=>card.id===before.id),before);
  });
});

test('accepted estimates remain in public exports after the active proposal is cleared',()=>{
  const card=act(act(base(),'reply',{styleId:'bob',note:'맞춰드려요',durationMinutes:90,price:'70,000원'}),'accept');
  assert.equal(card.proposal,null);const json=JSON.stringify(publicConsultationDetails(card,{},[]));assert.ok(json.includes('90분'));assert.ok(json.includes('70,000원'));assert.ok(!json.includes('PRIVATE SALON MEMO'));
});

test('visit labels preserve Gregorian year and weekday while comparing the actual local civil day',()=>{
  assert.equal(formatVisitDate('2026-12-31',{today:'2026-12-31'}),'오늘');
  assert.equal(formatVisitDate('2027-01-01',{today:'2026-12-31'}),'1월 1일 금요일');
  assert.equal(formatVisitDate('2024-02-29',{today:'2024-02-28'}),'2월 29일 목요일');
  assert.equal(formatVisitDate('2028-02-29',{today:'2028-02-28'}),'2월 29일 화요일');
  assert.equal(formatVisitDate('0001-01-01',{today:'2026-12-31'}),'1월 1일 월요일');
  assert.equal(formatVisitDate('2027-01-01',{today:'not-a-date'}),'1월 1일 금요일');
  for(const value of ['',null,undefined,'2027-02-29','1900-02-29','2027-04-31','2027-1-01','2027-01-01T00:00:00Z'])
    assert.equal(formatVisitDate(value,{today:'2027-01-01'}),'방문 날짜 미정');
});

test('visit labels do not shift a YYYY-MM-DD selection to yesterday in a western timezone',()=>{
  const moduleURL=new URL('../web/consultation.mjs',import.meta.url).href;
  const source=`import {formatVisitDate,localCalendarDate} from ${JSON.stringify(moduleURL)};
    const today=localCalendarDate(new Date('2027-01-01T00:30:00.000Z'));
    console.log(JSON.stringify({today,current:formatVisitDate('2026-12-31',{today}),visit:formatVisitDate('2027-01-01',{today})}));`;
  const child=spawnSync(process.execPath,['--input-type=module','--eval',source],{
    encoding:'utf8',env:{...process.env,TZ:'America/Los_Angeles'},windowsHide:true,timeout:10000,maxBuffer:65536,
  });
  assert.equal(child.error,undefined,child.error?.message);
  assert.equal(child.status,0,child.stderr);
  assert.deepEqual(JSON.parse(child.stdout),{today:'2026-12-31',current:'오늘',visit:'1월 1일 금요일'});
});

test('photo receipt notices identify known empty-to-received transitions once without hydration or selection notices',()=>{
  const requested={...base(),photoRequest:{requestedAt:clock.now,receivedAt:null}};
  const other={...requested,id:'other-card',customerName:'다른 고객'};
  const received={...requested,photoId:'received-photo',photoRequest:{...requested.photoRequest,receivedAt:next.now}};
  const previous=[requested,other],current=[other,received],before=structuredClone({previous,current});
  const arrivals=photoReceiptArrivals(previous,current);
  assert.deepEqual(arrivals,[received]);assert.equal(arrivals[0],received);
  assert.deepEqual({previous,current},before);
  assert.deepEqual(photoReceiptArrivals([],current),[]);
  assert.deepEqual(photoReceiptArrivals([other],[received]),[]);
  assert.deepEqual(photoReceiptArrivals(current,[received,other]),[]);
  assert.deepEqual(photoReceiptArrivals([received],[{...received,photoRequest:{...received.photoRequest,receivedAt:'2026-12-29T05:00:00.000Z'}}]),[]);
  assert.deepEqual(photoReceiptArrivals([requested],[received,received]),[received]);
  for(const empty of [null,undefined,''])assert.deepEqual(photoReceiptArrivals([{...requested,photoRequest:{...requested.photoRequest,receivedAt:empty}}],[received]),[received]);
});

test('photo receipt notices exclude terminal history, drafts, replaced requests and invalid receipt times',()=>{
  const requested={...base(),photoRequest:{requestedAt:clock.now,receivedAt:null}};
  const received={...requested,photoId:'received-photo',photoRequest:{...requested.photoRequest,receivedAt:next.now}};
  for(const status of ['draft','completed','cancelled']){
    assert.deepEqual(photoReceiptArrivals([{...requested,status}],[received]),[]);
    assert.deepEqual(photoReceiptArrivals([requested],[{...received,status}]),[]);
  }
  for(const previousRequest of [null,'not-a-timestamp','2026-12-29T02:00:00.000Z'])
    assert.deepEqual(photoReceiptArrivals([{...requested,photoRequest:{requestedAt:previousRequest,receivedAt:null}}],[received]),[]);
  for(const receipt of [null,'','not-a-timestamp','2026-12-29T02:59:59.000Z'])
    assert.deepEqual(photoReceiptArrivals([requested],[{...received,photoRequest:{...received.photoRequest,receivedAt:receipt}}]),[]);
  assert.deepEqual(photoReceiptArrivals([{...requested,photoRequest:{...requested.photoRequest,receivedAt:'invalid-but-not-empty'}}],[received]),[]);
});

test('visit expiry uses the local minute and final suggested slot without requiring slot membership or a date',()=>{
  assert.deepEqual(VISIT_TIME_SLOTS,['11:00','12:00','13:00','14:00','15:30','16:30','17:30','18:30']);
  assert.equal(Object.isFrozen(VISIT_TIME_SLOTS),true);
  const at=(hour,minute,second=0)=>new Date(2026,11,31,hour,minute,second);
  assert.equal(visitTimeExpired('2026-12-31','11:00',{now:at(10,59,59)}),false);
  for(const second of [0,59])assert.equal(visitTimeExpired('2026-12-31','11:00',{now:at(11,0,second)}),true);
  assert.equal(visitTimeExpired('2026-12-30','23:59',{now:at(0,0)}),true);
  assert.equal(visitTimeExpired('2027-01-01','00:00',{now:at(23,59)}),false);
  assert.equal(visitTimeExpired('2026-12-31','',{now:at(18,29,59)}),false);
  assert.equal(visitTimeExpired('2026-12-31','',{now:at(18,30)}),true);
  assert.equal(visitTimeExpired('2026-12-31','19:00',{now:at(18,30)}),false);
  assert.equal(visitTimeExpired('2026-12-31','14:15',{now:at(14,14)}),false);
  assert.equal(visitTimeExpired('2026-12-31','14:15',{now:at(14,15)}),true);
  for(const time of ['', '00:00','11:00'])assert.equal(visitTimeExpired('',time,{now:at(23,59)}),false);
});

test('final send rechecks expiry at the current minute without mutating the draft or restricting future custom times',()=>{
  const at=(hour,minute)=>({today:'2026-12-31',now:new Date(2026,11,31,hour,minute).toISOString()});
  const card=normalizeCard({...base(),status:'draft',sent:false,preferredDate:'2026-12-31',preferredTime:'14:15',photoId:'kept-photo'}),before=structuredClone(card);
  const sent=transitionCard(card,'send',{},at(14,14));assert.equal(sent.status,'pending');assert.equal(sent.preferredTime,'14:15');
  assert.throws(()=>transitionCard(card,'send',{},at(14,15)),error=>error.code==='VISIT_TIME_EXPIRED');
  assert.deepEqual(card,before);
  const retry=transitionCard({...card,preferredTime:'14:16'},'send',{},at(14,15));
  for(const key of ['id','customerName','styleId','salon','clientNote','photoId'])assert.equal(retry[key],card[key],key);
  assert.equal(retry.preferredTime,'14:16');
  assert.equal(transitionCard({...card,preferredTime:'19:00'},'send',{},at(18,30)).status,'pending');
  assert.equal(transitionCard({...card,preferredDate:'',preferredTime:''},'send',{},at(23,59)).status,'pending');
  assert.equal(transitionCard({...card,preferredDate:'',preferredTime:'11:00'},'send',{},at(23,59)).status,'pending');
  assert.throws(()=>transitionCard({...card,preferredTime:''},'send',{},at(18,30)),error=>error.code==='VISIT_TIME_EXPIRED');
  assert.equal(transitionCard({...card,preferredDate:'2027-01-13',preferredTime:'00:01'},'send',{},at(23,59)).status,'pending');
  assert.throws(()=>transitionCard({...card,preferredDate:'2027-01-14'},'send',{},at(11,0)),/14일/);
  assert.throws(()=>transitionCard({...card,styleSelected:false,preferredTime:'11:00'},'send',{},at(18,30)),/스타일/);
});

test('visit expiry and the 14-day range use civil dates across local midnight, leap day and DST changes',()=>{
  const moduleURL=new URL('../web/consultation.mjs',import.meta.url).href;
  const source=`import {visitTimeExpired,localCalendarDate,calendarDatePlusDays,transitionCard} from ${JSON.stringify(moduleURL)};
    const expiry=(day,time,instant)=>visitTimeExpired(day,time,{now:new Date(instant)});
    const send=(day,instant)=>transitionCard({customerName:'QA',styleId:'bob',preferredDate:day,preferredTime:'23:59'},'send',{}, {now:instant}).status;
    console.log(JSON.stringify({
      beforeMidnight:localCalendarDate(new Date('2027-01-01T07:59:00Z')),
      afterMidnight:localCalendarDate(new Date('2027-01-01T08:00:00Z')),
      tomorrow:expiry('2027-01-01','00:00','2027-01-01T07:59:00Z'),
      midnight:expiry('2027-01-01','00:00','2027-01-01T08:00:00Z'),
      springBefore:expiry('2027-03-14','03:00','2027-03-14T09:59:00Z'),
      springAfter:expiry('2027-03-14','03:00','2027-03-14T10:00:00Z'),
      fallFirst:expiry('2027-11-07','01:30','2027-11-07T08:30:00Z'),
      fallSecond:expiry('2027-11-07','01:30','2027-11-07T09:30:00Z'),
      springRange:calendarDatePlusDays('2027-03-07',13),fallRange:calendarDatePlusDays('2027-10-31',13),
      leapRange:calendarDatePlusDays('2028-02-20',13),springSend:send('2027-03-20','2027-03-07T20:00:00Z'),
      fallSend:send('2027-11-13','2027-10-31T19:00:00Z'),leapSend:send('2028-03-04','2028-02-20T20:00:00Z')
    }));`;
  const child=spawnSync(process.execPath,['--input-type=module','--eval',source],{encoding:'utf8',env:{...process.env,TZ:'America/Los_Angeles'},windowsHide:true,timeout:10000,maxBuffer:65536});
  assert.equal(child.error,undefined,child.error?.message);assert.equal(child.status,0,child.stderr);
  assert.deepEqual(JSON.parse(child.stdout),{beforeMidnight:'2026-12-31',afterMidnight:'2027-01-01',tomorrow:false,midnight:true,springBefore:false,springAfter:true,fallFirst:true,fallSecond:true,springRange:'2027-03-20',fallRange:'2027-11-13',leapRange:'2028-03-04',springSend:'pending',fallSend:'pending',leapSend:'pending'});
});

test('expiry does not rewrite terminal visit history or block cancellation and photo-rights actions',()=>{
  const old={...agreed(),preferredDate:'2026-12-29',preferredTime:'11:00'};
  const completed=act(old,'complete',{services:'기록할 커트'});
  const promoted=act(completed,'result-photo',{photoId:'service-photo',consentScope:'promotion',consentedAt:clock.now});
  const cancelled=act(old,'cancel',{by:'customer',reason:'일정 변경'});
  const later={today:'2027-01-01',now:new Date(2027,0,1,18,30).toISOString()};
  for(const card of [promoted,cancelled]){
    const before=structuredClone(card);assert.throws(()=>transitionCard(card,'send',{},later),/새 상담/);assert.deepEqual(card,before);
    const memo=transitionCard(card,'save-salon-memo',{salonMemo:'내부 메모'},later);
    assert.equal(memo.preferredDate,'2026-12-29');assert.equal(memo.preferredTime,'11:00');assert.deepEqual(memo.messages,card.messages);
  }
  const withdrawn=transitionCard(promoted,'withdraw-promotion',{},later);
  assert.equal(withdrawn.resultPhoto.photoId,'service-photo');assert.equal(withdrawn.resultPhoto.promotionRevokedAt,later.now);
  assert.equal(withdrawn.preferredTime,'11:00');assert.deepEqual(withdrawn.serviceRecord,promoted.serviceRecord);
  const pending={...base(),preferredDate:'2026-12-29',preferredTime:'11:00'};
  assert.equal(transitionCard(pending,'cancel',{by:'customer'},later).status,'cancelled');
});

test('customer visit controls render disabled elapsed slots, optional custom input and a focused status target',()=>{
  const now=new Date(2026,11,31,14,15),card=normalizeCard({...base(),status:'draft',preferredDate:'2026-12-31',preferredTime:'14:16'});
  const render=(draft,clock=now,visitWarning=false)=>cardContent({ctx:{getState:()=>({card,hair:{},salonSettings:{name:'QA 매장'}}),escape:value=>String(value??''),icon:()=>''},draft,style:{id:'layered'},img:()=>'',proposal:'',service:'',badge:()=>'',now:clock,visitWarning});
  const before=structuredClone(card),html=render(card);
  const input=(markup,name)=>markup.match(new RegExp('<input\\b[^>]*name="'+name+'"[^>]*>'))?.[0];
  assert.equal((html.match(/data-c="visit-time"/g)||[]).length,8);
  for(const time of ['11:00','12:00','13:00','14:00'])assert.match(html,new RegExp('<button[^>]*data-value="'+time+'"[^>]* disabled'));
  assert.doesNotMatch(html,/<button[^>]*data-value="15:30"[^>]* disabled/);
  assert.match(input(html,'preferredTime'),/min="14:16"/);assert.match(input(html,'preferredTime'),/value="14:16"/);
  assert.doesNotMatch(input(html,'preferredDate'),/\brequired\b/);assert.doesNotMatch(input(html,'preferredTime'),/\brequired\b/);
  assert.match(html,/id="c-visit-choice" tabindex="-1"/);assert.match(html,/id="c-visit-note" role="status"/);
  assert.match(render(card,now,true),/골라둔 시간이 지났어요/);
  const closed=render({...card,preferredTime:''},new Date(2026,11,31,18,30));
  assert.match(input(closed,'preferredDate'),/min="2027-01-01"/);assert.match(input(closed,'preferredDate'),/max="2027-01-13"/);
  assert.match(closed,/오늘은 고를 수 있는 시간이 지났어요/);
  const custom=render({...card,preferredTime:'19:00'},new Date(2026,11,31,18,30));
  assert.match(input(custom,'preferredDate'),/min="2026-12-31"/);assert.match(input(custom,'preferredTime'),/value="19:00"/);
  const future=render({...card,preferredDate:'2027-01-01',preferredTime:'00:15'});
  assert.doesNotMatch(input(future,'preferredTime'),/\bmin=/);assert.match(input(future,'preferredTime'),/value="00:15"/);
  assert.deepEqual(card,before);
});
