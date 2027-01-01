import test from 'node:test';
import assert from 'node:assert/strict';
import {mountSalon} from '../web/salon.js';
import {publicConsultationDetails} from '../web/consultation-export.mjs';

// Invented text-only cards and event shims. This exercises the real store and
// salon handlers, not a browser/native date picker or any photo/camera API.
const KEY='lookbom-interactive-a3-v1';
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const confirmed=id=>({id,customerName:id,styleId:'bob',styleSelected:true,salonId:'local-salon',salon:'체험 매장',status:'confirmed',sent:true,everSent:true,customerApproved:true,salonApproved:true,agreedDurationMinutes:60,agreedPrice:'',revision:0,serviceRecord:{services:'',resultNote:'',nextVisit:''},salonMemo:'기존 매장 메모 '+id});
const seed=()=>({schemaVersion:3,saved:[],selectedStyle:'layered',hair:{},card:{id:'customer-writing',customerName:'작성 중인 고객',styleId:'layered',styleSelected:false,status:'draft',clientNote:'보존할 고객 입력'},consultationHistory:[confirmed('salon-a'),confirmed('salon-b')],salonSelectedConsultationId:'salon-a',salonSettings:{id:'local-salon',name:'체험 매장'}});
const values=id=>({services:`  커트 임시 ${id}  `,resultNote:`  관리 안내 ${id}  `,salonMemo:`비공개 <메모 ${id}>`,nextVisit:id==='a'?'2099-05-10':'2099-06-11'});

async function harness(initial=seed()){
  const prior=Object.fromEntries(['window','document','localStorage','FormData'].map(key=>[key,globalThis[key]]));
  const storage=new Map([[KEY,JSON.stringify(initial)]]),toasts=[],actions=[],navigation=[];
  globalThis.window={addEventListener(){}};
  globalThis.document={activeElement:null};
  globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)};
  globalThis.FormData=class {
    constructor(form){this.values=form.values;}
    get(name){return Object.hasOwn(this.values,name)?this.values[name]:null;}
  };
  let store,root,handlers,dispose=null,writes=0;
  async function load(){store=await import(new URL('../web/store.js?salon-ui24='+crypto.randomUUID(),import.meta.url));}
  function mount(){
    handlers=new Map();let html='';writes=0;
    root={
      get innerHTML(){return html;},set innerHTML(value){html=value;writes++;},
      contains:element=>element?.fixtureRoot===root,
      addEventListener:(name,fn)=>handlers.set(name,fn),
      removeEventListener:(name,fn)=>{if(handlers.get(name)===fn)handlers.delete(name);},
      querySelector:()=>null,
    };
    const ctx={...store,escape,icon:()=>'',photo:()=>'<span>텍스트 fixture</span>',photoForCard:()=>'<span>텍스트 fixture</span>',toast:message=>toasts.push(message),navigateMode:mode=>navigation.push(mode),openModal(){},closeModal(){},consultationAction(name,payload,options){actions.push({name,payload:structuredClone(payload),options:{...options}});return store.consultationAction(name,payload,options);}};
    dispose=mountSalon(root,ctx);
  }
  function unmount(){globalThis.document.activeElement=null;dispose?.();dispose=null;}
  const card=id=>store.getAllConsultations().find(item=>item.id===id);
  function serviceForm(id,contents={},revision=card(id).revision){
    const current=card(id);
    const form={id:'service-form',fixtureRoot:root,dataset:{cardId:id,revision:String(revision)},values:{services:'',resultNote:'',salonMemo:current.salonMemo||'',nextVisit:'',...contents}};
    form.closest=selector=>selector==='[data-card-id],[data-consultation-id]'||selector==='form'||selector==='#service-form'?form:null;
    return form;
  }
  function input(form,name,value){
    form.values[name]=value;
    const element={id:'',name,value,type:name==='nextVisit'?'date':name==='services'?'text':'textarea',fixtureRoot:root,closest:selector=>selector==='form'?form:null,matches:selector=>selector==='input,textarea,select'};
    globalThis.document.activeElement=element;
    handlers.get('input')({target:element});
    return element;
  }
  function click(dataset,id){
    globalThis.document.activeElement=null;
    const holder=id?{dataset:{cardId:id,revision:String(card(id).revision)}}:null;
    const button={dataset,type:'button',fixtureRoot:root,matches:()=>false};
    button.closest=selector=>selector==='button,a.s-brand'?button:selector==='[data-card-id],[data-consultation-id]'?holder:null;
    handlers.get('click')({target:button,preventDefault(){}});
  }
  function submit(form){globalThis.document.activeElement=null;handlers.get('submit')({target:form,preventDefault(){}});}
  try{await load();mount();}catch(error){unmount();for(const [key,value]of Object.entries(prior)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}throw error;}
  return {
    get store(){return store;},get root(){return root;},storage,toasts,actions,navigation,card,serviceForm,input,click,submit,
    writes:()=>writes,
    remount(){unmount();mount();},
    async reload(){unmount();await load();mount();},
    cleanup(){unmount();for(const [key,value]of Object.entries(prior)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}},
  };
}

function serviceMarkup(h){const match=h.root.innerHTML.match(/<form id="service-form"[\s\S]*?<\/form>/);assert.ok(match,'selected confirmed card has the actual service form');return match[0];}
function assertRenderedDraft(h,draft){
  const html=serviceMarkup(h);
  for(const value of Object.values(draft))assert.ok(html.includes(escape(value)),'all four saved text fields are rendered');
}
function typeDraft(h,id,draft){
  const form=h.serviceForm(id);
  for(const [name,value]of Object.entries(draft)){
    const before=h.writes(),element=h.input(form,name,value);
    assert.equal(globalThis.document.activeElement,element,'input retains the focused control');
    assert.equal(h.writes(),before,'input persistence must not replace the focused native controls');
  }
  return form;
}

test('all four service draft fields survive remount and fresh-store reload per card without changing public consultation data',async()=>{
  const h=await harness();
  try{
    const canonical=structuredClone(h.store.getAllConsultations()),customer=structuredClone(h.store.getState().card);
    const publicBefore=publicConsultationDetails(h.card('salon-a'),{},h.store.styles);
    const a=values('a'),b=values('b');
    typeDraft(h,'salon-a',a);
    assert.deepEqual(h.store.getState().salonServiceDrafts?.['salon-a'],{...a,baseRevision:0});
    assert.deepEqual(JSON.parse(h.storage.get(KEY)).salonServiceDrafts['salon-a'],{...a,baseRevision:0});
    h.click({customer:'salon-b'});typeDraft(h,'salon-b',b);
    assert.deepEqual(h.store.getState().salonServiceDrafts?.['salon-b'],{...b,baseRevision:0});
    h.click({action:'customer'});assert.equal(h.navigation.at(-1),'customer');
    h.remount();assertRenderedDraft(h,b);
    h.click({customer:'salon-a'});assertRenderedDraft(h,a);
    await h.reload();assertRenderedDraft(h,a);
    h.click({customer:'salon-b'});assertRenderedDraft(h,b);
    assert.deepEqual(h.store.getAllConsultations(),canonical,'draft typing never commits/revises either canonical card');
    assert.deepEqual(h.store.getState().card,customer,'salon drafts do not replace customer selection or unfinished input');
    assert.deepEqual(publicConsultationDetails(h.card('salon-a'),{},h.store.styles),publicBefore);
    for(const card of h.store.getAllConsultations())assert.equal(Object.hasOwn(card,'salonServiceDrafts'),false);
    const exported=JSON.stringify(publicConsultationDetails(h.card('salon-a'),{},h.store.styles));
    for(const value of Object.values(a))assert.equal(exported.includes(value.trim()),false,'uncommitted/private draft text stays out of public details');
  }finally{h.cleanup();}
});

test('successful completion clears only its draft atomically and completed display/public export use committed fields',async()=>{
  const h=await harness();
  try{
    const a=values('a'),b=values('b');
    typeDraft(h,'salon-a',a);
    h.click({customer:'salon-b'});typeDraft(h,'salon-b',b);h.click({customer:'salon-a'});
    const observations=[],unsubscribe=h.store.subscribe(state=>observations.push({status:state.consultationHistory.find(card=>card.id==='salon-a')?.status,draft:state.salonServiceDrafts?.['salon-a']}));
    h.submit(h.serviceForm('salon-a',a));unsubscribe();
    assert.equal(h.card('salon-a').status,'completed');
    assert.equal(h.card('salon-a').revision,1);
    assert.deepEqual(h.card('salon-a').serviceRecord,{services:a.services.trim(),resultNote:a.resultNote.trim(),nextVisit:a.nextVisit});
    assert.equal(h.card('salon-a').salonMemo,a.salonMemo);
    assert.equal(Object.hasOwn(h.store.getState().salonServiceDrafts,'salon-a'),false);
    assert.deepEqual(h.store.getState().salonServiceDrafts['salon-b'],{...b,baseRevision:0});
    assert.ok(observations.some(item=>item.status==='completed'));
    assert.ok(observations.filter(item=>item.status==='completed').every(item=>item.draft===undefined),'canonical completion and private draft removal are one store update');
    const exported=JSON.stringify(publicConsultationDetails(h.card('salon-a'),{},h.store.styles));
    assert.ok(exported.includes(a.services.trim()));assert.ok(exported.includes(a.resultNote.trim()));
    assert.equal(exported.includes(a.salonMemo),false,'committed private salon memo still never belongs in customer details');
    await h.reload();
    assert.equal(Object.hasOwn(h.store.getState().salonServiceDrafts,'salon-a'),false);
    assert.equal(h.card('salon-a').status,'completed');
    assert.ok(h.root.innerHTML.includes(escape(a.services.trim())));
    assert.ok(!h.root.innerHTML.includes('id="service-form"'),'completed service is displayed from canonical data rather than editable draft fields');
  }finally{h.cleanup();}
});

test('stale revision refuses completion, retains draft across reload and requires explicit review before reapplying it',async()=>{
  const h=await harness();
  try{
    const a=values('a'),oldForm=typeDraft(h,'salon-a',a);
    h.store.updateCard({salonMemo:'최신 canonical 매장 메모'},{cardId:'salon-a'});
    assert.equal(h.card('salon-a').revision,1);
    h.submit(oldForm);
    assert.equal(h.actions.at(-1).name,'complete');
    assert.equal(h.actions.at(-1).options.expectedRevision,0);
    assert.equal(h.card('salon-a').status,'confirmed');
    assert.equal(h.card('salon-a').revision,1);
    assert.equal(h.card('salon-a').salonMemo,'최신 canonical 매장 메모');
    assert.deepEqual(h.store.getState().salonServiceDrafts?.['salon-a'],{...a,baseRevision:0});
    assert.ok(h.toasts.some(message=>message.includes('상담 내용이 바뀌었어요')));
    await h.reload();
    const stale=serviceMarkup(h);
    assert.match(stale,/role="status"/);assert.match(stale,/상담.*바뀌/);
    assert.match(stale,/<fieldset[^>]*disabled/);
    assertRenderedDraft(h,a);
    const memo=h.root.innerHTML.match(/<form id="salon-memo-form"[\s\S]*?<\/form>/)?.[0]||'';
    assert.ok(memo.includes('최신 canonical 매장 메모'),'stale service draft does not silently replace the current standalone private memo');
    assert.equal(memo.includes(escape(a.salonMemo)),false);
    const beforeReview=structuredClone(h.card('salon-a')),beforeActions=h.actions.length;
    h.submit(h.serviceForm('salon-a',a));
    assert.deepEqual(h.card('salon-a'),beforeReview,'a current-revision submit cannot bypass explicit stale draft review');
    assert.equal(h.actions.length,beforeActions,'stale draft gate runs before the domain completion action');
    h.click({action:'restore-service-draft'},'salon-a');
    assert.deepEqual(h.store.getState().salonServiceDrafts['salon-a'],{...a,baseRevision:1});
    assert.doesNotMatch(serviceMarkup(h),/<fieldset[^>]*disabled/);
    h.submit(h.serviceForm('salon-a',a));
    assert.equal(h.card('salon-a').status,'completed');
    assert.equal(h.card('salon-a').salonMemo,a.salonMemo,'only the explicit draft review followed by completion reapplies the prior private memo');
  }finally{h.cleanup();}
});
