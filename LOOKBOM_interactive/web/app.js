import {styles,getState,setState,updateCard,consultationAction,subscribe,reset,getAllConsultations,getSalonConsultation,selectConsultation,startNewConsultation,updateHair,getPersistenceState,subscribePersistence,retryPersistence,getCustomerDraft,saveCustomerDraft,rebaseCustomerDraft,dropCustomerDraft} from './store.js';
import {mountPersistenceNotice,persistenceToastMessage} from './persistence-notice.mjs';
import {createCustomerEditor} from './customer-edit.mjs';
import {publicConsultationDetails} from './consultation-export.mjs';
import {isRealtimeHair} from './media-kind.mjs';
import {icon} from './icons.js';
import {mountCustomer} from './client.js';
import {mountSalon} from './salon.js';
import {createAI} from './ai-ui.js';
import {createAdvisor} from './ai-advisor.js';
import {createCamera} from './camera.js';
import {createARCamera} from './ar-camera.js';
let ai;

export const escape=text=>String(text??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function photo(styleId,className='',attrs='',cardOverride=null){
 const card=cardOverride||getState().card;
 const record=ai?.getResult(card.aiResultId);
 const validRecord=record&&record.styleId===card.styleId&&card.aiSourceId===record.id;
 const image=(src,label,contain=false,current=false)=>`<div role="img" aria-label="${escape(label)}" class="portrait ${contain?'portrait--contain ':''}${current?'portrait--current ':''}${escape(className)}" ${attrs}><img class="portrait-image" src="${escape(src)}" alt="" aria-hidden="true" loading="lazy" decoding="async"></div>`;
 let url='',label='';
 if(styleId==='card-source'){url=ai?.getCardSourceURL(card)||'';label='고객 원본 사진';}
 if(styleId==='card-result'&&validRecord){url=record.resultURL;label=isRealtimeHair(record)?'실시간 헤어 체험 사진':'AI 헤어스타일 합성 결과';}
 if(styleId==='ai-source'){url=ai?.getSourceURL()||'';label='내 사진 원본';}
 if(styleId==='ai-result'){url=ai?.getResultURL(ai.getState().currentResultId)||'';label=isRealtimeHair(ai?.getResult(ai.getState().currentResultId))?'실시간 헤어 체험 사진':'AI 헤어스타일 합성 결과';}
 if(url&&url.startsWith('blob:'))return image(url,label,true,true);
 if(['card-source','ai-source'].includes(styleId))styleId='current';
 if(['card-result','ai-result'].includes(styleId))styleId=card.styleId;
 const item=styles.find(s=>s.id===styleId)||styles[0];
 const current=styleId==='current';
 return image(`./assets/${current?'current.png':`style-${item.id}.webp`}`,current?'지금 머리 예시':item.name+' 스타일 예시',current,current);
}
let toastTimer;
function toast(message,options={}){const warning=getPersistenceState().pending&&options.kind==='success';message=persistenceToastMessage(message,options,getPersistenceState());const region=document.querySelector('#toast-region');region.innerHTML=`<div class="toast">${icon(warning?'info':'check-circle',18)}${escape(message)}</div>`;clearTimeout(toastTimer);toastTimer=setTimeout(()=>region.replaceChildren(),3600);}
mountPersistenceNotice(document.querySelector('#persistence-notice'),{getPersistenceState,subscribePersistence,retryPersistence},{onRecovered:message=>toast(message,{kind:'success'})});
const modal=document.querySelector('#modal');
const modalContent=document.querySelector('#modal-content');
document.querySelector('.modal-close').innerHTML=icon('close',22);
document.querySelector('.modal-close').addEventListener('click',()=>modal.close());
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();}});
function openModal(html,{wide=false,onMount}={}){if(modal.open)modal.close();modal.classList.toggle('wide',wide);modalContent.innerHTML=html;modal.showModal();modal.scrollTop=0;onMount?.(modalContent);}
function closeModal(){modal.close();}
const statusText={draft:'작성 중',pending:'디자이너 확인 전',asked:'다시 상담 중',proposed:'디자이너 수정 제안',confirmed:'상담 확정',completed:'시술 완료',cancelled:'상담 취소'};
function showAbout(){
 openModal(`<div class="about-modal"><p class="eyebrow">LOOKBOM · AI HAIR STUDIO</p><h2>사진 속 나에게,<br>다음 스타일을 입혀보세요.</h2><p>스타일을 고르고 내 사진을 올리면 OpenAI 이미지 편집으로 헤어스타일을 합성합니다. 결과를 상담 카드에 담아 디자이너와 함께 확인해 보세요.</p><div class="about-grid"><div><strong>실제 AI 사진 합성</strong>사진 선택 → 처리 동의 → AI 합성 → 원본 비교 → 결과 저장·상담 카드 적용</div><div><strong>상담을 위한 미리보기</strong>얼굴의 세부나 사진의 일부가 달라질 수 있어요. 모질은 자기 기입 정보이며, 실제 시술 가능 범위는 디자이너와 확인해 주세요.</div></div><p>합성 버튼을 누를 때 원본과 스타일 참조 사진이 서버를 거쳐 OpenAI로 전송됩니다. 이 앱 서버는 사진을 별도로 보관하지 않습니다. 결과와 원본은 이 브라우저에 보관되며, 사진 관리에서 삭제할 수 있어요.</p><p>고객·매장 화면의 연결은 같은 브라우저 안에서 제공됩니다. 다른 기기와의 기록 동기화·예약·결제는 포함하지 않습니다.</p><button class="btn btn-primary" id="about-close">룩봄 시작하기</button></div>`,{onMount:el=>el.querySelector('#about-close').addEventListener('click',closeModal)});
}
function openMobile(){
 const url='https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer';
 openModal(`<section class="mobile-share"><p class="eyebrow">LOOKBOM · ON YOUR PHONE</p><h2>휴대폰에서 이어서 만나보세요.</h2><p>카메라로 QR코드를 비추거나 아래 링크를 열어주세요.</p><img src="./assets/mobile-qr.png" alt="룩봄 모바일 전용 화면 QR코드" width="280" height="280"><a class="btn btn-primary" href="${url}" target="_blank" rel="noopener">모바일 전용 화면 열기</a><p>iPhone은 Safari, Android는 Chrome에서 열어주세요. 브라우저 메뉴의 ‘홈 화면에 추가’로 룩봄을 가까이 둘 수 있어요.</p><small>사진과 상담 기록은 열었던 기기·브라우저에 보관돼요.</small></section>`);
}
function clearDemo(){
 openModal(`<div class="about-modal"><p class="eyebrow">RESET LOOKBOM</p><h2>처음부터 다시 시작하기</h2><p>이 브라우저의 상담 내용, 보관한 스타일과 AI 합성 원본·결과 사진을 지우고 기본 설정의 새 상담 카드로 시작합니다.</p>${getPersistenceState().pending?'<p>아직 저장되지 않은 변경도 함께 버려요. 다른 탭에 저장된 기록도 이 기기에서 지워집니다.</p>':''}<button class="btn btn-primary" id="reset-confirm">사진과 상담 내용 초기화</button></div>`,{onMount:el=>el.querySelector('#reset-confirm').addEventListener('click',async e=>{
  if(ai?.getState().busy||ctx.advisor?.getState().busy){toast('AI 처리가 끝난 뒤 초기화해 주세요.');return;}
  e.currentTarget.disabled=true;
  ctx.advisor?.clear();const cleared=await ai.clear({includeServicePhotos:true});reset({discardPending:true});closeModal();renderMode('customer');
  toast(cleared?'사진과 상담 내용을 초기화했어요.':'화면은 초기화했지만 브라우저 사진 저장소의 삭제는 확인하지 못했어요.',{kind:cleared?'success':'error'});
 })});
}
async function toDataURL(path){const blob=await(await fetch(path)).blob();return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});}
function exportCard(){
 const state=getState(),card=state.card,selected=styles.find(s=>s.id===card.styleId)||styles[0],customerTitle=card.customerName?.trim()?card.customerName.trim()+'님의':'나의';
 const record=ai?.getResult(card.aiResultId);
 const real=record&&record.styleId===card.styleId&&card.aiSourceId===record.id;
 const sourceURL=ai?.getCardSourceURL(card)||'';
 const leftTitle=sourceURL?'내 원본 사진':'지금 머리 · 예시';
 const rightTitle=real?(isRealtimeHair(record)?'헤어 체험 사진':'AI 스타일 미리보기'):selected.name+' · 예시';
 const details=publicConsultationDetails(card,state.hair,styles,{omitEmpty:true}).map(([label,value])=>`<dt>${escape(label)}</dt><dd>${escape(value)}</dd>`).join('');
 const notice=real?(isRealtimeHair(record)?'기기에서 헤어를 겹쳐 촬영한 미리보기입니다. 실제 시술 결과를 보장하지 않습니다.':'AI가 생성한 스타일 미리보기입니다. 얼굴의 세부가 달라질 수 있으며, 실제 시술 결과를 보장하지 않습니다.'):'스타일 사진은 설명을 위한 예시이며, 실제 결과를 보장하지 않습니다.';
 openModal(`<div class="export-preview"><p class="eyebrow">MY STYLE CARD · ${escape(card.id)}</p><h2>${escape(customerTitle)} 상담 카드</h2><span class="badge">${statusText[card.status]||'작성 중'}</span><div class="export-images"><div><p>${leftTitle}</p>${photo(sourceURL?'card-source':'current')}</div><div><p>${rightTitle}</p>${photo(real?'card-result':selected.id)}</div></div><dl>${details}</dl><button class="btn btn-primary" id="download-card">${icon('download',18)}상담 카드 파일 저장</button><small>${notice} 저장된 HTML을 열어 인쇄하거나 태블릿에 띄워 볼 수 있어요.</small></div>`,{onMount:el=>el.querySelector('#download-card').addEventListener('click',async e=>{
  const button=e.currentTarget;button.disabled=true;button.textContent='카드 정리 중…';
  try{
   const [logo,current,result]=await Promise.all(['./assets/logo-english.png',sourceURL||'./assets/current.png',real?record.resultURL:`./assets/style-${selected.id}.webp`].map(toDataURL));
   const html=`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>룩봄 · ${escape(customerTitle)} 상담 카드</title><style>*{box-sizing:border-box}body{font:16px/1.8 -apple-system,"Malgun Gothic",sans-serif;color:#283541;max-width:720px;margin:40px auto;padding:24px}header img{width:155px;height:auto;max-width:100%}.tag{display:inline-block;background:#eeeaf8;border-radius:7px;padding:3px 12px;font-size:13px}.pictures{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;break-inside:avoid}.pictures>div{min-width:0}.photo{position:relative;width:100%;min-width:0;aspect-ratio:1;border-radius:18px;overflow:hidden;background:#eeeef0}.photo img{position:absolute;inset:0;display:block;width:100%;height:100%;max-width:100%;min-width:0;object-fit:cover;object-position:center top}.photo--contain img{object-fit:contain;object-position:center}dl{display:grid;grid-template-columns:130px minmax(0,1fr);gap:15px;padding-top:20px}dt{font-weight:700}dd{min-width:0;margin:0;overflow-wrap:anywhere;white-space:pre-wrap}small{color:#77808b}button{padding:14px 24px;background:#283541;color:white;border:0;border-radius:12px;margin-top:20px}@media print{button{display:none}body{margin:0}.photo{break-inside:avoid}}@media(max-width:500px){body{margin:0;padding:20px}dl{grid-template-columns:100px minmax(0,1fr)}}</style><header><img src="${logo}" alt="lookbom"></header><h1>${escape(customerTitle)} 스타일 카드</h1><p class="tag">${statusText[card.status]||'작성 중'} · ${escape(card.id)}</p><h2>${escape(selected.name)}</h2><div class="pictures"><div><p>${escape(leftTitle)}</p><div class="photo photo--contain"><img src="${current}" alt="${escape(leftTitle)}"></div></div><div><p>${escape(rightTitle)}</p><div class="photo ${real?'photo--contain':''}"><img src="${result}" alt="${escape(rightTitle)}"></div></div></div><dl>${details}</dl><small>${notice}<br>모질은 자기 기입 정보입니다. 방문 시 디자이너와 길이·손상도·시술 이력을 함께 확인해 주세요.</small><br><button onclick="window.print()">인쇄 / PDF 저장</button></html>`;
   const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=`lookbom-${card.id}-상담카드.html`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('상담 카드 파일을 저장했어요.');
  }catch{toast('파일을 저장하지 못했어요. 다시 시도해 주세요.');}finally{button.disabled=false;button.innerHTML=icon('download',18)+'상담 카드 파일 저장';}
 })});
}
function photoForCard(card,kind='source',className='',attrs='') {return photo(kind==='source'?'card-source':kind==='result'?'card-result':kind,className,attrs,card);}
const ctx={styles,getState,setState,updateCard,consultationAction,subscribe,icon,photo,photoForCard,escape,toast,openModal,closeModal,navigateMode:renderMode,exportCard,clearDemo,getAllConsultations,getSalonConsultation,selectConsultation,startNewConsultation,updateHair,getCustomerDraft,saveCustomerDraft,rebaseCustomerDraft,dropCustomerDraft};
ctx.applyCustomerEdit=createCustomerEditor(ctx);
ai=createAI(ctx);ctx.ai=ai;
ctx.advisor=createAdvisor(ctx);
ctx.camera=createCamera(ctx);
ctx.arCamera=createARCamera(ctx);
ctx.openAR=(styleId)=>ctx.arCamera.open({styleId:styleId||ctx.getState().selectedStyle,onCapture:payload=>ai.importARResult(payload)});
ai.hydrate();
let mode='',cleanup;
function journey(){return `<aside class="journey"><p class="eyebrow">YOUR NEXT LOOK, IN BLOOM</p><h1>어떤 머리 하고 싶어?<br>이젠, <em>보여주면 되니까.</em></h1><p>막연했던 스타일을 나의 언어로.<br>룩봄에서 고르고 디자이너와 함께 완성해요.</p><div class="journey-steps"><div class="journey-step"><span class="step-icon">${icon('compass',17)}</span><div><h3>마음에 드는 스타일 발견하기</h3><p>길이와 분위기로 찾고, 나의 보관함에 담아요.</p></div></div><div class="journey-step"><span class="step-icon">${icon('face',18)}</span><div><h3>비교하고 내 조건 더하기</h3><p>내 모질과 손질 습관까지 상담에 담아요.</p></div></div><div class="journey-step"><span class="step-icon">${icon('cards',18)}</span><div><h3>한 장으로 디자이너와 이야기하기</h3><p>원하는 점과 피하고 싶은 점을 명확하게 전해요.</p></div></div></div><button class="journey-link" id="go-salon">${icon('tablet',19)}미용실 화면도 둘러보기</button><button class="journey-link journey-mobile" id="open-mobile">${icon('share',19)}휴대폰에서 열어보기</button><div class="journey-sync"><span>${icon('cards',21)}</span><div><strong id="journey-status"></strong><span id="journey-detail"></span></div></div><div class="journey-note">내 사진으로 AI 헤어 합성을 체험할 수 있어요.<br>사진과 상담 기록은 이 브라우저에서 저장·연결됩니다.<br><button id="reset-demo">사진·상담 내용을 지우고 처음부터</button></div></aside>`;}
function updateJourney(){const title=document.querySelector('#journey-status');if(!title)return;const s=getState();const selected=styles.find(x=>x.id===s.card.styleId)||styles[0];title.textContent=statusText[s.card.status]||'작성 중';document.querySelector('#journey-detail').textContent=`${selected.name} · ${s.card.sent?s.card.salon:'상담 카드를 작성해 매장에 전달해 보세요.'}`;}
function renderMode(next){
 mode=['salon','both'].includes(next)?next:'customer';cleanup?.();cleanup=null;closeModal();
 document.querySelectorAll('[data-mode]').forEach(b=>{const active=b.dataset.mode===mode;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
 history.replaceState(null,'',`#${mode}`);
 const workspace=document.querySelector('#workspace');
 if(mode==='both'){
 workspace.innerHTML=`<div class="both-view-hint">고객과 미용실이 같은 브라우저에서 연결됩니다. 위 탭에서 한 화면씩 크게 볼 수 있어요.</div><div class="both-stage"><section class="both-customer"><p class="both-label">고객 앱</p><div class="phone-app" id="customer-root" aria-label="룩봄 고객 앱"></div></section><section class="both-salon"><p class="both-label">미용실 플랫폼</p><div class="salon-stage" id="salon-root" aria-label="룩봄 미용실 플랫폼"></div></section></div>`;
 const cleanCustomer=mountCustomer(document.querySelector('#customer-root'),ctx),cleanSalon=mountSalon(document.querySelector('#salon-root'),ctx);
 cleanup=()=>{cleanCustomer?.();cleanSalon?.();};
 }else if(mode==='customer'){
 workspace.innerHTML=`<div class="customer-stage"><section class="phone-app" id="customer-root" aria-label="룩봄 고객 앱"></section>${journey()}</div>`;
 cleanup=mountCustomer(document.querySelector('#customer-root'),ctx);
 document.querySelector('#go-salon').addEventListener('click',()=>renderMode('salon'));
 document.querySelector('#open-mobile')?.addEventListener('click',openMobile);
 document.querySelector('#reset-demo').addEventListener('click',clearDemo);updateJourney();
 }else{workspace.innerHTML='<section class="salon-stage" id="salon-root" aria-label="룩봄 미용실 플랫폼"></section>';cleanup=mountSalon(document.querySelector('#salon-root'),ctx);}
 window.scrollTo({top:0});
}
subscribe(updateJourney);
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>renderMode(b.dataset.mode)));
document.querySelector('#about-demo').innerHTML=icon('info',21);
document.querySelector('#about-demo').addEventListener('click',showAbout);
window.addEventListener('hashchange',()=>{const requested=location.hash==='#salon'?'salon':location.hash==='#both'?'both':'customer';if(mode!==requested)renderMode(requested);});
renderMode(location.hash==='#salon'?'salon':location.hash==='#both'?'both':'customer');
