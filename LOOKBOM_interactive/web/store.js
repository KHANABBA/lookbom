import {normalizeCard,transitionCard,localCalendarDate} from './consultation.mjs';

export const styles = [
 {id:'layered',name:'쇄골 레이어드',category:'커트',length:'중간 길이',bangs:'시스루',care:'10분',mood:'내추럴',gender:'여성',photo:0,tags:['묶이는 길이','가벼운 층','자연스러운'],description:'쇄골에 닿는 길이에 자연스러운 층을 더했어요. 묶었을 때도 편안하고, 가볍게 말려도 흐르는 실루엣을 만들 수 있어요.'},
 {id:'bob',name:'슬릭 보브',category:'커트',length:'짧은 길이',bangs:'없음',care:'5분',mood:'시크',gender:'여성',photo:1,tags:['단정한','매끈한','턱선'],description:'턱선을 따라 떨어지는 간결한 보브. 정돈된 선과 가벼운 끝선이 포인트예요. 모질에 따라 매직이나 드라이가 필요할 수 있어요.'},
 {id:'parting',name:'내추럴 가르마',category:'펌',length:'짧은 길이',bangs:'가르마',care:'5분',mood:'내추럴',gender:'남성',photo:2,tags:['가벼운 볼륨','자연스러운','남성'],description:'부드러운 가르마와 자연스러운 흐름으로 편하게 손질하는 스타일. 옆머리와 정수리 볼륨을 함께 상담해 보세요.'},
 {id:'softbob',name:'소프트 단발',category:'커트',length:'짧은 길이',bangs:'없음',care:'5분',mood:'러블리',gender:'여성',photo:3,tags:['손질 쉬운','부드러운','단발'],description:'끝이 부드럽게 안으로 들어가는 가벼운 단발. 귀 뒤로 넘겨도 자연스럽고 일상에서 손질하기 편해요.'},
 {id:'wave',name:'에어리 웨이브',category:'펌',length:'긴 길이',bangs:'시스루',care:'10분',mood:'로맨틱',gender:'여성',photo:4,tags:['볼륨','루즈 웨이브','긴 머리'],description:'길게 흐르는 느슨한 웨이브. 풍성한 움직임을 살리되 과한 컬은 줄였어요. 손상 정도와 모질에 맞춰 컬을 조정해요.'},
 {id:'color',name:'소프트 애쉬 브라운',category:'컬러',length:'긴 길이',bangs:'없음',care:'5분',mood:'차분한',gender:'여성',photo:5,tags:['애쉬 브라운','차분한','톤 다운'],description:'차분한 브라운에 부드러운 애쉬를 더한 컬러. 현재 모발 색과 염색 이력에 따라 실제 발색과 시술 과정은 달라질 수 있어요.'}
];
const KEY='lookbom-interactive-a3-v1';
const defaultCard=()=>({id:'LB-0006',customerName:'김하늘',styleId:'layered',wants:'묶이는 길이 · 자연스러운 층',avoids:'과한 숱 정리',salon:'봄결 헤어 성수',sent:false,status:'draft',designerNote:'',clientNote:'',updatedAt:''});
const defaultHair=()=>({texture:'반곱슬',thickness:'보통',density:'보통',damage:'보통',time:'10분 이내'});
const defaults=()=>({schemaVersion:2,saved:['bob'],selectedStyle:'layered',hair:defaultHair(),card:normalizeCard(defaultCard()),consultationHistory:[]});
const copy=value=>structuredClone(value);
function historyCards(values,activeId){
 const seen=new Set([activeId]);return (Array.isArray(values)?values:[]).filter(value=>value&&typeof value==='object'&&typeof value.id==='string'&&value.id&&!seen.has(value.id)&&(seen.add(value.id),true)).map(value=>normalizeCard(copy(value)));
}
function restore(saved){
 const base=defaults();if(!saved||!saved.card||!Array.isArray(saved.saved))return base;
 const hair={...defaultHair(),...saved.hair},card=normalizeCard({...defaultCard(),...saved.card});
 if(!card.hairSnapshot)card.hairSnapshot={...hair};
 return {...base,...saved,schemaVersion:2,hair,card,consultationHistory:historyCards(saved.consultationHistory,card.id)};
}
let state=defaults();
try {state=restore(JSON.parse(localStorage.getItem(KEY)));} catch{}
const listeners=new Set();
function notify(){listeners.forEach(fn=>fn(state));}
export function getState(){return state;}
export function setState(update){const partial=typeof update==='function'?update(state):update;const card=normalizeCard(partial?.card||state.card);state={...state,...partial,schemaVersion:2,card,hair:{...defaultHair(),...state.hair,...partial?.hair},consultationHistory:historyCards(partial?.consultationHistory??state.consultationHistory,card.id)};try{localStorage.setItem(KEY,JSON.stringify(state));}catch{}notify();return state;}
export function getAllConsultations(){return [state.card,...state.consultationHistory].map(value=>normalizeCard(copy(value)));}
function findCard(options={}){
 const cardId=options.cardId||state.card.id,card=cardId===state.card.id?state.card:state.consultationHistory.find(value=>value.id===cardId);
 if(!card)throw new Error('상담 카드를 다시 선택해 주세요.');
 if(options.expectedRevision!==undefined&&options.expectedRevision!==card.revision)throw new Error('상담 내용이 바뀌었어요. 새 내용을 확인한 뒤 다시 진행해 주세요.');
 return card;
}
export function updateCard(patch,options={}){
 const current=findCard(options),next=normalizeCard({...current,...patch});
 if(JSON.stringify(next)===JSON.stringify(current))return state;
 const card={...next,revision:current.revision+1,updatedAt:new Date().toISOString()};
 return current.id===state.card.id?setState({card}):setState({consultationHistory:state.consultationHistory.map(value=>value.id===current.id?card:value)});
}
export function consultationAction(action,payload={},options={}){
 const card=findCard(options),now=options.now||new Date().toISOString();
 let next=transitionCard(card,action,payload,{today:options.today||localCalendarDate(),now});
 if(action==='send')next={...next,hairSnapshot:{...state.hair}};
 if(action==='edit'&&payload.hairChanged===true)next={...next,hairSnapshot:{...state.hair}};
 return updateCard(next,{...options,cardId:card.id});
}
export function updateHair(nextHair){
 const allowed={texture:['직모','반곱슬','곱슬'],thickness:['가는','보통','굵은','가는 편','굵음','가늘음'],density:['적음','보통','많음'],damage:['적음','보통','많음'],time:['5분 이내','10분 이내','15분 이상']};
 if(!nextHair||typeof nextHair!=='object'||Array.isArray(nextHair)||!Object.keys(nextHair).length||Object.keys(nextHair).some(key=>!Object.hasOwn(allowed,key)||typeof nextHair[key]!=='string'||!allowed[key].includes(nextHair[key])))throw new Error('모질 선택을 다시 확인해 주세요.');
 const hair={...state.hair,...nextHair},current=state.card;
 if(['completed','cancelled'].includes(current.status))return JSON.stringify(hair)===JSON.stringify(state.hair)?state:setState({hair});
 const changed=JSON.stringify(hair)!==JSON.stringify(state.hair)||JSON.stringify(hair)!==JSON.stringify(current.hairSnapshot);
 if(!changed)return state;
 const card={...transitionCard(current,'edit',{hairChanged:true}),hairSnapshot:{...hair},revision:current.revision+1,updatedAt:new Date().toISOString()};
 return setState({hair,card});
}
export function selectConsultation(cardId){
 if(cardId===state.card.id)return state;
 const card=findCard({cardId}),history=[state.card,...state.consultationHistory.filter(value=>value.id!==cardId)];
 return setState({card:copy(card),consultationHistory:history,selectedStyle:card.styleId,...(card.hairSnapshot?{hair:{...card.hairSnapshot}}:{})});
}
export function startNewConsultation({retry=false,clearDate=false,cardId=state.card.id}={}){
 const previous=findCard({cardId});
 if(retry&&previous.status!=='cancelled')throw new Error('취소한 상담에서 다시 시작해 주세요.');
 const freshId=`LB-${crypto.randomUUID()}`,now=new Date().toISOString(),profile={...(previous.id===state.card.id?state.hair:previous.hairSnapshot||state.hair)};
 const common={id:freshId,previousConsultationId:previous.id,customerName:previous.customerName,salon:previous.salon,photoId:previous.photoId||previous.aiSourceId||previous.aiResultId||null,treatmentHistory:previous.treatmentHistory,hairSnapshot:profile,status:'draft',sent:false,everSent:false,revision:0,createdAt:now,updatedAt:now,originalStyleId:null,requestedStyleId:null};
 const draft=retry?{...common,styleId:previous.styleId,styleSelected:true,bangs:previous.bangs,tone:previous.tone,wants:previous.wants,avoids:previous.avoids,clientNote:previous.clientNote,preferredDate:clearDate?'':previous.preferredDate,preferredTime:clearDate?'':previous.preferredTime}:{...common,styleId:'layered',styleSelected:false,bangs:'',tone:'',wants:'',avoids:'',clientNote:'',preferredDate:'',preferredTime:''};
 const history=[state.card,...state.consultationHistory].filter(value=>value.id!==freshId);
 return setState({card:normalizeCard(draft),consultationHistory:history,selectedStyle:draft.styleId,hair:profile});
}
export function subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);}
export function reset(){state=defaults();try{localStorage.removeItem(KEY);}catch{}notify();}
window.addEventListener('storage',e=>{if(e.key===KEY){try{state=restore(JSON.parse(e.newValue));notify();}catch{}}});
