import test from 'node:test';
import assert from 'node:assert/strict';
import {mountSalon} from '../web/salon.js';
import {normalizeCard,transitionCard} from '../web/consultation.mjs';
import {publicConsultationDetails} from '../web/consultation-export.mjs';

const KEY='lookbom-interactive-a3-v1';
const clock={today:'2027-01-02',now:'2027-01-02T03:00:00.000Z'};
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const unescape=value=>String(value??'').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&amp;','&');
const attribute=(html,name)=>new RegExp(`\\b${name}="([^"]*)"`).exec(html)?.[1];

function confirmed(id){
  let card=normalizeCard({id,customerName:id,styleId:'bob',styleSelected:true,
    salonId:'local-salon',salon:'체험 매장',status:'draft',salonMemo:'',
    serviceRecord:{services:'',resultNote:'',nextVisit:''}});
  card=transitionCard(card,'send',{},clock);
  card=transitionCard(card,'reply',{styleId:'bob',note:'같은 머리로 확인',durationMinutes:60,price:''},clock);
  return {...transitionCard(card,'accept',{},clock),revision:3};
}

async function harness(){
  const previous={window:globalThis.window,document:globalThis.document,
    localStorage:globalThis.localStorage,FormData:globalThis.FormData};
  const customer=normalizeCard({id:'customer-writing',customerName:'작성 중인 고객',styleId:'layered',status:'draft'});
  const seed={saved:[],selectedStyle:'layered',hair:{},card:customer,
    consultationHistory:[confirmed('service-A'),confirmed('service-B')],
    salonSelectedConsultationId:'service-A',
    salonSettings:{id:'local-salon',name:'체험 매장',notifyConfirmed:false}};
  const storage=new Map([[KEY,JSON.stringify(seed)]]),handlers=new Map(),toasts=[],actions=[];
  globalThis.window={addEventListener(){}};
  globalThis.document={activeElement:null};
  globalThis.localStorage={getItem:key=>storage.get(key)??null,
    setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)};
  globalThis.FormData=class FormDataShim{
    constructor(form){assert.equal(form.id,'service-form');this.values=new Map(form.values);}
    get(name){return this.values.get(name)??null;}
  };
  let dispose;
  try{
    const store=await import(new URL(`../web/store.js?ui23-service-${crypto.randomUUID()}`,import.meta.url));
    const root={innerHTML:'',contains:element=>Boolean(element),querySelector:()=>null,
      addEventListener:(name,fn)=>handlers.set(name,fn),
      removeEventListener:(name,fn)=>{if(handlers.get(name)===fn)handlers.delete(name);}};
    const ctx={...store,escape,icon:()=>'',photo:()=>'<span>스타일 예시</span>',
      photoForCard:()=>'<span>스타일 예시</span>',toast:text=>toasts.push(text),
      navigateMode(){},openModal(){throw new Error('no photo or modal action expected');},closeModal(){},
      consultationAction(action,payload,options){
        actions.push(structuredClone({action,payload,options}));
        return store.consultationAction(action,payload,{...clock,...options});
      }};
    dispose=mountSalon(root,ctx);
    const card=id=>store.getAllConsultations().find(value=>value.id===id);
    const holder=(id,revision)=>({dataset:{cardId:id,revision:String(revision)}});
    function clickCustomer(id){
      const button={dataset:{customer:id},type:'button',matches:()=>false,
        closest:selector=>selector==='button,a.s-brand'?button:null};
      handlers.get('click')({target:button,preventDefault(){}});
    }
    function clickAction(action,id){
      const current=card(id),binding=holder(id,current.revision);
      const button={dataset:{action},type:'button',matches:()=>false,
        closest:selector=>selector==='button,a.s-brand'?button:selector==='[data-card-id],[data-consultation-id]'?binding:null};
      handlers.get('click')({target:button,preventDefault(){}});
    }
    function serviceForm(){
      const markup=/<form\b[^>]*\bid="service-form"[^>]*>[\s\S]*?<\/form>/.exec(root.innerHTML)?.[0];
      assert.ok(markup,'the actual selected confirmed card renders its service form');
      const start=markup.slice(0,markup.indexOf('>')+1),id=unescape(attribute(start,'data-card-id'));
      const revision=Number(attribute(start,'data-revision'));
      assert.ok(id&&Number.isInteger(revision),'actual form captures its card and revision');
      const fields=new Map(),values=new Map();
      for(const match of markup.matchAll(/<input\b[^>]*>/g)){
        const name=attribute(match[0],'name');if(!name)continue;
        fields.set(name,{tag:match[0],kind:'input'});values.set(name,unescape(attribute(match[0],'value')||''));
      }
      for(const match of markup.matchAll(/(<textarea\b[^>]*>)([\s\S]*?)<\/textarea>/g)){
        const name=attribute(match[1],'name');if(!name)continue;
        fields.set(name,{tag:match[1],kind:'textarea'});values.set(name,unescape(match[2]));
      }
      const binding=holder(id,revision);
      const form={id:'service-form',values,fields,markup,
        closest:selector=>selector==='[data-card-id],[data-consultation-id]'?binding:null};
      return form;
    }
    function type(form,name,value){
      assert.ok(form.fields.has(name),`actual form includes ${name}`);
      form.values.set(name,value);
      handlers.get('input')({target:{id:'',name,value,type:form.fields.get(name).kind,
        closest:selector=>selector==='form'?form:null}});
    }
    function submit(form){
      let prevented=false;
      handlers.get('submit')({target:form,preventDefault(){prevented=true;}});
      assert.equal(prevented,true);
    }
    return {store,root,storage,toasts,actions,card,clickCustomer,clickAction,serviceForm,type,submit,
      cleanup(){dispose?.();for(const [name,value]of Object.entries(previous)){
        if(value===undefined)delete globalThis[name];else globalThis[name]=value;
      }}};
  }catch(error){
    dispose?.();for(const [name,value]of Object.entries(previous)){
      if(value===undefined)delete globalThis[name];else globalThis[name]=value;
    }throw error;
  }
}

test('confirmed service form saves public aftercare through the actual completion handler, separately from a private memo',async()=>{
  const h=await harness();
  try{
    const customer=structuredClone(h.store.getState().card),form=h.serviceForm();
    const careField=form.fields.get('resultNote');
    assert.ok(careField,'public aftercare textarea is reachable in the actual service form');
    assert.equal(careField.kind,'textarea');assert.equal(attribute(careField.tag,'maxlength'),'4000');
    assert.doesNotMatch(careField.tag,/\brequired(?:[\s=>])/);
    const careLabel=[...form.markup.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/g)]
      .map(match=>match[0]).find(label=>/name="resultNote"/.test(label));
    assert.match(careLabel||'',/고객|공개/);assert.match(careLabel||'',/관리|안내/);
    const publicCare='  내일은 부드럽게 말려 주세요 <img src=x onerror="alert(1)">  ';
    const privateMemo='내부 약제·가격 메모 <private>';
    h.type(form,'services','커트 · 클리닉');h.type(form,'resultNote',publicCare);
    h.type(form,'salonMemo',privateMemo);h.submit(form);
    const complete=h.actions.findLast(value=>value.action==='complete');
    assert.equal(complete.options.cardId,'service-A');assert.equal(complete.options.expectedRevision,3);
    assert.equal(complete.payload.serviceRecord.resultNote.trim(),publicCare.trim());
    assert.equal(complete.payload.salonMemo,privateMemo);
    const saved=h.card('service-A');
    assert.equal(saved.status,'completed');assert.equal(saved.serviceRecord.resultNote,publicCare.trim());
    assert.equal(saved.serviceRecord.services,'커트 · 클리닉');assert.equal(saved.salonMemo,privateMemo);
    const persisted=JSON.parse(h.storage.get(KEY));
    const stored=persisted.consultationHistory.find(value=>value.id==='service-A');
    assert.equal(stored.serviceRecord.resultNote,publicCare.trim());assert.equal(stored.salonMemo,privateMemo);
    const publicRows=publicConsultationDetails(saved,h.store.getState().hair,h.store.styles);
    assert.ok(publicRows.some(([,value])=>value===publicCare.trim()),'customer copy includes saved public aftercare');
    assert.ok(!JSON.stringify(publicRows).includes(privateMemo),'private salon memo stays outside customer copy');
    assert.ok(h.root.innerHTML.includes(escape(publicCare.trim())),'completed view escapes the public note');
    assert.ok(!h.root.innerHTML.includes('<img src=x onerror='),'user note cannot become markup');
    assert.deepEqual(h.store.getState().card,customer,'completing the salon-selected card does not replace the customer draft');
  }finally{h.cleanup();}
});

test('public aftercare drafts survive actual card switches and unrelated rerenders with per-card isolation',async()=>{
  const h=await harness();
  try{
    let form=h.serviceForm();
    h.type(form,'resultNote','A의 공개 관리 <안내>');h.type(form,'salonMemo','A의 비공개 메모');
    h.clickCustomer('service-B');form=h.serviceForm();
    assert.equal(form.values.get('resultNote'),'');assert.equal(form.values.get('salonMemo'),'');
    h.type(form,'resultNote','B의 공개 관리');h.type(form,'salonMemo','B의 비공개 메모');
    h.store.setState({salonSettings:{...h.store.getState().salonSettings,designer:'설정만 변경'}});
    form=h.serviceForm();assert.equal(form.values.get('resultNote'),'B의 공개 관리');
    assert.equal(form.values.get('salonMemo'),'B의 비공개 메모');
    h.clickCustomer('service-A');form=h.serviceForm();
    assert.equal(form.values.get('resultNote'),'A의 공개 관리 <안내>');
    assert.equal(form.values.get('salonMemo'),'A의 비공개 메모');
    h.clickCustomer('service-B');assert.equal(h.serviceForm().values.get('resultNote'),'B의 공개 관리');
    for(const id of ['service-A','service-B']){
      assert.equal(h.card(id).serviceRecord.resultNote,'');assert.equal(h.card(id).salonMemo,'');
    }
    assert.equal(h.actions.filter(value=>value.action==='complete').length,0,'typing/switching does not prematurely complete or persist public care');
  }finally{h.cleanup();}
});

test('actual completion rejects a stale form revision, explicitly reviews its draft, then accepts optional blank public care',async()=>{
  const h=await harness();
  try{
    const stale=h.serviceForm();
    h.type(stale,'services','아직 제출하지 않은 커트');
    h.store.consultationAction('save-salon-memo',{salonMemo:'외부에서 갱신한 메모'},
      {...clock,cardId:'service-A',expectedRevision:3});
    const before=structuredClone(h.card('service-A'));
    h.submit(stale);
    assert.deepEqual(h.card('service-A'),before,'stale complete cannot replace newer service or memo data');
    assert.equal(h.card('service-A').status,'confirmed');
    assert.match(h.toasts.at(-1),/내용이 바뀌|새 내용을 확인/);
    const failed=h.actions.findLast(value=>value.action==='complete');
    assert.equal(failed.options.expectedRevision,3);
    assert.ok(h.root.innerHTML.includes('data-action="restore-service-draft"'));
    h.clickAction('restore-service-draft','service-A');
    const fresh=h.serviceForm();
    const care=fresh.fields.get('resultNote');assert.ok(care,'fresh actual form includes optional aftercare');
    assert.doesNotMatch(care.tag,/\brequired(?:[\s=>])/);
    h.type(fresh,'services','');h.type(fresh,'resultNote','');h.type(fresh,'nextVisit','');
    h.type(fresh,'salonMemo','외부에서 갱신한 메모');h.submit(fresh);
    const saved=h.card('service-A');assert.equal(saved.status,'completed');
    assert.deepEqual(saved.serviceRecord,{services:'',resultNote:'',nextVisit:''});
    assert.equal(saved.salonMemo,'외부에서 갱신한 메모');
    assert.equal(h.card('service-B').status,'confirmed');
    assert.equal(JSON.parse(h.storage.get(KEY)).consultationHistory.find(value=>value.id==='service-A').status,'completed');
  }finally{h.cleanup();}
});
