import {isRealtimeHair} from './media-kind.mjs';
import {createSearchInputController} from './search-input.mjs';

export function mountCustomer(root, ctx) {
  const e = ctx.escape;
  const ico = (name, size = 22) => ctx.icon(name, size);
  let page = 'discover';
  let category = '추천';
  let query = '';
  let filters = { length: '전체', bangs: '전체', care: '전체', mood: '전체' };
  let compare = false;
  let compareValue = 50;
  let adjustment = '스타일';
  let tone = '내추럴';
  let bangs = '기본';
  let cardDraft = null;
  let disposed = false;
  let lastCardAIId = ctx.getState().card.aiResultId || null;
  let lastAIResultId = ctx.ai?.getState().currentResultId || null;
  let lastAISelectionKey = `${lastAIResultId || ''}|${ctx.getState().selectedStyle}`;
  let pendingRefresh = false;
  let pendingCardNavigation = false;
  let photoBusy = false;
  let pointerAction = false, pendingSearchResults = false, searchComposing = false;
  const searchInput = createSearchInputController({
    onQuery:value=>{query=value;},
    onResults:value=>{if(!disposed&&page==='discover'&&value===query)refreshSearchResults();},
  });
  const style = (id) => ctx.styles.find(s => s.id === id) || ctx.styles[0];
  const current = () => style(ctx.getState().selectedStyle);
  const img = (id, klass = '', attrs = '') => ctx.photo(id, `c-portrait ${klass}`, attrs);
  const statuses = {draft: '디자이너 확인 전', pending: '미용실 검토 대기', proposed: '디자이너 제안 도착', confirmed: '상담 내용 확정', completed: '시술 완료'};
  const hair = () => ctx.getState().hair;
  const resultLabel = record => isRealtimeHair(record)?'헤어 체험 사진':'AI 합성 결과';
  const statusBadge = (card) => `<span class="c-status c-status-${e(card.status || 'draft')}">${ico(card.status === 'confirmed' || card.status === 'completed' ? 'check' : 'cards', 14)}${statuses[card.status] || statuses.draft}</span>`;
  const hasCardPhoto = card => !!ctx.ai?.getCardSourceURL?.(card);
  const hairSummary = h => `${h.texture} · ${h.thickness} 굵기 · 모량 ${h.density} · 손상 ${h.damage}`;

  function act(action, payload = {}) {
    try {ctx.consultationAction(action,payload);return true;}
    catch(error){ctx.toast(error?.message||'상담 상태를 변경하지 못했어요.');return false;}
  }

  function serviceRecord(card) {
    const record=card.serviceRecord;
    if(card.status!=='completed'||!record)return '';
    return `<section class="c-service-record"><span class="c-overline">MY VISIT RECORD</span><h3>시술을 마친 뒤</h3><dl>${[['시술 내용',record.services],['완성 스타일 메모',record.resultNote],['다음 방문 제안',record.nextVisit]].filter(([,value])=>value).map(([label,value])=>`<div><dt>${label}</dt><dd>${e(value)}</dd></div>`).join('')}</dl>${!record.services&&!record.resultNote&&!record.nextVisit?'<p>매장에서 남긴 기록이 아직 없어요.</p>':''}</section>`;
  }

  function proposalSection(card) {
    const proposal=card.proposal;
    if(!proposal&& !card.designerNote)return '';
    const proposedStyle=proposal?style(proposal.styleId):null;
    const canReply=card.status==='proposed'&&proposal;
    return `<section class="c-designer-note"><span>${ico('cards',18)}디자이너의 답장</span>${proposedStyle?`<div class="c-proposal-pair"><figure><div>${img(card.styleId)}</div><figcaption>내가 고른 머리<strong>${e(style(card.styleId).name)}</strong></figcaption></figure><figure><div>${img(proposedStyle.id)}</div><figcaption>함께 확인할 제안<strong>${e(proposedStyle.name)}</strong></figcaption></figure></div>`:''}<p>${e(proposal?.note||card.designerNote||'고른 스타일로 진행할 수 있어요. 내용을 확인해 주세요.')}</p>${canReply?`<div class="c-proposal-actions"><button class="btn btn-primary" data-c="accept">이 내용에 동의하고 확정</button><button class="btn btn-secondary" data-c="keep-original">처음 고른 머리로 다시 요청</button><button class="c-text-btn" data-c="ask-designer">디자이너에게 질문하기</button></div><small>확정 후 내용을 바꾸면 서로 다시 확인해요.</small>`:''}</section>`;
  }

  function askDesigner() {
    ctx.openModal(`<div class="c-modal c-question-modal"><span class="c-overline">TALK ABOUT YOUR LOOK</span><h2>궁금한 점을 남겨주세요</h2><form id="c-question-form"><label class="c-field-label">디자이너에게 물어볼 말<textarea class="field" name="question" rows="4" maxlength="200" required placeholder="예: 제안한 길이도 묶을 수 있나요?"></textarea></label><p class="c-control-note">같은 브라우저의 매장 화면에 질문이 반영돼요.</p><button class="btn btn-primary c-full" type="submit">질문 보내기</button></form></div>`,{onMount:el=>el.querySelector('#c-question-form').addEventListener('submit',ev=>{ev.preventDefault();const note=new FormData(ev.currentTarget).get('question')?.trim();if(!note)return;if(act('ask',{note})){cardDraft=null;ctx.closeModal();ctx.toast('질문을 매장 화면에 남겼어요.');render();}})});
  }

  function activeAIResult() {
    const id = ctx.ai?.getState().currentResultId;
    const record = id ? ctx.ai.getResult(id) : null;
    return record && record.id === id && record.styleId === current().id && ctx.ai.getResultURL(id) && ctx.ai.getSourceURL(id) ? record : null;
  }

  function cardAIResult(card = ctx.getState().card) {
    const record = card.aiResultId ? ctx.ai?.getResult(card.aiResultId) : null;
    return record && record.id === card.aiResultId && record.styleId === card.styleId && card.aiSourceId === record.id && ctx.ai.getResultURL(record.id) && ctx.ai.getSourceURL(record.id) ? record : null;
  }

  function resultOptionsChanged(record) {
    return !!record && ((record.bangs || '기본') !== bangs || (record.tone || '내추럴') !== tone);
  }

  function resultSourcePhoto(record) {
    // Each saved preview retains its own source, even after another photo is uploaded.
    const url = ctx.ai.getSourceURL(record.id);
    return `<div class="portrait portrait--contain c-portrait" role="img" aria-label="${isRealtimeHair(record)?'헤어 체험 사진의 내 원본':'이 AI 결과에 사용한 내 원본 사진'}"><img class="portrait-image" src="${e(url)}" alt="" aria-hidden="true"></div>`;
  }

  function openAI() {
    if (!ctx.ai) return ctx.toast('AI 합성 기능을 준비하고 있어요. 잠시 후 다시 열어주세요.');
    ctx.ai.open({styleId:current().id, bangs, tone});
  }

  const initialAIResult = ctx.ai?.getResult(lastAIResultId);
  if (initialAIResult?.styleId === current().id) {
    bangs = initialAIResult.bangs || '기본';
    tone = initialAIResult.tone || '내추럴';
  }

  function logoHeader() {
    return `<header class="c-header"><img class="c-logo" src="assets/logo-english.png" alt="lookbom"><div class="c-header-actions"><button class="icon-btn" data-c="focus-search" aria-label="스타일 검색">${ico('search',24)}</button><button class="icon-btn" data-c="page" data-page="saved" aria-label="보관한 스타일">${ico('bookmark',24)}</button></div></header>`;
  }

  function header(title, action = '') {
    return `<header class="c-header c-header-center"><button class="icon-btn" data-c="page" data-page="discover" aria-label="발견으로 돌아가기">${ico('arrow-left',23)}</button><h1>${title}</h1>${action || '<span class="c-header-spacer"></span>'}</header>`;
  }

  function nav() {
    return `<nav class="c-bottom-nav" aria-label="고객 앱 메뉴">${[['discover','compass','발견'],['tryon','face','내 얼굴로'],['card','cards','상담 카드'],['saved','bookmark','보관함']].map(([id, icon, label])=>`<button class="c-nav-btn ${page===id?'is-active':''}" data-c="page" data-page="${id}" aria-label="${label}" ${page===id?'aria-current="page"':''}>${ico(icon,26)}${id==='card' && ctx.getState().card.status==='proposed'?'<span class="c-unread"></span>':''}</button>`).join('')}</nav>`;
  }

  function cardTile(s) {
    const saved = ctx.getState().saved.includes(s.id);
    return `<article class="c-style-tile"><button class="c-image-button" data-c="detail" data-id="${e(s.id)}" aria-label="${e(s.name)} 자세히 보기">${img(s.id)}${s.id==='layered'?'<span class="c-photo-label">지금 많이 보는</span>':''}</button><button class="c-tile-save ${saved?'is-saved':''}" data-c="save" data-id="${e(s.id)}" aria-label="${e(s.name)} ${saved?'보관 취소':'보관'}" aria-pressed="${saved}">${ico('bookmark',20)}</button><button class="c-tile-text" data-c="detail" data-id="${e(s.id)}"><h3>${e(s.name)}</h3><p>${e(s.length)} · ${e(s.care)} 손질</p></button></article>`;
  }

  function filtered() {
    return ctx.styles.filter(s => {
      const text = `${s.name} ${s.category} ${s.length} ${s.bangs} ${s.mood} ${(s.tags||[]).join(' ')}`.toLowerCase();
      return (!query || text.includes(query.toLowerCase())) && (category==='추천'|| (category==='남성'?s.gender==='남성':s.category===category)) && Object.entries(filters).every(([k,v])=>v==='전체' || String(s[k]||'').includes(v));
    });
  }

  function aiFeatures(){
    return `<section class="c-ai-studio" aria-label="룩봄 AI 스튜디오"><div class="c-ai-studio-heading"><span>LOOKBOM AI</span><strong>나에게 맞는 머리, 함께 찾아요.</strong></div><button class="c-ai-feature-main" data-c="ar-camera">${ico('camera',24)}<span><strong>실시간 헤어 카메라</strong><small>내 얼굴을 보며 헤어스타일을 체험해요.<br>기본 카메라는 로그인·API 키 없이, 사진 AI는 별도로 이용해요.</small></span>${ico('plus',19)}</button><button class="c-ai-gallery" data-c="ai-analysis">저장된 사진으로 분석·추천받기</button><div class="c-ai-feature-row"><button data-c="ai-custom">${ico('image',19)}참고 사진으로 합성</button><button data-c="ai-consult">${ico('cards',19)}AI 헤어 상담</button></div></section>`;
  }

  function discoveryResults() {
    const list=filtered();
    return `<div class="c-section-heading"><div><span class="c-overline">FIND YOUR NEXT LOOK</span><h2>${query?'찾고 있던 스타일':category==='추천'?'새로운 나를 발견하는 순간':`${category} 스타일 모아보기`}</h2></div><span class="c-count">${list.length} styles</span></div><div class="c-style-grid">${list.length?list.map(cardTile).join(''):`<div class="c-empty">${ico('search',32)}<h3>다른 스타일도 찾아볼까요?</h3><p>검색어나 필터를 조금 바꿔보세요.</p><button class="btn btn-secondary" data-c="reset-filters">전체 스타일 보기</button></div>`}</div>`;
  }

  function discover() {
    const count = Object.values(filters).filter(v=>v!=='전체').length;
    return `${logoHeader()}<div class="c-scroll"><div class="c-search-wrap"><label class="c-search">${ico('search',21)}<input id="c-search" type="search" placeholder="레이어드컷, 묶이는 단발" value="${e(query)}" aria-label="원하는 헤어스타일 검색"></label><button class="c-search-filter" data-c="filters" aria-label="스타일 필터 ${count}개 선택">${ico('sliders',22)}${count?`<b>${count}</b>`:''}</button></div><div class="c-categories" role="tablist" aria-label="스타일 분류">${['추천','커트','펌','컬러','남성'].map(c=>`<button role="tab" aria-selected="${category===c}" class="${category===c?'is-active':''}" data-c="category" data-value="${c}">${c}</button>`).join('')}</div><div class="c-filter-row">${[['length','길이'],['bangs','앞머리'],['care','손질'],['mood','분위기']].map(([key,label])=>`<button class="c-filter-chip ${filters[key]!=='전체'?'is-selected':''}" data-c="filters" data-key="${key}">${filters[key]==='전체'?label:e(filters[key])}${ico('chevron',14)}</button>`).join('')}</div>${aiFeatures()}<div data-c-search-results>${discoveryResults()}</div><div class="c-small-banner"><span class="c-banner-symbol">${ico('face',27)}</span><div><b>사진으로 보는 것과 나에게 하는 건 다르니까</b><p>내 모질을 기록하고 상담을 준비해보세요.</p></div><button class="icon-btn" data-c="hair" aria-label="내 모질 기록">${ico('plus',20)}</button></div><div class="c-bottom-space"></div></div>`;
  }

  function detail(id) {
    const s = style(id);
    const saved = ctx.getState().saved.includes(s.id);
    ctx.openModal(`<div class="c-modal c-detail"><div class="c-detail-photo">${img(s.id)}</div><div class="c-detail-body"><span class="c-overline">LOOKBOM STYLE EDIT</span><h2>${e(s.name)}</h2><p class="c-detail-description">${e(s.description || '내가 원하는 분위기를 찾고, 디자이너와 함께 완성해보세요.')}</p><div class="c-tag-row">${[s.length,s.mood,`${s.care} 손질`,...(s.tags||[]).slice(0,1)].map(t=>`<span>${e(t)}</span>`).join('')}</div><div class="c-detail-tip">${ico('face',20)}<p>같은 스타일도 모질과 현재 길이에 따라 달라요.<br>미용실에서 디자이너와 한 번 더 확인해보세요.</p></div><div class="c-detail-buttons"><button class="btn btn-secondary" data-modal-save aria-label="${saved?'보관 취소':'스타일 보관'}">${ico('bookmark',21)}${saved?'보관됨':'보관'}</button><button class="btn btn-primary" data-modal-try>이 스타일로 체험</button></div></div></div>`, {onMount: (el) => {
      const scope = el?.querySelector ? el : document;
      scope.querySelector('[data-modal-save]')?.addEventListener('click', ev => {
        toggleSave(id);
        const active=ctx.getState().saved.includes(id);
        ev.currentTarget.innerHTML=`${ico('bookmark',21)}${active?'보관됨':'보관'}`;
        ev.currentTarget.setAttribute('aria-label',active?'보관 취소':'스타일 보관');
      });
      scope.querySelector('[data-modal-try]')?.addEventListener('click',()=>{
        ctx.closeModal(); ctx.setState({selectedStyle:id}); page='tryon'; compare=false; render();
      });
    }});
  }

  function tryon() {
    const s = current();
    const result = activeAIResult();
    const optionsChanged = resultOptionsChanged(result);
    const aiState = ctx.ai?.getState();
    const toneClass = {'내추럴':'natural','초코 브라운':'choco','애쉬 브라운':'ash','로즈 브라운':'rose'}[tone];
    const foreground = result ? img('ai-result') : img(s.id);
    const before = result ? resultSourcePhoto(result) : aiState?.sourceURL ? img('ai-source') : img('current');
    const imageLabel = result ? resultLabel(result) : '스타일 예시';
    const captureAction = optionsChanged ? 'ai-open' : 'create-card';
    const captureLabel = optionsChanged ? '변경한 설정으로 다시 합성' : result ? (isRealtimeHair(result)?'이 체험 사진으로 상담 준비':'이 AI 결과로 상담 준비') : (aiState?.sourceURL||hasCardPhoto(ctx.getState().card)) ? '내 사진과 이 스타일로 상담 준비' : '이 스타일 예시로 상담 준비';
    return `${header('내 얼굴로',`<button class="icon-btn" data-c="upload" aria-label="상담용 내 사진 올리기">${ico('image',23)}</button>`)}
      <div class="c-scroll c-try-scroll">
        <div class="c-try-photo ${result?'c-try-has-ai':''}">
          <div class="c-try-full ${result?'':`c-tone-${toneClass}`}">${foreground}</div>
          ${compare?`<div class="c-compare-before" style="width:100%;clip-path:inset(0 ${100-compareValue}% 0 0)">${before}</div>
            <div class="c-compare-divider" style="left:${compareValue}%"><span>${ico('chevron',17)}${ico('chevron',17)}</span></div>
            <div class="c-compare-labels"><span>${result||aiState?.sourceURL?'내 원본 사진':'원본 예시'}</span><span>${imageLabel}</span></div>
            <input class="c-compare-range" type="range" min="4" max="96" value="${compareValue}" aria-label="${result?`내 원본 사진과 ${resultLabel(result)}`:'스타일 예시'} 비교 비율">`:''}
          <button class="c-hair-chip" data-c="hair">내 모질 · ${e(hair().texture)}${ico('chevron',15)}</button>
          <span class="c-demo-label ${result?'c-ai-photo-label':''}">${imageLabel}</span>
          <button class="c-compare-btn ${compare?'is-active':''}" data-c="compare">${ico('cards',18)}${compare?'비교 닫기':'비교 보기'}</button>
          <div class="c-try-name"><span>${result?(isRealtimeHair(result)?'MY REALTIME HAIR LOOK':'MY AI HAIR LOOK'):'YOUR NEXT LOOK'}</span><h2>${e(s.name)}</h2></div>
        </div>
        <div class="c-ai-entry">
          <button class="btn btn-secondary c-consult-photo" data-c="consult-photo">${ico('image',20)}${aiState?.sourceURL?'상담용 내 사진 바꾸기':'AI 합성 없이 내 사진으로 상담하기'}</button>
          <p class="c-local-photo-note">상담용 사진은 이 브라우저에만 저장돼요. AI 합성은 선택사항이에요.</p>
          <button class="btn btn-primary c-ai-open" data-c="ai-open">${ico('face',21)}<span>${aiState?.busy?'AI 헤어 합성 진행 중':result&&!isRealtimeHair(result)?'내 사진으로 다시 AI 헤어 합성':'내 사진으로 AI 헤어 합성'}</span></button>
          <button class="c-ai-reference-link" data-c="ar-camera">실시간 헤어 카메라 열기</button><div class="c-ai-feature-row c-ai-feature-row--try"><button data-c="ai-analysis">${ico('sparkles',17)}사진 분석·추천</button><button data-c="ai-consult">${ico('cards',17)}AI 상담</button></div><button class="c-ai-reference-link" data-c="ai-custom">원하는 참고 사진으로 합성하기</button><p>${isRealtimeHair(result)?'기기에서 적용한 실시간 헤어 미리보기예요.<br>실제 시술 결과는 디자이너와 확인해 주세요.':'사진 AI는 서버에서 생성해요. 실시간 카메라와 별도이며,<br>얼굴 디테일과 실제 시술 결과는 달라질 수 있어요.'}</p>
          ${result?`<div class="c-ai-result-context"><span>${e(result.bangs || '기본')} · ${e(result.tone || '내추럴')}</span><button class="c-text-btn" data-c="ai-download">${isRealtimeHair(result)?'체험 사진 저장':'합성 사진 저장'}</button></div>`:''}
          ${optionsChanged?`<p class="c-ai-options-note">표시 중인 ${resultLabel(result)}의 설정이 달라요.<br>변경한 앞머리·컬러는 사진 AI로 다시 합성하면 반영돼요.</p>`:''}
        </div>
        <div class="c-try-controls">
          <div class="c-adjustment-tabs">${['스타일','앞머리','컬러'].map(t=>`<button data-c="adjustment" data-value="${t}" class="${adjustment===t?'is-active':''}">${t}</button>`).join('')}</div>
          ${adjustment==='스타일'?`<div class="c-style-strip">${ctx.styles.map(item=>`<button class="c-try-thumb ${s.id===item.id?'is-active':''}" data-c="choose" data-id="${e(item.id)}" aria-label="${e(item.name)} 선택" aria-pressed="${s.id===item.id}"><span>${img(item.id)}${s.id===item.id?`<i>${ico('check',15)}</i>`:''}</span><b>${e(item.name.replace('쇄골 ','').replace('내추럴 ',''))}</b></button>`).join('')}</div>`
          :adjustment==='앞머리'?`<div class="c-variant-picker">${['기본','시스루','커튼 뱅','앞머리 없음'].map(v=>`<button data-c="bangs" data-value="${v}" class="${bangs===v?'is-active':''}">${v}</button>`).join('')}</div><p class="c-control-note">선택한 앞머리로 AI 합성을 요청할 수 있어요.</p>`
          :`<div class="c-color-picker">${[['내추럴','#37302e'],['초코 브라운','#705041'],['애쉬 브라운','#88776b'],['로즈 브라운','#9e706d']].map(([name,color])=>`<button data-c="tone" data-value="${name}" class="${tone===name?'is-active':''}" aria-label="${name}" aria-pressed="${tone===name}"><span style="background:${color}"></span><b>${name}</b></button>`).join('')}</div><p class="c-control-note">컬러를 고르고 AI로 다시 합성해보세요. 정확한 발색과는 달라요.</p>`}
          <div class="c-try-action"><button class="icon-btn" data-c="upload" aria-label="상담용 내 사진 올리기">${ico('image',24)}</button><button class="c-capture" data-c="${captureAction}" aria-label="${captureLabel}"><span>${ico('check',24)}</span></button><button class="icon-btn ${ctx.getState().saved.includes(s.id)?'is-saved':''}" data-c="save" data-id="${e(s.id)}" aria-label="스타일 보관">${ico('bookmark',24)}</button></div>
          <p class="c-capture-label">${captureLabel}</p>
          <p class="c-prototype-caption">${result?(isRealtimeHair(result)?'기기에서 촬영한 헤어 체험 사진은 스타일 상담의 참고 자료예요.':'AI 생성 이미지는 스타일 상담을 위한 참고 자료예요.'):'스타일 예시를 상담 카드에 담거나 내 사진으로 합성해보세요.'}</p>
        </div><div class="c-bottom-space"></div>
      </div>`;
  }

  function ensureDraft() {
    if (!cardDraft) {
      const c=ctx.getState().card;
      cardDraft={customerName:c.customerName,wants:c.wants,avoids:c.avoids,clientNote:c.clientNote||'',salon:c.salon,preferredDate:c.preferredDate||'',treatmentHistory:c.treatmentHistory||''};
    }
    return cardDraft;
  }

  function card() {
    const state=ctx.getState(), c=state.card, s=style(c.styleId), d=ensureDraft(), result=cardAIResult(c), source=hasCardPhoto(c);
    return `${header('나의 상담 카드',`<button class="icon-btn" data-c="export" aria-label="상담 카드 저장">${ico('download',22)}</button>`)}<div class="c-scroll c-card-scroll">
      <div class="c-card-intro"><span class="c-overline">MAKE YOUR LOOK CLEAR</span><h2>이런 머리를<br>하고 싶어요.</h2>${statusBadge(c)}</div>
      <div class="c-card-photos"><figure>${img(source?'card-source':'current')}<figcaption>${source?'내 원본 사진':'지금 머리 · 예시'}</figcaption></figure><figure>${img(result?'card-result':s.id)}<figcaption>${result?resultLabel(result):'고른 스타일 · 예시'}</figcaption></figure></div>
      <button class="c-consult-photo-inline" data-c="consult-photo">${ico('image',18)}${source?'내 사진 바꾸기':'상담용 내 사진 올리기'}</button>
      <p class="c-local-photo-note">AI 없이도 내 사진과 원하는 스타일로 상담할 수 있어요.</p>
      <div class="c-chosen-style"><div><span>${result?(isRealtimeHair(result)?'카메라로 체험한 스타일':'AI로 합성한 스타일'):'내가 고른 스타일'}</span><h3>${e(s.name)}</h3></div><button class="c-text-btn" data-c="edit-style">바꾸기</button></div>
      ${result?`<p class="c-card-ai-context">${ico('face',16)}${isRealtimeHair(result)?'헤어 체험 참고 사진':'AI 생성 참고 이미지'} · ${e(result.bangs || '기본')} · ${e(result.tone || '내추럴')}</p>`:''}
      ${proposalSection(c)}
      ${serviceRecord(c)}
      <form class="c-card-form" id="c-card-form">
        <label class="c-field-label">고객 이름<input class="field" name="customerName" value="${e(d.customerName)}" maxlength="20" required placeholder="이름을 입력해주세요"></label>
        <label class="c-field-label">원하는 점<textarea class="field" name="wants" rows="2" maxlength="160" placeholder="예: 묶이는 길이, 자연스러운 층">${e(d.wants)}</textarea></label>
        <label class="c-field-label">피하고 싶은 점<textarea class="field" name="avoids" rows="2" maxlength="160" placeholder="예: 과한 숱 정리, 너무 짧은 기장">${e(d.avoids)}</textarea></label>
        <div class="c-hair-summary"><div><span>내가 기록한 모질</span><b>${e(hairSummary(state.hair))}</b><p>아침 손질 ${e(state.hair.time)}</p></div><button type="button" class="c-text-btn" data-c="hair">수정</button></div>
        <label class="c-field-label">최근 1년 시술 이력<textarea class="field" name="treatmentHistory" rows="3" maxlength="400" placeholder="예: 3개월 전 전체 염색, 6개월 전 펌 / 없으면 없음">${e(d.treatmentHistory)}</textarea></label>
        <label class="c-field-label">방문 희망일<input class="field" name="preferredDate" type="date" value="${e(d.preferredDate)}"><span class="c-field-help">오늘 이후의 방문 희망일을 전달해요. 예약 확정은 매장과 별도로 확인해 주세요.</span></label>
        <label class="c-field-label">추가로 전할 말<textarea class="field" name="clientNote" rows="2" maxlength="200" placeholder="궁금한 점이나 추가 요청을 적어주세요.">${e(d.clientNote)}</textarea></label>
        <label class="c-field-label">상담할 미용실<select class="field" name="salon"><option ${d.salon==='봄결 헤어 성수'?'selected':''}>봄결 헤어 성수</option><option ${d.salon==='룩봄 파트너 살롱'?'selected':''}>룩봄 파트너 살롱</option></select></label>
        <button type="submit" class="btn btn-secondary c-full">상담 내용 저장</button>
      </form>
      <p class="c-card-tip">모질은 고객이 직접 기록한 정보예요.<br>${result?`${isRealtimeHair(result)?'헤어 체험 사진은':'AI 이미지는'} 실제 시술 결과를 보장하지 않아요.<br>`:''}확정된 상담 내용을 수정하면 다시 확인이 필요해요.</p>
      <div class="c-card-actions"><button class="btn btn-secondary" data-c="show-card">미용실에서 보여주기</button><button class="btn btn-primary" data-c="send-card">${c.sent?'수정하고 다시 전달':'미용실로 전달'}</button></div>
      <div class="c-sent-note">${c.sent?`${ico('check',16)}같은 브라우저의 매장 화면에 상담 카드가 반영됐어요.<button class="c-text-btn" data-c="salon">매장 화면 확인</button>`:'현재는 같은 브라우저에서 고객·매장 화면을 연결해 체험해요.'}</div>
      <div class="c-bottom-space"></div></div>`;
  }

  function saved() {
    const items=ctx.styles.filter(s=>ctx.getState().saved.includes(s.id));
    return `${header('보관함')}<div class="c-scroll"><div class="c-saved-heading"><span class="c-overline">MY LOOK COLLECTION</span><h2>나중에 하고 싶은 머리</h2><p>마음에 드는 스타일을 모아두고 비교해보세요.</p></div>${serviceRecord(ctx.getState().card)}<div class="c-style-grid">${items.length?items.map(cardTile).join(''):`<div class="c-empty">${ico('bookmark',34)}<h3>아직 보관한 스타일이 없어요</h3><p>마음에 드는 머리를 발견하면 저장해보세요.</p><button class="btn btn-primary" data-c="page" data-page="discover">스타일 발견하기</button></div>`}</div><div class="c-bottom-space"></div></div>`;
  }

  function render() {
    if(disposed) return;
    const scroll=root.querySelector('.c-scroll')?.scrollTop||0;
    root.innerHTML=`<section class="c-app" aria-label="룩봄 고객 앱">${page==='discover'?discover():page==='tryon'?tryon():page==='card'?card():saved()}<input type="file" id="c-consult-photo-input" accept="image/jpeg,image/png,image/webp" hidden aria-label="상담용 내 사진 선택">${nav()}</section>`;
    const scroller=root.querySelector('.c-scroll'); if(scroller) scroller.scrollTop=scroll;
    searchInput.input(query);
  }

  function refreshSearchResults() {
    if(disposed||page!=='discover'||searchComposing)return;
    if(pointerAction){pendingSearchResults=true;return;}
    const region=root.querySelector('[data-c-search-results]');
    if(region)region.innerHTML=discoveryResults();
    pendingSearchResults=false;
  }

  function toggleSave(id) {
    const state=ctx.getState();
    const has=state.saved.includes(id);
    ctx.setState({saved:has?state.saved.filter(x=>x!==id):[...state.saved,id]});
    ctx.toast(has?'보관함에서 뺐어요.':'보관함에 담았어요.');
  }

  function filtersModal() {
    const options=Object.fromEntries(['length','bangs','care','mood'].map(key=>[key,['전체',...new Set(ctx.styles.map(style=>style[key]).filter(Boolean))]]));
    const labels={length:'길이',bangs:'앞머리',care:'손질 시간',mood:'분위기'};
    ctx.openModal(`<div class="c-modal c-filter-modal"><span class="c-overline">STYLE FILTER</span><h2>어떤 스타일을 찾나요?</h2><form id="c-filters-form">${Object.entries(options).map(([key,values])=>`<fieldset><legend>${labels[key]}</legend><div class="c-radio-chips">${values.map(v=>`<label><input type="radio" name="${key}" value="${v}" ${filters[key]===v?'checked':''}><span>${v}</span></label>`).join('')}</div></fieldset>`).join('')}<div class="c-modal-actions"><button type="button" class="btn btn-secondary" id="c-filter-reset">초기화</button><button class="btn btn-primary" type="submit">스타일 보기</button></div></form></div>`,{onMount:(el)=>{
      const scope=el?.querySelector?el:document;
      scope.querySelector('#c-filters-form')?.addEventListener('submit',ev=>{ev.preventDefault(); const data=new FormData(ev.currentTarget); filters=Object.fromEntries(data);ctx.closeModal();render();});
      scope.querySelector('#c-filter-reset')?.addEventListener('click',()=>{filters={length:'전체',bangs:'전체',care:'전체',mood:'전체'};ctx.closeModal();render();});
    }});
  }

  function hairModal() {
    const h=hair();
    const fields=[['texture','곱슬 정도',['직모','반곱슬','곱슬']],['thickness','모발 굵기',['가는','보통','굵은']],['density','모량',['적음','보통','많음']],['damage','손상 정도',['적음','보통','많음']],['time','아침 손질 시간',['5분 이내','10분 이내','15분 이상']]];
    ctx.openModal(`<div class="c-modal c-hair-modal"><span class="c-overline">MY HAIR PROFILE</span><h2>내 머리를 알려주세요</h2><p class="muted">매일 만나는 내 머리, 가장 가까운 답을 골라주세요.</p><form id="c-hair-form">${fields.map(([key,label,values])=>`<fieldset><legend>${label}</legend><div class="c-radio-chips">${values.map(v=>`<label><input type="radio" name="${key}" value="${v}" ${h[key]===v?'checked':''}><span>${v}</span></label>`).join('')}</div></fieldset>`).join('')}<p class="c-control-note">자가 기록 정보예요. 디자이너가 상담 시 확인해요.</p><button class="btn btn-primary c-full" type="submit">내 모질 저장</button></form></div>`,{onMount:(el)=>{
      const scope=el?.querySelector?el:document;
      scope.querySelector('#c-hair-form')?.addEventListener('submit',ev=>{ev.preventDefault();const next=Object.fromEntries(new FormData(ev.currentTarget));const changed=Object.keys(next).some(key=>next[key]!==ctx.getState().hair[key]);if(changed&&!act('edit',{hairChanged:true}))return;ctx.setState({hair:next});ctx.closeModal();ctx.toast('내 모질을 기록했어요.');render();});
    }});
  }

  function saveDraft(showToast = true) {
    const d=ensureDraft();
    if(!d.customerName.trim()){ctx.toast('고객 이름을 입력해주세요.');root.querySelector('[name="customerName"]')?.focus();return false;}
    if(!act('edit',{...d,customerName:d.customerName.trim()}))return false;
    if(showToast) ctx.toast('상담 내용을 저장했어요.');
    return true;
  }

  function showCard() {
    if(!saveDraft(false))return;
    const c=ctx.getState().card,s=style(c.styleId),h=hair(),result=cardAIResult(c),source=hasCardPhoto(c);
    ctx.openModal(`<div class="c-modal c-show-card">
      <div class="c-show-card-head"><img src="assets/logo-english.png" alt="lookbom"><span>STYLE CONSULTATION</span></div>
      <h2>${e(c.customerName)}님의<br>다음 스타일</h2>
      <div class="c-show-card-pair">
        <figure><div class="c-show-card-photo">${img(source?'card-source':'current')}</div><figcaption>${source?'내 원본 사진':'지금 머리 · 예시'}</figcaption></figure>
        <figure><div class="c-show-card-photo">${img(result?'card-result':s.id)}</div><figcaption>${result?resultLabel(result):'고른 스타일 · 예시'}</figcaption></figure>
      </div>
      <div class="c-show-style"><h3>${e(s.name)}</h3>${statusBadge(c)}</div>
      <dl><div><dt>원하는 점</dt><dd>${e(c.wants||'상담하며 정할게요')}</dd></div><div><dt>피하고 싶은 점</dt><dd>${e(c.avoids||'없음')}</dd></div><div><dt>기록한 모질</dt><dd>${e(hairSummary(h))}</dd></div><div><dt>아침 손질</dt><dd>${e(h.time)}</dd></div><div><dt>최근 시술</dt><dd>${e(c.treatmentHistory||'미기입')}</dd></div><div><dt>방문 희망일</dt><dd>${e(c.preferredDate||'매장과 상담')} · 예약 확정 전</dd></div>${result?`<div><dt>${isRealtimeHair(result)?'체험 설정':'합성 설정'}</dt><dd>${e(result.bangs || '기본')} · ${e(result.tone || '내추럴')}</dd></div>`:''}${c.clientNote?`<div><dt>추가로 전할 말</dt><dd>${e(c.clientNote)}</dd></div>`:''}${c.designerNote?`<div><dt>디자이너 답장</dt><dd>${e(c.designerNote)}</dd></div>`:''}</dl>
      ${serviceRecord(c)}
      <p class="c-control-note">${result?`${isRealtimeHair(result)?'기기에서 촬영한 헤어 체험 사진':'AI 생성 참고 이미지'} · 실제 시술 결과와 다를 수 있어요.`:'스타일 예시 · 최종 시술은 상담 후 결정해요.'}</p>
      <button class="btn btn-primary c-full" id="c-show-download">카드 파일로 저장</button>
    </div>`,{wide:false,onMount:(el)=>{const scope=el?.querySelector?el:document;scope.querySelector('#c-show-download')?.addEventListener('click',()=>ctx.exportCard());}});
  }

  async function click(ev) {
    const btn=ev.target.closest('[data-c]');if(!btn||!root.contains(btn))return;
    const a=btn.dataset.c;
    if(a==='ar-camera')ctx.openAR?.(current().id);
    if(a==='ai-analysis')ctx.advisor?.open('analysis');
    if(a==='ai-camera')ctx.camera?.open({onCapture:async file=>{await ctx.ai.setSourceFile(file);ctx.advisor?.open('analysis');}});
    if(a==='ai-consult')ctx.advisor?.open('consult');
    if(a==='ai-custom')ctx.ai?.open({styleId:current().id,bangs,tone,referenceMode:'custom'});
    if(a==='page'){page=btn.dataset.page;render();root.querySelector('.c-scroll')?.scrollTo(0,0);}
    if(a==='focus-search'){page='discover';render();root.querySelector('#c-search')?.focus();}
    if(a==='category'){category=btn.dataset.value;render();}
    if(a==='filters')filtersModal();
    if(a==='reset-filters'){query='';category='추천';filters={length:'전체',bangs:'전체',care:'전체',mood:'전체'};render();}
    if(a==='detail')detail(btn.dataset.id);
    if(a==='save')toggleSave(btn.dataset.id);
    if(a==='hair')hairModal();
    if(a==='edit-style'){
      const result=cardAIResult();
      if(result){bangs=result.bangs||'기본';tone=result.tone||'내추럴';}
      page='tryon';adjustment='스타일';compare=false;ctx.setState({selectedStyle:ctx.getState().card.styleId});render();root.querySelector('.c-scroll')?.scrollTo(0,0);
    }
    if(a==='choose'){ctx.setState({selectedStyle:btn.dataset.id});}
    if(a==='compare'){compare=!compare;render();}
    if(a==='adjustment'){adjustment=btn.dataset.value;render();}
    if(a==='bangs'){bangs=btn.dataset.value;render();ctx.toast(`${bangs} 선택을 상담 카드에 함께 기록할게요.`);}
    if(a==='tone'){tone=btn.dataset.value;render();}
    if(a==='consult-photo'||a==='upload'){if(photoBusy)return ctx.toast('사진을 저장하고 있어요. 잠시 기다려 주세요.');root.querySelector('#c-consult-photo-input')?.click();}
    if(a==='create-card'){
      if(photoBusy)return ctx.toast('사진 저장이 끝난 뒤 상담 카드를 만들어 주세요.');
      const c=ctx.getState().card;
      const chosenStyleId=current().id;
      const result=activeAIResult();
      if(resultOptionsChanged(result))return openAI();
      const extras=[bangs!=='기본'?`앞머리: ${bangs}`:'',tone!=='내추럴'?`컬러: ${tone}`:''].filter(Boolean).join(' · ');
      const draft=cardDraft?{...cardDraft}:{};
      const existingNote=draft.clientNote??c.clientNote??'';
      const clientNote=extras&&!existingNote.includes(extras)?[existingNote,extras].filter(Boolean).join('\n'):existingNote;
      let media=result?{photoId:null,aiResultId:result.id,aiSourceId:result.id,aiModel:result.model,aiGeneratedAt:result.createdAt}:{aiResultId:null,aiModel:null,aiGeneratedAt:null};
      btn.disabled=true;photoBusy=true;
      try{
        if(!result&&ctx.ai?.getSourceFile()){
          const source=await ctx.ai.saveSourceForCard();
          media={...media,photoId:source.id,aiSourceId:null};
        }
        if(disposed)return;
        if(current().id!==chosenStyleId){ctx.toast('스타일 선택이 바뀌었어요. 선택한 스타일로 다시 담아주세요.');return;}
        if(!act('edit',{...draft,...media,styleId:chosenStyleId,clientNote}))return;
        page='card';cardDraft=null;render();root.querySelector('.c-scroll')?.scrollTo(0,0);ctx.toast(result?`${isRealtimeHair(result)?'헤어 체험 사진을':'AI 합성 결과를'} 상담 카드에 담았어요.`:hasCardPhoto(ctx.getState().card)?'내 사진과 스타일을 상담 카드에 담았어요.':'스타일 예시로 상담 카드를 만들었어요.');
      }catch(error){ctx.toast(error?.message||'상담 사진을 저장하지 못했어요.');}finally{photoBusy=false;if(btn.isConnected)btn.disabled=false;}
    }
    if(a==='ai-open')openAI();
    if(a==='ai-download'){const result=activeAIResult();if(result)ctx.ai.downloadResult(result.id);}
    if(a==='export'){if(saveDraft(false))ctx.exportCard();}
    if(a==='show-card')showCard();
    if(a==='salon')ctx.navigateMode('salon');
    if(a==='send-card'){
      if(!saveDraft(false))return;
      if(!act('send'))return;
      ctx.toast('같은 브라우저의 매장 화면에 전달했어요.');render();
    }
    if(a==='accept'){if(!saveDraft(false)||!act('accept'))return;cardDraft=null;ctx.toast('양쪽이 확인한 상담 내용으로 확정했어요.');render();}
    if(a==='keep-original'){if(!saveDraft(false)||!act('keep-original'))return;cardDraft=null;ctx.toast('처음 고른 스타일로 다시 요청했어요.');render();}
    if(a==='ask-designer'){if(saveDraft(false))askDesigner();}
  }

  function input(ev) {
    if(ev.target.id==='c-search'){
      searchInput.input(ev);
    }
    if(ev.target.closest('#c-card-form') && ev.target.name){ensureDraft()[ev.target.name]=ev.target.value;}
    if(ev.target.classList.contains('c-compare-range')){
      compareValue=Number(ev.target.value);
      const before=root.querySelector('.c-compare-before'),divider=root.querySelector('.c-compare-divider');
      if(before)before.style.clipPath=`inset(0 ${100-compareValue}% 0 0)`;
      if(divider)divider.style.left=`${compareValue}%`;
    }
  }

  async function change(ev) {
    if(ev.target.id==='c-consult-photo-input'){
      const file=ev.target.files?.[0];if(!file)return;
      if(photoBusy)return;
      photoBusy=true;
      const draft=cardDraft?{...cardDraft}:{};
      try{
        await ctx.ai.setSourceFile(file);
        const photo=await ctx.ai.saveSourceForCard();
        if(disposed)return;
        if(!act('edit',{...draft,photoId:photo.id,aiResultId:null,aiSourceId:null,aiModel:null,aiGeneratedAt:null}))return;
        cardDraft=null;ctx.toast('내 사진을 이 브라우저에 저장했어요. AI 합성 없이 상담할 수 있어요.');render();
      }catch(error){ctx.toast(error?.message||'사진을 준비하지 못했어요. 다시 선택해 주세요.');}finally{photoBusy=false;if(!disposed)render();}
      return;
    }
    if(ev.target.closest('#c-card-form') && ev.target.name)ensureDraft()[ev.target.name]=ev.target.value;
  }

  function submit(ev){if(ev.target.id==='c-card-form'){ev.preventDefault();saveDraft();}}

  function cardFormFocused() {
    return root.contains(document.activeElement) && !!document.activeElement?.closest('#c-card-form');
  }

  function refreshFromState() {
    if(disposed)return;
    const card=ctx.getState().card;
    const nextCardId=card.aiResultId||null;
    if(nextCardId && nextCardId!==lastCardAIId && cardAIResult(card))pendingCardNavigation=true;
    if(!nextCardId)pendingCardNavigation=false;
    lastCardAIId=nextCardId;
    lastAIResultId=ctx.ai?.getState().currentResultId||null;
    const selectionKey=`${lastAIResultId||''}|${ctx.getState().selectedStyle}`;
    if(selectionKey!==lastAISelectionKey){
      lastAISelectionKey=selectionKey;
      const result=activeAIResult();
      if(result){bangs=result.bangs||'기본';tone=result.tone||'내추럴';compare=false;}
    }
    if(cardFormFocused()||pointerAction||(page==='discover'&&root.contains(document.activeElement)&&document.activeElement?.id==='c-search')){pendingRefresh=true;return;}
    if(pendingCardNavigation){page='card';pendingCardNavigation=false;}
    pendingRefresh=false;
    render();
  }

  function focusout(ev) {
    // A pointer action must receive its click before a deferred state refresh
    // replaces its button. Keyboard movement within the app follows the same rule.
    if(pointerAction||root.contains(ev.relatedTarget))return;
    queueMicrotask(()=>{if(!disposed&&pendingRefresh&&!pointerAction&&!cardFormFocused())refreshFromState();});
  }

  function pointerdown(ev) {pointerAction=!!ev.target.closest?.('button,a,[role="button"],input[type="submit"]');}
  function settlePointer() {
    pointerAction=false;
    queueMicrotask(()=>{
      if(disposed)return;
      if(pendingRefresh&&!cardFormFocused())refreshFromState();
      else if(pendingSearchResults)refreshSearchResults();
    });
  }
  function outsidePointer(ev) {if(!root.contains(ev.target))settlePointer();}
  function compositionstart(ev) {if(ev.target.id==='c-search'){searchComposing=true;searchInput.compositionstart(ev);}}
  function compositionend(ev) {if(ev.target.id==='c-search'){searchComposing=false;searchInput.compositionend(ev);}}

  root.addEventListener('click',click);root.addEventListener('input',input);root.addEventListener('change',change);root.addEventListener('submit',submit);root.addEventListener('focusout',focusout);
  root.addEventListener('pointerdown',pointerdown);root.addEventListener('pointercancel',settlePointer);root.addEventListener('click',settlePointer);
  root.addEventListener('compositionstart',compositionstart);root.addEventListener('compositionend',compositionend);document.addEventListener('pointerdown',outsidePointer,true);
  const unsubscribe=ctx.subscribe(refreshFromState);
  const unsubscribeAI=ctx.ai?.subscribe(refreshFromState);
  render();
  ctx.ai?.hydrate?.().catch(()=>{});
  return ()=>{disposed=true;unsubscribe?.();unsubscribeAI?.();searchInput.dispose();root.removeEventListener('click',click);root.removeEventListener('input',input);root.removeEventListener('change',change);root.removeEventListener('submit',submit);root.removeEventListener('focusout',focusout);root.removeEventListener('pointerdown',pointerdown);root.removeEventListener('pointercancel',settlePointer);root.removeEventListener('click',settlePointer);root.removeEventListener('compositionstart',compositionstart);root.removeEventListener('compositionend',compositionend);document.removeEventListener('pointerdown',outsidePointer,true);};
}


