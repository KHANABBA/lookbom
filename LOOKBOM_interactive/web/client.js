import {isRealtimeHair} from './media-kind.mjs';
import {createSearchInputController} from './search-input.mjs';
import {cardContent,photoHero,customerNotice,salonDisplayName,hairProfileDescription,visitControls} from './customer-v5.mjs';
import {formatVisitDate,visitTimeExpired,VISIT_TIME_SLOTS,consultationEditChanged,isCalendarDate} from './consultation.mjs';
import {selectedHairValues} from './hair-profile.mjs';

const PRIVATE_CUSTOMER_FIELDS=Object.freeze(['customerName','wants','avoids','clientNote','salonId','preferredDate','preferredTime','treatmentHistory']);
const PRIVATE_CUSTOMER_LABELS={customerName:'고객 이름',wants:'원하는 점',avoids:'피하고 싶은 점',clientNote:'디자이너에게 전할 말',salonId:'미용실 번호',preferredDate:'방문 희망일',preferredTime:'희망 시간',treatmentHistory:'최근 시술'};

export function mountCustomer(root, ctx) {
  const e = ctx.escape;
  const ico = (name, size = 22) => ctx.icon(name, size);
  let page = 'discover';
  let savedView='styles',photoIntent='card';
  let lastConsultationId=ctx.getState().card.id;
  let category = '추천';
  let query = '';
  let filters = { length: '전체', bangs: '전체', care: '전체', mood: '전체' };
  let compare = false;
  let compareValue = 50;
  let adjustment = '스타일';
  let tone = '내추럴';
  let bangs = '기본';
  let cardDraft = null;
  let draftCardId=null,draftBaseRevision=null,draftRecordSignature=null,writingPrivateDraft=false,privateWarningKey='';
  let lastCardRevision=ctx.getState().card.revision,lastCardStatus=ctx.getState().card.status;
  let visitWarning = false;
  const visitIncomplete={preferredDate:false,preferredTime:false};
  let visitDateBeforeInput;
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
  const statuses = {draft: '작성 중', pending: '미용실 검토 대기', asked:'다시 상담 중', proposed: '디자이너 제안 도착', confirmed: '상담 내용 확정', completed: '시술 완료', cancelled:'상담 취소'};
  const hair = () => ctx.getState().hair;
  const resultLabel = record => isRealtimeHair(record)?'헤어 체험 사진':'AI 합성 결과';
  const statusBadge = (card) => `<span class="c-status c-status-${e(card.status || 'draft')}">${ico(card.status === 'confirmed' || card.status === 'completed' ? 'check' : 'cards', 14)}${statuses[card.status] || statuses.draft}</span>`;
  const hasCardPhoto = card => !!ctx.ai?.getCardSourceURL?.(card);
  const hairSummary = h => hairProfileDescription(h).summary;

  function act(action, payload = {}, options = {}) {
    try {ctx.consultationAction(action,payload,options);return true;}
    catch(error){ctx.toast(error?.message||'상담 상태를 변경하지 못했어요.');return false;}
  }

  const terminalCard=card=>['completed','cancelled'].includes(card.status);
  const storedDraft=(id=ctx.getState().card.id)=>ctx.getCustomerDraft?.(id)||null;
  function privateDraftSignature(value){return value?JSON.stringify([value.baseRevision,PRIVATE_CUSTOMER_FIELDS.filter(field=>Object.hasOwn(value.fields,field)).map(field=>[field,value.fields[field]]),value.unfinishedVisit.preferredDate,value.unfinishedVisit.preferredTime]):null;}
  function privateSnapshotCurrent(id,expected){
    if(privateDraftSignature(storedDraft(id))===expected)return true;
    ctx.closeModal();resetLocalDraft();page='card';pendingRefresh=false;
    ctx.toast('이 기기의 작성 초안이 바뀌었어요. 최신 작성 내용을 다시 확인해 주세요.');render();return false;
  }
  function resetLocalDraft(){cardDraft=null;draftCardId=null;draftBaseRevision=null;draftRecordSignature=null;visitIncomplete.preferredDate=visitIncomplete.preferredTime=false;visitDateBeforeInput=undefined;privateWarningKey='';}
  function privateMutation(operation){
    writingPrivateDraft=true;
    try{operation();return true;}catch(error){ctx.toast(error?.message||'작성 초안을 다시 확인해 주세요.');return false;}
    finally{writingPrivateDraft=false;}
  }
  function privateDraftBlocked(present=false){
    const card=ctx.getState().card,saved=storedDraft(card.id),blocked=terminalCard(card)||saved&&saved.baseRevision!==card.revision;
    if(!blocked)return false;
    const key=`${card.id}:${card.revision}:${card.status}:${saved?.baseRevision??''}`;
    if(present||privateWarningKey!==key){ctx.toast(terminalCard(card)?'종료된 상담은 기록으로 남아요. 작성 초안은 확인하거나 버릴 수 있어요.':'상담이 바뀌었어요. 최신 내용을 확인한 뒤 작성 초안을 다시 불러와 주세요.');privateWarningKey=key;}
    pendingRefresh=true;if(present){page='card';render();}
    return true;
  }
  function persistPrivateDraft(fields={}){
    const card=ctx.getState().card;if(terminalCard(card))return false;
    if(typeof ctx.saveCustomerDraft!=='function')return true;
    const patch=Object.fromEntries(PRIVATE_CUSTOMER_FIELDS.filter(field=>Object.hasOwn(fields,field)&&typeof fields[field]==='string').map(field=>[field,fields[field]]));
    return privateMutation(()=>ctx.saveCustomerDraft(card.id,patch,{baseRevision:draftBaseRevision,unfinishedVisit:{preferredDate:visitIncomplete.preferredDate,preferredTime:visitIncomplete.preferredTime}}));
  }
  function consumePrivateOptions(target,requested,saved=storedDraft(target.id)){
    return requested&&saved&&saved.baseRevision===target.revision&&!saved.unfinishedVisit.preferredDate&&!saved.unfinishedVisit.preferredTime?{consumeCustomerDraft:true}:{};
  }
  function privateDraftText(saved){
    return PRIVATE_CUSTOMER_FIELDS.filter(field=>Object.hasOwn(saved.fields,field)||saved.unfinishedVisit[field]===true).map(field=>`${PRIVATE_CUSTOMER_LABELS[field]}: ${saved.unfinishedVisit[field]===true?'입력 미완료 — 다시 입력하거나 지워 주세요.':saved.fields[field]||'(비움)'}`).join('\n');
  }
  function privateDraftBanner(card){
    const saved=storedDraft(card.id);if(!saved)return'';
    const terminal=terminalCard(card),stale=saved.baseRevision!==card.revision,unfinished=saved.unfinishedVisit.preferredDate||saved.unfinishedVisit.preferredTime;
    const message=terminal?'종료된 상담의 작성 초안이 이 기기에 남아 있어요. 기존 기록에는 적용하지 않으며 확인·복사·버리기만 할 수 있어요.':stale?'상담 내용이 바뀌었어요. 최신 상담과 보관된 작성 내용을 확인한 뒤 다시 불러오거나 버려 주세요.':unfinished?'날짜와 시간을 다시 입력하거나 명시적으로 지워 주세요. 끝내지 않은 입력값은 자동으로 되살리지 않아요.':'작성 중인 내용은 이 기기에만 보관돼요. 저장·전달 전에는 미용실에 보이지 않아요.';
    return `<section class="c-card-section" data-customer-draft-banner role="status"><p>${message}</p><details><summary>보관된 작성 내용 보기</summary><textarea class="field" readonly rows="5" aria-label="보관된 작성 초안" data-customer-draft-text>${e(privateDraftText(saved))}</textarea></details><div class="c-modal-actions">${!terminal&&stale?'<button type="button" class="btn btn-secondary" data-c="recover-customer-draft">최신 상담 확인 후 초안 다시 불러오기</button>':''}${!terminal&&!stale&&unfinished?'<button type="button" class="btn btn-secondary" data-c="clear-unfinished-visit">끝내지 않은 날짜·시간 지우기</button>':''}<button type="button" class="c-text-btn" data-c="copy-customer-draft">복사할 내용 선택</button><button type="button" class="c-text-btn" data-c="discard-customer-draft">작성 초안 버리기</button></div></section>`;
  }

  function markNoticeRead(card=ctx.getState().card) {
    const notice=customerNotice(card);if(!notice||ctx.getState().customerNoticeSeen?.[card.id]===notice.key)return;
    ctx.setState({customerNoticeSeen:{...ctx.getState().customerNoticeSeen,[card.id]:notice.key}});
  }

  function sameTarget(target) {
    const current=ctx.getState().card;
    if(disposed||current.id!==target.id||current.revision!==target.revision){ctx.toast('상담 내용이 바뀌었어요. 현재 내용을 확인하고 다시 진행해 주세요.');return false;}
    return true;
  }

  function withEditConsent(target,changed,commit) {
    if(!changed||!['pending','asked','proposed','confirmed'].includes(target.status)){commit(false);return true;}
    const message=target.status==='confirmed'?'확정이 풀려요. 카드를 고칠까요?':'수정하면 받은 제안과 확인 상태가 풀리고 미용실과 다시 확인해요. 카드를 고칠까요?';
    ctx.openModal(`<div class="c-modal"><h2>${message}</h2><p>기존 상담 기록은 남습니다. 계속 작성하면 아직 저장하지 않은 내용과 받은 제안을 그대로 유지해요.</p><button type="button" class="btn btn-primary" id="c-confirm-edit">내용 고치기</button><button type="button" class="btn btn-secondary" id="c-cancel-edit">계속 작성</button></div>`,{onMount:el=>{
      el.querySelector('#c-cancel-edit').addEventListener('click',()=>ctx.closeModal());
      el.querySelector('#c-confirm-edit').addEventListener('click',()=>{if(!sameTarget(target))return;ctx.closeModal();return commit(true);});
    }});
    return false;
  }

  function editCard(patch,after,showToast=false,{consumeCustomerDraft=false}={}) {
    const target={...ctx.getState().card},privateBefore=storedDraft(target.id),privateSignature=privateDraftSignature(privateBefore);let changed;
    try{changed=consultationEditChanged(target,patch);}catch(error){ctx.toast(error.message||'상담 내용을 확인해 주세요.');return false;}
    return withEditConsent(target,changed,confirmed=>{
      if(!sameTarget(target)||!privateSnapshotCurrent(target.id,privateSignature))return;
      const consume=consumePrivateOptions(target,consumeCustomerDraft,privateBefore);
      if((changed||consume.consumeCustomerDraft)&&!act('edit',patch,{cardId:target.id,expectedRevision:target.revision,confirmEdit:confirmed,...consume}))return;
      if(changed||consume.consumeCustomerDraft)resetLocalDraft();
      if(showToast)ctx.toast(changed?'상담 내용을 저장했어요.':'변경된 내용이 없어요.',{kind:'success'});
      if(after)after();else render();
    });
  }

  function draftPatch() {
    const draft={...ensureDraft()},settings=ctx.getState().salonSettings;
    draft.customerName=(draft.customerName||'').trim();
    if(draft.salonId===settings?.id)draft.salon=settings.name;
    return draft;
  }

  function setDraftField(name,value,{persist=true}={}) {
    if(!PRIVATE_CUSTOMER_FIELDS.includes(name)||typeof value!=='string'||privateDraftBlocked())return cardDraft;
    const draft=ensureDraft();draft[name]=value;
    if(name==='salonId')draft.salon=value===ctx.getState().salonSettings?.id?ctx.getState().salonSettings.name:ctx.getState().card.salon;
    if(persist)persistPrivateDraft({[name]:value});
    return draft;
  }

  function refreshVisitControls(now=new Date()) {
    const controls=visitControls(ensureDraft(),{now,warning:visitWarning,incomplete:Object.values(visitIncomplete).some(Boolean)});
    const date=root.querySelector('[name="preferredDate"]'),time=root.querySelector('[name="preferredTime"]');
    // Rewriting an unchanged bound can reset a native date/time edit buffer.
    const setBound=(input,name,value)=>{if(!input)return;const next=value||null;if(input.getAttribute?.(name)===next)return;if(next)input.setAttribute?.(name,next);else input.removeAttribute?.(name);};
    setBound(date,'min',controls.firstDate);setBound(date,'max',controls.lastDate);setBound(time,'min',controls.timeMin);
    const slots=root.querySelector('.c-visit-slots'),note=root.querySelector('#c-visit-note');
    if(slots)slots.innerHTML=controls.timeChoices;if(note)note.textContent=controls.dayNote;
  }

  function updateVisitInput(input,commit=false) {
    const field=input.name;if(!['preferredDate','preferredTime'].includes(field))return;
    if(privateDraftBlocked())return;
    const draft=ensureDraft();
    const patch={};
    if(field==='preferredDate'&&visitDateBeforeInput===undefined)visitDateBeforeInput=draft.preferredDate;
    visitIncomplete[field]=input.validity?.badInput===true||(commit&&visitIncomplete[field]&&input.value==='');
    if(!visitIncomplete[field]){setDraftField(field,input.value,{persist:false});patch[field]=input.value;}
    visitWarning=false;
    if(commit&&field==='preferredDate'&&!visitIncomplete[field]&&input.checkValidity?.()!==false){
      if(input.value!==visitDateBeforeInput&&isCalendarDate(input.value)&&draft.preferredTime&&visitTimeExpired(draft.preferredDate,draft.preferredTime)){
        draft.preferredTime='';patch.preferredTime='';visitIncomplete.preferredTime=false;const time=root.querySelector('[name="preferredTime"]');if(time)time.value='';
      }
      visitDateBeforeInput=undefined;
    }
    persistPrivateDraft(patch);refreshVisitControls();
  }

  function visitFieldsValid(unfinishedOnly=false) {
    const saved=storedDraft(),matching=!!saved&&saved.baseRevision===ctx.getState().card.revision;
    for(const field of ['preferredDate','preferredTime']){
      const input=root.querySelector(`[name="${field}"]`);
      const incomplete=visitIncomplete[field]||matching&&saved.unfinishedVisit[field]||input?.validity?.badInput===true;
      if(incomplete||!unfinishedOnly&&input?.checkValidity?.()===false){
        if(!input){page='card';render();}
        refreshVisitControls();ctx.toast('방문 날짜와 시간을 올바르게 끝까지 입력해 주세요.');const target=input||root.querySelector(`[name="${field}"]`);target?.reportValidity?.();target?.focus();return false;
      }
    }
    return true;
  }

  function unfinishedVisitInput() {
    const saved=storedDraft(),matching=!!saved&&saved.baseRevision===ctx.getState().card.revision;
    return Object.values(visitIncomplete).some(Boolean)||matching&&Object.values(saved.unfinishedVisit).some(Boolean)||['preferredDate','preferredTime'].some(field=>root.querySelector(`[name="${field}"]`)?.validity?.badInput===true);
  }

  function draftChanged() {
    return !!cardDraft&&consultationEditChanged(ctx.getState().card,draftPatch());
  }

  function startDraft(keepSelection=false) {
    const state=ctx.getState(),selected=state.selectedStyle;
    ctx.startNewConsultation({retry:state.card.status==='cancelled',clearDate:true});
    if(keepSelection)ctx.setState({selectedStyle:selected});
    cardDraft=null;
    visitWarning=false;
    visitIncomplete.preferredDate=visitIncomplete.preferredTime=false;
    visitDateBeforeInput=undefined;
  }

  function serviceRecord(card) {
    if(card.status!=='completed'||!card.serviceRecord)return '';
    const record=card.serviceRecord,p=card.resultPhoto;
    const media=p?.photoId&&!p.deletedAt?ctx.ai?.getServicePhoto?.(p.photoId):null;
    const valid=media&&media.cardId===card.id;
    return '<section class="c-card-section c-visit-result"><h3>방문 기록</h3><dl>'+[['시술 내용',record.services],['관리 안내',record.resultNote],['다음 방문 제안',record.nextVisit]].filter(([,value])=>value).map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+e(value)+'</dd></div>').join('')+'</dl>'+(!record.services&&!record.resultNote&&!record.nextVisit?'<p>시술을 마쳤어요. 추가 기록은 남기지 않았습니다.</p>':'')+(valid?'<img class="c-result-photo" src="'+e(media.photoURL)+'" alt="동의하고 보관한 시술 결과 사진"><p>'+(p.consentScope==='promotion'&&!p.promotionRevokedAt?'기록 보관과 매장 홍보에 동의한 사진':'방문 기록으로 보관한 사진')+'</p><button class="c-text-btn" data-c="delete-result-photo">결과 사진 지우기</button>'+(p.consentScope==='promotion'&&!p.promotionRevokedAt?'<button class="c-text-btn" data-c="withdraw-promotion">홍보 동의 철회</button>':''):'')+(p?.takedownRequestedAt?'<p class="c-control-note">'+(p.takedownConfirmedAt?'미용실이 홍보 게시 중단 처리를 확인했어요.':'홍보 게시 중단 요청이 이 기기의 미용실 화면에 표시돼요. 외부 게시물은 매장에 직접 확인해 주세요.')+'</p>':'')+'</section>';
  }

  function proposalSection(card) {
    const proposal=card.proposal;
    if(!proposal&& !card.designerNote)return '';
    const proposedStyle=proposal?style(proposal.styleId):null;
    const canReply=card.status==='proposed'&&proposal;
    return `<section class="c-designer-note"><span>${ico('cards',18)}디자이너의 답장</span>${proposedStyle?`<div class="c-proposal-pair"><figure><div>${img(card.styleId)}</div><figcaption>내가 고른 머리<strong>${e(style(card.styleId).name)}</strong></figcaption></figure><figure><div>${img(proposedStyle.id)}</div><figcaption>함께 확인할 제안<strong>${e(proposedStyle.name)}</strong></figcaption></figure></div>`:''}<p>${e(proposal?.note||card.designerNote||'고른 스타일로 진행할 수 있어요. 내용을 확인해 주세요.')}</p>${canReply?`<div class="c-proposal-actions"><button class="btn btn-primary" data-c="accept">이 내용에 동의하고 확정</button><button class="btn btn-secondary" data-c="keep-original">처음 고른 머리로 다시 요청</button><button class="c-text-btn" data-c="ask-designer">디자이너에게 질문하기</button></div><small>확정 후 내용을 바꾸면 서로 다시 확인해요.</small>`:''}</section>`;
  }

  function askDesigner() {
    ctx.openModal(`<div class="c-modal c-question-modal"><span class="c-overline">TALK ABOUT YOUR LOOK</span><h2>궁금한 점을 남겨주세요</h2><form id="c-question-form"><label class="c-field-label">디자이너에게 물어볼 말<textarea class="field" name="question" rows="4" maxlength="200" required placeholder="예: 제안한 길이도 묶을 수 있나요?"></textarea></label><p class="c-control-note">같은 브라우저의 매장 화면에 질문이 반영돼요.</p><button class="btn btn-primary c-full" type="submit">질문 보내기</button></form></div>`,{onMount:el=>el.querySelector('#c-question-form').addEventListener('submit',ev=>{ev.preventDefault();const note=new FormData(ev.currentTarget).get('question')?.trim();if(!note)return;if(act('ask',{note})){cardDraft=null;ctx.closeModal();ctx.toast('질문을 매장 화면에 남겼어요.',{kind:'success'});render();}})});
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
    const cards=ctx.getAllConsultations?.()||[ctx.getState().card];
    const alert=cards.some(c=>{const notice=customerNotice(c);return notice&&ctx.getState().customerNoticeSeen?.[c.id]!==notice.key;});
    return '<header class="c-header"><img class="c-logo" src="assets/logo-english.png" alt="lookbom"><div class="c-header-actions"><button class="icon-btn" data-c="page" data-page="notifications" aria-label="상담 알림">'+ico('bell',23)+(alert?'<i class="c-alert-dot"></i>':'')+'</button><button class="icon-btn" data-c="page" data-page="saved" aria-label="보관함">'+ico('bookmark',23)+'</button></div></header>';
  }

  function header(title, action = '') {
    return `<header class="c-header c-header-center"><button class="icon-btn" data-c="page" data-page="discover" aria-label="발견으로 돌아가기">${ico('arrow-left',23)}</button><h1>${title}</h1>${action || '<span class="c-header-spacer"></span>'}</header>`;
  }

  function nav() {
    const card=ctx.getState().card,notice=customerNotice(card),unread=notice&&ctx.getState().customerNoticeSeen?.[card.id]!==notice.key;
    return `<nav class="c-bottom-nav" aria-label="고객 앱 메뉴">${[['discover','compass','발견'],['tryon','face','내 얼굴로'],['card','cards','상담 카드'],['saved','bookmark','보관함']].map(([id, icon, label])=>`<button class="c-nav-btn ${page===id?'is-active':''}" data-c="page" data-page="${id}" aria-label="${label}" ${page===id?'aria-current="page"':''}>${ico(icon,26)}${id==='card'&&unread?'<span class="c-unread"></span>':''}</button>`).join('')}</nav>`;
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
    return `<div class="c-section-heading"><div><h2>${query?'찾고 있던 스타일':category==='추천'?'스타일 둘러보기':`${category} 스타일`}</h2></div><span class="c-count">${list.length}개</span></div><div class="c-style-grid">${list.length?list.map(cardTile).join(''):`<div class="c-empty">${ico('search',32)}<h3>다른 스타일도 찾아볼까요?</h3><p>검색어나 필터를 조금 바꿔보세요.</p><button class="btn btn-secondary" data-c="reset-filters">전체 스타일 보기</button></div>`}</div>`;
  }

  function discover() {
    const count = Object.values(filters).filter(v=>v!=='전체').length;
    return `${logoHeader()}<div class="c-scroll">${photoHero(ctx,img)}<div class="c-search-wrap"><label class="c-search">${ico('search',21)}<input id="c-search" type="search" placeholder="레이어드컷, 묶이는 단발" value="${e(query)}" aria-label="원하는 헤어스타일 검색"></label><button class="c-search-filter" data-c="filters" aria-label="스타일 필터 ${count}개 선택">${ico('sliders',22)}${count?`<b>${count}</b>`:''}</button></div><div class="c-categories" role="tablist" aria-label="스타일 분류">${['추천','커트','펌','컬러','남성'].map(c=>`<button role="tab" aria-selected="${category===c}" class="${category===c?'is-active':''}" data-c="category" data-value="${c}">${c}</button>`).join('')}</div><div class="c-filter-row">${[['length','길이'],['bangs','앞머리'],['care','손질'],['mood','분위기']].map(([key,label])=>`<button class="c-filter-chip ${filters[key]!=='전체'?'is-selected':''}" data-c="filters" data-key="${key}">${filters[key]==='전체'?label:e(filters[key])}${ico('chevron',14)}</button>`).join('')}</div><div data-c-search-results>${discoveryResults()}</div><div class="c-small-banner"><span class="c-banner-symbol">${ico('face',27)}</span><div><b>사진으로 보는 것과 나에게 하는 건 다르니까</b><p>내 모질을 기록하고 상담을 준비해보세요.</p></div><button class="icon-btn" data-c="hair" aria-label="내 모질 기록">${ico('plus',20)}</button></div><div class="c-bottom-space"></div></div>`;
  }

  function detail(id) {
    const s = style(id);
    const saved = ctx.getState().saved.includes(s.id);
    ctx.openModal(`<div class="c-modal c-detail"><div class="c-detail-photo">${img(s.id)}</div><div class="c-detail-body"><span class="c-overline">LOOKBOM STYLE EDIT</span><h2>${e(s.name)}</h2><p class="c-detail-description">${e(s.description || '내가 원하는 분위기를 찾고, 디자이너와 함께 완성해보세요.')}</p><div class="c-tag-row">${[s.length,s.mood,`${s.care} 손질`,...(s.tags||[]).slice(0,1)].map(t=>`<span>${e(t)}</span>`).join('')}</div><div class="c-detail-tip">${ico('face',20)}<p>같은 스타일도 모질과 현재 길이에 따라 달라요.<br>미용실에서 디자이너와 한 번 더 확인해보세요.</p></div><div class="c-detail-buttons"><button class="btn btn-secondary" data-modal-save aria-label="${saved?'보관 취소':'스타일 보관'}">${ico('bookmark',21)}${saved?'보관됨':'보관'}</button><button class="btn btn-primary" data-modal-try>내 얼굴로 보기</button><button class="btn btn-secondary" data-modal-card>합성 없이 상담 카드 만들기</button></div></div></div>`, {onMount: (el) => {
      const scope = el?.querySelector ? el : document;
      scope.querySelector('[data-modal-save]')?.addEventListener('click', ev => {
        toggleSave(id);
        const active=ctx.getState().saved.includes(id);
        ev.currentTarget.innerHTML=`${ico('bookmark',21)}${active?'보관됨':'보관'}`;
        ev.currentTarget.setAttribute('aria-label',active?'보관 취소':'스타일 보관');
      });
      scope.querySelector('[data-modal-card]')?.addEventListener('click',()=>{
        if(['completed','cancelled'].includes(ctx.getState().card.status))startDraft();
        editCard({...(cardDraft?draftPatch():{}),styleId:id},()=>{cardDraft=null;page='card';ctx.closeModal();render();});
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
    const c=ctx.getState().card,saved=storedDraft(c.id),signature=privateDraftSignature(saved)??'';
    const storedChanged=typeof ctx.getCustomerDraft==='function'&&!cardFormFocused()&&!writingPrivateDraft&&draftRecordSignature!==signature;
    if (!cardDraft||draftCardId!==c.id||draftBaseRevision!==c.revision||storedChanged) {
      cardDraft={customerName:c.customerName,wants:c.wants,avoids:c.avoids,clientNote:c.clientNote||'',salon:c.salon,salonId:c.salonId||ctx.getState().salonSettings?.id||'local-salon',preferredDate:c.preferredDate||'',preferredTime:c.preferredTime||'',treatmentHistory:c.treatmentHistory||''};
      draftCardId=c.id;draftBaseRevision=c.revision;draftRecordSignature=signature;visitDateBeforeInput=undefined;
      visitIncomplete.preferredDate=visitIncomplete.preferredTime=false;
      if(!terminalCard(c)&&saved&&saved.baseRevision===c.revision){
        for(const field of PRIVATE_CUSTOMER_FIELDS)if(Object.hasOwn(saved.fields,field))cardDraft[field]=saved.fields[field];
        for(const field of ['preferredDate','preferredTime']){visitIncomplete[field]=saved.unfinishedVisit[field]===true;if(visitIncomplete[field])cardDraft[field]='';}
        if(cardDraft.salonId===ctx.getState().salonSettings?.id)cardDraft.salon=ctx.getState().salonSettings.name;
      }
    }
    return cardDraft;
  }

  function card() {
    const c=ctx.getState().card,saved=storedDraft(c.id),display={...ensureDraft()};
    for(const field of ['preferredDate','preferredTime'])if(visitIncomplete[field])display[field]='';
    return header('상담 카드','<button class="icon-btn" data-c="export" aria-label="상담 카드 파일 저장">'+ico('download',22)+'</button>')+'<div class="c-scroll c-card-scroll">'+privateDraftBanner(c)+cardContent({ctx,draft:display,style:style(c.styleId),img,proposal:proposalSection(c),service:serviceRecord(c),badge:statusBadge,visitWarning,draftLocked:!terminalCard(c)&&!!saved&&saved.baseRevision!==c.revision})+'<div class="c-bottom-space"></div></div>';
  }

  function saved() {
    const items=ctx.styles.filter(s=>ctx.getState().saved.includes(s.id));
    const cards=ctx.getAllConsultations?.()||[ctx.getState().card];
    const results=ctx.ai?.getState().results||[];
    const tabs='<div class="c-categories" role="tablist" aria-label="보관함 분류">'+[['styles','스타일'],['looks','내 미리보기'],['visits','상담·방문 기록']].map(([id,label])=>'<button role="tab" aria-selected="'+(savedView===id)+'" data-c="saved-tab" data-value="'+id+'">'+label+'</button>').join('')+'</div>';
    const history='<div class="c-history-list">'+cards.map(c=>'<button class="c-card-section" data-c="open-consultation" data-id="'+e(c.id)+'"><span>'+e(salonDisplayName(c,ctx.getState()))+'</span><strong>'+e(style(c.styleId).name)+'</strong><span>'+e(statuses[c.status]||'작성 중')+' · '+e(formatVisitDate(c.preferredDate))+'</span></button>').join('')+'</div>';
    const looks='<div class="c-style-grid">'+(results.length?results.map(r=>'<article class="c-style-tile"><button class="c-image-button" data-c="saved-result" data-id="'+e(r.id)+'" aria-label="저장한 미리보기 확인"><img src="'+e(ctx.ai.getResultURL(r.id))+'" alt="'+e(style(r.styleId).name)+' 내 미리보기"></button><h3>'+e(style(r.styleId).name)+'</h3><p>이 브라우저에 저장됨</p></article>').join(''):'<div class="c-empty"><h3>아직 저장한 미리보기가 없어요</h3><p>내 사진이나 카메라로 스타일을 먼저 확인해 보세요.</p><button class="btn btn-primary" data-c="page" data-page="tryon">내 얼굴로 보기</button></div>')+'</div>';
    const stylesHTML='<div class="c-style-grid">'+(items.length?items.map(cardTile).join(''):'<div class="c-empty"><h3>마음에 드는 머리를 모아보세요</h3><button class="btn btn-primary" data-c="page" data-page="discover">스타일 둘러보기</button></div>')+'</div>';
    return header('보관함')+'<div class="c-scroll">'+tabs+(savedView==='visits'?history:savedView==='looks'?looks:stylesHTML)+'<div class="c-bottom-space"></div></div>';
  }

  function notifications() {
    const cards=ctx.getAllConsultations?.()||[ctx.getState().card];
    const list=cards.flatMap(c=>{
      const rows=[];
      if(c.status==='proposed')rows.push('디자이너의 답장이 도착했어요. 내용을 확인하고 확정해 주세요.');
      if(c.photoRequest?.requestedAt&&!c.photoRequest?.receivedAt&&!['completed','cancelled'].includes(c.status))rows.push('미용실에서 지금 머리 사진을 요청했어요. 사진만 추가할 수 있어요.');
      if(c.status==='confirmed')rows.push('서로 상담 내용을 확정했어요. 방문 전 한 번 더 확인해요.');
      if(c.status==='completed')rows.push('시술을 마쳤어요. 보관함에 담아뒀어요.');
      if(c.status==='cancelled')rows.push('상담이 취소됐어요. 이전 기록은 그대로 남아 있어요.');
      if(c.resultPhoto?.takedownConfirmedAt)rows.push('미용실이 홍보 게시 중단 처리를 확인했어요.');
      return rows.map(text=>'<button class="c-card-section" data-c="open-consultation" data-id="'+e(c.id)+'"><strong>'+e(salonDisplayName(c,ctx.getState()))+'</strong><p>'+e(text)+'</p></button>');
    });
    return header('상담 알림')+'<div class="c-scroll c-notice-list"><p class="c-control-note">이 브라우저에서 생긴 상담 알림입니다. 문자나 다른 기기로 발송되지 않아요.</p>'+(list.length?list.join(''):'<div class="c-empty">'+ico('bell',32)+'<h3>새로운 상담 알림이 없어요</h3><p>미용실의 답장과 사진 요청을 여기서 확인할 수 있어요.</p></div>')+'<div class="c-bottom-space"></div></div>';
  }

  function render() {
    if(disposed) return;
    const scroll=root.querySelector('.c-scroll')?.scrollTop||0;
    root.innerHTML=`<section class="c-app" aria-label="룩봄 고객 앱">${page==='discover'?discover():page==='tryon'?tryon():page==='card'?card():page==='notifications'?notifications():saved()}<input type="file" id="c-consult-photo-input" accept="image/jpeg,image/png,image/webp" hidden aria-label="상담용 내 사진 선택">${nav()}</section>`;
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
    ctx.toast(has?'보관함에서 뺐어요.':'보관함에 담았어요.',{kind:'success'});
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
    const h=selectedHairValues(hair());
    const fields=[['texture','곱슬 정도',['직모','반곱슬','곱슬']],['thickness','모발 굵기',['가는','보통','굵은']],['density','모량',['적음','보통','많음']],['damage','손상 정도',['적음','보통','많음']],['time','아침 손질 시간',['5분 이내','10분 이내','15분 이상']]];
    ctx.openModal(`<div class="c-modal c-hair-modal"><span class="c-overline">MY HAIR PROFILE</span><h2>내 머리를 알려주세요</h2><p class="muted">아는 항목만 골라주세요. 아직 모르는 항목은 비워 둘 수 있어요.</p><form id="c-hair-form">${fields.map(([key,label,values])=>`<fieldset><legend>${label}</legend><div class="c-radio-chips">${['',...values,...(h[key]&&!values.includes(h[key])?[h[key]]:[])].map(v=>`<label><input type="radio" name="${key}" value="${e(v)}" ${(h[key]||'')===v?'checked':''}><span>${e(v||'아직 모름')}</span></label>`).join('')}</div></fieldset>`).join('')}<p class="c-control-note">자가 기록 정보예요. 디자이너가 상담 시 확인해요.</p><button class="btn btn-primary c-full" type="submit">내 모질 저장</button></form></div>`,{onMount:(el)=>{
      const scope=el?.querySelector?el:document;
      scope.querySelector('#c-hair-form')?.addEventListener('submit',ev=>{
        ev.preventDefault();const form=new FormData(ev.currentTarget),next=Object.fromEntries(fields.map(([key])=>[key,String(form.get(key)||'')])),target={...ctx.getState().card};
        if(!Object.values(next).some(value=>value.trim())){ctx.toast('아는 모질 항목을 하나 이상 골라 주세요.');return;}
        const current=selectedHairValues(hair()),snapshot=selectedHairValues(target.hairSnapshot);
        const changed=Object.keys(next).some(key=>next[key]!==String(current[key]||'')||next[key]!==String(snapshot[key]||''));
        withEditConsent(target,changed,confirmed=>{try{ctx.updateHair(next,{confirmEdit:confirmed});ctx.closeModal();ctx.toast('내 모질을 기록했어요.',{kind:'success'});render();}catch(error){ctx.toast(error.message||'모질을 저장하지 못했어요.');}});
      });
    }});
  }

  function saveDraft(showToast = true,after) {
    if(privateDraftBlocked(true))return false;
    if(!visitFieldsValid())return false;
    return editCard(draftPatch(),after,showToast,{consumeCustomerDraft:true});
  }

  function acceptProposal() {
    if(privateDraftBlocked(true))return;
    const target={...ctx.getState().card};
    const privateBefore=storedDraft(target.id),privateSignature=privateDraftSignature(privateBefore);
    const accept=(discardPrivate=false)=>{if(!sameTarget(target)||!privateSnapshotCurrent(target.id,privateSignature)||!act('accept',{}, {cardId:target.id,expectedRevision:target.revision}))return;if(discardPrivate&&privateBefore&&privateBefore.baseRevision===target.revision&&typeof ctx.dropCustomerDraft==='function'){if(!privateSnapshotCurrent(target.id,privateSignature))return;privateMutation(()=>ctx.dropCustomerDraft(target.id,{expectedBaseRevision:privateBefore.baseRevision}));}resetLocalDraft();ctx.closeModal();ctx.toast('양쪽이 확인한 상담 내용으로 확정했어요.',{kind:'success'});render();};
    if(!draftChanged()&&!unfinishedVisitInput()){accept();return;}
    ctx.openModal('<div class="c-modal"><h2>작성 중인 변경이 있어요</h2><p>저장된 제안만 확정하거나, 변경 내용을 저장하고 미용실과 다시 상담할 수 있어요. 계속 작성하면 제안과 작성 중 내용이 모두 남아요.</p><button type="button" class="btn btn-primary" id="c-discard-and-accept">작성 중 변경을 버리고 제안 확정</button><button type="button" class="btn btn-secondary" id="c-edit-instead">변경 내용 저장하고 다시 상담</button><button type="button" class="c-text-btn" id="c-keep-writing">계속 작성</button></div>',{onMount:el=>{
      el.querySelector('#c-discard-and-accept').addEventListener('click',()=>accept(true));
      el.querySelector('#c-keep-writing').addEventListener('click',()=>ctx.closeModal());
      el.querySelector('#c-edit-instead').addEventListener('click',()=>{if(!sameTarget(target)||!privateSnapshotCurrent(target.id,privateSignature))return;ctx.closeModal();if(!visitFieldsValid())return;const patch=draftPatch();if(!act('edit',patch,{cardId:target.id,expectedRevision:target.revision,confirmEdit:true,...consumePrivateOptions(target,true,privateBefore)}))return;resetLocalDraft();ctx.toast('바뀐 내용으로 미용실과 다시 확인해 주세요.',{kind:'success'});render();});
    }});
  }

  function reopenExpiredVisit(now=new Date()) {
    if(privateDraftBlocked(true))return false;
    const draft=ensureDraft();
    if(!visitTimeExpired(draft.preferredDate,draft.preferredTime,{now}))return false;
    draft.preferredTime='';
    if(visitTimeExpired(draft.preferredDate,'',{now}))draft.preferredDate='';
    visitIncomplete.preferredDate=visitIncomplete.preferredTime=false;
    persistPrivateDraft({preferredDate:draft.preferredDate,preferredTime:''});
    visitWarning=true;
    if(page!=='card'){page='card';render();}else{
      const date=root.querySelector('[name="preferredDate"]'),time=root.querySelector('[name="preferredTime"]');if(date)date.value=draft.preferredDate;if(time)time.value='';refreshVisitControls(now);
    }
    root.querySelector('#c-visit-choice')?.scrollIntoView?.({block:'center'});
    const input=root.querySelector(`[name="${draft.preferredDate?'preferredTime':'preferredDate'}"]`);
    input?.focus();
    try{input?.showPicker?.();}catch{/* Focus remains available where native pickers require another gesture. */}
    return true;
  }

  function showCard() {
    const c=ctx.getState().card,s=style(c.styleId),h=selectedHairValues(c.hairSnapshot||hair()),result=cardAIResult(c),source=hasCardPhoto(c);
    ctx.openModal(`<div class="c-modal c-show-card">
      <div class="c-show-card-head"><img src="assets/logo-english.png" alt="lookbom"><span>STYLE CONSULTATION</span></div>
      <h2>${c.customerName?`${e(c.customerName)}님의<br>다음 스타일`:'나의 스타일 상담 카드'}</h2>
      ${draftChanged()?'<p class="c-control-note">작성 중인 변경은 저장하지 않았어요. 이 화면은 저장된 상담 내용만 보여줘요.</p>':''}
      <div class="c-show-card-pair">
        <figure><div class="c-show-card-photo">${img(source?'card-source':'current')}</div><figcaption>${source?'내 원본 사진':'지금 머리 · 예시'}</figcaption></figure>
        <figure><div class="c-show-card-photo">${img(result?'card-result':s.id)}</div><figcaption>${result?resultLabel(result):'고른 스타일 · 예시'}</figcaption></figure>
      </div>
      <div class="c-show-style"><h3>${e(s.name)}</h3>${statusBadge(c)}</div>
      <dl>${[['미용실',salonDisplayName(c,ctx.getState())],['원하는 점',c.wants],['피하고 싶은 점',c.avoids],['기록한 모질',hairSummary(h)],['최근 시술',c.treatmentHistory],['방문 희망일',c.preferredDate?`${formatVisitDate(c.preferredDate)} · 예약 확정 전`:''],['추가로 전할 말',c.clientNote],['디자이너 답장',c.designerNote]].filter(([,value])=>value).map(([label,value])=>`<div><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`).join('')}${result?`<div><dt>${isRealtimeHair(result)?'체험 설정':'합성 설정'}</dt><dd>${e(result.bangs || '기본')} · ${e(result.tone || '내추럴')}</dd></div>`:''}</dl>
      ${serviceRecord(c)}
      <p class="c-control-note">${result?`${isRealtimeHair(result)?'기기에서 촬영한 헤어 체험 사진':'AI 생성 참고 이미지'} · 실제 시술 결과와 다를 수 있어요.`:'스타일 예시 · 최종 시술은 상담 후 결정해요.'}</p>
      <button class="btn btn-primary c-full" id="c-show-download">카드 파일로 저장</button>
    </div>`,{wide:false,onMount:(el)=>{const scope=el?.querySelector?el:document;scope.querySelector('#c-show-download')?.addEventListener('click',()=>ctx.exportCard());}});
  }

  async function deleteVisitPhoto(target,button) {
    button.disabled=true;
    const find=()=>ctx.getAllConsultations().find(card=>card.id===target.id);
    try{
      const before=find();
      if(before?.resultPhoto?.photoId!==target.resultPhoto.photoId)throw new Error('사진 정보가 바뀌었어요. 현재 기록을 확인해 주세요.');
      await ctx.ai.deleteServicePhoto(target.resultPhoto.photoId);
      const latest=find();
      if(latest?.resultPhoto?.photoId===target.resultPhoto.photoId){
        if(!act('delete-result-photo',{}, {cardId:latest.id,expectedRevision:latest.revision}))return;
      }
      if(!disposed){ctx.closeModal();render();ctx.toast('선택한 결과 사진을 지웠어요.');}
    }catch(error){if(!disposed)ctx.toast(error.message||'사진을 지우지 못했어요. 다시 시도해 주세요.');}
    finally{if(button.isConnected)button.disabled=false;}
  }

  async function click(ev) {
    const btn=ev.target.closest('[data-c]');if(!btn||!root.contains(btn)||btn.disabled)return;
    const a=btn.dataset.c;
    if(a==='copy-customer-draft'){const text=root.querySelector('[data-customer-draft-text]');text?.focus?.();text?.select?.();ctx.toast('선택된 작성 내용을 복사해 주세요.');return;}
    if(a==='discard-customer-draft'){const card=ctx.getState().card,saved=storedDraft(card.id);if(saved&&typeof ctx.dropCustomerDraft==='function'&&privateMutation(()=>ctx.dropCustomerDraft(card.id,{expectedBaseRevision:saved.baseRevision}))){resetLocalDraft();render();}return;}
    if(a==='recover-customer-draft'){const card=ctx.getState().card,saved=storedDraft(card.id);if(!terminalCard(card)&&saved&&typeof ctx.rebaseCustomerDraft==='function'&&privateMutation(()=>ctx.rebaseCustomerDraft(card.id,{expectedRevision:card.revision,expectedBaseRevision:saved.baseRevision}))){resetLocalDraft();ensureDraft();render();}return;}
    if(a==='clear-unfinished-visit'){if(privateDraftBlocked(true))return;const draft=ensureDraft(),saved=storedDraft(),patch={};for(const field of ['preferredDate','preferredTime'])if(visitIncomplete[field]||saved?.unfinishedVisit[field]){draft[field]='';patch[field]='';visitIncomplete[field]=false;}visitDateBeforeInput=undefined;visitWarning=false;persistPrivateDraft(patch);render();return;}
    if(a==='hero-photo'){photoIntent='hero';root.querySelector('#c-consult-photo-input')?.click();}
    if(a==='saved-tab'){savedView=btn.dataset.value;render();}
    if(a==='open-consultation'){const prior=ctx.getState().card.id;ctx.selectConsultation(btn.dataset.id);if(prior!==ctx.getState().card.id)cardDraft=null;page='card';markNoticeRead();try{await ctx.ai.selectCardMedia(ctx.getState().card);}catch(error){ctx.toast(error.message||'상담 사진을 불러오지 못했어요.');}if(!disposed)render();}
    if(a==='saved-result'){ctx.ai.openResult(btn.dataset.id);}
    if(a==='new-consultation'){startDraft();page='card';render();ctx.toast('이전 기록을 남기고 새 상담을 만들었어요.',{kind:'success'});}
    if(a==='visit-time'){
      if(privateDraftBlocked(true))return;
      const value=btn.dataset.value,draft=ensureDraft();
      if(!VISIT_TIME_SLOTS.includes(value))return;
      if(visitTimeExpired(draft.preferredDate,value)){visitWarning=true;refreshVisitControls();return;}
      draft.preferredTime=value;visitWarning=false;visitIncomplete.preferredTime=false;
      persistPrivateDraft({preferredTime:value});
      const input=root.querySelector('[name="preferredTime"]');if(input)input.value=value;refreshVisitControls();
      root.querySelector(`[data-c="visit-time"][data-value="${value}"]`)?.focus();
    }
    if(a==='toggle-choice'){
      if(privateDraftBlocked(true))return;
      const d=ensureDraft(),key=btn.dataset.field,value=btn.dataset.value;
      if(!['wants','avoids','treatmentHistory'].includes(key))return;
      let values=String(d[key]||'').split(/\s*[·,]\s*/).filter(Boolean);
      values=values.includes(value)?values.filter(x=>x!==value):value==='없음'?['없음']:[...values.filter(x=>x!=='없음'),value];
      setDraftField(key,values.join(' · '));render();
    }
    if(a==='cancel-consultation'){
      const target={...ctx.getState().card};
      ctx.openModal('<div class="c-modal"><h2>상담을 취소할까요?</h2><p>이전 상담은 기록으로 남아요. 취소한 카드는 수정하거나 확정할 수 없습니다. 매장 예약을 해 두셨다면 미용실에 따로 취소해 주세요.</p><form id="customer-cancel"><label class="c-field-label">취소 사유<textarea class="field" name="reason" rows="3" maxlength="400" placeholder="선택 사항"></textarea></label><button type="submit" class="btn btn-primary">상담 취소하기</button></form></div>',{onMount:el=>el.querySelector('#customer-cancel').addEventListener('submit',ev=>{ev.preventDefault();const reason=new FormData(ev.currentTarget).get('reason')||'';if(act('cancel',{by:'customer',reason},{cardId:target.id,expectedRevision:target.revision})){cardDraft=null;ctx.closeModal();render();ctx.toast('상담을 취소했어요.',{kind:'success'});}})});
    }
    if(a==='withdraw-promotion'){
      const target={...ctx.getState().card};
      ctx.openModal('<div class="c-modal"><h2>홍보 사용 동의를 철회할까요?</h2><p>이 기기의 미용실 화면에 홍보 게시 중단 요청을 남깁니다. 사진과 시술 기록은 보관되며 외부 게시물은 미용실에 직접 확인해 주세요.</p><button type="button" class="btn btn-primary" id="c-confirm-withdraw">홍보 동의 철회</button><button type="button" class="btn btn-secondary" id="c-keep-promotion">계속 허용</button></div>',{onMount:el=>{
        el.querySelector('#c-keep-promotion').addEventListener('click',()=>ctx.closeModal());
        el.querySelector('#c-confirm-withdraw').addEventListener('click',()=>{if(!sameTarget(target)||!act('withdraw-promotion',{}, {cardId:target.id,expectedRevision:target.revision}))return;ctx.closeModal();ctx.toast('이 기기의 미용실 화면에 홍보 중단 요청을 남겼어요.',{kind:'success'});render();});
      }});
    }
    if(a==='delete-result-photo'){
      const target={...ctx.getState().card};
      ctx.openModal('<div class="c-modal"><h2>결과 사진을 지울까요?</h2><p>이 기기의 고객·미용실 화면에서 사진을 지웁니다. 시술 기록과 메모는 남아요. 홍보 중인 사진은 게시 중단 요청도 남깁니다.</p><button class="btn btn-primary" id="delete-visit-photo">결과 사진 지우기</button></div>',{onMount:el=>el.querySelector('#delete-visit-photo').addEventListener('click',ev=>deleteVisitPhoto(target,ev.currentTarget))});
    }
    if(a==='ar-camera')ctx.openAR?.(current().id);
    if(a==='ai-analysis')ctx.advisor?.open('analysis');
    if(a==='ai-camera')ctx.camera?.open({onCapture:async file=>{await ctx.ai.setSourceFile(file);ctx.advisor?.open('analysis');}});
    if(a==='ai-consult')ctx.advisor?.open('consult');
    if(a==='ai-custom')ctx.ai?.open({styleId:current().id,bangs,tone,referenceMode:'custom'});
    if(a==='page'){page=btn.dataset.page;if(page==='card')markNoticeRead();if(page==='notifications')for(const card of ctx.getAllConsultations?.()||[ctx.getState().card])markNoticeRead(card);render();root.querySelector('.c-scroll')?.scrollTo(0,0);}
    if(a==='focus-search'){page='discover';render();root.querySelector('#c-search')?.focus();}
    if(a==='category'){category=btn.dataset.value;render();}
    if(a==='filters')filtersModal();
    if(a==='reset-filters'){query='';category='추천';filters={length:'전체',bangs:'전체',care:'전체',mood:'전체'};render();}
    if(a==='detail')detail(btn.dataset.id);
    if(a==='save')toggleSave(btn.dataset.id);
    if(a==='hair')hairModal();
    if(a==='edit-style'){
      const target=ctx.getState().card;
      try{if(!await ctx.ai.selectCardMedia(target))return ctx.toast('상담 사진이 바뀌었어요. 현재 카드에서 다시 열어주세요.');}catch(error){return ctx.toast(error.message||'상담 사진을 불러오지 못했어요.');}
      if(disposed||ctx.getState().card.id!==target.id)return;
      const result=cardAIResult();
      bangs=result?.bangs||target.styleOptions?.bangs||'기본';tone=result?.tone||target.styleOptions?.tone||'내추럴';
      page='tryon';adjustment='스타일';compare=false;ctx.setState({selectedStyle:ctx.getState().card.styleId});render();root.querySelector('.c-scroll')?.scrollTo(0,0);
    }
    if(a==='choose'){ctx.setState({selectedStyle:btn.dataset.id});}
    if(a==='compare'){compare=!compare;render();}
    if(a==='adjustment'){adjustment=btn.dataset.value;render();}
    if(a==='bangs'){bangs=btn.dataset.value;render();ctx.toast(`${bangs} 선택을 상담 카드에 함께 기록할게요.`);}
    if(a==='tone'){tone=btn.dataset.value;render();}
    if(a==='consult-photo'||a==='upload'){photoIntent='card';if(photoBusy)return ctx.toast('사진을 저장하고 있어요. 잠시 기다려 주세요.');root.querySelector('#c-consult-photo-input')?.click();}
    if(a==='create-card'){
      if(['completed','cancelled'].includes(ctx.getState().card.status))startDraft(true);
      if(photoBusy)return ctx.toast('사진 저장이 끝난 뒤 상담 카드를 만들어 주세요.');
      const c=ctx.getState().card;
      const chosenStyleId=current().id;
      const result=activeAIResult();
      if(resultOptionsChanged(result))return openAI();
      const draft=cardDraft?{...cardDraft}:{};
      const clientNote=draft.clientNote??c.clientNote??'';
      let media=result?{photoId:null,aiResultId:result.id,aiSourceId:result.id,aiModel:result.model,aiGeneratedAt:result.createdAt}:{aiResultId:null,aiModel:null,aiGeneratedAt:null};
      const candidate={...draft,...media,styleId:chosenStyleId,clientNote,styleOptions:{bangs,tone}},changes=consultationEditChanged(c,candidate)||(!result&&!!ctx.ai?.getSourceFile());
      withEditConsent(c,changes,async confirmed=>{
       btn.disabled=true;photoBusy=true;
       try{
        if(!result&&ctx.ai?.getSourceFile()){
          const source=await ctx.ai.saveSourceForCard();
          media={...media,photoId:source.id,aiSourceId:null};
        }
        if(disposed)return;
        if(current().id!==chosenStyleId){ctx.toast('스타일 선택이 바뀌었어요. 선택한 스타일로 다시 담아주세요.');return;}
        if(ctx.getState().card.id!==c.id){ctx.toast('상담 카드가 바뀌었어요. 현재 카드에서 다시 담아주세요.');return;}
        if(!act('edit',{...draft,...media,styleId:chosenStyleId,clientNote,styleOptions:{bangs,tone}},{cardId:c.id,expectedRevision:c.revision,confirmEdit:confirmed}))return;
        page='card';cardDraft=null;render();root.querySelector('.c-scroll')?.scrollTo(0,0);ctx.toast(result?`${isRealtimeHair(result)?'헤어 체험 사진을':'AI 합성 결과를'} 상담 카드에 담았어요.`:hasCardPhoto(ctx.getState().card)?'내 사진과 스타일을 상담 카드에 담았어요.':'스타일 예시로 상담 카드를 만들었어요.');
       }catch(error){ctx.toast(error?.message||'상담 사진을 저장하지 못했어요.');}finally{photoBusy=false;if(btn.isConnected)btn.disabled=false;}
      });
    }
    if(a==='ai-open')openAI();
    if(a==='ai-download'){const result=activeAIResult();if(result)ctx.ai.downloadResult(result.id);}
    if(a==='export')ctx.exportCard();
    if(a==='show-card')showCard();
    if(a==='salon')ctx.navigateMode('salon');
    if(a==='send-card'){
      const card=ctx.getState().card;
      if(privateDraftBlocked(true))return;
      if(['completed','cancelled'].includes(card.status)||card.styleSelected===false){act('send');return;}
      if(card.everSent&&card.status!=='draft'&&!draftChanged()){ctx.toast('변경된 내용이 없어 기존 상담과 제안을 유지했어요.');return;}
      if(!visitFieldsValid(true))return;
      if(reopenExpiredVisit())return;
      if(!visitFieldsValid())return;
      if(!ensureDraft().customerName?.trim()){page='card';render();ctx.toast('상담에 사용할 실제 이름을 입력해 주세요.');root.querySelector('[name="customerName"]')?.focus();return;}
      saveDraft(false,()=>{
        try{ctx.consultationAction('send');}
        catch(error){if(error?.code==='VISIT_TIME_EXPIRED'){reopenExpiredVisit();return;}ctx.toast(error?.message||'상담 상태를 변경하지 못했어요.');return;}
        ctx.toast('같은 브라우저의 매장 화면에 전달했어요.',{kind:'success'});render();
      });
    }
    if(a==='accept')acceptProposal();
    if(a==='keep-original')saveDraft(false,()=>{if(!act('keep-original'))return;cardDraft=null;ctx.toast('처음 고른 스타일로 다시 요청했어요.',{kind:'success'});render();});
    if(a==='ask-designer')saveDraft(false,askDesigner);
  }

  function input(ev) {
    if(ev.target.id==='c-search'){
      searchInput.input(ev);
    }
    if(cardFormCurrent(ev.target)&&ev.target.name){if(['preferredDate','preferredTime'].includes(ev.target.name))updateVisitInput(ev.target);else setDraftField(ev.target.name,ev.target.value);}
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
      const intent=photoIntent;photoIntent='card';
      if(['completed','cancelled'].includes(ctx.getState().card.status))startDraft(true);
      const target={...ctx.getState().card};
      const draft=cardDraft?{...cardDraft}:{};
      const requested=target.photoRequest?.requestedAt&&!target.photoRequest?.receivedAt&&!hasCardPhoto(target);
      withEditConsent(target,!requested,async confirmed=>{
       photoBusy=true;
       try{
        await ctx.ai.setSourceFile(file);
        const photo=await ctx.ai.saveSourceForCard();
        if(disposed)return;
        const action=requested?'attach-photo':'edit';
        const payload=requested?{photoId:photo.id}:{...draft,photoId:photo.id,aiResultId:null,aiSourceId:null,aiModel:null,aiGeneratedAt:null};
        if(!act(action,payload,{cardId:target.id,expectedRevision:target.revision,confirmEdit:confirmed}))return;
        if(intent==='hero')page='tryon';
        if(!requested)cardDraft=null;ctx.toast('내 사진을 이 브라우저에 저장했어요. 합성하거나 바로 상담할 수 있어요.');render();
       }catch(error){ctx.toast(error?.message||'사진을 준비하지 못했어요. 다시 선택해 주세요.');}finally{photoBusy=false;if(!disposed)render();}
      });
      return;
    }
    if(cardFormCurrent(ev.target)&&ev.target.name){
      const field=ev.target.name;
      if(['preferredDate','preferredTime'].includes(field))updateVisitInput(ev.target,true);else setDraftField(field,ev.target.value);
    }
  }

  function submit(ev){if(ev.target.id==='c-card-form'){ev.preventDefault();if(cardFormCurrent(ev.target))saveDraft();}}

  function cardFormCurrent(element){
    if(!root.contains(element))return false;
    const form=element.id==='c-card-form'?element:element.closest?.('#c-card-form');if(!form)return false;
    const card=ctx.getState().card,id=form.dataset?.cardId??draftCardId,revision=form.dataset?.revision!==undefined?Number(form.dataset.revision):draftBaseRevision;
    return id===card.id&&revision===card.revision;
  }

  function cardFormFocused() {
    return root.contains(document.activeElement) && !!document.activeElement?.closest('#c-card-form');
  }

  function refreshFromState() {
    if(disposed)return;
    const card=ctx.getState().card;
    const boundaryChanged=card.id!==lastConsultationId||card.revision!==lastCardRevision||card.status!==lastCardStatus;
    lastCardRevision=card.revision;lastCardStatus=card.status;
    // Inputs already saved their private entry. A changed canonical target must
    // not leave the former editable/native form active, even while focused.
    if(boundaryChanged){lastConsultationId=card.id;resetLocalDraft();visitWarning=false;pendingCardNavigation=false;}
    if(writingPrivateDraft&&!boundaryChanged)return;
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
    if(!boundaryChanged&&(cardFormFocused()||pointerAction||(page==='discover'&&root.contains(document.activeElement)&&document.activeElement?.id==='c-search'))){pendingRefresh=true;return;}
    if(pendingCardNavigation){page='card';pendingCardNavigation=false;}
    pendingRefresh=false;
    render();
  }

  function focusout(ev) {
    if(cardFormCurrent(ev.target)&&['preferredDate','preferredTime'].includes(ev.target.name))updateVisitInput(ev.target,true);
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


