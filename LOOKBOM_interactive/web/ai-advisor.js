import {signInURL} from './navigation.mjs';
import {selectedHairValues} from './hair-profile.mjs';
const SIGN_IN_PATH = signInURL(globalThis.location?.pathname);
const NETWORK_MESSAGE = '서버 연결이 끊겼어요. 연결을 확인한 뒤 다시 시도해 주세요.';
const PRESETS = [
  '내 모질에 맞춰 손질이 쉬운 스타일을 추천해 주세요.',
  '레이어드컷과 단발 중 어떤 점을 비교하면 좋을까요?',
  '미용실에서 디자이너에게 확인할 질문을 정리해 주세요.'
];

function safeError(reason, fallback) {
  const message = typeof reason?.message === 'string' ? reason.message : '';
  if (reason?.name === 'TypeError' || reason?.name === 'NetworkError' || /failed to fetch|failed to load|load failed|network(?:error| request failed)/i.test(message)) return NETWORK_MESSAGE;
  return /[가-힣]/.test(message) ? message : fallback;
}

function text(value, maximum = 2000) {
  return typeof value === 'string' ? value.trim().slice(0, maximum) : '';
}

function strings(values, limit = 6, maximum = 800) {
  return Array.isArray(values) ? values.map(value => text(value, maximum)).filter(Boolean).slice(0, limit) : [];
}

function normalizeAnalysis(value, styleIds) {
  if (!value || typeof value !== 'object') throw new Error('사진 분석 결과를 읽지 못했어요. 잠시 후 다시 시도해 주세요.');
  const summary = text(value.summary, 2400);
  if (!summary) throw new Error('사진 분석 결과가 비어 있어요. 얼굴과 머리가 잘 보이는 사진으로 다시 시도해 주세요.');
  const recommendations = Array.isArray(value.recommendations) ? value.recommendations.filter(item => item && styleIds.has(item.styleId)).map(item => ({styleId:item.styleId,reason:text(item.reason,1600),caution:text(item.caution,1000)})).filter(item => item.reason).slice(0,6) : [];
  return {summary,observations:strings(value.observations,6,1000),recommendations,questions:strings(value.questions,6,1000),notice:text(value.notice,1400)};
}

/** Photo recommendations and text consultation. Results stay in this tab's memory. */
export function createAdvisor(ctx) {
  const e = ctx.escape;
  const icon = (name, size = 22) => ctx.icon(name, size);
  const styleIds = new Set(ctx.styles.map(style => style.id));
  let mode='analysis', disposed=false, busy=null, preparing=false;
  let ready=null, authenticated=null, checking=false, healthPromise=null;
  let analysisResult=null, analysisSourceFile=null, analysisPhotoURL='', analysisPreferences='', analysisConsent=false;
  let analysisError='', chatError='', healthError='';
  let messages=[], draft='', chatConsent=false, pendingMessage='';
  let chatStyleId=ctx.getState().selectedStyle || ctx.styles[0]?.id;
  let controller=null, requestVersion=0, uploadVersion=0, startedAt=0, ticker=null;

  const styleFor = id => ctx.styles.find(style => style.id===id) || ctx.styles[0];
  function isOpen() {
    const node=document.querySelector('[data-advisor-root]');
    return !!node&&(node.closest('dialog')?.open??true);
  }
  function rerender() { if(!disposed&&isOpen())render(); }
  function getAnalysis() {
    if(!analysisResult||analysisSourceFile!==sourceFile())return null;
    const value=analysisResult.analysis;
    return {...value,observations:[...value.observations],recommendations:value.recommendations.map(item=>({...item})),questions:[...value.questions]};
  }
  function getState() {
    return {busy:!!busy||preparing,operation:busy||(preparing?'photo':null),mode,ready,authenticated,checking,hasAnalysis:!!analysisResult,messageCount:messages.length};
  }
  function sourceFile() { return ctx.ai?.getSourceFile?.() || null; }
  function sourceURL() { return ctx.ai?.getSourceURL?.() || ''; }
  function elapsed() { const seconds=Math.max(0,Math.floor((performance.now()-startedAt)/1000));return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`; }
  function updateElapsed() { const node=document.querySelector('#advisor-elapsed');if(node)node.textContent=elapsed(); }

  async function checkHealth() {
    if(healthPromise)return healthPromise;
    checking=true;healthError='';
    healthPromise=(async()=>{
      try{
        const response=await fetch('/api/health',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000)});
        const data=await response.json();
        if(!response.ok)throw new Error(data?.error?.message||'AI 연결 상태를 확인하지 못했어요.');
        ready=data.ready===true;authenticated=data.authenticated===true;
      }catch(reason){
        ready=false;
        healthError=reason?.name==='TimeoutError'?'AI 연결 확인에 시간이 걸리고 있어요. 잠시 후 다시 확인해 주세요.':safeError(reason,'AI 연결 상태를 확인하지 못했어요.');
      }finally{checking=false;healthPromise=null;rerender();}
      return ready&&authenticated;
    })();
    return healthPromise;
  }

  function connectionHTML() {
    if(checking)return `<div class="ad-connection" role="status"><span class="ad-spinner"></span><span>AI 연결을 확인하고 있어요.</span></div>`;
    if(authenticated===false)return `<div class="ad-signin"><span>${icon('user',22)}</span><div><strong>AI 기능은 로그인 후 이용할 수 있어요.</strong><p>사진 분석과 상담 요청은 로그인한 사용자만 보낼 수 있습니다.</p><a class="btn btn-primary" href="${SIGN_IN_PATH}" target="_top">ChatGPT로 로그인</a></div></div>`;
    if(ready===false||healthError)return `<div class="ad-connection ad-connection-error"><span>${icon('info',18)}</span><div><p>${e(healthError||'AI 연결 설정을 마무리 중이에요.')}</p><button class="ad-text-button" type="button" data-advisor="health">다시 확인</button></div></div>`;
    if(ready&&authenticated)return `<div class="ad-connection ad-connection-ready">${icon('check-circle',17)}<span>AI ${mode==='analysis'?'사진 분석':'헤어 상담'} 연결됨</span></div>`;
    return '';
  }

  function progressHTML(label) {
    return `<div class="ad-progress" role="status"><div><span class="ad-spinner"></span><strong>${label}</strong><span id="advisor-elapsed">${elapsed()}</span></div><div class="ad-progress-track"><span></span></div><p>요청을 처리하고 있어요. 브라우저 탭은 열어두세요.</p><button class="ad-text-button" type="button" data-advisor="cancel">응답 대기 종료</button></div>`;
  }

  function errorHTML(message) {
    return message?`<div class="ad-error" role="alert">${icon('info',18)}<p>${e(message)}</p></div>`:'';
  }

  function analysisFormHTML() {
    const photo=sourceURL();
    const noRequest=busy||preparing||!ready||!authenticated||!sourceFile()||!analysisConsent;
    const hair=selectedHairValues(ctx.getState().hair);
    return `<div class="ad-analysis-input"><div class="ad-photo" data-advisor-drop>${photo?`<img src="${e(photo)}" alt="스타일 분석에 사용할 내 원본 사진"><span class="ad-photo-tag">내 원본 사진</span>`:`<div class="ad-photo-empty">${icon('face',37)}<strong>내 사진에서 시작해요.</strong><p>얼굴과 머리 전체가 보이는<br>정면 사진을 골라주세요.</p></div>`}<input id="advisor-photo" type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="${photo?'ad-photo-change':'btn btn-primary'}" type="button" data-advisor="photo" ${busy||preparing?'disabled':''}>${icon(photo?'edit':'plus',18)}${photo?'사진 바꾸기':'사진 선택'}</button></div><button type="button" class="btn btn-secondary ad-camera-launch" data-advisor="camera" ${busy||preparing?'disabled':''}>${icon('camera',18)}카메라로 촬영하기</button><p class="ad-photo-help">JPG · PNG · WebP, 최대 15MB<br>선택할 때는 전송하지 않고 이 브라우저에 준비해요.</p><label class="ad-field">원하는 분위기와 평소 습관<textarea id="advisor-preferences" maxlength="800" rows="4" placeholder="예: 묶을 수 있는 길이, 차분한 분위기. 아침에는 드라이를 10분 정도 해요." ${busy?'disabled':''}>${e(analysisPreferences)}</textarea><span class="ad-count"><span id="advisor-preference-count">${analysisPreferences.length}</span> / 800</span></label><div class="ad-hair-context">${icon('cards',18)}<div><strong>내가 기록한 모질</strong><span>${e(hair.texture||'미기록')} · ${e(hair.thickness||'미기록')} 굵기 · 손질 ${e(hair.time||'미기록')}</span></div></div>${connectionHTML()}${preparing?'<div class="ad-preparing" role="status"><span class="ad-spinner"></span>사진을 준비하고 있어요.</div>':''}${busy==='analysis'?progressHTML('사진을 보고 스타일을 찾고 있어요.'):`<label class="ad-consent"><input id="advisor-analysis-consent" type="checkbox" ${analysisConsent?'checked':''}><span>사진과 입력 내용을 OpenAI에 전송해 분석하는 데 동의합니다.</span></label><p class="ad-privacy">본인 또는 허락받은 사진만 이용해 주세요. 분석 버튼을 누를 때 사진과 기록한 모질·희망 사항을 OpenAI로 전송합니다.</p><button class="btn btn-primary ad-full" type="button" data-advisor="analyze" ${noRequest?'disabled':''}>${icon('sparkles',19)}${analysisResult?'이 사진으로 다시 분석':'내 사진 분석하고 추천받기'}</button><p class="ad-fee">요청 시 연결한 OpenAI API 사용료가 발생합니다.</p>`}${errorHTML(analysisError)}</div>`;
  }

  function recommendationHTML(item) {
    const style=styleFor(item.styleId);
    return `<article class="ad-recommendation"><div class="ad-recommendation-image"><img src="./assets/style-${e(style.id)}.webp" alt="${e(style.name)} 스타일 참고 사진" data-advisor-reference></div><div class="ad-recommendation-copy"><span class="ad-recommendation-kind">${e(style.category)} · ${e(style.length)}</span><h4>${e(style.name)}</h4><p>${e(item.reason)}</p>${item.caution?`<div class="ad-style-caution"><span>상담할 때 확인</span><p>${e(item.caution)}</p></div>`:''}<button class="btn btn-secondary ad-full" type="button" data-advisor-style="${e(style.id)}" ${busy?'disabled':''}>이 스타일 합성</button></div></article>`;
  }

  function analysisResultHTML() {
    if(!analysisResult)return `<div class="ad-analysis-empty"><span>${icon('sparkles',35)}</span><h3>나를 보고 고르는<br>다음 스타일.</h3><p>사진과 희망 사항을 보내면<br>관찰한 특징, 추천 이유와<br>디자이너에게 확인할 점을 정리해요.</p><div>${icon('info',17)}<p>실제 분석 결과가 준비되면 여기에 표시됩니다.</p></div></div>`;
    const result=analysisResult.analysis;
    return `<div class="ad-analysis-result"><div class="ad-result-top"><span class="ad-overline">YOUR PERSONAL HAIR GUIDE</span><button class="ad-text-button" type="button" data-advisor="clear-analysis" ${busy?'disabled':''}>분석 결과 지우기</button></div><div class="ad-summary"><span class="ad-summary-symbol">${icon('face',27)}</span><div><h3>내 사진으로 본 스타일 힌트</h3><p>${e(result.summary)}</p></div></div>${analysisPhotoURL?`<div class="ad-analyzed-photo"><img src="${e(analysisPhotoURL)}" alt="이 분석에 사용한 원본 사진"><span>이 분석에 사용한 사진</span></div>`:''}${result.observations.length?`<section class="ad-result-section"><h3>사진에서 관찰한 점</h3><ul class="ad-observations">${result.observations.map(value=>`<li>${e(value)}</li>`).join('')}</ul></section>`:''}${result.recommendations.length?`<section class="ad-result-section"><div class="ad-section-title"><h3>이런 스타일을 추천해요.</h3><span>${result.recommendations.length} styles</span></div><div class="ad-recommendations">${result.recommendations.map(recommendationHTML).join('')}</div></section>`:''}${result.questions.length?`<section class="ad-questions"><h3>디자이너와 함께 확인해 주세요.</h3><ul>${result.questions.map(value=>`<li>${e(value)}</li>`).join('')}</ul></section>`:''}<p class="ad-result-notice">${e(result.notice||'사진 분석은 상담을 돕는 참고 정보예요. 실제 모질·손상도와 시술 가능 범위는 디자이너와 확인해 주세요.')}</p><button class="btn btn-lilac ad-full" type="button" data-advisor="apply-analysis" ${busy?'disabled':''}>${icon('cards',18)}분석 메모를 상담 카드에 담기</button><p class="ad-session-note">분석 결과는 현재 탭에서만 보관돼요. 필요한 내용은 상담 카드에 담아두세요.</p></div>`;
  }

  function analysisHTML() {
    return `<div class="ad-analysis-grid">${analysisFormHTML()}${analysisResultHTML()}</div>`;
  }

  function chatHTML() {
    const selected=styleFor(chatStyleId),hair=selectedHairValues(ctx.getState().hair);
    return `<div class="ad-chat-layout"><aside class="ad-chat-context"><div class="ad-chat-symbol">${icon('cards',28)}</div><h3>어떤 머리가<br>궁금하세요?</h3><p>선택한 스타일과 직접 기록한 모질을 바탕으로 헤어 고민을 이야기해 보세요.</p><label class="ad-field">상담할 스타일<select id="advisor-chat-style" ${busy?'disabled':''}>${ctx.styles.map(style=>`<option value="${e(style.id)}" ${style.id===selected.id?'selected':''}>${e(style.name)}</option>`).join('')}</select></label><div class="ad-hair-context">${icon('face',19)}<div><strong>내 모질 기록</strong><span>${e(hair.texture||'미기록')} · ${e(hair.thickness||'미기록')} 굵기<br>손질 ${e(hair.time||'미기록')}</span></div></div><div class="ad-presets"><strong>이런 질문도 좋아요.</strong>${PRESETS.map((value,index)=>`<button type="button" data-advisor-preset="${index}" ${busy?'disabled':''}>${e(value)}</button>`).join('')}</div><p class="ad-chat-note">이 상담에는 대화 내용과 모질 기록만 전송합니다. 사진이 필요하면 ‘사진 분석’을 이용해 주세요.</p></aside><section class="ad-chat-main" aria-label="AI 헤어 상담 대화"><div class="ad-chat-top"><div><span class="ad-overline">LOOKBOM AI CONSULTATION</span><h3>나의 헤어 상담</h3></div><button class="ad-text-button" type="button" data-advisor="clear-chat" ${busy?'disabled':''}>대화 지우기</button></div><div class="ad-message-list" id="advisor-message-list" role="log" aria-live="polite" aria-relevant="additions text">${messages.length?messages.map(message=>`<div class="ad-message ad-message-${message.role}"><span class="ad-message-who">${message.role==='user'?'나':'룩봄 AI'}</span><p>${e(message.content)}</p></div>`).join(''):`<div class="ad-chat-empty">${icon('send',30)}<h4>한 가지 고민부터<br>편하게 물어보세요.</h4><p>모발 길이, 손질 습관, 원하는 분위기를 함께 적으면<br>더 구체적으로 이야기할 수 있어요.</p></div>`}${pendingMessage?`<div class="ad-message ad-message-user ad-pending-message"><span class="ad-message-who">나</span><p>${e(pendingMessage)}</p></div>`:''}${busy==='consult'?'<div class="ad-chat-thinking" role="status"><span class="ad-spinner"></span><span>답변을 정리하고 있어요.</span><span id="advisor-elapsed">'+elapsed()+'</span></div>':''}</div><div class="ad-chat-compose">${connectionHTML()}${errorHTML(chatError)}<form id="advisor-chat-form"><label class="ad-sr-only" for="advisor-chat-input">AI 헤어 상담 질문</label><textarea id="advisor-chat-input" maxlength="2000" rows="3" placeholder="예: 지금 반곱슬인데, 아침 손질이 쉬운 단발이 가능할까요?" ${busy?'disabled':''}>${e(draft)}</textarea><div class="ad-compose-bottom"><span><span id="advisor-chat-count">${draft.length}</span> / 2000</span>${busy==='consult'?'<button class="btn btn-secondary" type="button" data-advisor="cancel">응답 대기 종료</button>':`<button class="btn btn-primary" type="submit" id="advisor-chat-send" ${busy||!ready||!authenticated||!chatConsent||!draft.trim()?'disabled':''}>${icon('send',18)}질문 보내기</button>`}</div></form><label class="ad-consent ad-chat-consent"><input id="advisor-chat-consent" type="checkbox" ${chatConsent?'checked':''} ${busy?'disabled':''}><span>대화와 모질 기록을 OpenAI에 전송하는 데 동의합니다.</span></label><p class="ad-chat-disclaimer">AI 답변은 상담 참고용이며, 실제 모질·손상도와 시술 가능 여부는 디자이너와 확인해 주세요. 요청 시 API 사용료가 발생하며 대화는 현재 탭에서만 보관됩니다.</p></div></section></div>`;
  }

  function render() {
    if(disposed)return;
    const title=mode==='analysis'?'내 사진을 보고,<br>나의 스타일을 찾아요.':'미용실에 가기 전,<br>궁금한 것부터 물어봐요.';
    ctx.openModal(`<section class="ad-modal" data-advisor-root aria-labelledby="advisor-heading"><header class="ad-heading"><span class="ad-overline">LOOKBOM · PERSONAL HAIR ADVISOR</span><h2 id="advisor-heading">${title}</h2><p>${mode==='analysis'?'사진과 희망 사항을 바탕으로 스타일의 방향을 함께 찾아요.':'혼자 고민했던 머리 이야기를, 룩봄 AI와 먼저 정리해 보세요.'}</p></header><nav class="ad-mode-tabs" aria-label="AI 상담 기능"><button type="button" data-advisor-mode="analysis" class="${mode==='analysis'?'active':''}" aria-pressed="${mode==='analysis'}" ${busy?'disabled':''}>${icon('face',19)}사진 분석</button><button type="button" data-advisor-mode="consult" class="${mode==='consult'?'active':''}" aria-pressed="${mode==='consult'}" ${busy?'disabled':''}>${icon('cards',19)}AI 헤어 상담</button></nav>${mode==='analysis'?analysisHTML():chatHTML()}</section>`,{wide:true,onMount:bind});
  }

  function refreshButtons(host) {
    const analysisButton=host.querySelector('[data-advisor="analyze"]');
    if(analysisButton)analysisButton.disabled=!!(busy||preparing||!ready||!authenticated||!sourceFile()||!analysisConsent);
    const sendButton=host.querySelector('#advisor-chat-send');
    if(sendButton)sendButton.disabled=!!(busy||!ready||!authenticated||!chatConsent||!draft.trim());
  }

  async function choosePhoto(file) {
    if(!file||busy||preparing)return;
    const version=++uploadVersion;preparing=true;analysisError='';rerender();
    try{
      if(!ctx.ai?.setSourceFile)throw new Error('사진 준비 기능을 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.');
      await ctx.ai.setSourceFile(file);
      if(disposed||version!==uploadVersion)return;
      clearAnalysis();analysisConsent=false;
    }catch(reason){if(version===uploadVersion)analysisError=safeError(reason,'사진을 준비하지 못했어요.');}
    finally{if(version===uploadVersion){preparing=false;rerender();}}
  }

  function bind(container) {
    // The shared modal container survives renders; bind only to this new section.
    const host=container.querySelector('[data-advisor-root]');if(!host)return;
    host.addEventListener('click',event=>{
      const button=event.target.closest('[data-advisor],[data-advisor-mode],[data-advisor-style],[data-advisor-preset]');if(!button)return;
      if(button.dataset.advisorMode&&!busy){mode=button.dataset.advisorMode;render();return;}
      if(button.dataset.advisorStyle&&!busy){ctx.ai?.open({styleId:button.dataset.advisorStyle,referenceMode:'catalog'});return;}
      if(button.dataset.advisorPreset!==undefined&&!busy){draft=PRESETS[Number(button.dataset.advisorPreset)]||'';render();document.querySelector('#advisor-chat-input')?.focus();return;}
      const action=button.dataset.advisor;
      if(action==='camera'&&!busy&&!preparing&&ctx.camera)ctx.camera.open({onCapture:async file=>{await choosePhoto(file);open('analysis');},onCancel:()=>open('analysis')});
      if(action==='photo'&&!busy&&!preparing)host.querySelector('#advisor-photo')?.click();
      if(action==='health')checkHealth();
      if(action==='analyze')analyze();
      if(action==='cancel')controller?.abort();
      if(action==='clear-analysis'&&!busy){clearAnalysis();render();ctx.toast('현재 탭의 사진 분석 결과를 지웠어요.');}
      if(action==='clear-chat'&&!busy){messages=[];draft='';chatConsent=false;chatError='';render();ctx.toast('현재 탭의 AI 대화를 지웠어요.');}
      if(action==='apply-analysis')applyAnalysis();
    });
    host.addEventListener('input',event=>{
      if(event.target.id==='advisor-preferences'){analysisPreferences=event.target.value.slice(0,800);const count=host.querySelector('#advisor-preference-count');if(count)count.textContent=analysisPreferences.length;}
      if(event.target.id==='advisor-chat-input'){draft=event.target.value.slice(0,2000);const count=host.querySelector('#advisor-chat-count');if(count)count.textContent=draft.length;refreshButtons(host);}
    });
    host.addEventListener('change',event=>{
      if(event.target.id==='advisor-photo')choosePhoto(event.target.files?.[0]);
      if(event.target.id==='advisor-analysis-consent'){analysisConsent=event.target.checked;refreshButtons(host);}
      if(event.target.id==='advisor-chat-consent'){chatConsent=event.target.checked;refreshButtons(host);}
      if(event.target.id==='advisor-chat-style'&&!busy)chatStyleId=event.target.value;
    });
    host.addEventListener('submit',event=>{if(event.target.id==='advisor-chat-form'){event.preventDefault();consult();}});
    const drop=host.querySelector('[data-advisor-drop]');
    drop?.addEventListener('dragover',event=>{event.preventDefault();if(!busy&&!preparing)drop.classList.add('is-dragging');});
    drop?.addEventListener('dragleave',()=>drop.classList.remove('is-dragging'));
    drop?.addEventListener('drop',event=>{event.preventDefault();drop.classList.remove('is-dragging');if(!busy&&!preparing)choosePhoto(event.dataTransfer.files[0]);});
    host.querySelectorAll('[data-advisor-reference]').forEach(image=>image.addEventListener('error',()=>{image.hidden=true;},{once:true}));
    const list=host.querySelector('#advisor-message-list');if(list)list.scrollTop=list.scrollHeight;
  }

  async function responseJSON(response) {
    let data;
    try{data=await response.json();}catch{
      if(response.status===401){authenticated=false;throw new Error('로그인 상태를 확인해 주세요. ChatGPT로 로그인한 뒤 다시 이용할 수 있어요.');}
      throw new Error('서버 응답을 읽지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
    if(!response.ok){if(response.status===401)authenticated=false;throw new Error(data?.error?.message||'요청을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.');}
    return data;
  }

  function begin(kind) {
    busy=kind;controller=new AbortController();startedAt=performance.now();
    clearInterval(ticker);ticker=setInterval(updateElapsed,1000);
    const version=++requestVersion,current=controller;
    const timeout=setTimeout(()=>current.abort(),kind==='analysis'?100000:75000);
    rerender();return{version,current,timeout};
  }

  function finish(operation) {
    clearTimeout(operation.timeout);
    if(operation.version!==requestVersion)return;
    clearInterval(ticker);ticker=null;busy=null;controller=null;pendingMessage='';rerender();
  }

  function operationError(reason,operation,fallback) {
    return operation.current.signal.aborted?'응답 대기를 종료했어요. 서버에서 계속 처리될 수 있고 API 사용료가 발생했을 수 있어요. 바로 다시 보내면 중복 요청이 될 수 있습니다.':safeError(reason,fallback);
  }

  async function analyze() {
    const photo=sourceFile();
    if(disposed||busy||preparing||!ready||!authenticated||!photo||!analysisConsent)return;
    analysisError='';const preferences=analysisPreferences.trim();
    const operation=begin('analysis');
    try{
      const body=new FormData();body.append('photo',photo,'lookbom-analysis.jpg');body.append('hair',JSON.stringify(selectedHairValues(ctx.getState().hair)));body.append('preferences',preferences);
      const data=await responseJSON(await fetch('/api/analyze',{method:'POST',body,credentials:'same-origin',signal:operation.current.signal}));
      const analysis=normalizeAnalysis(data.analysis,styleIds);
      if(disposed||operation.version!==requestVersion)return;
      if(analysisPhotoURL)URL.revokeObjectURL(analysisPhotoURL);
      analysisPhotoURL=URL.createObjectURL(photo);analysisSourceFile=photo;
      analysisResult={analysis,model:text(data.model,150),requestId:text(data.requestId,150),createdAt:text(data.createdAt,100),preferences};
      analysisConsent=false;ctx.toast('내 사진을 바탕으로 스타일 추천을 정리했어요.');
    }catch(reason){if(!disposed&&operation.version===requestVersion)analysisError=operationError(reason,operation,'사진 분석을 완료하지 못했어요.');}
    finally{finish(operation);}
  }

  async function consult() {
    const question=draft.trim();
    if(disposed||busy||!ready||!authenticated||!chatConsent||!question)return;
    chatError='';pendingMessage=question;
    const history=[...messages.map(message=>({role:message.role,content:message.content.slice(0,2000)})),{role:'user',content:question}].slice(-10);
    while(history.length>1&&history.reduce((total,message)=>total+message.content.length,0)>8000)history.shift();
    const styleId=styleFor(chatStyleId).id;
    const operation=begin('consult');
    try{
      const data=await responseJSON(await fetch('/api/consult',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:history,styleId,hair:selectedHairValues(ctx.getState().hair)}),credentials:'same-origin',signal:operation.current.signal}));
      const reply=text(data.reply,6000);if(!reply)throw new Error('AI 답변이 비어 있어요. 잠시 후 다시 질문해 주세요.');
      if(disposed||operation.version!==requestVersion)return;
      messages=[...messages,{role:'user',content:question},{role:'assistant',content:reply}].slice(-40);
      draft='';
      if(!isOpen())ctx.toast('AI 헤어 상담 답변이 도착했어요.');
    }catch(reason){if(!disposed&&operation.version===requestVersion)chatError=operationError(reason,operation,'AI 상담 답변을 받지 못했어요.');}
    finally{finish(operation);}
  }

  function applyAnalysis() {
    if(!analysisResult||busy)return;
    const summary=analysisResult.analysis.summary.replace(/\s+/g,' ').trim();
    const existing=String(ctx.getState().card?.clientNote||'').trim();
    const marker='AI 사진 분석: ';
    if(existing.includes(marker+summary.slice(0,40))){ctx.toast('이 분석 메모가 이미 상담 카드에 담겨 있어요.');return;}
    const available=200-(existing?existing.length+1:0);
    if(available<=marker.length+12){ctx.toast('상담 카드의 추가 요청이 가득 차 있어요. 내용을 조금 줄인 뒤 담아주세요.');return;}
    const room=available-marker.length;
    const snippet=summary.length>room?summary.slice(0,room-1)+'…':summary;
    const patch={clientNote:[existing,marker+snippet].filter(Boolean).join('\n')};
    const applied=()=>ctx.toast('분석 요약을 상담 카드의 추가 요청에 담았어요.');
    if(ctx.applyCustomerEdit){ctx.applyCustomerEdit(patch,{onApplied:applied});return;}
    if(ctx.consultationAction)ctx.consultationAction('edit',patch);else ctx.updateCard(patch);
    applied();
  }

  function clearAnalysis() {
    if(analysisPhotoURL)URL.revokeObjectURL(analysisPhotoURL);
    analysisPhotoURL='';analysisSourceFile=null;analysisResult=null;analysisError='';analysisConsent=false;
  }

  function clear() {
    if(busy||preparing)return false;
    requestVersion++;uploadVersion++;controller?.abort();controller=null;busy=null;preparing=false;
    clearInterval(ticker);ticker=null;pendingMessage='';
    clearAnalysis();analysisPreferences='';messages=[];draft='';chatConsent=false;chatError='';
    rerender();
    return true;
  }

  function open(next='analysis') {
    if(disposed)return;
    if(analysisResult&&analysisSourceFile!==sourceFile())clearAnalysis();
    if(!busy){mode=next==='consult'?'consult':'analysis';chatStyleId=styleFor(ctx.getState().selectedStyle).id;}
    render();checkHealth();
  }

  function dispose() {
    disposed=true;requestVersion++;uploadVersion++;controller?.abort();clearInterval(ticker);
    if(analysisPhotoURL)URL.revokeObjectURL(analysisPhotoURL);
    analysisPhotoURL='';analysisResult=null;messages=[];
  }

  return {open,dispose,getAnalysis,getState,clear};
}
