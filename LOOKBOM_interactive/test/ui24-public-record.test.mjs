import test from 'node:test';
import assert from 'node:assert/strict';
import {mountCustomer} from '../web/client.js';
import {publicConsultationDetails} from '../web/consultation-export.mjs';

const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const complete=serviceRecord=>({id:'finished',customerName:'고객',styleId:'bob',styleSelected:true,status:'completed',sent:true,everSent:true,customerApproved:true,salonApproved:true,revision:5,completedAt:'2027-01-01T01:00:00Z',salon:'체험 매장',salonId:'local-salon',serviceRecord,salonMemo:'PRIVATE NOT PUBLIC'});
async function customer(card){
 const prior=Object.fromEntries(['window','document','localStorage'].map(k=>[k,globalThis[k]]));
 const values=new Map([['lookbom-interactive-a3-v1',JSON.stringify({card,hair:{},saved:[],consultationHistory:[],salonSettings:{id:'local-salon',name:'체험 매장'}})]]);
 globalThis.window={addEventListener(){}};
 globalThis.localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 globalThis.document={activeElement:null,addEventListener(){},removeEventListener(){}};
 let dispose;
 try{
  const store=await import(new URL('../web/store.js?public-ui24='+crypto.randomUUID(),import.meta.url));
  const handlers=new Map(),elements=new Map();
  const root={innerHTML:'',contains:value=>Boolean(value),addEventListener:(k,v)=>handlers.set(k,[...(handlers.get(k)||[]),v]),removeEventListener(){},querySelector(selector){if(!elements.has(selector))elements.set(selector,{addEventListener(){},scrollTo(){},focus(){}});return elements.get(selector);}};
  const ctx={...store,escape,icon:()=>'',photo:()=>'<span>예시</span>',photoForCard:()=>'<span>예시</span>',toast(){},openModal(){},closeModal(){},navigateMode(){},exportCard(){},ai:{getState:()=>({results:[]}),getResult:()=>null,getServicePhoto:()=>null,getCardSourceURL:()=>'',getSourceURL:()=>null,getResultURL:()=>null,getSourceFile:()=>null,subscribe:()=>()=>{}}};
  dispose=mountCustomer(root,ctx);
  return {root,async page(page){const b={dataset:{c:'page',page},closest:s=>s==='[data-c]'?b:null};for(const fn of handlers.get('click')||[])await fn({target:b,preventDefault(){}});},cleanup(){dispose?.();for(const[k,v]of Object.entries(prior)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}};
 }catch(error){dispose?.();for(const[k,v]of Object.entries(prior)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}throw error;}
}

test('public completed export calls aftercare 관리 안내 and preserves its text/newlines while excluding private notes',()=>{
 const note='첫째 줄\n둘째 <태그> 줄',rows=publicConsultationDetails(complete({services:'커트',resultNote:note,nextVisit:''}),{},[]);
 assert.deepEqual(rows.find(([label])=>label==='관리 안내'),['관리 안내',note]);
 assert.ok(!JSON.stringify(rows).includes('PRIVATE NOT PUBLIC'));
 assert.ok(!rows.some(([label])=>label==='시술 결과 안내'));
});

test('next-visit-only completed records show the recommendation without falsely claiming no extra record',async()=>{
 const h=await customer(complete({services:'',resultNote:'',nextVisit:'2027-02-01'}));
 try{await h.page('card');assert.ok(h.root.innerHTML.includes('2027-02-01'));assert.equal(h.root.innerHTML.includes('추가 기록은 남기지 않았습니다'),false,'recommendation is itself a saved record');}finally{h.cleanup();}
});

test('completion news without a result photo does not promise a saved photo',async()=>{
 const h=await customer(complete({services:'커트',resultNote:'두 줄\n관리 안내',nextVisit:''}));
 try{await h.page('notifications');assert.ok(h.root.innerHTML.includes('시술을 마쳤어요. 보관함에 담아뒀어요.'),'completion notice is truthful without a photo');assert.equal(h.root.innerHTML.includes('보관한 결과 사진을 확인'),false);}finally{h.cleanup();}
});
