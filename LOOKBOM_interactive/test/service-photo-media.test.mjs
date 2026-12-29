import test from 'node:test';
import assert from 'node:assert/strict';
import {createAI} from '../web/ai-ui.js';
import {normalizeCard,transitionCard} from '../web/consultation.mjs';

function storageFixture(){
  const saved=new Map(),control={failDelete:false,failPut:false,holdReads:false,readers:[]};
  const database={close(){},objectStoreNames:{contains:()=>true},transaction(){
    const tx={};const complete=()=>queueMicrotask(()=>tx.oncomplete?.());
    tx.objectStore=()=>({getAll(){const request={};queueMicrotask(()=>{const deliver=()=>{request.result=structuredClone([...saved.values()]);request.onsuccess?.();};if(control.holdReads)control.readers.push(deliver);else deliver();});return request;},put(value){if(control.failPut)queueMicrotask(()=>tx.onabort?.());else{saved.set(value.id,structuredClone(value));complete();}},delete(id){if(control.failDelete)queueMicrotask(()=>tx.onabort?.());else{saved.delete(id);complete();}},clear(){saved.clear();complete();}});return tx;
  }};
  return {saved,control,indexedDB:{open(){const request={result:database};queueMicrotask(()=>request.onsuccess?.());return request;}}};
}

function setup(t,storage=storageFixture()){
  const original={indexedDB:globalThis.indexedDB,document:globalThis.document,createImageBitmap:globalThis.createImageBitmap,fetch:globalThis.fetch};
  let decoded=0,networkCalls=0;
  globalThis.indexedDB=storage.indexedDB;
  globalThis.document={querySelector:()=>null,createElement:()=>({getContext:()=>({fillRect(){},drawImage(){}}),toBlob(callback){callback(new Blob(['normalized local photograph'],{type:'image/jpeg'}));}})};
  globalThis.createImageBitmap=async()=>{decoded++;return {width:300,height:500,close(){}};};
  globalThis.fetch=()=>{networkCalls++;assert.fail('local service photographs must not contact a network API');};
  const state={selectedStyle:'layered',hair:{texture:'직모'},card:normalizeCard({id:'current-card',styleId:'layered',status:'confirmed',sent:true,customerApproved:true,salonApproved:true,serviceRecord:{services:'커트',resultNote:'공개 결과'}}),consultationHistory:[]};
  const instances=[],opened=[],handlers={};
  const ctx={styles:[{id:'layered',name:'레이어드'}],getState:()=>state,getAllConsultations:()=>[state.card,...state.consultationHistory],escape:String,icon:()=>'',setState:patch=>Object.assign(state,patch),updateCard:patch=>Object.assign(state.card,patch),consultationAction(action,payload,options={}){if(!options.cardId||options.cardId===state.card.id)state.card=transitionCard(state.card,action,payload);else state.consultationHistory=state.consultationHistory.map(card=>card.id===options.cardId?transitionCard(card,action,payload):card);},openModal(html,options={}){opened.push(html);const host={addEventListener:(type,handler)=>{handlers[type]=handler;},querySelector:()=>null};options.onMount?.({querySelector:selector=>selector==='[data-ai-root]'?host:null});},closeModal(){},toast(){}};
  const make=()=>{const ai=createAI(ctx);instances.push(ai);return ai;};
  t.after(()=>{for(const ai of instances)ai.dispose();Object.assign(globalThis,original);});
  return {storage,state,make,ctx,opened,handlers,get decoded(){return decoded;},get networkCalls(){return networkCalls;}};
}

test('service capture requires an explicit scope, survives reload and never becomes an AI source or AI result',async t=>{
  const f=setup(t),ai=f.make(),photo=new File(['camera input'],'service.jpg',{type:'image/jpeg'});
  await assert.rejects(ai.saveServicePhoto(photo,{cardId:f.state.card.id}),/사용 범위/);assert.equal(f.decoded,0);assert.equal(f.storage.saved.size,0);
  await assert.rejects(ai.saveServicePhoto(photo,{consentScope:'record',cardId:'another'}),/확정한 상담/);
  const saved=await ai.saveServicePhoto(photo,{cardId:f.state.card.id,consentScope:'promotion'});
  assert.equal(saved.kind,'service-photo');assert.equal(saved.consentScope,'promotion');assert.ok(saved.consentedAt);assert.match(saved.photoURL,/^blob:/);assert.equal(saved.photoURL,saved.sourceURL);
  assert.equal(ai.getResult(saved.id),null);assert.equal(ai.getState().results.length,0);assert.equal(ai.getSourceFile(),null);assert.equal(f.networkCalls,0);
  f.ctx.consultationAction('result-photo',{photoId:saved.id,consentScope:saved.consentScope,consentedAt:saved.consentedAt});
  const before=await f.storage.saved.get(saved.id).sourceBlob.text();
  f.ctx.consultationAction('withdraw-promotion');assert.equal(await f.storage.saved.get(saved.id).sourceBlob.text(),before);
  ai.dispose();const restored=f.make();await restored.hydrate();
  assert.match(restored.getServicePhoto(saved.id).photoURL,/^blob:/);assert.equal(restored.getState().results.length,0);assert.equal(restored.getSourceFile(),null);assert.equal(restored.getState().sourceURL,'');
  await restored.deleteServicePhoto(saved.id);f.ctx.consultationAction('delete-result-photo');
  assert.equal(restored.getServicePhoto(saved.id),null);assert.equal(f.storage.saved.has(saved.id),false);assert.equal(f.state.card.serviceRecord.services,'커트');assert.ok(f.state.card.resultPhoto.deletedAt);assert.ok(f.state.card.resultPhoto.takedownRequestedAt);
});

test('all archived attachments remain protected even when more than six references exist',async t=>{
  const f=setup(t),blob=new Blob(['attached original'],{type:'image/jpeg'});
  for(let i=0;i<8;i++){const id=`archive-source-${i}`;f.storage.saved.set(id,{id,kind:'consultation-photo',provider:'user-photo',styleId:'layered',sourceBlob:blob,createdAt:`2026-12-${String(10+i).padStart(2,'0')}T00:00:00.000Z`});f.state.consultationHistory.push(normalizeCard({id:`archive-card-${i}`,status:i%2?'cancelled':'completed',styleId:'layered',photoId:id}));}
  const ai=f.make();await ai.hydrate();
  for(let i=0;i<7;i++)await ai.importARResult({sourceFile:blob,resultFile:blob,styleId:'layered',provider:'lookbom-web-ar'});
  for(const card of f.state.consultationHistory){assert.ok(f.storage.saved.has(card.photoId),card.id);assert.match(ai.getCardSourceURL(card),/^blob:/);}
  assert.ok(f.storage.saved.size>=9);assert.equal(f.networkCalls,0);
});

test('AI-photo clearing leaves service photos and terminal history; full reset can explicitly clear every photo',async t=>{
  const f=setup(t),ai=f.make(),photo=new File(['input'],'photo.jpg',{type:'image/jpeg'});
  const service=await ai.saveServicePhoto(photo,{cardId:f.state.card.id,consentScope:'record'});
  f.ctx.consultationAction('result-photo',{photoId:service.id,consentScope:'record',consentedAt:service.consentedAt});
  await ai.setSourceFile(photo);const source=await ai.saveSourceForCard();f.state.card.photoId=source.id;f.state.card.status='completed';
  f.state.consultationHistory.push(normalizeCard({id:'cancelled-history',styleId:'layered',status:'cancelled',photoId:source.id,salonMemo:'keep this memo'}));
  assert.equal(await ai.clear(),true);assert.equal(ai.getCardSourceURL(f.state.card),'');assert.equal(f.storage.saved.has(source.id),false);assert.ok(f.storage.saved.has(service.id));
  assert.equal(f.state.card.status,'completed');assert.equal(f.state.card.resultPhoto.photoId,service.id);assert.equal(f.state.consultationHistory[0].status,'cancelled');assert.equal(f.state.consultationHistory[0].photoId,null);assert.equal(f.state.consultationHistory[0].salonMemo,'keep this memo');
  assert.equal(await ai.clear({includeServicePhotos:true}),true);assert.equal(f.storage.saved.size,0);assert.equal(f.state.card.resultPhoto.photoId,null);assert.equal(f.state.card.status,'completed');assert.equal(f.state.card.serviceRecord.services,'커트');
});

test('failed persistent service deletion keeps its visible record and reports failure instead of claiming removal',async t=>{
  const f=setup(t),ai=f.make(),saved=await ai.saveServicePhoto(new File(['input'],'photo.jpg',{type:'image/jpeg'}),{cardId:f.state.card.id,consentScope:'record'});
  f.storage.control.failDelete=true;await assert.rejects(ai.deleteServicePhoto(saved.id),/지우지 못했/);
  assert.ok(f.storage.saved.has(saved.id));assert.match(ai.getServicePhoto(saved.id).photoURL,/^blob:/);assert.equal(f.networkCalls,0);
  f.storage.control.failDelete=false;assert.equal(await ai.deleteServicePhoto(saved.id),true);
});

test('retained service photographs do not replace or evict normal consultation uploads during repeated pruning',async t=>{
  const f=setup(t),ai=f.make(),file=new File(['camera input'],'photo.jpg',{type:'image/jpeg'});
  const service=await ai.saveServicePhoto(file,{cardId:f.state.card.id,consentScope:'record'});
  f.ctx.consultationAction('result-photo',{photoId:service.id,consentScope:'record',consentedAt:service.consentedAt});
  await ai.setSourceFile(file);const attached=await ai.saveSourceForCard();f.state.card.photoId=attached.id;
  const sourceURL=ai.getCardSourceURL(f.state.card),serviceURL=ai.getServicePhoto(service.id).photoURL;
  assert.notEqual(attached.id,service.id);assert.notEqual(sourceURL,serviceURL);
  for(let i=0;i<9;i++){await ai.setSourceFile(new File([`another input ${i}`],'photo.jpg',{type:'image/jpeg'}));const latest=await ai.saveSourceForCard();assert.notEqual(latest.id,service.id);}
  assert.ok(f.storage.saved.has(service.id));assert.ok(f.storage.saved.has(attached.id));
  assert.equal(ai.getCardSourceURL(f.state.card),sourceURL);assert.equal(ai.getServicePhoto(service.id).photoURL,serviceURL);assert.equal(ai.getResult(service.id),null);assert.equal(f.networkCalls,0);
});

test('cross-tab service deletion revokes an old visible copy even after an unrelated persistence warning',async t=>{
  const original=globalThis.BroadcastChannel,channels=new Set();
  class LocalChannel{
    constructor(name){this.name=name;channels.add(this);}
    addEventListener(_type,handler){this.handler=handler;}
    postMessage(data){for(const channel of channels)if(channel!==this&&channel.name===this.name)queueMicrotask(()=>channel.handler?.({data}));}
    close(){channels.delete(this);}
  }
  globalThis.BroadcastChannel=LocalChannel;t.after(()=>{globalThis.BroadcastChannel=original;});
  const f=setup(t),owner=f.make(),file=new File(['camera input'],'photo.jpg',{type:'image/jpeg'});
  const photo=await owner.saveServicePhoto(file,{cardId:f.state.card.id,consentScope:'record'}),other=f.make();await other.hydrate();assert.ok(other.getServicePhoto(photo.id));
  f.storage.control.failPut=true;
  await other.importARResult({sourceFile:file,resultFile:file,styleId:'layered',provider:'lookbom-web-ar'});
  assert.ok(other.getState().storageWarning);assert.ok(other.getServicePhoto(photo.id));
  f.storage.control.failPut=false;
  await owner.deleteServicePhoto(photo.id);await Promise.resolve();
  assert.equal(other.getServicePhoto(photo.id),null);assert.equal(f.storage.saved.has(photo.id),false);assert.equal(f.networkCalls,0);
});

function addResult(storage,id,face,date){
  const record={id,styleId:'layered',sourceBlob:new Blob([face],{type:'image/jpeg'}),resultBlob:new Blob([`result ${face}`],{type:'image/jpeg'}),createdAt:date};storage.saved.set(id,record);return record;
}
const attached=(id,resultId)=>normalizeCard({id,styleId:'layered',photoId:resultId,aiSourceId:resultId,aiResultId:resultId,status:'pending',sent:true});

test('opening an older saved result selects its exact ID and original, without a health or generation call',async t=>{
  const f=setup(t);addResult(f.storage,'A','face A','2026-12-27T00:00:00.000Z');addResult(f.storage,'B','face B','2026-12-28T00:00:00.000Z');
  f.state.card=attached('card B','B');const ai=f.make();await ai.hydrate();assert.equal(await ai.getSourceFile().text(),'face B');
  assert.equal(await ai.openResult('A'),true);assert.equal(ai.getState().currentResultId,'A');assert.equal(await ai.getSourceFile().text(),'face A');
  assert.ok(f.opened.at(-1).includes(`class="ai-result-image" src="${ai.getResult('A').resultURL}"`));assert.equal(f.networkCalls,0);
  const count=f.opened.length;assert.equal(await ai.openResult('missing'),false);assert.equal(f.opened.length,count);
});

test('card selection uses explicit same-style attachments only, clears unlinked inputs and never opens a modal',async t=>{
  const f=setup(t);addResult(f.storage,'A','face A','2026-12-27T00:00:00.000Z');addResult(f.storage,'B','face B','2026-12-28T00:00:00.000Z');
  f.storage.saved.set('service',{...f.storage.saved.get('B'),id:'service',kind:'service-photo'});
  f.state.card=attached('card B','B');const ai=f.make();await ai.hydrate();
  f.state.card=attached('card A','A');assert.equal(await ai.selectCardMedia(f.state.card),true);assert.equal(ai.getState().currentResultId,'A');assert.equal(await ai.getSourceFile().text(),'face A');
  f.state.card=normalizeCard({id:'empty',styleId:'layered'});assert.equal(await ai.selectCardMedia(f.state.card),true);assert.equal(ai.getSourceFile(),null);assert.equal(ai.getState().currentResultId,null);
  f.state.card=attached('service-linked','service');assert.equal(await ai.selectCardMedia(f.state.card),true);assert.equal(ai.getSourceFile(),null);assert.equal(await ai.openResult('service'),false);
  assert.equal(f.opened.length,0);assert.equal(f.networkCalls,0);
  ai.dispose();f.storage.saved.clear();f.storage.saved.set('service',{id:'service',kind:'service-photo',styleId:'layered',sourceBlob:new Blob(['service skin'],{type:'image/jpeg'}),resultBlob:new Blob(['also not AI'],{type:'image/jpeg'}),createdAt:'2026-12-28T00:00:00.000Z'});f.state.card=attached('service-only-card','service');const fresh=f.make();await fresh.hydrate();assert.equal(fresh.getSourceFile(),null);assert.equal(fresh.getState().results.length,0);
});

test('stale card IDs, revisions and media references cannot overwrite the newer selection after hydration',async t=>{
  const f=setup(t);addResult(f.storage,'A','face A','2026-12-27T00:00:00.000Z');addResult(f.storage,'B','face B','2026-12-28T00:00:00.000Z');
  for(const change of ['id','revision','media']){
    const ai=f.make();f.state.card=attached('card A','A');f.storage.control.holdReads=true;
    const pending=ai.selectCardMedia(structuredClone(f.state.card));await new Promise(resolve=>setImmediate(resolve));
    if(change==='id')f.state.card=attached('card B','B');
    if(change==='revision')f.state.card={...f.state.card,revision:1};
    if(change==='media')f.state.card={...attached('card A','B'),revision:0};
    f.storage.control.holdReads=false;f.storage.control.readers.splice(0).forEach(deliver=>deliver());
    assert.equal(await pending,false,change);assert.equal(f.opened.length,0);ai.dispose();
  }
});

test('both imported AR and an old saved-result button create a new consultation before applying to terminal history',async t=>{
  for(const status of ['completed','cancelled']){
    const f=setup(t);addResult(f.storage,'old','my face','2026-12-27T00:00:00.000Z');
    f.state.card=normalizeCard({...f.state.card,status,photoId:'old',aiSourceId:'old',aiResultId:'old'});
    const original=structuredClone(f.state.card),calls=[];
    f.ctx.startNewConsultation=options=>{calls.push(options);f.state.consultationHistory.push(structuredClone(f.state.card));f.state.card=normalizeCard({id:crypto.randomUUID(),styleId:'layered',status:'draft'});};
    const ai=f.make();await ai.openResult('old');
    f.handlers.click({target:{closest:()=>({dataset:{ai:'use-result'}})}});
    assert.deepEqual(calls,[{retry:status==='cancelled',clearDate:true}]);assert.notEqual(f.state.card.id,original.id);assert.equal(f.state.card.aiResultId,'old');assert.deepEqual(f.state.consultationHistory[0],original);
    f.state.card=normalizeCard({...f.state.card,status});const second=structuredClone(f.state.card);
    const record=await ai.importARResult({sourceFile:new Blob(['live face'],{type:'image/jpeg'}),resultFile:new Blob(['live hair'],{type:'image/jpeg'}),styleId:'layered',provider:'lookbom-web-ar'});
    assert.equal(calls.length,2);assert.equal(f.state.card.aiResultId,record.id);assert.notEqual(f.state.card.id,second.id);assert.deepEqual(f.state.consultationHistory[1],second);assert.equal(f.networkCalls,0);
  }
});
