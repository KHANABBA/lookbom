import {normalizeCard,transitionCard} from './consultation.mjs';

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
const defaults=()=>({saved:['bob'],selectedStyle:'layered',hair:defaultHair(),card:normalizeCard(defaultCard())});
function restore(saved){const base=defaults();return saved&&saved.card&&Array.isArray(saved.saved)?{...base,...saved,hair:{...defaultHair(),...saved.hair},card:normalizeCard({...defaultCard(),...saved.card})}:base;}
let state=defaults();
try {state=restore(JSON.parse(localStorage.getItem(KEY)));} catch{}
const listeners=new Set();
function notify(){listeners.forEach(fn=>fn(state));}
export function getState(){return state;}
export function setState(update){const partial=typeof update==='function'?update(state):update;state={...state,...partial,card:normalizeCard(partial?.card||state.card),hair:{...defaultHair(),...state.hair,...partial?.hair}};try{localStorage.setItem(KEY,JSON.stringify(state));}catch{}notify();return state;}
export function updateCard(patch){return setState({card:normalizeCard({...state.card,...patch,updatedAt:new Date().toISOString()})});}
export function consultationAction(action,payload={}){return updateCard(transitionCard(state.card,action,payload));}
export function subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);}
export function reset(){state=defaults();try{localStorage.removeItem(KEY);}catch{}notify();}
window.addEventListener('storage',e=>{if(e.key===KEY){try{state=restore(JSON.parse(e.newValue));notify();}catch{}}});
