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
  let typingTimer;
  let disposed = false;
  let lastCardAIId = ctx.getState().card.aiResultId || null;
  let lastAIResultId = ctx.ai?.getState().currentResultId || null;
  let lastAISelectionKey = `${lastAIResultId || ''}|${ctx.getState().selectedStyle}`;
  let pendingRefresh = false;
  let pendingCardNavigation = false;
  const style = (id) => ctx.styles.find(s => s.id === id) || ctx.styles[0];
  const current = () => style(ctx.getState().selectedStyle);
  const img = (id, klass = '', attrs = '') => ctx.photo(id, `c-portrait ${klass}`, attrs);
  const statuses = {draft: '디자이너 확인 전', pending: '미용실 검토 대기', proposed: '디자이너 제안 도착', confirmed: '상담 내용 확정', completed: '시술 완료'};
  const hair = () => ctx.getState().hair;
  const statusBadge = (card) => `<span class="c-status c-status-${e(card.status || 'draft')}">${ico(card.status === 'confirmed' || card.status === 'completed' ? 'check' : 'cards', 14)}${statuses[card.status] || statuses.draft}</span>`;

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
    // A generated result retains its own source, even after a different photo is uploaded.
    const url = ctx.ai.getSourceURL(record.id);
    return `<div class="portrait portrait--contain c-portrait" role="img" aria-label="이 AI 결과에 사용한 내 원본 사진"><img class="portrait-image" src="${e(url)}" alt="" aria-hidden="true"></div>`;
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
    return `<section class="c-ai-studio" aria-label="룩봄 AI 스튜디오"><div class="c-ai-studio-heading"><span>LOOKBOM AI</span><strong>나에게 맞는 머리, 함께 찾아요.</strong></div><button class="c-ai-feature-main" data-c="ar-camera">${ico('camera',24)}<span><strong>실시간 헤어 카메라</strong><small>내 얼굴을 보며 움직이는 헤어스타일을 체험해요.</small></span>${ico('plus',19)}</button><button class="c-ai-gallery" data-c="ai-analysis">저장된 사진으로 분석·추천받기</button><div class="c-ai-feature-row"><button data-c="ai-custom">${ico('image',19)}참고 사진으로 합성</button><button data-c="ai-consult">${ico('cards',19)}AI 헤어 상담</button></div></section>`;
  }

  function discover() {
    const list = filtered();
    const count = Object.values(filters).filter(v=>v!=='전체').length;
    return `${logoHeader()}<div class="c-scroll"><div class="c-search-wrap"><label class="c-search">${ico('search',21)}<input id="c-search" type="search" placeholder="레이어드컷, 묶이는 단발" value="${e(query)}" aria-label="원하는 헤어스타일 검색"></label><button class="c-search-filter" data-c="filters" aria-label="스타일 필터 ${count}개 선택">${ico('sliders',22)}${count?`<b>${count}</b>`:''}</button></div><div class="c-categories" role="tablist" aria-label="스타일 분류">${['추천','커트','펌','컬러','남성'].map(c=>`<button role="tab" aria-selected="${category===c}" class="${category===c?'is-active':''}" data-c="category" data-value="${c}">${c}</button>`).join('')}</div><div class="c-filter-row">${[['length','길이'],['bangs','앞머리'],['care','손질'],['mood','분위기']].map(([key,label])=>`<button class="c-filter-chip ${filters[key]!=='전체'?'is-selected':''}" data-c="filters" data-key="${key}">${filters[key]==='전체'?label:e(filters[key])}${ico('chevron',14)}</button>`).join('')}</div>${aiFeatures()}<div class="c-section-heading"><div><span class="c-overline">FIND YOUR NEXT LOOK</span><h2>${query?'찾고 있던 스타일':category==='추천'?'새로운 나를 발견하는 순간':`${category} 스타일 모아보기`}</h2></div><span class="c-count">${list.length} styles</span></div><div class="c-style-grid">${list.length?list.map(cardTile).join(''):`<div class="c-empty">${ico('search',32)}<h3>다른 스타일도 찾아볼까요?</h3><p>검색어나 필터를 조금 바꿔보세요.</p><button class="btn btn-secondary" data-c="reset-filters">전체 스타일 보기</button></div>`}</div><div class="c-small-banner"><span class="c-banner-symbol">${ico('face',27)}</span><div><b>사진으로 보는 것과 나에게 하는 건 다르니까</b><p>내 모질을 기록하고 상담을 준비해보세요.</p></div><button class="icon-btn" data-c="hair" aria-label="내 모질 기록">${ico('plus',20)}</button></div><div class="c-bottom-space"></div></div>`;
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
    const before = result ? resultSourcePhoto(result) : img('current');
    const imageLabel = result ? (result.model==='Snap Camera Kit AR'?'AR 촬영 결과':'AI 합성 결과') : '스타일 예시';
    const captureAction = optionsChanged ? 'ai-open' : 'create-card';
    const captureLabel = optionsChanged ? '변경한 설정으로 다시 합성' : result ? '이 AI 결과로 상담 준비' : '이 스타일 예시로 상담 준비';
    return `${header('내 얼굴로',`<button class="icon-btn" data-c="upload" aria-label="내 사진으로 AI 합성">${ico('image',23)}</button>`)}
      <div class="c-scroll c-try-scroll">
        <div class="c-try-photo ${result?'c-try-has-ai':''}">
          <div class="c-try-full ${result?'':`c-tone-${toneClass}`}">${foreground}</div>
          ${compare?`<div class="c-compare-before" style="width:100%;clip-path:inset(0 ${100-compareValue}% 0 0)">${before}</div>
            <div class="c-compare-divider" style="left:${compareValue}%"><span>${ico('chevron',17)}${ico('chevron',17)}</span></div>
            <div class="c-compare-labels"><span>${result?'내 원본 사진':'원본 예시'}</span><span>${imageLabel}</span></div>
            <input class="c-compare-range" type="range" min="4" max="96" value="${compareValue}" aria-label="${result?'내 원본 사진과 AI 결과':'스타일 예시'} 비교 비율">`:''}
          <button class="c-hair-chip" data-c="hair">내 모질 · ${e(hair().texture)}${ico('chevron',15)}</button>
          <span class="c-demo-label ${result?'c-ai-photo-label':''}">${imageLabel}</span>
          <button class="c-compare-btn ${compare?'is-active':''}" data-c="compare">${ico('cards',18)}${compare?'비교 닫기':'비교 보기'}</button>
          <div class="c-try-name"><span>${result?'MY AI HAIR LOOK':'YOUR NEXT LOOK'}</span><h2>${e(s.name)}</h2></div>
        </div>
        <div class="c-ai-entry">
          <button class="btn btn-primary c-ai-open" data-c="ai-open">${ico('face',21)}<span>${aiState?.busy?'AI 헤어 합성 진행 중':result?'내 사진으로 다시 AI 헤어 합성':'내 사진으로 AI 헤어 합성'}</span></button>
          <button class="c-ai-reference-link" data-c="ar-camera">실시간 헤어 카메라 열기</button><div class="c-ai-feature-row c-ai-feature-row--try"><button data-c="ai-analysis">${ico('sparkles',17)}사진 분석·추천</button><button data-c="ai-consult">${ico('cards',17)}AI 상담</button></div><button class="c-ai-reference-link" data-c="ai-custom">원하는 참고 사진으로 합성하기</button><p>${result?.model==='Snap Camera Kit AR'?'실시간 AR 효과를 적용해 촬영한 미리보기예요.<br>실제 시술 결과는 디자이너와 확인해 주세요.':'사진을 서버에서 생성해요. 실시간 영상 합성은 아니며,<br>얼굴 디테일과 실제 시술 결과는 달라질 수 있어요.'}</p>
          ${result?`<div class="c-ai-result-context"><span>${e(result.bangs || '기본')} · ${e(result.tone || '내추럴')}</span><button class="c-text-btn" data-c="ai-download">합성 사진 저장</button></div>`:''}
          ${optionsChanged?'<p class="c-ai-options-note">표시 중인 AI 결과는 이전 설정이에요.<br>변경한 앞머리·컬러는 다시 합성하면 반영돼요.</p>':''}
        </div>
        <div class="c-try-controls">
          <div class="c-adjustment-tabs">${['스타일','앞머리','컬러'].map(t=>`<button data-c="adjustment" data-value="${t}" class="${adjustment===t?'is-active':''}">${t}</button>`).join('')}</div>
          ${adjustment==='스타일'?`<div class="c-style-strip">${ctx.styles.map(item=>`<button class="c-try-thumb ${s.id===item.id?'is-active':''}" data-c="choose" data-id="${e(item.id)}" aria-label="${e(item.name)} 선택" aria-pressed="${s.id===item.id}"><span>${img(item.id)}${s.id===item.id?`<i>${ico('check',15)}</i>`:''}</span><b>${e(item.name.replace('쇄골 ','').replace('내추럴 ',''))}</b></button>`).join('')}</div>`
          :adjustment==='앞머리'?`<div class="c-variant-picker">${['기본','시스루','커튼 뱅','앞머리 없음'].map(v=>`<button data-c="bangs" data-value="${v}" class="${bangs===v?'is-active':''}">${v}</button>`).join('')}</div><p class="c-control-note">선택한 앞머리로 AI 합성을 요청할 수 있어요.</p>`
          :`<div class="c-color-picker">${[['내추럴','#37302e'],['초코 브라운','#705041'],['애쉬 브라운','#88776b'],['로즈 브라운','#9e706d']].map(([name,color])=>`<button data-c="tone" data-value="${name}" class="${tone===name?'is-active':''}" aria-label="${name}" aria-pressed="${tone===name}"><span style="background:${color}"></span><b>${name}</b></button>`).join('')}</div><p class="c-control-note">컬러를 고르고 AI로 다시 합성해보세요. 정확한 발색과는 달라요.</p>`}
          <div class="c-try-action"><button class="icon-btn" data-c="upload" aria-label="내 사진으로 AI 합성">${ico('image',24)}</button><button class="c-capture" data-c="${captureAction}" aria-label="${captureLabel}"><span>${ico('check',24)}</span></button><button class="icon-btn ${ctx.getState().saved.includes(s.id)?'is-saved':''}" data-c="save" data-id="${e(s.id)}" aria-label="스타일 보관">${ico('bookmark',24)}</button></div>
          <p class="c-capture-label">${captureLabel}</p>
          <p class="c-prototype-caption">${result?'AI 생성 이미지는 스타일 상담을 위한 참고 자료예요.':'스타일 예시를 상담 카드에 담거나 내 사진으로 합성해보세요.'}</p>
        </div><div class="c-bottom-space"></div>
      </div>`;
  }

  function ensureDraft() {
    if (!cardDraft) {
      const c=ctx.getState().card;
      cardDraft={customerName:c.customerName,wants:c.wants,avoids:c.avoids,clientNote:c.clientNote||'',salon:c.salon};
    }
    return cardDraft;
  }

  function card() {
    const state=ctx.getState(), c=state.card, s=style(c.styleId), d=ensureDraft(), result=cardAIResult(c);
    return `${header('나의 상담 카드',`<button class="icon-btn" data-c="export" aria-label="상담 카드 저장">${ico('download',22)}</button>`)}<div class="c-scroll c-card-scroll"><div class="c-card-intro"><span class="c-overline">MAKE YOUR LOOK CLEAR</span><h2>이런 머리를<br>하고 싶어요.</h2>${statusBadge(c)}</div><div class="c-card-photos"><figure>${img(result?'card-source':'current')}<figcaption>${result?'내 원본 사진':'지금 머리 · 예시'}</figcaption></figure><figure>${img(result?'card-result':s.id)}<figcaption>${result?'AI 합성 결과':'고른 스타일 · 예시'}</figcaption></figure></div><div class="c-chosen-style"><div><span>${result?'AI로 합성한 스타일':'내가 고른 스타일'}</span><h3>${e(s.name)}</h3></div><button class="c-text-btn" data-c="edit-style">바꾸기</button></div>${result?`<p class="c-card-ai-context">${ico('face',16)}AI 생성 참고 이미지 · ${e(result.bangs || '기본')} · ${e(result.tone || '내추럴')}</p>`:''}${c.designerNote?`<section class="c-designer-note"><span>${ico('cards',18)}디자이너의 제안</span><p>${e(c.designerNote)}</p>${c.status==='proposed'?'<button class="btn btn-primary" data-c="accept">이 제안으로 상담 확정</button>':''}</section>`:''}<form class="c-card-form" id="c-card-form"><label class="c-field-label">고객 이름<input class="field" name="customerName" value="${e(d.customerName)}" maxlength="20" required placeholder="이름을 입력해주세요"></label><label class="c-field-label">원하는 점<textarea class="field" name="wants" rows="2" maxlength="160" placeholder="예: 묶이는 길이, 자연스러운 층">${e(d.wants)}</textarea></label><label class="c-field-label">피하고 싶은 점<textarea class="field" name="avoids" rows="2" maxlength="160" placeholder="예: 과한 숱 정리, 너무 짧은 기장">${e(d.avoids)}</textarea></label><div class="c-hair-summary"><div><span>내가 기록한 모질</span><b>${e(state.hair.texture)} · ${e(state.hair.thickness)} 굵기</b><p>아침 손질 ${e(state.hair.time)}</p></div><button type="button" class="c-text-btn" data-c="hair">수정</button></div><label class="c-field-label">추가로 전할 말<textarea class="field" name="clientNote" rows="2" maxlength="200" placeholder="현재 펌·염색 이력이나 궁금한 점을 적어주세요.">${e(d.clientNote)}</textarea></label><label class="c-field-label">상담할 미용실<select class="field" name="salon"><option ${d.salon==='봄결 헤어 성수'?'selected':''}>봄결 헤어 성수</option><option ${d.salon==='룩봄 파트너 살롱'?'selected':''}>룩봄 파트너 살롱</option></select></label><button type="submit" class="btn btn-secondary c-full">상담 내용 저장</button></form><p class="c-card-tip">모질은 고객이 직접 기록한 정보예요.<br>${result?'AI 이미지는 실제 시술 결과를 보장하지 않아요.<br>':''}시술 가능 여부와 최종 스타일은 디자이너와 함께 결정해요.</p><div class="c-card-actions"><button class="btn btn-secondary" data-c="show-card">미용실에서 보여주기</button><button class="btn btn-primary" data-c="send-card">${c.sent?'변경 내용 전달':'미용실로 전달'}</button></div>${c.sent?`<div class="c-sent-note">${ico('check',16)}${e(c.salon)}에 체험 상담 카드가 전달됐어요.<button class="c-text-btn" data-c="salon">매장 화면 확인</button></div>`:''}<div class="c-bottom-space"></div></div>`;
  }

  function saved() {
    const items=ctx.styles.filter(s=>ctx.getState().saved.includes(s.id));
    return `${header('보관함')}<div class="c-scroll"><div class="c-saved-heading"><span class="c-overline">MY LOOK COLLECTION</span><h2>나중에 하고 싶은 머리</h2><p>마음에 드는 스타일을 모아두고 비교해보세요.</p></div><div class="c-style-grid">${items.length?items.map(cardTile).join(''):`<div class="c-empty">${ico('bookmark',34)}<h3>아직 보관한 스타일이 없어요</h3><p>마음에 드는 머리를 발견하면 저장해보세요.</p><button class="btn btn-primary" data-c="page" data-page="discover">스타일 발견하기</button></div>`}</div><div class="c-bottom-space"></div></div>`;
  }

  function render() {
    if(disposed) return;
    const scroll=root.querySelector('.c-scroll')?.scrollTop||0;
    root.innerHTML=`<section class="c-app" aria-label="룩봄 고객 앱">${page==='discover'?discover():page==='tryon'?tryon():page==='card'?card():saved()}${nav()}</section>`;
    const scroller=root.querySelector('.c-scroll'); if(scroller) scroller.scrollTop=scroll;
  }

  function toggleSave(id) {
    const state=ctx.getState();
    const has=state.saved.includes(id);
    ctx.setState({saved:has?state.saved.filter(x=>x!==id):[...state.saved,id]});
    ctx.toast(has?'보관함에서 뺐어요.':'보관함에 담았어요.');
  }

  function filtersModal() {
    const options={length:['전체','짧은','중간','긴'],bangs:['전체','없음','시스루','커튼'],care:['전체','5분','10분','15분'],mood:['전체','내추럴','차분한','러블리','시크']};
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
      scope.querySelector('#c-hair-form')?.addEventListener('submit',ev=>{ev.preventDefault();ctx.setState({hair:Object.fromEntries(new FormData(ev.currentTarget))});ctx.closeModal();ctx.toast('내 모질을 기록했어요.');render();});
    }});
  }

  function saveDraft(showToast = true) {
    const d=ensureDraft();
    if(!d.customerName.trim()){ctx.toast('고객 이름을 입력해주세요.');root.querySelector('[name="customerName"]')?.focus();return false;}
    ctx.updateCard({...d,customerName:d.customerName.trim()});
    if(showToast) ctx.toast('상담 내용을 저장했어요.');
    return true;
  }

  function showCard() {
    if(!saveDraft(false))return;
    const c=ctx.getState().card,s=style(c.styleId),h=hair(),result=cardAIResult(c);
    ctx.openModal(`<div class="c-modal c-show-card">
      <div class="c-show-card-head"><img src="assets/logo-english.png" alt="lookbom"><span>STYLE CONSULTATION</span></div>
      <h2>${e(c.customerName)}님의<br>다음 스타일</h2>
      <div class="c-show-card-pair">
        <figure><div class="c-show-card-photo">${img(result?'card-source':'current')}</div><figcaption>${result?'내 원본 사진':'지금 머리 · 예시'}</figcaption></figure>
        <figure><div class="c-show-card-photo">${img(result?'card-result':s.id)}</div><figcaption>${result?'AI 합성 결과':'고른 스타일 · 예시'}</figcaption></figure>
      </div>
      <div class="c-show-style"><h3>${e(s.name)}</h3>${statusBadge(c)}</div>
      <dl><div><dt>원하는 점</dt><dd>${e(c.wants||'상담하며 정할게요')}</dd></div><div><dt>피하고 싶은 점</dt><dd>${e(c.avoids||'없음')}</dd></div><div><dt>기록한 모질</dt><dd>${e(h.texture)} · ${e(h.thickness)} 굵기</dd></div><div><dt>아침 손질</dt><dd>${e(h.time)}</dd></div>${result?`<div><dt>합성 설정</dt><dd>${e(result.bangs || '기본')} · ${e(result.tone || '내추럴')}</dd></div>`:''}${c.clientNote?`<div><dt>추가로 전할 말</dt><dd>${e(c.clientNote)}</dd></div>`:''}${c.designerNote?`<div><dt>디자이너 제안</dt><dd>${e(c.designerNote)}</dd></div>`:''}</dl>
      <p class="c-control-note">${result?'AI 생성 참고 이미지 · 실제 시술 결과와 다를 수 있어요.':'스타일 예시 · 최종 시술은 상담 후 결정해요.'}</p>
      <button class="btn btn-primary c-full" id="c-show-download">카드 파일로 저장</button>
    </div>`,{wide:false,onMount:(el)=>{const scope=el?.querySelector?el:document;scope.querySelector('#c-show-download')?.addEventListener('click',()=>ctx.exportCard());}});
  }

  function click(ev) {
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
    if(a==='create-card'){
      const c=ctx.getState().card;
      const result=activeAIResult();
      if(resultOptionsChanged(result))return openAI();
      const extras=[bangs!=='기본'?`앞머리: ${bangs}`:'',tone!=='내추럴'?`컬러: ${tone}`:''].filter(Boolean).join(' · ');
      const draft=cardDraft?{...cardDraft}:{};
      const existingNote=draft.clientNote??c.clientNote??'';
      const clientNote=extras&&!existingNote.includes(extras)?[existingNote,extras].filter(Boolean).join('\n'):existingNote;
      const media=result?{aiResultId:result.id,aiSourceId:result.id,aiModel:result.model,aiGeneratedAt:result.createdAt}:{aiResultId:null,aiSourceId:null,aiModel:null,aiGeneratedAt:null};
      page='card';cardDraft=null;ctx.updateCard({...draft,...media,styleId:current().id,status:'draft',sent:false,designerNote:'',clientNote});render();root.querySelector('.c-scroll')?.scrollTo(0,0);ctx.toast(result?'AI 합성 결과를 상담 카드에 담았어요.':'스타일 예시로 상담 카드를 만들었어요.');
    }
    if(a==='upload'||a==='ai-open')openAI();
    if(a==='ai-download'){const result=activeAIResult();if(result)ctx.ai.downloadResult(result.id);}
    if(a==='export'){if(saveDraft(false))ctx.exportCard();}
    if(a==='show-card')showCard();
    if(a==='salon')ctx.navigateMode('salon');
    if(a==='send-card'){
      if(!saveDraft(false))return;
      ctx.updateCard({sent:true,status:'pending',designerNote:''});
      ctx.toast('체험 상담 카드가 미용실 화면에 전달됐어요.');render();
    }
    if(a==='accept'){ctx.updateCard({status:'confirmed'});ctx.toast('디자이너와 상담 내용을 확정했어요.');render();}
  }

  function input(ev) {
    if(ev.target.id==='c-search'){
      query=ev.target.value;
      clearTimeout(typingTimer);
      typingTimer=setTimeout(()=>{const start=ev.target.selectionStart;render();const target=root.querySelector('#c-search');target?.focus();try{target?.setSelectionRange(start,start);}catch{}},180);
    }
    if(ev.target.closest('#c-card-form') && ev.target.name){ensureDraft()[ev.target.name]=ev.target.value;}
    if(ev.target.classList.contains('c-compare-range')){
      compareValue=Number(ev.target.value);
      const before=root.querySelector('.c-compare-before'),divider=root.querySelector('.c-compare-divider');
      if(before)before.style.clipPath=`inset(0 ${100-compareValue}% 0 0)`;
      if(divider)divider.style.left=`${compareValue}%`;
    }
  }

  function change(ev) {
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
    if(cardFormFocused()){pendingRefresh=true;return;}
    if(pendingCardNavigation){page='card';pendingCardNavigation=false;}
    pendingRefresh=false;
    render();
  }

  function focusout() {
    queueMicrotask(()=>{if(!disposed&&pendingRefresh&&!cardFormFocused())refreshFromState();});
  }

  root.addEventListener('click',click);root.addEventListener('input',input);root.addEventListener('change',change);root.addEventListener('submit',submit);root.addEventListener('focusout',focusout);
  const unsubscribe=ctx.subscribe(refreshFromState);
  const unsubscribeAI=ctx.ai?.subscribe(refreshFromState);
  render();
  ctx.ai?.hydrate?.().catch(()=>{});
  return ()=>{disposed=true;unsubscribe?.();unsubscribeAI?.();clearTimeout(typingTimer);root.removeEventListener('click',click);root.removeEventListener('input',input);root.removeEventListener('change',change);root.removeEventListener('submit',submit);root.removeEventListener('focusout',focusout);};
}


