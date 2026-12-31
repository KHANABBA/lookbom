import test from 'node:test';
import assert from 'node:assert/strict';
import {mountSalon,salonConfirmationArrivals,salonReplyTemplates} from '../web/salon.js';

const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const card=(id,status='proposed')=>({id,customerName:id,styleId:'bob',styleSelected:true,salonId:'local-salon',salon:'체험 매장',status,sent:true,everSent:true,salonApproved:true,customerApproved:false,proposal:{styleId:'bob',note:'저장된 제안',durationMinutes:60,price:''},designerNote:'저장된 제안',revision:0});

async function harness(seed){
  const prior={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage};
  const storage=new Map(seed?[['lookbom-interactive-a3-v1',JSON.stringify(seed)]]:[]);
  globalThis.window={addEventListener(){}};
  globalThis.document={activeElement:null};
  globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)};
  const store=await import(new URL('../web/store.js?salon-ui20='+crypto.randomUUID(),import.meta.url));
  const handlers=new Map(),toasts=[],modals=[];let focused=0;
  const root={innerHTML:'',contains:element=>Boolean(element),addEventListener:(name,fn)=>handlers.set(name,fn),removeEventListener:(name,fn)=>{if(handlers.get(name)===fn)handlers.delete(name);},querySelector:selector=>selector==='#designer-form textarea[name="note"]'?{focus(){focused++;}}:null};
  const ctx={...store,escape,icon:()=>'',photo:()=>'<span>스타일 예시</span>',photoForCard:()=>'<span>스타일 예시</span>',toast:text=>toasts.push(text),navigateMode(){},openModal:(html,options)=>modals.push({html,options}),closeModal(){}};
  const dispose=mountSalon(root,ctx);
  const holder=id=>({dataset:{cardId:id,revision:String(store.getAllConsultations().find(c=>c.id===id)?.revision??0)}});
  function click(dataset,id){
    const button={dataset,type:'button',matches:()=>false,closest:selector=>selector==='button,a.s-brand'?button:selector==='[data-card-id],[data-consultation-id]'&&id?holder(id):null};
    handlers.get('click')({target:button,preventDefault(){}});
  }
  function typeNote(id,value){
    const form={id:'designer-form',closest:()=>holder(id)};
    handlers.get('input')({target:{id:'',name:'note',value,type:'textarea',closest:selector=>selector==='form'?form:null}});
  }
  return {store,root,toasts,modals,click,typeNote,focused:()=>focused,cleanup(){dispose();for(const [key,value]of Object.entries(prior)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}};
}

test('saved canned replies retain their original slots and confirmation notices require an observed transition',()=>{
  const settings={templates:[' 한 문장 ','','<태그도 글자로>']},before=structuredClone(settings);
  assert.deepEqual(salonReplyTemplates(settings),[{index:0,text:'한 문장'},{index:2,text:'<태그도 글자로>'}]);
  assert.deepEqual(settings,before);assert.deepEqual(salonReplyTemplates({templates:[]}),[]);
  assert.equal(salonReplyTemplates().length,3);
  const previous=[card('a','proposed'),card('b','pending'),card('c','confirmed'),card('d','cancelled')];
  const current=[card('a','confirmed'),card('b','confirmed'),card('c','confirmed'),card('d','confirmed'),card('unknown','confirmed'),card('a','confirmed')];
  const snapshots=structuredClone({previous,current});
  assert.deepEqual(salonConfirmationArrivals(previous,current).map(c=>c.id),['a','b']);
  assert.deepEqual({previous,current},snapshots);
});

test('salon selection, canned insertion and reversible demo exit preserve customer state and stored content',async()=>{
  const seed={saved:[],selectedStyle:'layered',hair:{texture:'직모'},card:{id:'customer-writing',customerName:'고객 작성 중',styleId:'layered',status:'draft',clientNote:'보존할 고객 내용'},consultationHistory:[card('salon-one'),card('salon-two')],salonSelectedConsultationId:'salon-one',salonSettings:{id:'local-salon',name:'체험 매장',templates:['저장한 <문구>','둘째 문구',''],responseTime:'3시간 안',notifyConfirmed:true}};
  const h=await harness(seed);
  try{
    const customer=structuredClone(h.store.getState().card),hair=structuredClone(h.store.getState().hair),selected=h.store.getState().selectedStyle;
    h.click({customer:'salon-two'});
    assert.equal(h.store.getState().salonSelectedConsultationId,'salon-two');
    assert.deepEqual(h.store.getState().card,customer);assert.deepEqual(h.store.getState().hair,hair);assert.equal(h.store.getState().selectedStyle,selected);
    assert.match(h.root.innerHTML,/data-reply-template="0"/);assert.match(h.root.innerHTML,/저장한 &lt;문구&gt;/);
    h.typeNote('salon-two','아직 보내지 않은 답장');h.click({replyTemplate:'0'},'salon-two');
    assert.match(h.root.innerHTML,/아직 보내지 않은 답장\n저장한 &lt;문구&gt;/);assert.equal(h.focused(),1);
    assert.equal(h.store.getAllConsultations().find(c=>c.id==='salon-two').designerNote,'저장된 제안');
    h.click({customer:'salon-one'});h.click({customer:'salon-two'});
    assert.match(h.root.innerHTML,/아직 보내지 않은 답장\n저장한 &lt;문구&gt;/);
    h.store.selectConsultation('salon-one');
    assert.equal(h.store.getState().salonSelectedConsultationId,'salon-two');
    assert.match(h.root.innerHTML,/아직 보내지 않은 답장\n저장한 &lt;문구&gt;/);
    h.store.selectConsultation(customer.id);
    assert.deepEqual(h.store.getState().card,customer);
    const cardsBefore=structuredClone(h.store.getAllConsultations());
    h.click({action:'logout'});assert.match(h.root.innerHTML,/체험 화면으로 돌아가기/);assert.match(h.root.innerHTML,/실제 로그인·매장 승인이나 다른 기기 연결은 하지 않아요/);
    assert.deepEqual(h.store.getAllConsultations(),cardsBefore);
    h.click({action:'preview-return'});assert.match(h.root.innerHTML,/s-sidebar/);assert.equal(h.store.getState().salonAccount.mode,'preview');
    assert.deepEqual(h.store.getAllConsultations(),cardsBefore);assert.deepEqual(h.store.getState().card,customer);
    const account={status:'pending',mode:'pending',name:'신청 보존',phone:'01000000000',requestedAt:'2026-12-31T00:00:00Z'};
    h.store.setState({salonAccount:account});h.click({action:'preview-return'});
    assert.deepEqual(h.store.getState().salonAccount,{...account,mode:'preview'});assert.match(h.root.innerHTML,/이 기기에서 체험 중/);
  }finally{h.cleanup();}
});

test('saved confirmation toggle controls only real local transition notices, with no repeated initial-state notice',async()=>{
  const seed={saved:[],card:card('notify-one'),consultationHistory:[card('notify-two'),card('notify-three')],salonSelectedConsultationId:'notify-one',salonSettings:{id:'local-salon',name:'체험 매장',notifyConfirmed:true}};
  const h=await harness(seed);
  try{
    assert.deepEqual(h.toasts,[]);
    h.store.consultationAction('accept',{}, {cardId:'notify-one'});await Promise.resolve();
    assert.equal(h.toasts.length,1);assert.match(h.toasts[0],/notify-one님이 상담 내용을 확정/);assert.match(h.toasts[0],/이 기기/);
    h.store.setState({saved:['bob']});await Promise.resolve();assert.equal(h.toasts.length,1);
    h.store.setState({salonSettings:{...h.store.getState().salonSettings,notifyConfirmed:false}});
    h.store.consultationAction('accept',{}, {cardId:'notify-two'});await Promise.resolve();assert.equal(h.toasts.length,1);
    h.store.setState({salonSettings:{...h.store.getState().salonSettings,notifyConfirmed:true}});await Promise.resolve();assert.equal(h.toasts.length,1);
    h.store.consultationAction('accept',{}, {cardId:'notify-three'});await Promise.resolve();assert.equal(h.toasts.length,2);
  }finally{h.cleanup();}
});
