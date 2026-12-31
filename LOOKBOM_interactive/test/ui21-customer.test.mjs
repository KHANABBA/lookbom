import test from 'node:test';
import assert from 'node:assert/strict';
import {mountCustomer} from '../web/client.js';
import {hairProfileDescription,visitControls} from '../web/customer-v5.mjs';

const NativeDate=globalThis.Date;

// Observe bound mutations separately from node replacement. The optional buffer
// reset models the reported native-input hazard; it does not emulate Chrome.
function observeBounds(input,writes,{resetUnfinished=false}={}) {
  const set=input.setAttribute,remove=input.removeAttribute;
  input.setAttribute=(key,value)=>{writes.push({field:input.name,key,value:String(value)});if(resetUnfinished&&['min','max'].includes(key))input.nativeText='';return set(key,value);};
  input.removeAttribute=key=>{writes.push({field:input.name,key,value:null});if(resetUnfinished&&['min','max'].includes(key))input.nativeText='';return remove(key);};
}

const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const knownHair={texture:'직모',thickness:'보통',density:'보통',damage:'보통',time:'5분 이내'};
const savedCard={id:'ui21-card',customerName:'직접 적은 고객',styleId:'bob',styleSelected:true,salonId:'local-salon',salon:'테스트 미용실',status:'draft',sent:false,everSent:false,revision:0,clientNote:'저장된 글',preferredDate:'',preferredTime:'',hairSnapshot:knownHair};

// Native-like inputs own their current value/unfinished text; a root replacement
// creates different nodes. This detects controller replacement, not browser UI.
async function harness(card=savedCard,hair=knownHair,{now}={}){
  const prior=Object.fromEntries(['document','window','localStorage','FormData','Date'].map(key=>[key,globalThis[key]]));
  if(now!==undefined){const instant=new NativeDate(now).getTime();globalThis.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[instant]));}static now(){return instant;}};}
  const storage=new Map([['lookbom-interactive-a3-v1',JSON.stringify({saved:[],selectedStyle:'bob',hair,card,consultationHistory:[],salonSettings:{id:'local-salon',name:'테스트 미용실'}})]]);
  globalThis.window={addEventListener(){}};globalThis.document={activeElement:null,addEventListener(){},removeEventListener(){}};
  globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)};
  globalThis.FormData=class{constructor(form){this.values=new Map(Object.entries(form.fields||{}));}get(key){return this.values.get(key)??null;}[Symbol.iterator](){return this.values.entries();}};
  const store=await import(new URL('../web/store.js?ui21='+crypto.randomUUID(),import.meta.url));
  let html='',nodes=new Map(),renders=0,modal=null;const handlers=new Map(),toasts=[],actions=[];
  function node(selector){
    if(!nodes.has(selector)){
      const field=selector.match(/\[name="([^"]+)"\]/)?.[1],tag=field?html.match(new RegExp('<input\\b[^>]*name="'+field+'"[^>]*>'))?.[0]||'':'';
      const attrs=new Map([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(match=>[match[1],match[2]]));
      nodes.set(selector,{name:field||'',id:'',value:attrs.get('value')||'',nativeText:'',validity:{valid:true,badInput:false},classList:{contains:()=>false},scrollTop:0,innerHTML:'',textContent:'',focus(){globalThis.document.activeElement=this;},scrollTo(){},scrollIntoView(){},showPicker(){},closest(value){return field&&value==='#c-card-form'?{}:null;},setAttribute:(key,value)=>attrs.set(key,String(value)),removeAttribute:key=>attrs.delete(key),getAttribute:key=>attrs.get(key)??null,checkValidity(){return this.validity.valid!==false;},reportValidity(){return this.checkValidity();}});
    }
    return nodes.get(selector);
  }
  const root={get innerHTML(){return html;},set innerHTML(value){html=value;nodes=new Map();renders++;},contains:value=>Boolean(value),querySelector:node,addEventListener(name,fn){handlers.set(name,[...(handlers.get(name)||[]),fn]);},removeEventListener(name,fn){handlers.set(name,(handlers.get(name)||[]).filter(value=>value!==fn));}};
  const ai={getState:()=>({currentResultId:null}),getResult:()=>null,getCardSourceURL:()=>null,getSourceURL:()=>null,getResultURL:()=>null,getServicePhoto:()=>({cardId:store.getState().card.id,photoURL:'blob:synthetic'}),subscribe:()=>()=>{},hydrate:async()=>{}};
  const ctx={...store,ai,escape,icon:()=>'',photo:()=>'<span>스타일 예시</span>',toast:message=>toasts.push(message),consultationAction(action,payload,options){actions.push({action,payload,options});return store.consultationAction(action,payload,options);},openModal(value,options={}){const elements=new Map();modal={html:value,querySelector(selector){if(!elements.has(selector))elements.set(selector,{fields:{},listeners:new Map(),addEventListener(event,fn){this.listeners.set(event,fn);}});return elements.get(selector);}};options.onMount?.(modal);},closeModal(){modal=null;}};
  const dispose=mountCustomer(root,ctx);
  async function dispatch(type,target,extra={}){for(const handler of handlers.get(type)||[])await handler({target,preventDefault(){},...extra});}
  async function click(c,dataset={}){const button={dataset:{c,...dataset},disabled:false,closest:selector=>selector==='[data-c]'?button:null};await dispatch('click',button);}
  return {store,ctx,root,node,actions,toasts,click,dispatch,renders:()=>renders,modal:()=>modal,async choose(selector,fields){const current=modal.querySelector(selector);if(fields)current.fields=fields;const listener=current.listeners.get(fields?'submit':'click');assert.equal(typeof listener,'function',selector);await listener({target:current,currentTarget:current,preventDefault(){}});},cleanup(){dispose();for(const [key,value]of Object.entries(prior)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}};
}

test('date/time input, change and blur preserve native nodes, focus and unfinished text without autosave',async()=>{
  const h=await harness();
  try{
    await h.click('page',{page:'card'});const input=h.node('[name="preferredDate"]'),before=h.renders();
    input.nativeText='2027-0';input.value='';input.validity={valid:false,badInput:true};input.focus();
    await h.dispatch('change',input);
    assert.strictEqual(h.node('[name="preferredDate"]'),input);assert.equal(h.renders(),before);assert.equal(input.nativeText,'2027-0');
    assert.strictEqual(globalThis.document.activeElement,input);assert.equal(h.actions.length,0);assert.match(h.node('#c-visit-note').textContent,/끝까지/);
    await h.dispatch('input',input);await h.dispatch('focusout',input,{relatedTarget:{}});
    assert.strictEqual(h.node('[name="preferredDate"]'),input);assert.equal(input.nativeText,'2027-0');assert.equal(h.renders(),before);
    const time=h.node('[name="preferredTime"]');time.value='';time.nativeText='오후 1:';time.validity={valid:false,badInput:true};time.focus();
    await h.dispatch('input',time);await h.dispatch('change',time);
    assert.strictEqual(h.node('[name="preferredTime"]'),time);assert.strictEqual(globalThis.document.activeElement,time);assert.equal(time.nativeText,'오후 1:');assert.equal(h.renders(),before);
    await h.click('send-card');assert.equal(h.actions.length,0);assert.strictEqual(h.node('[name="preferredDate"]'),input);
  }finally{h.cleanup();}
});

test('neighbor-only updates keep invalid dates visible and preserve expiry/custom-time/14-day gates',async()=>{
  const now=new NativeDate(2026,11,31,14,15,30),h=await harness({...savedCard,preferredDate:'2027-01-01',preferredTime:'14:14'},knownHair,{now});
  try{
    await h.click('page',{page:'card'});const date=h.node('[name="preferredDate"]'),time=h.node('[name="preferredTime"]'),before=h.renders();
    date.value='2027-02-01';date.validity={valid:false,badInput:false};date.focus();await h.dispatch('change',date);
    assert.strictEqual(h.node('[name="preferredDate"]'),date);assert.equal(date.value,'2027-02-01');assert.equal(time.value,'14:14');assert.equal(h.renders(),before);
    await h.click('send-card');assert.equal(h.actions.length,0);assert.equal(h.store.getState().card.preferredDate,'2027-01-01');
    date.value='2026-12-31';date.validity={valid:true,badInput:false};await h.dispatch('change',date);
    assert.equal(time.value,'');assert.equal(date.getAttribute('max'),'2027-01-13');assert.equal(time.getAttribute('min'),'14:16');
    time.value='14:15';await h.dispatch('input',time);await h.dispatch('change',time);await h.dispatch('focusout',date,{relatedTarget:{}});
    assert.equal(time.value,'14:15','an unchanged date blur must not silently drop an elapsed time');await h.click('send-card');
    assert.equal(h.actions.length,0);assert.equal(time.value,'');assert.match(h.node('#c-visit-note').textContent,/골라둔 시간이 지났어요/);
    assert.strictEqual(h.node('[name="preferredDate"]'),date);assert.strictEqual(h.node('[name="preferredTime"]'),time);
    time.value='14:16';await h.dispatch('input',time);await h.dispatch('change',time);
    assert.equal(h.renders(),before);await h.click('send-card');assert.equal(h.store.getState().card.status,'pending');assert.equal(h.store.getState().card.preferredTime,'14:16');
  }finally{h.cleanup();}
  const custom=visitControls({preferredDate:'2026-12-31',preferredTime:'19:00'},{now:new NativeDate(2026,11,31,18,45)});
  assert.equal(custom.firstDate,'2026-12-31');assert.equal(custom.lastDate,'2027-01-13');assert.equal(custom.timeMin,'18:46');
  const future=visitControls({preferredDate:'2027-01-01',preferredTime:'00:15'},{now:new NativeDate(2026,11,31,23,59)});
  assert.equal(future.timeMin,null);assert.equal((future.timeChoices.match(/data-c="visit-time"/g)||[]).length,8);
});

test('visit editing remains a private draft until locked-card confirmation and decline preserves the input',async()=>{
  const original={...savedCard,status:'confirmed',sent:true,everSent:true,customerApproved:true,salonApproved:true,revision:3},h=await harness(original,knownHair,{now:new NativeDate(2026,11,31,12,0)});
  try{
    await h.click('page',{page:'card'});const date=h.node('[name="preferredDate"]'),before=structuredClone(h.store.getState().card);
    date.value='2027-01-02';date.focus();await h.dispatch('input',date);await h.dispatch('change',date);await h.dispatch('focusout',date,{relatedTarget:{}});
    assert.deepEqual(h.store.getState().card,before);assert.equal(h.actions.length,0);
    await h.dispatch('submit',{id:'c-card-form'});assert.match(h.modal().html,/확정이 풀려요/);assert.deepEqual(h.store.getState().card,before);
    await h.choose('#c-cancel-edit');assert.deepEqual(h.store.getState().card,before);assert.strictEqual(h.node('[name="preferredDate"]'),date);assert.equal(date.value,'2027-01-02');
    await h.dispatch('submit',{id:'c-card-form'});await h.choose('#c-confirm-edit');assert.equal(h.store.getState().card.preferredDate,'2027-01-02');assert.equal(h.store.getState().card.status,'draft');
  }finally{h.cleanup();}
  const proposed={...savedCard,status:'proposed',sent:true,everSent:true,salonApproved:true,proposal:{styleId:'wave',note:'저장된 제안',durationMinutes:90,price:''}},pending=await harness(proposed,knownHair);
  try{
    await pending.click('page',{page:'card'});const date=pending.node('[name="preferredDate"]'),time=pending.node('[name="preferredTime"]'),before=structuredClone(pending.store.getState().card);
    date.nativeText='2027-0';date.value='';date.validity={valid:false,badInput:true};date.focus();await pending.dispatch('input',date);await pending.dispatch('change',date);
    time.nativeText='오후 1:';time.value='';time.validity={valid:false,badInput:true};await pending.dispatch('input',time);
    await pending.click('accept');assert.match(pending.modal().html,/작성 중인 변경/);assert.deepEqual(pending.store.getState().card,before);
    await pending.choose('#c-keep-writing');assert.strictEqual(pending.node('[name="preferredDate"]'),date);assert.equal(date.nativeText,'2027-0');assert.deepEqual(pending.store.getState().card,before);
    await pending.click('accept');await pending.choose('#c-edit-instead');assert.equal(pending.actions.length,0);assert.deepEqual(pending.store.getState().card,before);
    assert.strictEqual(pending.node('[name="preferredDate"]'),date);assert.strictEqual(pending.node('[name="preferredTime"]'),time);assert.match(pending.root.innerHTML,/data-c="accept"/);
    await pending.click('accept');await pending.choose('#c-discard-and-accept');assert.equal(pending.store.getState().card.status,'confirmed');assert.equal(pending.actions.length,1);
    const accepted=structuredClone(pending.store.getState().card);await pending.dispatch('submit',{id:'c-card-form'});
    assert.deepEqual(pending.store.getState().card,accepted);assert.match(pending.toasts.at(-1),/변경된 내용이 없어요/);assert.equal(pending.modal(),null);
  }finally{pending.cleanup();}
});

test('promotion withdrawal asks first and rejects stale card IDs/revisions without changing rights or history',async()=>{
  const promoted={...savedCard,status:'completed',sent:true,everSent:true,revision:5,customerApproved:true,salonApproved:true,serviceRecord:{services:'기록할 커트'},resultPhoto:{photoId:'service-photo',consentScope:'promotion',consentedAt:'2026-12-31T01:00:00Z'}};
  for(const mode of ['decline','revision','card','confirm']){
    const h=await harness(promoted);
    try{
      await h.click('page',{page:'card'});const before=structuredClone(h.store.getState().card);await h.click('withdraw-promotion');
      assert.match(h.modal().html,/철회할까요/);assert.match(h.modal().html,/외부 게시물은 미용실에 직접/);assert.deepEqual(h.store.getState().card,before);assert.equal(h.actions.length,0);
      if(mode==='decline'){await h.choose('#c-keep-promotion');assert.deepEqual(h.store.getState().card,before);}
      else if(mode==='revision'||mode==='card'){
        if(mode==='revision')h.store.updateCard({salonMemo:'다른 쪽에서 적은 메모'});else h.store.startNewConsultation();
        const updated=structuredClone(h.store.getState());await h.choose('#c-confirm-withdraw');assert.deepEqual(h.store.getState(),updated);assert.equal(h.actions.length,0);
      }else{
        await h.choose('#c-confirm-withdraw');const after=h.store.getState().card;
        assert.ok(after.resultPhoto.promotionRevokedAt);assert.ok(after.resultPhoto.takedownRequestedAt);assert.equal(after.resultPhoto.photoId,'service-photo');assert.deepEqual(after.serviceRecord,before.serviceRecord);assert.equal(after.status,'completed');
        assert.deepEqual(h.actions[0].options,{cardId:before.id,expectedRevision:before.revision});
      }
    }finally{h.cleanup();}
  }
});

test('unknown/partial profile display, all-blank refusal and legacy selected values do not invent hair properties',async()=>{
  assert.equal(hairProfileDescription({}).known,false);assert.equal(hairProfileDescription({texture:'unrecognized'}).known,false);
  assert.equal(hairProfileDescription({texture:'직모'}).summary,'직모');assert.equal(hairProfileDescription({thickness:'굵음'}).summary,'굵기 굵은');
  const h=await harness(savedCard,{});
  try{
    await h.click('page',{page:'card'});assert.match(h.root.innerHTML,/아직 모질을 적지 않았어요/);assert.match(h.root.innerHTML,/data-c="hair">적기/);
    await h.click('hair');const before=structuredClone(h.store.getState());await h.choose('#c-hair-form',{texture:'',thickness:'',density:'',damage:'',time:''});
    assert.deepEqual(h.store.getState(),before);assert.match(h.toasts.at(-1),/하나 이상/);
    await h.choose('#c-hair-form',{texture:'직모',thickness:'',density:'',damage:'',time:''});
    assert.equal(h.store.getState().hair.texture,'직모');assert.ok(Object.entries(h.store.getState().hair).filter(([key])=>key!=='texture').every(([,value])=>value===''));
    assert.match(h.root.innerHTML,/<b>직모<\/b>/);assert.doesNotMatch(h.root.innerHTML,/<b>[^<]*보통/);
  }finally{h.cleanup();}
  const legacy=await harness(savedCard,{texture:'직모',thickness:'굵음'});
  try{
    const before=structuredClone(legacy.store.getState());await legacy.click('hair');
    assert.match(legacy.modal().html,/name="thickness" value="굵은" checked/);assert.deepEqual(legacy.store.getState(),before);
  }finally{legacy.cleanup();}
  const optional=await harness({...savedCard,hairSnapshot:{}},{});
  try{await optional.click('page',{page:'card'});await optional.click('send-card');assert.equal(optional.store.getState().card.status,'pending');assert.ok(Object.values(optional.store.getState().card.hairSnapshot||{}).every(value=>value===''));}
  finally{optional.cleanup();}
});

test('unchanged visit bounds cause no native mutations while a typed date survives and is sent exactly',async()=>{
  const h=await harness({...savedCard,preferredDate:'2027-01-05',preferredTime:'15:00'},knownHair,{now:new NativeDate(2026,11,31,14,15)});
  try{
    await h.click('page',{page:'card'});const date=h.node('[name="preferredDate"]'),time=h.node('[name="preferredTime"]'),before=h.renders(),writes=[];
    observeBounds(date,writes,{resetUnfinished:true});observeBounds(time,writes,{resetUnfinished:true});
    date.nativeText='12';date.value='2027-01-12';date.focus();
    await h.dispatch('input',date);await h.dispatch('input',date);await h.dispatch('change',date);await h.dispatch('focusout',date,{relatedTarget:{}});
    assert.deepEqual(writes,[],'unchanged bounds, including an absent time min, must not be rewritten');
    assert.equal(date.nativeText,'12');assert.equal(date.value,'2027-01-12');assert.strictEqual(globalThis.document.activeElement,date);
    assert.strictEqual(h.node('[name="preferredDate"]'),date);assert.strictEqual(h.node('[name="preferredTime"]'),time);assert.equal(h.renders(),before);assert.equal(h.actions.length,0);
    await h.click('send-card');assert.equal(h.store.getState().card.preferredDate,'2027-01-12');assert.equal(h.store.getState().card.preferredTime,'15:00');assert.equal(h.store.getState().card.status,'pending');
  }finally{h.cleanup();}
});

test('visit bounds update once when needed and unfinished native time/date still block submission',async()=>{
  const original={...savedCard,preferredDate:'2027-01-05',preferredTime:'15:00'},h=await harness(original,knownHair,{now:new NativeDate(2026,11,31,14,15)});
  try{
    await h.click('page',{page:'card'});const date=h.node('[name="preferredDate"]'),time=h.node('[name="preferredTime"]'),writes=[];
    observeBounds(date,writes);observeBounds(time,writes);
    date.value='2026-12-31';await h.dispatch('input',date);await h.dispatch('change',date);
    assert.deepEqual(writes,[{field:'preferredTime',key:'min',value:'14:16'}]);assert.equal(time.getAttribute('min'),'14:16');
    time.value='';time.nativeText='14:';time.validity={valid:false,badInput:true};time.focus();await h.dispatch('input',time);await h.dispatch('change',time);await h.click('send-card');
    assert.equal(writes.length,1);assert.equal(time.nativeText,'14:');assert.equal(h.actions.length,0);assert.equal(h.store.getState().card.preferredDate,original.preferredDate);
    date.value='2027-01-12';await h.dispatch('input',date);await h.dispatch('change',date);
    assert.deepEqual(writes.at(-1),{field:'preferredTime',key:'min',value:null});assert.equal(writes.length,2);assert.equal(time.getAttribute('min'),null);
    time.value='15:00';time.nativeText='';time.validity={valid:true,badInput:false};await h.dispatch('input',time);
    date.value='';date.nativeText='2027-';date.validity={valid:false,badInput:true};date.focus();await h.dispatch('input',date);await h.click('send-card');
    assert.equal(writes.length,2);assert.equal(h.actions.length,0);assert.equal(date.nativeText,'2027-');assert.strictEqual(globalThis.document.activeElement,date);assert.match(h.toasts.at(-1),/끝까지/);
  }finally{h.cleanup();}
});

test('show-card includes selected morning care exactly once and keeps the saved profile unchanged',async()=>{
  for(const selected of [knownHair,{time:'5분 이내'},{}]){
    const h=await harness({...savedCard,hairSnapshot:selected},selected);
    try{
      const before=structuredClone(h.store.getState());await h.click('show-card');const html=h.modal().html;
      assert.equal((html.match(/5분 이내/g)||[]).length,selected.time?1:0);assert.doesNotMatch(html,/<dt>아침 손질<\/dt>/);assert.match(html,/<dt>기록한 모질<\/dt>/);
      if(selected.time)assert.match(html,/아침 손질 5분 이내/);else assert.match(html,/아직 모질을 적지 않았어요/);
      assert.deepEqual(h.store.getState(),before);
    }finally{h.cleanup();}
  }
});
