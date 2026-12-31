import test from 'node:test';
import assert from 'node:assert/strict';
import {mountCustomer} from '../web/client.js';
import {cardContent,customerNotice,photoHero,salonDisplayName} from '../web/customer-v5.mjs';

const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const hair={texture:'직모',thickness:'보통',density:'보통',damage:'보통',time:'5분 이내'};
const card=(status='proposed')=>({id:'customer-one',customerName:'직접 입력한 고객',styleId:'bob',styleSelected:true,salonId:'local-salon',salon:'이전 이름',status,sent:true,everSent:true,revision:4,clientNote:'저장된 요청',wants:'원래 원하는 점',avoids:'',preferredDate:'',preferredTime:'',hairSnapshot:{...hair},salonApproved:true,customerApproved:status==='confirmed',proposal:status==='proposed'?{styleId:'wave',note:'저장된 제안',durationMinutes:90,price:''}:null,designerNote:status==='proposed'?'저장된 제안':'',messages:[]});
const seed=stateCard=>({saved:[],selectedStyle:'bob',hair:{...hair},card:stateCard,consultationHistory:[],salonSettings:{id:'local-salon',name:'새 매장 이름',responseTime:'3시간 안'}});

// This event/markup fixture invokes the actual customer controller and actual
// store/domain. It is not a browser, native picker, layout or media/SDK test.
async function harness(initial=seed(card())){
  const prior=Object.fromEntries(['document','window','localStorage','FormData'].map(key=>[key,globalThis[key]]));
  const storage=new Map(initial?[['lookbom-interactive-a3-v1',JSON.stringify(initial)]]:[]);
  globalThis.window={addEventListener(){}};
  globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)};
  globalThis.document={activeElement:null,addEventListener(){},removeEventListener(){}};
  globalThis.FormData=class{constructor(form){this.values=new Map(Object.entries(form.fields||{}));}get(key){return this.values.get(key)??null;}entries(){return this.values.entries();}[Symbol.iterator](){return this.entries();}};
  const store=await import(new URL('../web/store.js?customer-ui20='+crypto.randomUUID(),import.meta.url));
  const handlers=new Map(),elements=new Map(),toasts=[],mediaCalls=[],actions=[];let modal=null,exports=0;
  function element(selector){
    if(!elements.has(selector))elements.set(selector,{listeners:new Map(),scrollTop:0,focus(){globalThis.document.activeElement=this;},scrollTo(){},scrollIntoView(){},showPicker(){},click(){},closest:()=>null,addEventListener(name,fn){this.listeners.set(name,fn);}});
    return elements.get(selector);
  }
  const root={innerHTML:'',contains:value=>Boolean(value),querySelector:selector=>element(selector),addEventListener(name,fn){handlers.set(name,[...(handlers.get(name)||[]),fn]);},removeEventListener(name,fn){handlers.set(name,(handlers.get(name)||[]).filter(value=>value!==fn));}};
  const ai={getState:()=>({currentResultId:null,phase:'idle'}),getResult:()=>null,getCardSourceURL:()=>null,getSourceURL:()=>null,getResultURL:()=>null,getSourceFile:()=>null,subscribe:()=>()=>{},hydrate:async()=>{},selectCardMedia:async()=>true,setSourceFile:async()=>{mediaCalls.push('source');},saveSourceForCard:async()=>{mediaCalls.push('save');return{id:'new-photo'};}};
  const ctx={...store,escape,icon:()=>'',photo:()=>'<span>스타일 예시</span>',photoForCard:()=>'<span>스타일 예시</span>',ai,toast:value=>toasts.push(value),navigateMode(){},exportCard(){exports++;},consultationAction(action,payload,options){actions.push({action,payload,options});return store.consultationAction(action,payload,options);},openModal(html,options={}){const nodes=new Map();modal={html,nodes,querySelector(selector){if(!nodes.has(selector))nodes.set(selector,{fields:{},listeners:new Map(),addEventListener(name,fn){this.listeners.set(name,fn);}});return nodes.get(selector);}};options.onMount?.(modal);},closeModal(){modal=null;}};
  const dispose=mountCustomer(root,ctx);
  async function dispatch(name,target){for(const fn of handlers.get(name)||[])await fn({target,preventDefault(){}});}
  async function click(dataset){const button={dataset,disabled:false,isConnected:true,closest:selector=>selector==='[data-c]'?button:null};await dispatch('click',button);}
  async function input(name,value){const target={name,value,id:'',classList:{contains:()=>false},closest:selector=>selector==='#c-card-form'?{}:null};globalThis.document.activeElement=target;await dispatch('input',target);}
  async function choose(selector,fields){assert.ok(modal,'expected an actual application modal');const node=modal.querySelector(selector);if(fields)node.fields=fields;const listener=node.listeners.get(fields?'submit':'click');assert.equal(typeof listener,'function',selector);await listener({target:node,currentTarget:node,preventDefault(){}});}
  return {store,ctx,root,toasts,mediaCalls,actions,click,input,choose,modal:()=>modal,exports:()=>exports,async photo(){await dispatch('change',{id:'c-consult-photo-input',files:[{name:'invented-file'}]});},async submit(){await dispatch('submit',{id:'c-card-form'});},cleanup(){dispose();for(const [key,value]of Object.entries(prior)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}};
}

test('read-only showroom/export do not save pending text or release a confirmed card',async()=>{
  const h=await harness(seed(card('confirmed')));
  try{
    await h.click({c:'page',page:'card'});await h.input('clientNote','아직 저장하지 않은 요청');
    const before=structuredClone(h.store.getState());
    await h.click({c:'show-card'});
    assert.deepEqual(h.store.getState(),before);assert.equal(h.actions.length,0);
    assert.match(h.modal().html,/저장된 요청/);assert.doesNotMatch(h.modal().html,/아직 저장하지 않은 요청/);
    assert.match(h.modal().html,/작성 중인 변경은 저장하지 않았어요/);assert.doesNotMatch(h.modal().html,/미기입|<dt>피하고 싶은 점<\/dt>/);
    await h.click({c:'export'});assert.equal(h.exports(),1);assert.deepEqual(h.store.getState(),before);
    await h.submit();assert.match(h.modal().html,/확정이 풀려요/);assert.deepEqual(h.store.getState(),before);
    await h.choose('#c-cancel-edit');assert.deepEqual(h.store.getState(),before);
    await h.click({c:'show-card'});assert.match(h.modal().html,/작성 중인 변경은 저장하지 않았어요/);
  }finally{h.cleanup();}
});

test('dirty proposal acceptance separates cancellation, explicit discard and editing instead',async()=>{
  for(const choice of ['cancel','discard','edit']){
    const h=await harness();
    try{
      await h.click({c:'page',page:'card'});await h.input('clientNote','확인 전 변경');
      const before=structuredClone(h.store.getState().card);
      await h.click({c:'accept'});assert.match(h.modal().html,/작성 중인 변경이 있어요/);assert.deepEqual(h.store.getState().card,before);
      if(choice==='cancel'){
        await h.choose('#c-keep-writing');assert.deepEqual(h.store.getState().card,before);assert.match(h.root.innerHTML,/data-c="accept"/);
        await h.click({c:'accept'});assert.match(h.modal().html,/작성 중인 변경이 있어요/);
      }else if(choice==='discard'){
        await h.choose('#c-discard-and-accept');assert.equal(h.store.getState().card.status,'confirmed');assert.equal(h.store.getState().card.clientNote,'저장된 요청');assert.equal(h.store.getState().card.styleId,'wave');
      }else{
        await h.choose('#c-edit-instead');assert.equal(h.store.getState().card.status,'draft');assert.equal(h.store.getState().card.clientNote,'확인 전 변경');assert.deepEqual(h.store.getState().card.proposal,before.proposal);assert.equal(h.store.getState().card.customerApproved,false);assert.equal(h.store.getState().card.salonApproved,false);assert.doesNotMatch(h.root.innerHTML,/data-c="accept"/);
      }
    }finally{h.cleanup();}
  }
});

test('unchanged resend preserves proposal/revision and changed sends require explicit consent',async()=>{
  const h=await harness();
  try{
    await h.click({c:'page',page:'card'});const before=structuredClone(h.store.getState().card);
    await h.click({c:'send-card'});assert.deepEqual(h.store.getState().card,before);assert.equal(h.actions.length,0);assert.match(h.toasts.at(-1),/변경된 내용이 없어/);
    await h.input('wants','새로 원하는 점');await h.click({c:'send-card'});
    assert.ok(h.modal());assert.deepEqual(h.store.getState().card,before);
    await h.choose('#c-cancel-edit');assert.deepEqual(h.store.getState().card,before);
    await h.click({c:'send-card'});await h.choose('#c-confirm-edit');
    assert.equal(h.store.getState().card.status,'pending');assert.equal(h.store.getState().card.wants,'새로 원하는 점');assert.equal(h.store.getState().card.proposal,null);
    assert.equal(h.actions.find(row=>row.action==='edit').options.confirmEdit,true);
    await h.input('clientNote','스타일을 바꿔도 보존할 작성 내용');await h.click({c:'detail',id:'color'});await h.choose('[data-modal-card]');
    assert.match(h.modal().html,/카드를 고칠까요/);await h.choose('#c-confirm-edit');
    assert.equal(h.store.getState().card.styleId,'color');assert.equal(h.store.getState().card.clientNote,'스타일을 바꿔도 보존할 작성 내용');
  }finally{h.cleanup();}
});

test('photo and trait changes wait for consent and stale approvals cannot change another revision',async()=>{
  const h=await harness(seed(card('confirmed')));
  try{
    const before=structuredClone(h.store.getState().card);await h.photo();
    assert.equal(h.mediaCalls.length,0);assert.deepEqual(h.store.getState().card,before);
    await h.choose('#c-cancel-edit');assert.equal(h.mediaCalls.length,0);
    await h.click({c:'hair'});await h.choose('#c-hair-form',{...hair,texture:'반곱슬'});
    assert.deepEqual(h.store.getState().hair,hair);assert.deepEqual(h.store.getState().card,before);
    await h.choose('#c-cancel-edit');assert.deepEqual(h.store.getState().hair,hair);
    await h.photo();h.store.updateCard({salonMemo:'새 매장 메모'});const updated=structuredClone(h.store.getState().card);
    await h.choose('#c-confirm-edit');assert.equal(h.mediaCalls.length,0);assert.deepEqual(h.store.getState().card,updated);assert.match(h.toasts.at(-1),/바뀌었어요/);
    await h.choose('#c-cancel-edit');await h.click({c:'hair'});await h.choose('#c-hair-form',{...hair,texture:'반곱슬'});await h.choose('#c-confirm-edit');
    assert.equal(h.store.getState().hair.texture,'반곱슬');assert.equal(h.store.getState().card.hairSnapshot.texture,'반곱슬');assert.equal(h.store.getState().card.status,'draft');
    h.store.setState({card:{...h.store.getState().card,status:'confirmed',sent:true,customerApproved:true,salonApproved:true}});
    await h.photo();await h.choose('#c-confirm-edit');assert.deepEqual(h.mediaCalls,['source','save']);assert.equal(h.store.getState().card.photoId,'new-photo');assert.equal(h.store.getState().card.status,'draft');
  }finally{h.cleanup();}
});

test('first send requires an actual name and stable salon IDs show only the latest active name',async()=>{
  const initial=seed({...card('draft'),customerName:'',wants:'',clientNote:'',sent:false,everSent:false,proposal:null});
  const h=await harness(initial);
  try{
    await h.click({c:'page',page:'card'});assert.match(h.root.innerHTML,/<input[^>]*name="customerName" value=""/);assert.doesNotMatch(h.root.innerHTML,/김하늘/);
    assert.match(h.root.innerHTML,/name="salonId"/);assert.match(h.root.innerHTML,/<option value="local-salon" selected>새 매장 이름/);assert.doesNotMatch(h.root.innerHTML,/<option[^>]*>이전 이름/);
    const before=structuredClone(h.store.getState().card);await h.click({c:'send-card'});assert.deepEqual(h.store.getState().card,before);assert.match(h.toasts.at(-1),/실제 이름/);
    await h.input('customerName','선택한 고객');await h.click({c:'send-card'});
    assert.equal(h.store.getState().card.customerName,'선택한 고객');assert.equal(h.store.getState().card.status,'pending');assert.match(h.root.innerHTML,/미용실 답변 안내: 보통 3시간 안/);
    assert.equal(h.store.getState().card.salonId,'local-salon');assert.equal(h.store.getState().card.salon,'새 매장 이름');
    h.store.setState({salonSettings:{...h.store.getState().salonSettings,responseTime:'안내 안 함'}});
    await h.click({c:'page',page:'card'});assert.doesNotMatch(h.root.innerHTML,/미용실 답변 안내:/);
  }finally{h.cleanup();}
});

test('cancellation/photo-request banners and read dots follow local events; salon selection preserves customer edits',async()=>{
  const cancelled={...card('cancelled'),id:'cancelled',cancellation:{by:'salon',at:'2026-12-31T04:00:00Z',reason:'일정 변경'}};
  const h=await harness({...seed(cancelled),consultationHistory:[{...card(),id:'salon-history'}]});
  try{
    assert.match(h.root.innerHTML,/상담이 취소됐어요/);assert.match(h.root.innerHTML,/c-alert-dot/);
    await h.click({c:'page',page:'notifications'});await h.click({c:'page',page:'discover'});assert.doesNotMatch(h.root.innerHTML,/c-alert-dot/);
    const next={...card('pending'),photoRequest:{requestedAt:'2026-12-31T04:01:00Z',receivedAt:null}};h.store.setState({card:next});
    await h.click({c:'page',page:'discover'});assert.match(h.root.innerHTML,/사진을 부탁했어요/);assert.match(h.root.innerHTML,/c-alert-dot/);
    await h.click({c:'page',page:'card'});await h.input('clientNote','고객이 계속 작성한 글');const before=structuredClone(h.store.getState().card);
    h.store.selectConsultation('salon-history',{actor:'salon'});assert.deepEqual(h.store.getState().card,before);
    await h.click({c:'show-card'});assert.match(h.modal().html,/작성 중인 변경은 저장하지 않았어요/);
    assert.equal(customerNotice({...next,photoRequest:{...next.photoRequest,receivedAt:'2026-12-31T04:02:00Z'}}),null);
  }finally{h.cleanup();}
});

test('customer presentation preserves terminal salon names and makes unknown prices/completed actions explicit',()=>{
  const state={card:card(),hair,salonSettings:{id:'local-salon',name:'최신 이름'}};
  const ctx={getState:()=>state,escape,icon:()=>'',ai:{getCardSourceURL:()=>null,getSourceURL:()=>null,getResult:()=>null}};
  assert.equal(salonDisplayName(state.card,state),'최신 이름');assert.equal(salonDisplayName({...state.card,status:'completed'},state),'이전 이름');
  const render=value=>cardContent({ctx:{...ctx,getState:()=>({...state,card:value})},draft:value,style:{id:'bob'},img:()=>'',proposal:'',service:'',badge:()=>''});
  assert.match(render(state.card),/가격은 매장에서 안내/);
  assert.match(render({...state.card,status:'completed'}),/새 상담 시작/);
  const request={...state.card,status:'pending',photoRequest:{requestedAt:'at',receivedAt:null}};
  assert.match(photoHero({...ctx,getState:()=>({...state,card:request})},()=>''),/사진을 부탁했어요/);
});
