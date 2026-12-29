import test from 'node:test';
import assert from 'node:assert/strict';
import {createAI} from '../web/ai-ui.js';
import {publicConsultationDetails} from '../web/consultation-export.mjs';
import {transitionCard} from '../web/consultation.mjs';

function browserStorage() {
  const saved=new Map();
  const database={close(){},objectStoreNames:{contains:()=>true},transaction(){
    const tx={};
    const finish=()=>queueMicrotask(()=>tx.oncomplete?.());
    tx.objectStore=()=>({
      getAll(){const request={};queueMicrotask(()=>{request.result=[...saved.values()].map(value=>structuredClone(value));request.onsuccess?.();});return request;},
      put(value){saved.set(value.id,structuredClone(value));finish();},
      delete(id){saved.delete(id);finish();},
      clear(){saved.clear();finish();}
    });
    return tx;
  }};
  return {saved,indexedDB:{open(){const request={result:database};queueMicrotask(()=>request.onsuccess?.());return request;}}};
}

test('a consultation upload survives reload without becoming an AI result or making a network request',async t=>{
  const storage=browserStorage();
  const globals={indexedDB:globalThis.indexedDB,document:globalThis.document,createImageBitmap:globalThis.createImageBitmap,fetch:globalThis.fetch};
  globalThis.indexedDB=storage.indexedDB;
  globalThis.document={querySelector:()=>null,createElement:()=>({getContext:()=>({fillRect(){},drawImage(){}}),toBlob(callback){callback(new Blob(['normalized portrait'],{type:'image/jpeg'}));}})};
  globalThis.createImageBitmap=async()=>({width:500,height:900,close(){}});
  let networkCalls=0;
  globalThis.fetch=()=>{networkCalls++;assert.fail('photo-only consultation must not contact an API');};
  const instances=[];
  t.after(()=>{instances.forEach(ai=>ai.dispose());Object.assign(globalThis,globals);});
  let state={selectedStyle:'layered',hair:{},card:{styleId:'layered'}};
  const ctx={styles:[{id:'layered',name:'레이어드'},{id:'wave',name:'웨이브'}],getState:()=>state,escape:String,icon:()=>'',updateCard:patch=>Object.assign(state.card,patch),consultationAction:(action,patch)=>{state.card=transitionCard(state.card,action,patch);},setState:patch=>Object.assign(state,patch),closeModal(){},toast(){}};
  const first=createAI(ctx);instances.push(first);
  await first.setSourceFile(new File(['input'],'my-face.png',{type:'image/png'}));
  const photo=await first.saveSourceForCard();
  state.card.photoId=photo.id;
  assert.equal(photo.kind,'consultation-photo');
  assert.equal(first.getResult(photo.id),null);
  assert.equal(first.getState().results.length,0);
  assert.equal(first.getState().currentResultId,null);
  assert.match(first.getCardSourceURL(state.card),/^blob:/);
  assert.equal(storage.saved.size,1);
  assert.equal((await first.saveSourceForCard()).id,photo.id,'saving the same source must not duplicate it');
  first.dispose();
  const restored=createAI(ctx);instances.push(restored);
  await restored.hydrate();
  assert.equal(await restored.getSourceFile().text(),'normalized portrait');
  assert.match(restored.getCardSourceURL(state.card),/^blob:/);
  assert.equal(restored.getState().currentResultId,null);
  assert.equal(restored.getState().results.length,0);
  assert.equal(networkCalls,0);

  // Filling recent AR history must retain a source photo already attached to a card.
  for(let i=0;i<7;i++){
    await restored.importARResult({sourceFile:new Blob(['other face '+i],{type:'image/png'}),resultFile:new Blob(['hair '+i],{type:'image/png'}),styleId:'wave',provider:'lookbom-web-ar'});
    state.card={styleId:'layered',photoId:photo.id};
  }
  assert.ok(storage.saved.has(photo.id),'attached original is protected from pruning');
  assert.ok(storage.saved.size<=6);
  assert.ok(restored.getState().results.every(record=>record.kind!=='consultation-photo'));
  assert.equal(networkCalls,0);
  assert.equal(await restored.clear(),true);
  assert.equal(state.card.photoId,null);
  assert.equal(restored.getCardSourceURL(state.card),'');
  assert.equal(storage.saved.size,0);
});

test('legacy AI original remains available when a different style is accepted',async t=>{
  const storage=browserStorage(),original=globalThis.indexedDB,doc=globalThis.document;
  globalThis.indexedDB=storage.indexedDB;globalThis.document={querySelector:()=>null};
  const blob=new Blob(['legacy source'],{type:'image/jpeg'});
  storage.saved.set('legacy',{id:'legacy',styleId:'layered',sourceBlob:blob,resultBlob:blob,createdAt:'2026-12-28T00:00:00Z'});
  const state={selectedStyle:'wave',card:{styleId:'wave',aiSourceId:'legacy',aiResultId:null}};
  const ai=createAI({styles:[{id:'layered'},{id:'wave'}],getState:()=>state,escape:String,icon:()=>''});
  t.after(()=>{ai.dispose();globalThis.indexedDB=original;globalThis.document=doc;});
  await ai.hydrate();
  assert.match(ai.getCardSourceURL(state.card),/^blob:/);
  assert.equal(await ai.getSourceFile().text(),'legacy source');
});

test('customer exports include five hair dimensions and public service details, excluding private salon fields',()=>{
  const rows=publicConsultationDetails({wants:'묶이는 길이',preferredDate:'2027-01-05',treatmentHistory:'염색',clientNote:'질문',salon:'룩봄',salonMemo:'PRIVATE SECRET',photoId:'PRIVATE MEDIA ID',status:'completed',proposal:{styleId:'wave',note:'큰 컬'},serviceRecord:{services:'커트',resultNote:'가벼운 층',nextVisit:'6주 후',salonMemo:'NESTED SECRET'}},{texture:'반곱슬',thickness:'가는 편',density:'많음',damage:'높음',time:'10분'},[{id:'wave',name:'에어리 웨이브'}]);
  const exported=JSON.stringify(rows);
  for(const expected of ['반곱슬','가는 편','많음','높음','10분','염색','예약 확정 아님','에어리 웨이브','커트','6주 후'])assert.ok(exported.includes(expected));
  for(const secret of ['PRIVATE SECRET','PRIVATE MEDIA ID','NESTED SECRET','salonMemo'])assert.ok(!exported.includes(secret));
});
