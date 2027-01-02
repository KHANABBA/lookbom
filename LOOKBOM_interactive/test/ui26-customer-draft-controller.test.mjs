import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mountCustomer} from '../web/client.js';
import {normalizeCard} from '../web/consultation.mjs';

// Text-only event shims observe actual controller/store paths. No browser,
// media objects, camera, provider or SDK is imported/initialized by this fixture.
const NativeDate=globalThis.Date;
const KEY='lookbom-interactive-a3-v1';
const clock={today:'2027-01-02',now:'2027-01-02T03:00:00.000Z'};
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const unescape=value=>String(value??'').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&amp;','&');
const card=(id='customer-A',status='draft',revision=3)=>normalizeCard({id,status,revision,
  customerName:`이름 ${id}`,styleId:'bob',styleSelected:true,salonId:'local-salon',salon:'체험 매장',
  clientNote:`정규 메모 ${id}`,preferredDate:'',preferredTime:'',hairSnapshot:{},
  ...(status==='proposed'?{sent:true,everSent:true,salonApproved:true,customerApproved:false,
    proposal:{styleId:'wave',note:'매장에서 저장한 제안',durationMinutes:60,price:''},designerNote:'매장에서 저장한 제안'}:{}),
  ...(status==='confirmed'?{sent:true,everSent:true,salonApproved:true,customerApproved:true,agreedDurationMinutes:60}:{}),
  ...(status==='pending'?{sent:true,everSent:true}: {})});
function seed(status='draft'){return{schemaVersion:3,saved:[],selectedStyle:'bob',hair:{},
  card:card('customer-A',status),consultationHistory:[card('customer-B','draft',5)],
  salonSettings:{id:'local-salon',name:'체험 매장'},salonSelectedConsultationId:'customer-B'};}

async function harness(initial=seed()){
  const prior=Object.fromEntries(['window','document','localStorage','FormData','Date'].map(key=>[key,globalThis[key]]));
  const instant=new NativeDate(2027,0,2,12,0,0).getTime();
  globalThis.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[instant]));}static now(){return instant;}};
  const records=new Map([[KEY,JSON.stringify(initial)]]),windowHandlers=new Map();
  globalThis.window={addEventListener:(type,fn)=>windowHandlers.set(type,fn),removeEventListener(){}};
  globalThis.document={activeElement:null,addEventListener(){},removeEventListener(){}};
  globalThis.localStorage={getItem:key=>records.get(key)??null,setItem:(key,value)=>records.set(key,value),removeItem:key=>records.delete(key)};
  globalThis.FormData=class{constructor(form){this.values=new Map(Object.entries(form.fields||{}));}
    get(name){return this.values.get(name)??null;}[Symbol.iterator](){return this.values.entries();}};
  let store,root,handlers,nodes,html='',renders=0,modal=null,dispose=null,selectionCalls=0;
  const actions=[],dropCalls=[],toasts=[];
  const load=async()=>{store=await import(new URL(`../web/store.js?ui26-controller-${crypto.randomUUID()}`,import.meta.url));};
  function element(selector){
    if(nodes.has(selector))return nodes.get(selector);
    const field=/\[name=["']?([^"'\]]+)["']?\]/.exec(selector)?.[1];
    let tag='',value='';
    if(field){
      const input=new RegExp(`<input\\b[^>]*name="${field}"[^>]*>`).exec(html)?.[0];
      const textarea=new RegExp(`(<textarea\\b[^>]*name="${field}"[^>]*>)([\\s\\S]*?)<\\/textarea>`).exec(html);
      const select=new RegExp(`<select\\b[^>]*name="${field}"[^>]*>([\\s\\S]*?)<\\/select>`).exec(html);
      tag=input||textarea?.[1]||select?.[0]||'';
      if(textarea)value=unescape(textarea[2]);
      else if(input)value=unescape(/\bvalue="([^"]*)"/.exec(input)?.[1]||'');
      else if(select){const selected=/<option\b[^>]*\bselected[^>]*>/.exec(select[1])?.[0]||'';value=unescape(/value="([^"]*)"/.exec(selected)?.[1]||'');}
    }else if(selector==='[data-customer-draft-text]'){
      const match=/(<textarea\b[^>]*data-customer-draft-text[^>]*>)([\s\S]*?)<\/textarea>/.exec(html);
      tag=match?.[1]||'';value=unescape(match?.[2]||'');
    }else if(selector==='#c-card-form'){
      if(!/<form\b[^>]*id="c-card-form"/.test(html))return null;
      tag='<form>';
    }
    const attrs=new Map([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(match=>[match[1],unescape(match[2])]));
    const node={fixtureRoot:root,isConnected:true,dataset:{},type:attrs.get('type')||(tag.startsWith('<textarea')?'textarea':'text'),
      name:field||'',id:selector.startsWith('#')?selector.slice(1):'',
      value,nativeText:'',validity:{valid:true,badInput:false},classList:{contains:()=>false},
      innerHTML:'',textContent:'',scrollTop:0,disabled:/\bdisabled/.test(tag),readOnly:/\breadonly/.test(tag),
      focus(){globalThis.document.activeElement=this;},select(){selectionCalls++;},setSelectionRange(){selectionCalls++;},
      scrollTo(){},scrollIntoView(){},showPicker(){},
      closest(query){return field&&query==='#c-card-form'?{}:null;},
      matches(query){return query==='input,textarea,select'&&Boolean(field);},
      setAttribute:(key,value)=>attrs.set(key,String(value)),removeAttribute:key=>attrs.delete(key),
      getAttribute:key=>attrs.get(key)??null,hasAttribute:key=>attrs.has(key),checkValidity(){return this.validity.valid!==false;},
      reportValidity(){return this.checkValidity();}};
    nodes.set(selector,node);return node;
  }
  function mount(){
    handlers=new Map();nodes=new Map();html='';
    root={get innerHTML(){return html;},set innerHTML(value){
      for(const node of nodes.values())node.isConnected=false;
      if(globalThis.document.activeElement?.fixtureRoot===root)globalThis.document.activeElement=null;
      html=value;nodes=new Map();renders++;},
      contains:node=>Boolean(node?.isConnected&&node.fixtureRoot===root),querySelector:element,
      querySelectorAll:selector=>selector==='[data-customer-draft-text]'?[element(selector)].filter(Boolean):[],
      addEventListener(name,fn){handlers.set(name,[...(handlers.get(name)||[]),fn]);},
      removeEventListener(name,fn){handlers.set(name,(handlers.get(name)||[]).filter(value=>value!==fn));}};
    const ai={getState:()=>({currentResultId:null}),getResult:()=>null,getServicePhoto:()=>null,
      getCardSourceURL:()=>'',getSourceURL:()=>'',getResultURL:()=>'',getSourceFile:()=>null,
      subscribe:()=>()=>{},hydrate:async()=>{},selectCardMedia:async()=>false};
    const ctx={...store,ai,escape,icon:()=>'',photo:()=>'<span>텍스트 예시</span>',
      toast:message=>toasts.push(message),
      consultationAction(action,payload,options){actions.push(structuredClone({action,payload,options}));return store.consultationAction(action,payload,options);},
      dropCustomerDraft(id,options){dropCalls.push(structuredClone({id,options}));return store.dropCustomerDraft(id,options);},
      openModal(value,options={}){const elements=new Map();modal={html:value,querySelector(selector){
        if(!elements.has(selector))elements.set(selector,{fields:{},listeners:new Map(),
          addEventListener(event,fn){this.listeners.set(event,fn);},focus(){},select(){selectionCalls++;}});
        return elements.get(selector);}};options.onMount?.(modal);},
      closeModal(){modal=null;}};
    dispose=mountCustomer(root,ctx);
  }
  function unmount(){dispose?.();dispose=null;for(const node of nodes?.values()||[])node.isConnected=false;globalThis.document.activeElement=null;modal=null;}
  async function dispatch(type,target,extra={}){for(const handler of handlers.get(type)||[])await handler({target,preventDefault(){},...extra});}
  async function click(c,dataset={}){const button={dataset:{c,...dataset},disabled:false,fixtureRoot:root,isConnected:true,
    closest:selector=>selector==='[data-c]'?button:null};await dispatch('click',button);}
  async function choose(selector){assert.ok(modal,'an explicit choice is open');const current=modal.querySelector(selector),fn=current.listeners.get('click');assert.equal(typeof fn,'function',selector);await fn({target:current,currentTarget:current,preventDefault(){}});}
  try{await load();mount();}
  catch(error){unmount();for(const [key,value]of Object.entries(prior)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}throw error;}
  return{get store(){return store;},get root(){return root;},node:element,actions,dropCalls,toasts,records,
    dispatch,click,choose,modal:()=>modal,renders:()=>renders,selections:()=>selectionCalls,
    async type(field,value){const node=element(`[name="${field}"]`);node.value=value;node.focus();await dispatch('input',node);return node;},
    remount(){unmount();mount();},async reload(){unmount();await load();mount();},
    cleanup(){unmount();for(const [key,value]of Object.entries(prior)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}};
}

test('customer private text restores through remount, card selection and reload while canonical cards remain unchanged',async()=>{
  const h=await harness();
  try{
    await h.click('page',{page:'card'});const before=structuredClone(h.store.getAllConsultations());
    const input=await h.type('clientNote','A에서 아직 보내지 않은 <메모>');
    assert.equal(h.store.getCustomerDraft('customer-A').fields.clientNote,input.value);
    assert.deepEqual(h.store.getAllConsultations(),before);
    h.remount();await h.click('page',{page:'card'});
    assert.equal(h.node('[name="clientNote"]').value,'A에서 아직 보내지 않은 <메모>');
    await h.click('open-consultation',{id:'customer-B'});await h.type('clientNote','B에서만 작성한 메모');
    await h.click('open-consultation',{id:'customer-A'});
    assert.equal(h.node('[name="clientNote"]').value,'A에서 아직 보내지 않은 <메모>');
    await h.reload();await h.click('page',{page:'card'});
    assert.equal(h.node('[name="clientNote"]').value,'A에서 아직 보내지 않은 <메모>');
    assert.equal(h.store.getCustomerDraft('customer-B').fields.clientNote,'B에서만 작성한 메모');
    assert.equal(h.store.getState().card.clientNote,'정규 메모 customer-A');assert.equal(h.actions.length,0);
  }finally{h.cleanup();}
});

test('native unfinished markers survive remount and stale drafts require explicit review before becoming editable',async()=>{
  const h=await harness();
  try{
    await h.click('page',{page:'card'});await h.type('clientNote','검토할 비공개 초안');
    const date=h.node('[name="preferredDate"]');date.value='';date.nativeText='2027-0';date.validity={valid:false,badInput:true};date.focus();
    const before=h.renders();await h.dispatch('input',date);await h.dispatch('change',date);
    assert.strictEqual(h.node('[name="preferredDate"]'),date);assert.equal(date.nativeText,'2027-0');assert.equal(h.renders(),before);
    assert.equal(h.store.getCustomerDraft('customer-A').unfinishedVisit.preferredDate,true);
    h.remount();await h.click('page',{page:'card'});
    const canonical=structuredClone(h.store.getState().card);await h.click('send-card');
    assert.deepEqual(h.store.getState().card,canonical);assert.equal(h.actions.length,0);
    assert.equal(h.store.getCustomerDraft('customer-A').unfinishedVisit.preferredDate,true);
    await h.click('clear-unfinished-visit');
    assert.deepEqual(h.store.getCustomerDraft('customer-A').unfinishedVisit,{preferredDate:false,preferredTime:false});
    assert.deepEqual(h.store.getState().card,canonical);
    globalThis.document.activeElement=null;
    h.store.updateCard({clientNote:'다른 곳에서 갱신한 정규 메모'},{cardId:'customer-A',expectedRevision:3});
    assert.match(h.root.innerHTML,/data-customer-draft-banner/);assert.match(h.root.innerHTML,/<fieldset[^>]*disabled/);
    assert.equal(h.store.getCustomerDraft('customer-A').baseRevision,3);
    assert.equal(h.node('[name="clientNote"]').value,'다른 곳에서 갱신한 정규 메모');
    assert.ok(h.root.innerHTML.includes('검토할 비공개 초안'));
    await h.click('recover-customer-draft');
    assert.equal(h.store.getCustomerDraft('customer-A').baseRevision,4);
    assert.equal(h.node('[name="clientNote"]').value,'검토할 비공개 초안');
    assert.equal(h.store.getState().card.clientNote,'다른 곳에서 갱신한 정규 메모');
  }finally{h.cleanup();}
});

test('keep-writing and failed stale acceptance retain private text, while explicit discard acceptance drops only its captured draft',async()=>{
  const data=seed('proposed');data.customerCardDrafts={'customer-B':{baseRevision:5,fields:{clientNote:'B의 별도 초안'},unfinishedVisit:{preferredDate:false,preferredTime:false}}};
  const h=await harness(data);
  try{
    await h.click('page',{page:'card'});await h.type('clientNote','제안과 별도로 작성한 변경');
    const proposal=structuredClone(h.store.getState().card),draft=structuredClone(h.store.getCustomerDraft('customer-A'));
    await h.click('accept');assert.match(h.modal().html,/작성 중/);await h.choose('#c-keep-writing');
    assert.deepEqual(h.store.getState().card,proposal);assert.deepEqual(h.store.getCustomerDraft('customer-A'),draft);
    await h.click('accept');
    h.store.updateCard({salonMemo:'정규 revision만 갱신'},{cardId:'customer-A',expectedRevision:3});
    const changed=structuredClone(h.store.getState().card);await h.choose('#c-discard-and-accept');
    assert.deepEqual(h.store.getState().card,changed);assert.deepEqual(h.store.getCustomerDraft('customer-A'),draft);
    assert.equal(h.dropCalls.length,0,'failed acceptance never discards private text');
    globalThis.document.activeElement=null;h.remount();await h.click('page',{page:'card'});
    await h.click('recover-customer-draft');assert.equal(h.store.getCustomerDraft('customer-A').baseRevision,4);
    await h.click('accept');await h.choose('#c-discard-and-accept');
    assert.equal(h.store.getState().card.status,'confirmed');assert.equal(h.store.getState().card.clientNote,proposal.clientNote);
    assert.equal(h.store.getCustomerDraft('customer-A'),null);
    assert.equal(h.store.getCustomerDraft('customer-B').fields.clientNote,'B의 별도 초안');
    assert.equal(h.dropCalls.at(-1).id,'customer-A');assert.equal(h.dropCalls.at(-1).options.expectedBaseRevision,4);
  }finally{h.cleanup();}
});

test('terminal transition refreshes a focused customer form immediately while unrelated metadata keeps its native nodes',async()=>{
  const h=await harness(seed('pending'));
  try{
    await h.click('page',{page:'card'});const input=await h.type('clientNote','취소 뒤에도 읽을 수 있는 미전달 글');
    const before=h.renders();
    h.store.setState({salonSettings:{...h.store.getState().salonSettings,designer:'무관한 설정'}});
    assert.strictEqual(h.node('[name="clientNote"]'),input);assert.equal(h.renders(),before);
    assert.strictEqual(globalThis.document.activeElement,input);
    const draft=structuredClone(h.store.getCustomerDraft('customer-A'));
    h.store.consultationAction('cancel',{by:'salon',reason:'매장 일정으로 취소합니다.'},
      {...clock,cardId:'customer-A',expectedRevision:3});
    assert.equal(h.store.getState().card.status,'cancelled');assert.ok(h.renders()>before);
    assert.equal(input.isConnected,false);assert.equal(h.root.contains(input),false);
    assert.doesNotMatch(h.root.innerHTML,/<form[^>]*id="c-card-form"/);
    assert.deepEqual(h.store.getCustomerDraft('customer-A'),draft);
    assert.match(h.root.innerHTML,/data-customer-draft-banner/);assert.ok(h.root.innerHTML.includes('취소 뒤에도 읽을 수 있는 미전달 글'));
    assert.doesNotMatch(h.root.innerHTML,/data-c="recover-customer-draft"/);
    const selected=h.selections();await h.click('copy-customer-draft');assert.ok(h.selections()>selected);
    const terminal=structuredClone(h.store.getState().card);await h.click('discard-customer-draft');
    assert.equal(h.store.getCustomerDraft('customer-A'),null);assert.deepEqual(h.store.getState().card,terminal);
    assert.equal(h.dropCalls.at(-1).options.expectedBaseRevision,draft.baseRevision);
  }finally{h.cleanup();}
});

test('actual app context forwards all four draft APIs without importing or initializing the app module',async()=>{
  const source=await readFile(new URL('../web/app.js',import.meta.url),'utf8');
  const importNames=/import\s*\{([^}]+)\}\s*from\s*['"]\.\/store\.js['"]/.exec(source)?.[1]||'';
  const context=/const\s+ctx\s*=\s*\{([\s\S]*?)\};/.exec(source)?.[1]||'';
  for(const name of ['getCustomerDraft','saveCustomerDraft','rebaseCustomerDraft','dropCustomerDraft']){
    assert.match(importNames,new RegExp(`\\b${name}\\b`));
    assert.match(context,new RegExp(`\\b${name}\\b`));
  }
});

test('an old edit-consent modal cannot overwrite a newer private draft saved at the same canonical revision',async()=>{
  const h=await harness(seed('confirmed'));
  try{
    await h.click('page',{page:'card'});
    const canonical=structuredClone(h.store.getState().card);
    await h.type('clientNote','확인 창을 열 때의 오래된 수정 내용');
    const originalDraft=structuredClone(h.store.getCustomerDraft('customer-A'));
    await h.dispatch('submit',h.node('#c-card-form'));
    assert.match(h.modal().html,/확정.*풀려|카드를 고칠까요/);
    // A real storage mutation represents another writer, not a fictitious
    // storage event whose disk still contains the original draft.
    h.store.saveCustomerDraft('customer-A',{clientNote:'다른 작성자가 방금 저장한 최신 초안'},
      {baseRevision:canonical.revision,unfinishedVisit:{preferredDate:false,preferredTime:false}});
    const latest=structuredClone(h.store.getCustomerDraft('customer-A'));
    assert.equal(latest.baseRevision,originalDraft.baseRevision);
    assert.notDeepEqual(latest.fields,originalDraft.fields);
    const disk=h.records.get(KEY);
    assert.deepEqual(JSON.parse(disk).customerCardDrafts['customer-A'],latest);
    await h.choose('#c-confirm-edit');
    assert.deepEqual(h.store.getState().card,canonical,'old consent cannot publish the captured old patch');
    assert.deepEqual(h.store.getCustomerDraft('customer-A'),latest,'new private text must remain available');
    assert.equal(h.records.get(KEY),disk);assert.equal(h.actions.length,0);assert.equal(h.dropCalls.length,0);
  }finally{h.cleanup();}
});

test('an old discard-and-accept modal cannot accept or drop a same-base replacement private draft',async()=>{
  const h=await harness(seed('proposed'));
  try{
    await h.click('page',{page:'card'});
    const canonical=structuredClone(h.store.getState().card);
    await h.type('clientNote','제안 확정 창에 표시되기 전의 기존 초안');
    const originalDraft=structuredClone(h.store.getCustomerDraft('customer-A'));
    await h.click('accept');assert.match(h.modal().html,/작성 중/);
    h.store.saveCustomerDraft('customer-A',{clientNote:'확정 창을 연 뒤 다른 작성자가 저장한 최신 내용'},
      {baseRevision:canonical.revision,unfinishedVisit:{preferredDate:false,preferredTime:false}});
    const latest=structuredClone(h.store.getCustomerDraft('customer-A'));
    assert.equal(latest.baseRevision,originalDraft.baseRevision);
    assert.notDeepEqual(latest.fields,originalDraft.fields);
    const disk=h.records.get(KEY);
    assert.deepEqual(JSON.parse(disk).customerCardDrafts['customer-A'],latest);
    await h.choose('#c-discard-and-accept');
    assert.deepEqual(h.store.getState().card,canonical,'an outdated choice cannot accept the stored proposal');
    assert.deepEqual(h.store.getCustomerDraft('customer-A'),latest,'the replacement draft cannot be discarded');
    assert.equal(h.records.get(KEY),disk);assert.equal(h.actions.length,0);assert.equal(h.dropCalls.length,0);
  }finally{h.cleanup();}
});
