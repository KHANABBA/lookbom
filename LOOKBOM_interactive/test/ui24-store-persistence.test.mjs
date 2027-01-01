import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCard} from '../web/consultation.mjs';

const KEY='lookbom-interactive-a3-v1';
const seed=(status='draft')=>({schemaVersion:3,saved:['bob'],selectedStyle:'bob',
  hair:{texture:'직모'},salonSettings:{id:'local-salon',name:'체험 매장'},
  salonSelectedConsultationId:'saved-card',consultationHistory:[],
  card:normalizeCard({id:'saved-card',customerName:'저장한 고객',styleId:'bob',styleSelected:true,
    salonId:'local-salon',salon:'체험 매장',status,revision:7,clientNote:'디스크에 남은 내용',
    ...(status==='completed'?{sent:true,everSent:true,salonApproved:true,customerApproved:true,
      completedAt:'2027-01-01T00:00:00.000Z',completedOn:'2027-01-01',
      serviceRecord:{services:'완료된 커트',resultNote:'원래 관리 안내',nextVisit:''}}:{})})});

async function withStore(initial,run){
  const previous={window:globalThis.window,localStorage:globalThis.localStorage};
  const records=new Map([[KEY,JSON.stringify(initial)]]),handlers=new Map();
  const control={failSet:false,failRemove:false,failGet:false},operations=[];
  globalThis.window={addEventListener:(type,fn)=>handlers.set(type,fn)};
  globalThis.localStorage={
    getItem(key){if(control.failGet)throw new Error('invented read refusal');return records.get(key)??null;},
    setItem(key,value){operations.push({operation:'set',key,value});
      if(control.failSet)throw Object.assign(new Error('invented storage refusal'),{name:'QuotaExceededError'});
      records.set(key,value);},
    removeItem(key){operations.push({operation:'remove',key});
      if(control.failRemove)throw new Error('invented remove refusal');records.delete(key);}
  };
  let offNormal,offPersistence;
  try{
    const store=await import(new URL(`../web/store.js?ui24-persistence-${crypto.randomUUID()}`,import.meta.url));
    for(const name of ['getPersistenceState','subscribePersistence','retryPersistence'])
      assert.equal(typeof store[name],'function',`${name} is an explicit persistence API`);
    let normalNotifications=0;
    const persistenceNotifications=[];
    offNormal=store.subscribe(()=>normalNotifications++);
    offPersistence=store.subscribePersistence(()=>persistenceNotifications.push(structuredClone(store.getPersistenceState())));
    const h={store,records,control,operations,persistenceNotifications,
      normalNotifications:()=>normalNotifications,
      persisted:()=>records.has(KEY)?JSON.parse(records.get(KEY)):null,
      storageEvent(event){assert.equal(typeof handlers.get('storage'),'function');handlers.get('storage')(event);},
      stopPersistence(){offPersistence();offPersistence=undefined;}};
    await run(h);
  }finally{
    offNormal?.();offPersistence?.();
    for(const [name,value]of Object.entries(previous)){
      if(value===undefined)delete globalThis[name];else globalThis[name]=value;
    }
  }
}

function assertPending(h,operation){
  const status=h.store.getPersistenceState();
  assert.equal(status.pending,true);assert.equal(status.operation,operation);
  return status;
}

test('failed set keeps latest memory, and same-value setState or updateCard retries without changing domain state',async()=>{
  for(const route of ['setState','updateCard'])await withStore(seed(),async h=>{
    const {store}=h,before=structuredClone(store.getState()),diskBefore=h.records.get(KEY);
    h.control.failSet=true;
    if(route==='setState')store.setState({selectedStyle:'wave'});
    else store.updateCard({clientNote:'메모리에 남겨야 하는 최신 상담'});
    const latest=structuredClone(store.getState());
    assert.notDeepEqual(latest,before);assert.equal(h.records.get(KEY),diskBefore);
    assertPending(h,'set');assert.equal(h.operations.length,1);assert.equal(h.normalNotifications(),1);
    assert.ok(h.persistenceNotifications.length>0,'storage failure is observable separately');
    const snapshot=store.getPersistenceState();
    try{snapshot.pending=false;}catch(error){assert.ok(error instanceof TypeError);}
    assert.equal(store.getPersistenceState().pending,true,'status snapshots cannot mutate internal intent');
    const normalBefore=h.normalNotifications(),persistBefore=h.persistenceNotifications.length;
    h.control.failSet=false;
    if(route==='setState')store.setState({selectedStyle:latest.selectedStyle});
    else store.updateCard({clientNote:latest.card.clientNote});
    assert.equal(h.operations.length,2);assert.equal(h.operations[1].operation,'set');
    assert.deepEqual(store.getState(),latest,'persistence-only retry cannot bump revision/status or clear approval');
    assert.deepEqual(h.persisted(),latest,'retry stores the latest memory rather than old disk data');
    assert.equal(store.getPersistenceState().pending,false);
    assert.equal(h.normalNotifications(),normalBefore,'retry does not notify normal state subscribers');
    assert.ok(h.persistenceNotifications.length>persistBefore,'retry notifies persistence subscribers');
    for(const key of ['pending','operation','conflict','persistence','persistenceState'])
      assert.equal(Object.hasOwn(h.persisted(),key),false,`transient ${key} is not serialized`);
  });
});

test('explicit retry works for completed history and repeated failures remain pending without normal notifications',async()=>{
  await withStore(seed('completed'),async h=>{
    const {store}=h,completed=structuredClone(store.getState().card);
    h.control.failSet=true;store.setState({saved:['bob','wave']});
    const latest=structuredClone(store.getState()),normalBefore=h.normalNotifications();
    assertPending(h,'set');const afterFirst=h.operations.length;
    store.retryPersistence();assert.equal(h.operations.length,afterFirst+1);assertPending(h,'set');
    assert.deepEqual(store.getState(),latest);assert.deepEqual(store.getState().card,completed);
    assert.equal(h.normalNotifications(),normalBefore);
    h.control.failSet=false;store.retryPersistence();
    assert.deepEqual(h.persisted(),latest);assert.deepEqual(store.getState().card,completed);
    assert.equal(store.getPersistenceState().pending,false);assert.equal(h.normalNotifications(),normalBefore);
    const beforeUnsubscribe=h.persistenceNotifications.length;h.stopPersistence();
    h.control.failSet=true;store.setState({saved:['bob','wave','color']});
    assertPending(h,'set');assert.equal(h.persistenceNotifications.length,beforeUnsubscribe);
  });
});

test('reset refuses an unresolved draft by default, and an explicit discard retains a remove-only retry intent',async()=>{
  await withStore(seed(),async h=>{
    const {store}=h;
    h.control.failSet=true;store.updateCard({clientNote:'버리기 전에 확인할 최신 내용'});
    const pending=structuredClone(store.getState()),operationsBefore=h.operations.length;
    // Refusal may be a coded exception or a non-mutating return; either way the
    // caller did not authorize discarding the pending state.
    try{store.reset();}catch(error){assert.ok(error instanceof Error);}
    assert.deepEqual(store.getState(),pending);assertPending(h,'set');
    assert.equal(h.operations.length,operationsBefore,'default reset cannot write or remove pending data');
    h.control.failRemove=true;store.reset({discardPending:true});
    assertPending(h,'remove');assert.equal(h.operations.at(-1).operation,'remove');
    const afterReset=structuredClone(store.getState());
    assert.notEqual(afterReset.card.id,pending.card.id);
    const setsBefore=h.operations.filter(value=>value.operation==='set').length;
    const normalBefore=h.normalNotifications();
    store.retryPersistence();assertPending(h,'remove');
    assert.equal(h.operations.at(-1).operation,'remove');
    h.control.failRemove=false;store.retryPersistence();
    assert.equal(h.records.has(KEY),false,'recovered reset removes the key instead of serializing defaults');
    assert.equal(h.operations.filter(value=>value.operation==='set').length,setsBefore);
    assert.ok(h.operations.every(value=>value.key===KEY));
    assert.deepEqual(store.getState(),afterReset);assert.equal(store.getPersistenceState().pending,false);
    assert.equal(h.normalNotifications(),normalBefore);
  });
});

test('pending KEY and storage-clear events preserve local memory, and only explicit overwrite resolves the conflict',async()=>{
  for(const key of [KEY,null])await withStore(seed(),async h=>{
    const {store}=h;
    h.control.failSet=true;store.updateCard({clientNote:'이 탭의 최신 미저장 내용'});
    const latest=structuredClone(store.getState()),normalBefore=h.normalNotifications();
    const remote=seed();remote.card.clientNote='다른 탭에서 저장한 별도 내용';remote.card.revision=40;
    if(key===null)h.records.delete(KEY);else h.records.set(KEY,JSON.stringify(remote));
    h.storageEvent({key,newValue:key===null?null:JSON.stringify(remote)});
    assert.deepEqual(store.getState(),latest);assertPending(h,'set');
    assert.equal(store.getPersistenceState().conflict,true);assert.equal(h.normalNotifications(),normalBefore);
    h.control.failSet=false;const attempts=h.operations.length;
    store.setState({selectedStyle:latest.selectedStyle});
    store.updateCard({clientNote:latest.card.clientNote});
    store.retryPersistence();
    assert.equal(h.operations.length,attempts,'implicit/no-overwrite retry must not overwrite another tab');
    assert.equal(store.getPersistenceState().conflict,true);assert.deepEqual(store.getState(),latest);
    assert.deepEqual(h.persisted(),key===null?null:remote);
    store.retryPersistence({overwrite:true});
    assert.equal(h.operations.length,attempts+1);assert.equal(h.operations.at(-1).operation,'set');
    assert.deepEqual(h.persisted(),latest);assert.deepEqual(store.getState(),latest);
    assert.equal(store.getPersistenceState().pending,false);assert.equal(store.getPersistenceState().conflict,false);
    assert.equal(h.normalNotifications(),normalBefore,'conflict resolution is persistence-only');
  });
});

test('a throwing persistence observer cannot turn successful I/O into failure or prevent other observers',async()=>{
  await withStore(seed(),async h=>{
    h.control.failSet=true;h.store.updateCard({clientNote:'미저장 뒤 복구할 내용'});
    const latest=structuredClone(h.store.getState()),normal=h.normalNotifications(),observed=[];
    const bad=h.store.subscribePersistence(()=>{throw new Error('invented observer failure');});
    const good=h.store.subscribePersistence(status=>observed.push(status.pending));
    try{
      h.control.failSet=false;assert.doesNotThrow(()=>h.store.retryPersistence());
      assert.equal(h.store.getPersistenceState().pending,false);
      assert.deepEqual(h.persisted(),latest);assert.deepEqual(observed,[false]);
      assert.equal(h.normalNotifications(),normal);
    }finally{bad();good();}
  });
});

test('delayed stale storage payloads cannot replace a successful recovery, while a current observation can',async()=>{
  await withStore(seed(),async h=>{
    h.control.failSet=true;h.store.updateCard({clientNote:'복구해 저장한 최신 내용'});
    h.control.failSet=false;h.store.retryPersistence();
    const latest=structuredClone(h.store.getState()),normal=h.normalNotifications(),old=JSON.stringify(seed());
    h.storageEvent({key:KEY,newValue:old});h.storageEvent({key:null,newValue:null});
    assert.deepEqual(h.store.getState(),latest);assert.equal(h.normalNotifications(),normal);
    const remote=seed();remote.card.clientNote='현재 디스크와 일치하는 다른 탭 내용';remote.card.revision=42;
    h.records.set(KEY,JSON.stringify(remote));h.control.failGet=true;
    h.storageEvent({key:KEY,newValue:JSON.stringify(remote)});
    assert.deepEqual(h.store.getState(),latest,'failed observation does not consume or replace local memory');
    h.control.failGet=false;h.storageEvent({key:KEY,newValue:JSON.stringify(remote)});
    assert.equal(h.store.getState().card.clientNote,remote.card.clientNote);
    assert.equal(h.store.getState().card.revision,42);
  });
});
