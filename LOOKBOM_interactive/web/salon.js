import {transitionCard} from './consultation.mjs';
import {isRealtimeHair} from './media-kind.mjs';

const seedCards = [
  {id:'demo-seojun',customerName:'이서준',styleId:'parting',wants:'과하지 않은 볼륨 · 자연스러운 가르마',avoids:'옆머리가 뜨는 느낌',salon:'봄결 헤어 성수',sent:true,status:'pending',designerNote:'',clientNote:'평소 드라이만 가볍게 해요.',time:'15:30',service:'커트 · 다운펌',texture:'직모',thickness:'굵음'},
  {id:'demo-jiwoo',customerName:'박지우',styleId:'softbob',wants:'턱선 아래의 부드러운 단발',avoids:'무거운 일자 라인',salon:'봄결 헤어 성수',sent:true,status:'confirmed',customerApproved:true,salonApproved:true,designerNote:'끝선에 가벼운 질감을 더하고 볼륨을 살릴게요.',clientNote:'손질이 쉬웠으면 좋겠어요.',time:'17:00',service:'커트',texture:'반곱슬',thickness:'가늘음'}
];

const labels = {draft:'작성 중',pending:'검토 대기',proposed:'고객 확인 대기',confirmed:'상담 내용 합의',completed:'시술 완료'};

export function mountSalon(root, ctx) {
  let view = 'today', filter = 'all', search = '', selectedId = 'main', tablet = false;
  const draftNotes = {}, draftMemos = {}, draftServices = {};
  const e = ctx.escape;
  const ico = (name,size=22) => ctx.icon(name,size);
  const styleFor = id => ctx.styles.find(s => s.id === id) || ctx.styles[0];
  const aiResultFor = card => {
    if (!card.main || !card.aiResultId) return null;
    const result = ctx.ai?.getResult?.(card.aiResultId);
    return result?.styleId === card.styleId && card.aiSourceId === result.id && result.sourceURL && result.resultURL ? result : null;
  };
  const cardPortrait = card => aiResultFor(card) ? 'card-result' : card.styleId;
  const generatedDate = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '저장한 사진' : new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(date);
  };
  const allCards = () => {
    const state = ctx.getState();
    return [{...state.card,id:state.card.id,main:true,service:styleFor(state.card.styleId).category,texture:state.hair.texture,thickness:state.hair.thickness,density:state.hair.density,damage:state.hair.damage,careTime:state.hair.time},...(state.salonDemoCards || seedCards).map(c=>({...c,main:false}))];
  };
  const active = () => allCards().find(c => c.main ? selectedId === 'main' : c.id === selectedId) || allCards()[0];
  const mainKey = c => c.main ? 'main' : c.id;
  const update = (card, patch) => {
    if (card.main) ctx.updateCard(patch);
    else ctx.setState({salonDemoCards:(ctx.getState().salonDemoCards || seedCards).map(c=>c.id===card.id?{...c,...patch}:c)});
  };
  const act = (card, action, payload={}) => {
    try {
      if(card.main) ctx.consultationAction(action,payload);
      else update(card,transitionCard(card,action,payload));
      return true;
    } catch(error) {ctx.toast(error?.message || '상담 상태를 확인한 뒤 다시 시도해 주세요.');return false;}
  };
  const preferredDate = card => card.preferredDate || '희망일 미정';
  const badge = c => `<span class="s-status s-status-${c.status}">${e(labels[c.status] || c.status)}</span>`;
  const empty = (title,text) => `<div class="s-empty">${ico('search',30)}<h3>${title}</h3><p>${text}</p></div>`;

  function renderSidebar() {
    const name = ctx.getState().salonSettings?.name || '봄결 헤어 성수';
    return `<aside class="s-sidebar"><a class="s-brand" href="#salon" aria-label="룩봄 살롱 홈"><img src="assets/logo-english.png" alt="lookbom"><span>SALON</span></a><nav class="s-side-nav" aria-label="미용실 메뉴">${[
      ['today','calendar','상담함'],['records','user','고객 기록'],['library','bookmark','스타일 보관함'],['settings','settings','설정']
    ].map(([id,icon,title])=>`<button type="button" data-view="${id}" aria-label="${e(title)}" class="s-nav-item ${view===id?'active':''}" ${view===id?'aria-current="page"':''}>${ico(icon)}<span>${title}</span>${id==='today'?`<em>${allCards().filter(c=>c.sent&&c.status==='pending').length}</em>`:''}</button>`).join('')}</nav><div class="s-partner"><span class="s-partner-icon">봄</span><div><strong>${e(name)}</strong><span>파트너 매장 · 체험</span></div></div></aside>`;
  }

  function renderHeader() {
    const title = {today:'상담함',records:'고객 기록',library:'스타일 보관함',settings:'매장 설정'}[view];
    return `<header class="s-header"><div><p class="s-header-kicker">LOOKBOM WORKSPACE</p><h1>${title}</h1></div><div class="s-header-right">${view!=='settings'?`<label class="s-search">${ico('search',20)}<input id="salon-search" type="search" placeholder="${view==='library'?'스타일 이름 검색':'고객 이름 검색'}" value="${e(search)}" aria-label="${view==='library'?'스타일 이름 검색':'고객 이름 검색'}"></label>`:''}<button class="s-avatar" type="button" data-view="settings" aria-label="매장 설정 열기">봄</button></div></header>`;
  }

  function renderToday() {
    const cards = allCards().filter(c => (c.customerName.includes(search) || styleFor(c.styleId).name.includes(search)) && (filter==='all'||filter==='pending'&&c.sent&&['pending','proposed'].includes(c.status)||filter==='upcoming'&&c.status==='confirmed'||filter==='completed'&&c.status==='completed'));
    const selected = active();
    return `<div class="s-workspace"><aside class="s-queue"><div class="s-queue-top"><div><strong>방문 전, 먼저 만나는 취향</strong><p>고객이 고른 스타일을 확인해 보세요.</p></div><span class="s-today-pill">상담</span></div><div class="s-filter-tabs" role="group" aria-label="상담 상태">${[['all','전체'],['pending','검토 대기'],['upcoming','합의 완료'],['completed','완료']].map(([id,name])=>`<button type="button" data-filter="${id}" class="${filter===id?'active':''}" aria-pressed="${filter===id}">${name}</button>`).join('')}</div><div class="s-queue-label"><span>상담 고객</span><span>${cards.length}명</span></div><div class="s-customer-list">${cards.length?cards.map(c=>`<button type="button" class="s-customer ${mainKey(c)===selectedId?'active':''}" data-customer="${mainKey(c)}" aria-pressed="${mainKey(c)===selectedId}">${ctx.photo(cardPortrait(c),'s-avatar-photo')}<span class="s-customer-copy"><strong>${e(c.customerName)} <small>${c.main?'':'예시'}</small></strong><span>${e(styleFor(c.styleId).name)}</span><em>${e(labels[c.status])} · ${e(preferredDate(c))}</em></span>${ico('chevron-right',16)}</button>`).join(''):empty('해당 상담이 없어요','다른 상태를 선택하거나 검색어를 바꿔보세요.')}</div><div class="s-queue-help">${ico('share',18)}<p>같은 브라우저의 고객 앱에서<br>보낸 카드가 연결됩니다.</p></div></aside><section class="s-detail" aria-label="고객 상담 카드">${renderDetail(selected)}</section></div>`;
  }

  function renderDetail(c, focus=false) {
    const style = styleFor(c.styleId), key = mainKey(c), note = draftNotes[key] ?? c.proposal?.note ?? c.designerNote ?? '';
    const aiResult = aiResultFor(c);
    const realtime = isRealtimeHair(aiResult);
    const sourceURL = c.main ? ctx.ai?.getCardSourceURL?.(c) : '';
    const hasSource = Boolean(aiResult || sourceURL);
    const sourcePhoto = hasSource ? 'card-source' : c.main ? 'current' : c.styleId;
    const resultPhoto = aiResult ? 'card-result' : c.styleId;
    const photoClass = `s-detail-photo${hasSource?' s-ai-photo':''}`;
    const proposal = c.proposal && styleFor(c.proposal.styleId);
    const memo = draftMemos[key] ?? c.salonMemo ?? '';
    const record = {...{services:'',resultNote:'',nextVisit:''},...c.serviceRecord,...draftServices[key]};
    const agreed = c.status==='confirmed' && c.customerApproved && c.salonApproved;
    return `<div class="s-detail-heading"><div><p class="eyebrow">${e(c.id)} · ${c.main?'고객 앱 연결':'예시 고객'}</p><h2>${e(c.customerName)}님의 스타일 카드 ${badge(c)}</h2></div><div class="s-detail-tools">${!focus?`<button class="btn btn-secondary s-tablet-btn" type="button" data-action="tablet" aria-label="태블릿에서 열기">${ico('tablet',18)}<span>함께 보기</span></button>`:''}<button type="button" class="icon-btn" data-action="export" aria-label="상담 카드 저장">${ico('download',20)}</button></div></div>
      ${!c.sent?`<div class="s-draft-banner">${ico('info',20)}<div><strong>고객 앱과 연결된 미리보기 카드예요.</strong><p>고객 앱에서 전달하면 검토 대기로 바뀝니다.</p></div><button class="btn btn-secondary" type="button" data-action="customer">고객 앱 열기</button></div>`:''}
      <p class="s-local-notice">${ico('info',16)}같은 브라우저의 고객 앱과 연결되는 체험입니다. 방문 희망일은 예약 확정이 아니에요.</p>
      ${aiResult?`<div class="s-ai-context"><span class="s-ai-badge">${realtime?'체험 촬영':'AI 생성'}</span><time datetime="${e(aiResult.createdAt || '')}">${e(generatedDate(aiResult.createdAt))}</time><p>${realtime?'기기에서 촬영한 원본과 헤어 체험 사진을 함께 확인해 주세요.':'고객이 올린 원본과 AI가 생성한 스타일을 함께 확인해 주세요.'}</p></div>`:''}
      <div class="s-comparison"><figure><figcaption><span>${hasSource?'고객 원본 사진':'지금 머리 · 예시'}</span><small>${hasSource?realtime?'체험 촬영 원본':'고객 업로드':'사진 미첨부'}</small></figcaption>${ctx.photo(sourcePhoto,photoClass)}</figure><figure><figcaption><span>${aiResult?realtime?'헤어 체험 사진':'AI 스타일 미리보기':'고객이 고른 스타일'}</span><small>${e(style.name)}</small></figcaption>${ctx.photo(resultPhoto,photoClass)}<span class="s-photo-label">${aiResult?realtime?'체험 · ':'AI · ':''}${e(style.name)}</span></figure></div>
      ${aiResult?`<p class="s-ai-disclaimer">${realtime?'헤어 체험용 미리보기이며 실제 시술 결과와 다를 수 있어요. 모질·손상도와 시술 가능 여부는 최종 상담에서 확인해 주세요.':'AI 이미지는 얼굴의 세부가 달라질 수 있어요. 실제 모질·손상도와 시술 가능 여부는 최종 상담에서 확인해 주세요.'}</p>`:''}
      <div class="s-consult-data"><div><span>방문 희망일</span><p>${e(preferredDate(c))} · 예약 전 요청</p></div><div><span>최근 1년 시술 이력</span><p>${e(c.treatmentHistory || '미입력 · 상담 시 확인')}</p></div><div><span>원하는 점</span><p>${e(c.wants || '아직 작성하지 않았어요.')}</p></div><div><span>피하고 싶은 점</span><p>${e(c.avoids || '아직 작성하지 않았어요.')}</p></div><div><span>모질 · 굵기</span><p>${e(c.texture || '미입력')} · ${e(c.thickness || '미입력')}</p></div><div><span>숱 · 손상도</span><p>${e(c.density || '미입력')} · ${e(c.damage || '미입력')}</p></div><div><span>아침 손질 시간</span><p>${e(c.careTime || '미입력')}</p></div>${c.clientNote?`<div><span>고객의 요청 · 질문</span><p>${e(c.clientNote)}</p></div>`:''}</div>
      ${proposal?`<section class="s-proposal-panel" aria-label="디자이너 제안 비교"><div class="s-section-title"><h3>고객의 선택과 제안</h3><span>${c.customerApproved?'고객 확인 완료':'고객 확인 대기'}</span></div><div class="s-comparison"><figure><figcaption>고객이 고른 스타일</figcaption>${ctx.photo(c.styleId,'s-proposal-photo')}<p>${e(style.name)}</p></figure><figure><figcaption>디자이너의 제안</figcaption>${ctx.photo(proposal.id,'s-proposal-photo')}<p>${e(proposal.name)}</p></figure></div><p class="s-proposal-note">${e(c.proposal.note)}</p><p class="s-section-help">고객이 수락하기 전에는 고객의 선택과 사진이 바뀌지 않아요.</p></section>`:''}
      <div class="s-agreement" aria-label="상담 합의 상태"><span class="${c.customerApproved?'approved':''}">${ico(c.customerApproved?'check-circle':'user',17)}고객 ${c.customerApproved?'동의 완료':'확인 전'}</span><span class="${c.salonApproved?'approved':''}">${ico(c.salonApproved?'check-circle':'scissors',17)}디자이너 ${c.salonApproved?'제안 확인':'검토 전'}</span><p>고객의 동의 후에 상담 내용이 확정됩니다.</p></div>
      ${c.status!=='completed'?`<form class="s-designer-form" id="designer-form"><div class="s-form-title"><label for="designer-note">고객에게 전달할 제안</label><span>고객 앱에 공개되는 내용이에요.</span></div><textarea id="designer-note" name="designerNote" rows="3" maxlength="2000" placeholder="길이, 볼륨, 시술 방향을 적어주세요.">${e(note)}</textarea><div class="s-detail-footer"><p>${ico('info',16)}다른 스타일은 스타일 보관함에서 골라 제안하세요. 제안 후에는 고객의 수락이 필요해요.</p><div class="s-actions"><button type="button" class="btn btn-secondary" data-view="library">다른 스타일 찾기</button><button type="button" class="btn btn-secondary" data-action="confirm" ${!c.sent?'disabled':''}>고른 스타일로 제안</button><button type="submit" class="btn btn-primary" ${!c.sent?'disabled':''}>제안 보내기</button></div></div></form>`:''}
      ${!focus?`<form class="s-private-form" id="salon-memo-form"><div class="s-section-title"><label for="salon-memo">매장 전용 메모</label><span>함께 보기 · 고객 카드에 표시하지 않아요.</span></div><textarea id="salon-memo" name="salonMemo" rows="3" maxlength="2000" placeholder="매장에서만 참고할 내용을 적어주세요.">${e(memo)}</textarea><div class="s-private-actions"><span>이 브라우저 안에만 저장됩니다.</span><button type="submit" class="btn btn-secondary">매장 메모 저장</button></div></form>`:''}
      ${agreed||c.status==='completed'?`<form class="s-service-form" id="service-form"><div class="s-section-title"><h3>${c.status==='completed'?'시술 완료 기록':'시술을 마친 뒤 남기기'}</h3><span>고객의 카드에도 표시됩니다.</span></div><label class="field">진행한 시술<input name="services" id="service-services" required maxlength="300" placeholder="예: 레이어드 커트, 톤 다운" value="${e(record.services)}" ${c.status==='completed'?'readonly':''}></label><label class="field">시술 결과 · 관리 안내<textarea name="resultNote" id="service-result-note" rows="3" maxlength="2000" placeholder="오늘의 시술과 관리 방법을 기록하세요." ${c.status==='completed'?'readonly':''}>${e(record.resultNote)}</textarea></label><label class="field">다음 방문 추천일<input type="date" name="nextVisit" id="service-next-visit" value="${e(record.nextVisit)}" ${c.status==='completed'?'readonly':''}></label><p class="s-section-help">추천일은 예약이 아닙니다. 시술 사진은 고객 동의 방식이 정해진 뒤 연결합니다.</p><div class="s-actions">${c.status==='completed'?`<button type="button" class="btn btn-secondary" data-action="reopen">상담 다시 열기</button>`:`<button type="submit" class="btn btn-primary">시술 완료 기록 저장</button>`}</div></form>`:''}`;
  }

  function renderRecords() {
    const cards = allCards().filter(c=>c.customerName.includes(search));
    return `<section class="s-page-body"><div class="s-page-intro"><div><h2>고객의 취향이 쌓이는 곳</h2><p>상담 카드와 디자이너 메모를 한 번에 확인하세요.</p></div><span class="s-count-chip">${cards.length}명의 고객</span></div><div class="s-record-table"><div class="s-record-header"><span>고객</span><span>선택한 스타일</span><span>상담 상태</span><span>방문 희망일</span><span></span></div>${cards.length?cards.map(c=>`<button class="s-record-row" type="button" data-record="${mainKey(c)}"><span class="s-record-person">${ctx.photo(cardPortrait(c),'s-avatar-photo')}<strong>${e(c.customerName)}</strong></span><span>${e(styleFor(c.styleId).name)}</span><span>${badge(c)}</span><span>${e(preferredDate(c))}</span><span>${ico('chevron-right',18)}</span></button>`).join(''):empty('검색 결과가 없어요','다른 고객 이름으로 검색해 보세요.')}</div><div class="s-record-note">상담 카드와 예시 고객 기록은 현재 브라우저에 저장됩니다. 업로드한 사진과 AI 결과는 저장한 브라우저에서 확인할 수 있어요.</div></section>`;
  }

  function renderLibrary() {
    const styles = ctx.styles.filter(s=>s.name.includes(search)||s.category.includes(search)), saved = ctx.getState().saved;
    return `<section class="s-page-body"><div class="s-page-intro"><div><h2>상담에 영감을 더하는 스타일</h2><p>스타일을 저장하고 선택한 고객에게 제안해 보세요.</p></div><span class="s-count-chip">저장 ${saved.length}</span></div><div class="s-style-grid">${styles.length?styles.map(s=>`<article class="s-style-card"><button class="s-style-open" type="button" data-style="${e(s.id)}" aria-label="${e(s.name)} 자세히 보기">${ctx.photo(s.id,'s-library-photo')}</button><button class="s-style-save ${saved.includes(s.id)?'active':''}" type="button" data-save-style="${e(s.id)}" aria-label="${e(s.name)} ${saved.includes(s.id)?'저장 취소':'저장'}" aria-pressed="${saved.includes(s.id)}">${ico('bookmark',21)}</button><div><h3>${e(s.name)}</h3><p>${e(s.length)} · ${e(s.mood)}</p><span>${e(s.category)} · 손질 ${e(s.care)}</span></div></article>`).join(''):empty('스타일을 찾지 못했어요','다른 스타일 이름으로 검색해 보세요.')}</div></section>`;
  }

  function renderSettings() {
    const settings = ctx.getState().salonSettings || {};
    return `<section class="s-page-body s-settings"><div class="s-page-intro"><div><h2>우리 매장에 맞게</h2><p>상담 화면에 표시할 매장 정보를 설정하세요.</p></div></div><form id="salon-settings" class="s-settings-card"><div class="s-settings-icon">${ico('settings',28)}</div><h3>매장 프로필</h3><label class="field">매장 이름<input name="salonName" value="${e(settings.name || '봄결 헤어 성수')}" required maxlength="30" placeholder="매장 이름"></label><label class="field">담당 디자이너<input name="designer" value="${e(settings.designer || '봄 디자이너')}" required maxlength="30"></label><label class="field">상담 기본 메모<textarea name="welcome" rows="3" maxlength="300" placeholder="방문 전 확인할 안내를 적어주세요.">${e(settings.welcome || '고객님의 모질과 현재 길이를 보고 가장 잘 어울리는 방향을 함께 찾아드릴게요.')}</textarea></label><div class="s-settings-save"><span>현재 브라우저에 저장됩니다.</span><button type="submit" class="btn btn-primary">설정 저장</button></div></form><div class="s-settings-about"><img src="assets/symbol.png" alt=""><div><h3>lookbom for salon</h3><p>고객의 상상과 디자이너의 감각이 만나는 곳.</p><span>A3 · SAME-BROWSER PREVIEW</span></div></div><button type="button" class="s-reset" data-action="reset">체험 데이터 초기화</button></section>`;
  }

  function renderTablet() {
    const c = active();
    return `<div class="s-tablet"><header class="s-tablet-header"><div><img src="assets/logo-english.png" alt="lookbom"><span>함께 정하는 오늘의 머리</span></div><div><span class="s-status s-status-proposed">함께 상담 중</span><button class="btn btn-secondary" type="button" data-action="exit-tablet">매장 화면으로</button></div></header><div class="s-tablet-content">${renderDetail(c,true)}</div></div>`;
  }

  function render() {
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    const focusId = focused?.id;
    const selection = focused && 'selectionStart' in focused ? [focused.selectionStart,focused.selectionEnd] : null;
    root.innerHTML = tablet ? renderTablet() : `<div class="s-app">${renderSidebar()}<main class="s-main">${renderHeader()}${view==='today'?renderToday():view==='records'?renderRecords():view==='library'?renderLibrary():renderSettings()}</main></div>`;
    if (focusId) {
      const next=root.querySelector(`#${focusId}`);
      if(next){next.focus({preventScroll:true});if(selection&&next.setSelectionRange&&next.type!=='search')try{next.setSelectionRange(...selection);}catch{}}
    }
  }

  function showStyle(id) {
    const style=styleFor(id), c=active();
    ctx.openModal(`<div class="s-style-modal">${ctx.photo(style.id,'s-modal-photo')}<div><p class="eyebrow">STYLE REFERENCE</p><h2>${e(style.name)}</h2><p>${e(style.description||`${style.length} 길이에 ${style.mood} 무드를 더한 스타일이에요.`)}</p><div class="s-modal-tags">${(style.tags||[style.length,style.mood]).map(t=>`<span>${e(t)}</span>`).join('')}</div><label class="s-modal-field" for="salon-style-note">고객에게 전달할 이유<textarea id="salon-style-note" rows="3" maxlength="2000">${e(draftNotes[mainKey(c)] ?? `${style.name} 스타일을 함께 확인해 보세요.`)}</textarea></label><button class="btn btn-primary" id="salon-propose-style" type="button" ${!c.sent||c.status==='completed'?'disabled':''}>${e(c.customerName)}님께 제안 보내기</button><p class="s-modal-note">${!c.sent?'고객 앱에서 카드를 전달한 뒤 제안할 수 있어요.':c.status==='completed'?'완료한 상담을 다시 연 뒤 제안할 수 있어요.':'고객의 원래 선택은 유지되며, 고객이 수락하면 최종 스타일이 바뀝니다.'}</p></div></div>`,{onMount:(el)=>{
      const host=el && el.querySelector?el:document;
      host.querySelector('#salon-propose-style')?.addEventListener('click',()=>{
        const note=host.querySelector('#salon-style-note').value.trim();
        if(!act(c,'propose',{styleId:style.id,note}))return;
        draftNotes[mainKey(c)]=note;
        ctx.closeModal();view='today';search='';filter='all';render();ctx.toast('제안을 보냈어요. 고객 앱에서 수락하거나 다시 요청할 수 있어요.');
      });
    }});
  }

  function clickHandler(event) {
    const button=event.target.closest('button, a.s-brand');if(!button||!root.contains(button))return;
    if(button.matches('.s-brand')){event.preventDefault();view='today';search='';render();return;}
    if(button.dataset.view){view=button.dataset.view;search='';tablet=false;render();return;}
    if(button.dataset.filter){filter=button.dataset.filter;render();return;}
    if(button.dataset.customer){selectedId=button.dataset.customer;render();return;}
    if(button.dataset.record){selectedId=button.dataset.record;view='today';search='';filter='all';render();return;}
    if(button.dataset.style){showStyle(button.dataset.style);return;}
    if(button.dataset.saveStyle){const id=button.dataset.saveStyle,saved=ctx.getState().saved;ctx.setState({saved:saved.includes(id)?saved.filter(x=>x!==id):[...saved,id]});return;}
    const action=button.dataset.action,c=active();
    if(action==='tablet'){tablet=true;render();root.scrollIntoView({behavior:'smooth',block:'start'});}
    if(action==='exit-tablet'){tablet=false;render();}
    if(action==='customer')ctx.navigateMode('customer');
    if(action==='export'){
      if(c.main)ctx.exportCard();
      else{const {salonMemo,...publicCard}=c;const blob=new Blob([JSON.stringify(publicCard,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`lookbom-${c.customerName}-상담기록.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);ctx.toast('매장 전용 메모를 제외한 예시 고객 기록을 저장했어요.');}
    }
    if(action==='confirm'){
      const note=(draftNotes[mainKey(c)] ?? '').trim() || `고르신 ${styleFor(c.styleId).name} 스타일로 진행하는 방향을 제안합니다. 세부 시술은 방문 시 함께 확인해 주세요.`;
      if(act(c,'confirm',{note}))ctx.toast('고른 스타일로 제안을 보냈어요. 고객의 확인을 기다립니다.');
    }
    if(action==='reopen'&&act(c,'reopen')){delete draftServices[mainKey(c)];ctx.toast('상담을 다시 열었어요. 변경한 내용은 고객과 다시 합의해 주세요.');}
    if(action==='reset')ctx.clearDemo();
  }

  function inputHandler(event) {
    if(event.target.id==='salon-search'){search=event.target.value;render();}
    if(event.target.id==='designer-note')draftNotes[mainKey(active())]=event.target.value;
    if(event.target.id==='salon-memo')draftMemos[mainKey(active())]=event.target.value;
    const serviceFields={'service-services':'services','service-result-note':'resultNote','service-next-visit':'nextVisit'};
    if(serviceFields[event.target.id]){const key=mainKey(active());draftServices[key]={...draftServices[key],[serviceFields[event.target.id]]:event.target.value};}
  }

  function submitHandler(event) {
    if(event.target.id==='designer-form'){
      event.preventDefault();const c=active(),note=(draftNotes[mainKey(c)]??c.proposal?.note??c.designerNote??'').trim();
      if(!note){ctx.toast('고객에게 전달할 수정 제안을 적어주세요.');root.querySelector('#designer-note')?.focus();return;}
      if(act(c,'propose',{styleId:c.proposal?.styleId||c.styleId,note}))ctx.toast('제안을 보냈어요. 고객 앱에서 확인하고 답할 수 있어요.');
    }
    if(event.target.id==='salon-memo-form'){
      event.preventDefault();const c=active();update(c,{salonMemo:(draftMemos[mainKey(c)]??c.salonMemo??'').trim()});ctx.toast('매장 전용 메모를 저장했어요. 함께 보기에는 표시하지 않아요.');
    }
    if(event.target.id==='service-form'){
      event.preventDefault();const c=active(),data=new FormData(event.target);
      const serviceRecord={services:String(data.get('services')||'').trim(),resultNote:String(data.get('resultNote')||'').trim(),nextVisit:String(data.get('nextVisit')||'')};
      if(!serviceRecord.services){ctx.toast('실제로 진행한 시술을 입력해 주세요.');root.querySelector('#service-services')?.focus();return;}
      if(act(c,'complete',{serviceRecord})){delete draftServices[mainKey(c)];ctx.toast('시술 완료 기록을 저장했어요. 고객 카드에서도 확인할 수 있어요.');}
    }
    if(event.target.id==='salon-settings'){
      event.preventDefault();const data=new FormData(event.target),name=String(data.get('salonName')).trim();
      if(!name){ctx.toast('매장 이름을 입력해 주세요.');return;}
      const changed=name!==ctx.getState().card.salon;
      if(changed&&!act({...ctx.getState().card,main:true},'edit',{salon:name}))return;
      ctx.setState({salonSettings:{name,designer:String(data.get('designer')).trim(),welcome:String(data.get('welcome')).trim()}});
      ctx.toast(changed?'매장 설정을 저장했어요. 변경된 상담 카드는 고객 앱에서 다시 전달해 주세요.':'매장 설정을 저장했어요.');
    }
  }

  root.addEventListener('click',clickHandler);root.addEventListener('input',inputHandler);root.addEventListener('submit',submitHandler);
  const unsubscribe=ctx.subscribe(()=>render());
  const unsubscribeAI=ctx.ai?.subscribe?.(()=>{if(view!=='settings')render();}) || (()=>{});
  render();
  return()=>{unsubscribe();unsubscribeAI();root.removeEventListener('click',clickHandler);root.removeEventListener('input',inputHandler);root.removeEventListener('submit',submitHandler);};
}



