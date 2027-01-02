import {normalizeCard,transitionCard,localCalendarDate,consultationEditChanged} from './consultation.mjs';
import {selectedHairValues} from './hair-profile.mjs';

export const styles = [
 {id:'layered',name:'쇄골 레이어드',category:'커트',length:'중간 길이',bangs:'시스루',care:'10분',mood:'내추럴',gender:'여성',photo:0,tags:['묶이는 길이','가벼운 층','자연스러운'],description:'쇄골에 닿는 길이에 자연스러운 층을 더했어요. 묶었을 때도 편안하고, 가볍게 말려도 흐르는 실루엣을 만들 수 있어요.'},
 {id:'bob',name:'슬릭 보브',category:'커트',length:'짧은 길이',bangs:'없음',care:'5분',mood:'시크',gender:'여성',photo:1,tags:['단정한','매끈한','턱선'],description:'턱선을 따라 떨어지는 간결한 보브. 정돈된 선과 가벼운 끝선이 포인트예요. 모질에 따라 매직이나 드라이가 필요할 수 있어요.'},
 {id:'parting',name:'내추럴 가르마',category:'펌',length:'짧은 길이',bangs:'가르마',care:'5분',mood:'내추럴',gender:'남성',photo:2,tags:['가벼운 볼륨','자연스러운','남성'],description:'부드러운 가르마와 자연스러운 흐름으로 편하게 손질하는 스타일. 옆머리와 정수리 볼륨을 함께 상담해 보세요.'},
 {id:'softbob',name:'소프트 단발',category:'커트',length:'짧은 길이',bangs:'없음',care:'5분',mood:'러블리',gender:'여성',photo:3,tags:['손질 쉬운','부드러운','단발'],description:'끝이 부드럽게 안으로 들어가는 가벼운 단발. 귀 뒤로 넘겨도 자연스럽고 일상에서 손질하기 편해요.'},
 {id:'wave',name:'에어리 웨이브',category:'펌',length:'긴 길이',bangs:'시스루',care:'10분',mood:'로맨틱',gender:'여성',photo:4,tags:['볼륨','루즈 웨이브','긴 머리'],description:'길게 흐르는 느슨한 웨이브. 풍성한 움직임을 살리되 과한 컬은 줄였어요. 손상 정도와 모질에 맞춰 컬을 조정해요.'},
 {id:'color',name:'소프트 애쉬 브라운',category:'컬러',length:'긴 길이',bangs:'없음',care:'5분',mood:'차분한',gender:'여성',photo:5,tags:['애쉬 브라운','차분한','톤 다운'],description:'차분한 브라운에 부드러운 애쉬를 더한 컬러. 현재 모발 색과 염색 이력에 따라 실제 발색과 시술 과정은 달라질 수 있어요.'}
];
const KEY='lookbom-interactive-a3-v1';
export const LOCAL_SALON_ID='local-salon';
const DEFAULT_SALON='봄결 헤어 성수';
const defaultCard=()=>({id:'LB-0006',customerName:'',styleId:'layered',styleSelected:false,wants:'',avoids:'',salonId:LOCAL_SALON_ID,salon:DEFAULT_SALON,sent:false,status:'draft',designerNote:'',clientNote:'',updatedAt:''});
const defaultHair=()=>({texture:'',thickness:'',density:'',damage:'',time:''});
const defaults=()=>({schemaVersion:3,saved:[],selectedStyle:'layered',hair:defaultHair(),card:normalizeCard(defaultCard()),consultationHistory:[],salonSettings:{id:LOCAL_SALON_ID,name:DEFAULT_SALON},salonSelectedConsultationId:null,salonServiceDrafts:{},customerCardDrafts:{}});
const copy=value=>structuredClone(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const terminal=card=>['completed','cancelled'].includes(card.status);
const settingsOf=value=>({...value,id:typeof value?.id==='string'&&value.id.trim()?value.id.trim():LOCAL_SALON_ID,name:typeof value?.name==='string'&&value.name.trim()?value.name.trim():DEFAULT_SALON});
function bindSalon(value,settings){
 const card=normalizeCard(value),label=typeof card.salon==='string'?card.salon.trim():'';
 const knownLocal=[DEFAULT_SALON,'룩봄 체험 매장',settings.name].includes(label);
 const salonId=card.salonId||(knownLocal||!label?settings.id:'legacy-salon:'+encodeURIComponent(label));
 return normalizeCard({...card,salonId,salon:salonId===settings.id&&!terminal(card)?settings.name:card.salon||settings.name});
}
function selection(value,card,history){return typeof value==='string'&&[card,...history].some(item=>item.id===value)?value:null;}
function historyCards(values,activeId){
 const seen=new Set([activeId]);return (Array.isArray(values)?values:[]).filter(value=>value&&typeof value==='object'&&typeof value.id==='string'&&value.id&&!seen.has(value.id)&&(seen.add(value.id),true)).map(value=>normalizeCard(copy(value)));
}
function serviceDraftsOf(value,cards){
 const result={},eligible=new Set(cards.filter(card=>!terminal(card)).map(card=>card.id));
 if(!value||typeof value!=='object'||Array.isArray(value))return result;
 const limits={services:2000,resultNote:4000,salonMemo:4000,nextVisit:10};
 for(const [id,draft] of Object.entries(value)){
  if(!eligible.has(id)||!draft||typeof draft!=='object'||Array.isArray(draft)||!Number.isInteger(draft.baseRevision)||draft.baseRevision<0)continue;
  if(Object.entries(limits).some(([key,max])=>typeof draft[key]!=='string'||draft[key].length>max))continue;
  Object.defineProperty(result,id,{value:{services:draft.services,resultNote:draft.resultNote,salonMemo:draft.salonMemo,nextVisit:draft.nextVisit,baseRevision:draft.baseRevision},enumerable:true,configurable:true,writable:true});
 }
 return result;
}
const CUSTOMER_DRAFT_LIMITS=Object.freeze({customerName:4000,wants:4000,avoids:4000,clientNote:4000,salonId:4000,treatmentHistory:4000,preferredDate:10,preferredTime:5});
const draftRecord=value=>!!value&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const draftRevision=value=>Number.isSafeInteger(value)&&value>=0;
function customerFieldsOf(value){
 if(!draftRecord(value)||Reflect.ownKeys(value).some(key=>typeof key!=='string'||!Object.hasOwn(CUSTOMER_DRAFT_LIMITS,key)))return null;
 const fields={};
 for(const key of Reflect.ownKeys(value)){
  if(typeof value[key]!=='string'||value[key].length>CUSTOMER_DRAFT_LIMITS[key])return null;
  fields[key]=value[key];
 }
 return fields;
}
function unfinishedVisitOf(value){
 if(!draftRecord(value)||Reflect.ownKeys(value).length!==2||!Object.hasOwn(value,'preferredDate')||!Object.hasOwn(value,'preferredTime')||typeof value.preferredDate!=='boolean'||typeof value.preferredTime!=='boolean')return null;
 return{preferredDate:value.preferredDate,preferredTime:value.preferredTime};
}
function customerDraftOf(value){
 if(!draftRecord(value)||Reflect.ownKeys(value).length!==3||!Object.hasOwn(value,'baseRevision')||!Object.hasOwn(value,'fields')||!Object.hasOwn(value,'unfinishedVisit')||!draftRevision(value.baseRevision))return null;
 const fields=customerFieldsOf(value.fields),unfinishedVisit=unfinishedVisitOf(value.unfinishedVisit);
 return fields&&unfinishedVisit?{baseRevision:value.baseRevision,fields,unfinishedVisit}:null;
}
function customerDraftsOf(value,cards){
 const result={},known=new Map(cards.map(card=>[card.id,card]));
 if(!draftRecord(value))return result;
 for(const [id,valueDraft]of Object.entries(value)){
  const card=known.get(id),draft=customerDraftOf(valueDraft);
  if(!card||!draft||draft.baseRevision>card.revision)continue;
  Object.defineProperty(result,id,{value:draft,enumerable:true,configurable:true,writable:true});
 }
 return result;
}
function customerDraftError(message='작성 중인 내용을 다시 확인해 주세요.',code='CUSTOMER_DRAFT_INVALID'){
 return Object.assign(new Error(message),{code});
}
function restore(saved){
 const base=defaults();if(!saved||typeof saved!=='object'||!saved.card||typeof saved.card!=='object'||Array.isArray(saved.card))return base;
 const salonSettings=settingsOf(saved.salonSettings),hair={...defaultHair(),...saved.hair},card=bindSalon({...defaultCard(),...saved.card,styleSelected:saved.card.styleSelected!==false,salonId:saved.card.salonId??null},salonSettings);
 if(!card.hairSnapshot)card.hairSnapshot={...hair};
 const consultationHistory=historyCards(saved.consultationHistory,card.id).map(value=>bindSalon(value,salonSettings));
 return {...base,...saved,schemaVersion:3,saved:Array.isArray(saved.saved)?saved.saved:[],hair,card,salonSettings,consultationHistory,salonSelectedConsultationId:selection(saved.salonSelectedConsultationId,card,consultationHistory),salonServiceDrafts:serviceDraftsOf(saved.salonServiceDrafts,[card,...consultationHistory]),customerCardDrafts:customerDraftsOf(saved.customerCardDrafts,[card,...consultationHistory])};
}
let state=defaults();
try {state=restore(JSON.parse(localStorage.getItem(KEY)));} catch{}
const listeners=new Set();
const persistenceListeners=new Set();
let persistence=Object.freeze({pending:false,operation:null,errorCode:null,conflict:false});
export function getPersistenceState(){return persistence;}
export function subscribePersistence(fn){persistenceListeners.add(fn);return()=>persistenceListeners.delete(fn);}
function persistenceStatus(next){
 if(same(next,persistence))return;
 persistence=Object.freeze(next);persistenceListeners.forEach(fn=>{try{fn(persistence);}catch{}});
}
function persistIntent(operation,{overwrite=false}={}){
 if(persistence.pending&&persistence.conflict&&!overwrite){persistenceStatus({...persistence,operation});return false;}
 let failed=false;
 try{
  if(operation==='remove')localStorage.removeItem(KEY);
  else localStorage.setItem(KEY,JSON.stringify(state));
 }catch{failed=true;}
 persistenceStatus(failed?{pending:true,operation,errorCode:'STORAGE_WRITE_FAILED',conflict:persistence.conflict}:{pending:false,operation:null,errorCode:null,conflict:false});
 return !failed;
}
export function retryPersistence(options={}){if(persistence.pending)persistIntent(persistence.operation,options);return state;}
function notify(){listeners.forEach(fn=>fn(state));}
export function getState(){return state;}
export function setState(update){
 const partial=typeof update==='function'?update(state):update;
 if(partial?.salonSettings?.id!==undefined&&partial.salonSettings.id!==state.salonSettings.id)throw new Error('매장 번호는 이름 변경으로 바꿀 수 없어요.');
 const salonSettings=settingsOf({...state.salonSettings,...partial?.salonSettings});
 let card=bindSalon(partial?.card||state.card,salonSettings);
 if(same(card,state.card))card=state.card;
 const consultationHistory=historyCards(partial?.consultationHistory??state.consultationHistory,card.id).map(value=>bindSalon(value,salonSettings));
 const next={...state,...partial,schemaVersion:3,salonSettings,card,hair:{...defaultHair(),...state.hair,...partial?.hair},consultationHistory};
 next.salonSelectedConsultationId=selection(next.salonSelectedConsultationId,card,consultationHistory);
 next.salonServiceDrafts=serviceDraftsOf(next.salonServiceDrafts,[card,...consultationHistory]);
 next.customerCardDrafts=customerDraftsOf(next.customerCardDrafts,[card,...consultationHistory]);
 if(same(next,state))return retryPersistence();
 state=next;persistIntent('set');notify();return state;
}
export function getAllConsultations(){return [state.card,...state.consultationHistory].map(value=>normalizeCard(copy(value)));}
export function getSalonConsultation(){const card=[state.card,...state.consultationHistory].find(value=>value.id===state.salonSelectedConsultationId);return card?normalizeCard(copy(card)):null;}
function findCard(options={}){
 const cardId=options.cardId||state.card.id,card=cardId===state.card.id?state.card:state.consultationHistory.find(value=>value.id===cardId);
 if(!card)throw new Error('상담 카드를 다시 선택해 주세요.');
 if(options.expectedRevision!==undefined&&options.expectedRevision!==card.revision)throw new Error('상담 내용이 바뀌었어요. 새 내용을 확인한 뒤 다시 진행해 주세요.');
 return card;
}
function customerDraftCard(cardId){
 if(typeof cardId!=='string'||!cardId)throw customerDraftError('상담 카드를 다시 선택해 주세요.');
 return findCard({cardId});
}
export function getCustomerDraft(cardId){
 const drafts=state.customerCardDrafts;
 return typeof cardId==='string'&&drafts&&Object.hasOwn(drafts,cardId)?copy(drafts[cardId]):null;
}
export function saveCustomerDraft(cardId,fields,{baseRevision,unfinishedVisit}={}){
 const card=customerDraftCard(cardId),patch=customerFieldsOf(fields),unfinished=unfinishedVisitOf(unfinishedVisit),previous=getCustomerDraft(cardId);
 if(terminal(card))throw customerDraftError('종료한 상담의 초안은 확인하거나 버릴 수만 있어요.','CUSTOMER_DRAFT_TERMINAL');
 if(!patch||!unfinished||!draftRevision(baseRevision))throw customerDraftError();
 if(baseRevision!==card.revision||previous&&previous.baseRevision!==baseRevision)throw customerDraftError('상담이 바뀌었어요. 최신 내용을 확인한 뒤 초안을 다시 불러와 주세요.','CUSTOMER_DRAFT_STALE');
 const entry={baseRevision,fields:{...previous?.fields,...patch},unfinishedVisit:unfinished};
 return setState({customerCardDrafts:{...state.customerCardDrafts,[cardId]:entry}});
}
export function rebaseCustomerDraft(cardId,{expectedRevision,expectedBaseRevision}={}){
 const card=customerDraftCard(cardId),draft=getCustomerDraft(cardId);
 if(terminal(card))throw customerDraftError('종료한 상담의 초안은 확인하거나 버릴 수만 있어요.','CUSTOMER_DRAFT_TERMINAL');
 if(!draft||!draftRevision(expectedRevision)||!draftRevision(expectedBaseRevision)||expectedRevision!==card.revision||expectedBaseRevision!==draft.baseRevision)throw customerDraftError('상담이나 초안이 바뀌었어요. 내용을 다시 확인해 주세요.','CUSTOMER_DRAFT_STALE');
 return setState({customerCardDrafts:{...state.customerCardDrafts,[cardId]:{...draft,baseRevision:expectedRevision}}});
}
export function dropCustomerDraft(cardId,{expectedBaseRevision}={}){
 customerDraftCard(cardId);const draft=getCustomerDraft(cardId);
 if(expectedBaseRevision!==undefined&&(!draftRevision(expectedBaseRevision)||!draft||draft.baseRevision!==expectedBaseRevision))throw customerDraftError('초안이 바뀌었어요. 내용을 다시 확인해 주세요.','CUSTOMER_DRAFT_STALE');
 if(!draft)return retryPersistence();
 const drafts={...state.customerCardDrafts};delete drafts[cardId];
 return setState({customerCardDrafts:drafts});
}
function customerDraftConsumption(card,options,extra={}){
 if(options.consumeCustomerDraft!==true)return extra;
 const draft=getCustomerDraft(card.id);
 if(terminal(card)||options.cardId!==card.id||options.expectedRevision!==card.revision||!draft||draft.baseRevision!==card.revision)throw customerDraftError('상담이나 초안이 바뀌었어요. 내용을 다시 확인해 주세요.','CUSTOMER_DRAFT_STALE');
 if(draft.unfinishedVisit.preferredDate||draft.unfinishedVisit.preferredTime)throw customerDraftError('방문 날짜와 시간을 끝까지 입력하거나 명시적으로 지워 주세요.','CUSTOMER_DRAFT_UNFINISHED');
 const drafts={...state.customerCardDrafts};delete drafts[card.id];
 return{...extra,customerCardDrafts:drafts};
}
function commitCard(current,next,extra={}){
 if(JSON.stringify(next)===JSON.stringify(current))return Object.keys(extra).length?setState(extra):retryPersistence();
 const card={...next,revision:current.revision+1,updatedAt:new Date().toISOString()};
 return current.id===state.card.id?setState({...extra,card}):setState({...extra,consultationHistory:state.consultationHistory.map(value=>value.id===current.id?card:value)});
}
export function updateCard(patch,options={}){
 if(options.consumeCustomerDraft===true)return consultationAction('edit',patch,options);
 const current=findCard(options),next=normalizeCard({...current,...patch});
 return commitCard(current,next);
}
export function consultationAction(action,payload={},options={}){
 if(options.consumeCustomerDraft===true&&action!=='edit')throw customerDraftError('초안은 상담 내용을 명시적으로 저장할 때만 반영할 수 있어요.');
 const card=findCard(options),now=options.now||new Date().toISOString();
 if(action==='edit')requireEditConfirmation(card,payload,options);
 let next=transitionCard(card,action,payload,{today:options.today||localCalendarDate(new Date(now)),now});
 if(action==='send'&&same(next,card))return retryPersistence();
 if(action==='send')next={...next,hairSnapshot:selectedHairValues(state.hair)};
 if(action==='edit'&&payload.hairChanged===true)next={...next,hairSnapshot:selectedHairValues(state.hair)};
 next=normalizeCard(next);
 const draft=state.salonServiceDrafts?.[card.id];
 const carry=action==='result-photo'&&options.preserveServiceDraft===true&&options.cardId===card.id&&options.expectedRevision===card.revision&&!terminal(card)&&!terminal(next)&&draft?.baseRevision===card.revision&&!same(next,card);
 const extra=carry?{salonServiceDrafts:{...state.salonServiceDrafts,[card.id]:{...draft,baseRevision:card.revision+1}}}:{};
 return commitCard(card,next,customerDraftConsumption(card,options,extra));
}
function requireEditConfirmation(card,payload,options){
 if(card.everSent&&['pending','asked','proposed','confirmed'].includes(card.status)&&consultationEditChanged(card,payload)&&options.confirmEdit!==true)throw Object.assign(new Error('전달한 상담을 고치면 다시 확인해야 해요. 카드를 고칠까요?'),{code:'EDIT_CONFIRMATION_REQUIRED'});
}
export function updateHair(nextHair,options={}){
 const allowed={texture:['직모','반곱슬','곱슬'],thickness:['가는','보통','굵은','가는 편','굵음','가늘음'],density:['적음','보통','많음'],damage:['적음','보통','많음'],time:['5분 이내','10분 이내','15분 이상']};
 if(!nextHair||typeof nextHair!=='object'||Array.isArray(nextHair)||Object.keys(nextHair).some(key=>!Object.hasOwn(allowed,key)||typeof nextHair[key]!=='string'||nextHair[key]!==''&&!allowed[key].includes(nextHair[key])))throw Object.assign(new Error('모질 선택을 다시 확인해 주세요.'),{code:'HAIR_SELECTION_INVALID'});
 if(!Object.values(nextHair).some(value=>value!==''))throw Object.assign(new Error('모질에서 가장 가까운 답을 하나 이상 골라 주세요.'),{code:'HAIR_SELECTION_REQUIRED'});
 const hair={...state.hair,...nextHair},current=state.card;
 if(['completed','cancelled'].includes(current.status))return JSON.stringify(hair)===JSON.stringify(state.hair)?retryPersistence():setState({hair});
 const snapshot=selectedHairValues(hair);
 const changed=!same(hair,state.hair)||!same(snapshot,selectedHairValues(current.hairSnapshot));
 if(!changed)return retryPersistence();
 requireEditConfirmation(current,{hairChanged:true},options);
 const card={...transitionCard(current,'edit',{hairChanged:true}),hairSnapshot:snapshot,revision:current.revision+1,updatedAt:new Date().toISOString()};
 return setState({hair,card});
}
export function selectConsultation(cardId,{actor='customer'}={}){
 if(!['customer','salon'].includes(actor))throw new Error('상담을 보는 화면을 확인해 주세요.');
 if(actor==='salon'){findCard({cardId});return setState({salonSelectedConsultationId:cardId});}
 if(cardId===state.card.id)return retryPersistence();
 const card=findCard({cardId}),history=[state.card,...state.consultationHistory.filter(value=>value.id!==cardId)];
 return setState({card:copy(card),consultationHistory:history,selectedStyle:card.styleId,...(card.hairSnapshot?{hair:{...card.hairSnapshot}}:{})});
}
export function startNewConsultation({retry=false,clearDate=false,cardId=state.card.id}={}){
 const previous=findCard({cardId});
 if(retry&&previous.status!=='cancelled')throw new Error('취소한 상담에서 다시 시작해 주세요.');
 const freshId=`LB-${crypto.randomUUID()}`,now=new Date().toISOString(),profile={...(previous.id===state.card.id?state.hair:previous.hairSnapshot||state.hair)};
 const common={id:freshId,previousConsultationId:previous.id,customerName:previous.customerName,salonId:previous.salonId,salon:previous.salon,photoId:previous.photoId||previous.aiSourceId||previous.aiResultId||null,treatmentHistory:previous.treatmentHistory,hairSnapshot:profile,status:'draft',sent:false,everSent:false,revision:0,createdAt:now,updatedAt:now,originalStyleId:null,requestedStyleId:null};
 const draft=retry?{...common,styleId:previous.styleId,styleSelected:true,bangs:previous.bangs,tone:previous.tone,wants:previous.wants,avoids:previous.avoids,clientNote:previous.clientNote,preferredDate:clearDate?'':previous.preferredDate,preferredTime:clearDate?'':previous.preferredTime}:{...common,styleId:'layered',styleSelected:false,bangs:'',tone:'',wants:'',avoids:'',clientNote:'',preferredDate:'',preferredTime:''};
 const history=[state.card,...state.consultationHistory].filter(value=>value.id!==freshId);
 return setState({card:normalizeCard(draft),consultationHistory:history,selectedStyle:draft.styleId,hair:profile});
}
export function subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);}
export function reset({discardPending=false}={}){
 if(persistence.pending&&!discardPending)throw Object.assign(new Error('아직 저장되지 않은 변경이 있어요. 초기화하기 전에 저장하거나 지우는 데 동의해 주세요.'),{code:'PERSISTENCE_PENDING'});
 state=defaults();persistIntent('remove',{overwrite:discardPending});notify();return state;
}
window.addEventListener('storage',e=>{
 if(e.key!==KEY&&e.key!==null)return;
 if(persistence.pending){persistenceStatus({...persistence,conflict:true});return;}
 try{
  const current=localStorage.getItem(KEY);
  if(e.key===null?current!==null:e.newValue!==current)return;
  state=restore(current===null?null:JSON.parse(current));notify();
 }catch{}
});
