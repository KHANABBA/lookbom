import {localCalendarDate,calendarDatePlusDays,consultationPhotoAccess,formatVisitDate,visitTimeExpired,VISIT_TIME_SLOTS} from './consultation.mjs';
import {selectedHairValues} from './hair-profile.mjs';

export function consultationSteps(card) {
  const step={draft:0,pending:1,asked:2,proposed:2,confirmed:3,completed:3,cancelled:-1}[card.status]??0;
  return `<ol class="c-consult-steps" aria-label="상담 진행 단계">${['작성','전달','답장 확인','확정'].map((label,i)=>`<li class="${i<=step?'is-done':''}" ${i===step?'aria-current="step"':''}><span>${i+1}</span>${label}</li>`).join('')}</ol>`;
}

export function salonDisplayName(card,state) {
  const settings=state.salonSettings||{};
  return !['completed','cancelled'].includes(card.status)&&card.salonId&&card.salonId===settings.id?settings.name||card.salon:card.salon||settings.name||'미용실';
}

export function customerNotice(card) {
  const request=card.photoRequest;
  if(card.status==='cancelled')return {key:`cancelled:${card.cancellation?.at||card.updatedAt||''}`,text:'상담이 취소됐어요. 기록과 취소 사유를 확인해 주세요.'};
  if(request?.requestedAt&&!request.receivedAt&&!['completed','cancelled'].includes(card.status))return {key:`photo:${request.requestedAt}`,text:'미용실에서 지금 머리 사진을 부탁했어요. 사진만 추가해 주세요.'};
  if(card.status==='proposed')return {key:`proposal:${[...(card.messages||[])].reverse().find(message=>message.actor==='salon')?.at||card.designerNote||''}`,text:'디자이너의 답장이 도착했어요. 내용을 확인해 주세요.'};
  return null;
}

export function hairProfileDescription(hair={}) {
  hair=selectedHairValues(hair);
  const labels={texture:'',thickness:'굵기 ',density:'모량 ',damage:'손상 ',time:'아침 손질 '};
  const values=Object.entries(labels).filter(([key])=>typeof hair?.[key]==='string'&&hair[key].trim()).map(([key,label])=>label+hair[key].trim());
  return {summary:values.length?values.join(' · '):'아직 모질을 적지 않았어요.',known:values.length>0,action:values.length?'고치기':'적기'};
}

export function visitControls(draft,{now=new Date(),warning=false,incomplete=false}={}) {
  const today=localCalendarDate(now),todayExpired=visitTimeExpired(today,'',{now}),selectedExpired=visitTimeExpired(draft.preferredDate,draft.preferredTime,{now});
  const keepsCustomToday=draft.preferredDate===today&&draft.preferredTime&&!selectedExpired;
  const firstDate=todayExpired&&!keepsCustomToday?calendarDatePlusDays(today,1):today,lastDate=calendarDatePlusDays(today,13);
  const minute=Math.min(1439,now.getHours()*60+now.getMinutes()+1),minimumTime=`${String(Math.floor(minute/60)).padStart(2,'0')}:${String(minute%60).padStart(2,'0')}`;
  const timeMin=draft.preferredDate===today?minimumTime:null;
  const dayNote=incomplete?'날짜와 시간을 끝까지 입력해 주세요.':warning?'골라둔 시간이 지났어요. 다시 골라주세요.':todayExpired&&!keepsCustomToday?'오늘은 고를 수 있는 시간이 지났어요.':draft.preferredDate===today&&visitTimeExpired(today,VISIT_TIME_SLOTS[0],{now})?'지난 시간은 고를 수 없어요.':'';
  const timeChoices=VISIT_TIME_SLOTS.map(value=>{const off=visitTimeExpired(draft.preferredDate,value,{now}),on=draft.preferredTime===value&&!off;const [hour,minutes]=value.split(':').map(Number),label=`${hour<12?'오전':'오후'} ${hour%12||12}:${String(minutes).padStart(2,'0')}`;return `<button type="button" class="c-visit-slot ${on?'is-selected':''}" data-c="visit-time" data-value="${value}" aria-pressed="${on}" ${off?'disabled':''}>${label}</button>`;}).join('');
  return {firstDate,lastDate,timeMin,timeChoices,dayNote};
}

export function photoHero(ctx,img) {
  const state=ctx.getState(),card=state.card, own=!!ctx.ai?.getSourceURL();
  const cards=ctx.getAllConsultations?.()||[card],unread=cards.find(item=>{const notice=customerNotice(item);return notice&&state.customerNoticeSeen?.[item.id]!==notice.key;}),noticeCard=unread||card,notice=customerNotice(noticeCard);
  const active=['pending','asked','proposed','confirmed'].includes(card.status);
  return `${notice||active?`<button class="c-request-banner" data-c="open-consultation" data-id="${ctx.escape(noticeCard.id)}"><span>${ctx.icon('cards',20)}${notice?ctx.escape(notice.text):card.status==='confirmed'?'방문 전, 확정한 내용을 확인해요':'미용실이 상담 카드를 확인하고 있어요'}</span>${ctx.icon('chevron',16)}</button>`:''}<section class="c-upload-hero"><div class="c-upload-hero-copy"><span>내가 찾던 머리, 나에게도</span><h2>사진으로 먼저<br>만나보세요.</h2><button class="btn btn-primary" data-c="hero-photo">${ctx.icon('plus',18)}내 사진 올리기</button></div><div class="c-upload-hero-pair" aria-label="내 사진과 원하는 스타일 비교"><div>${img(own?'ai-source':'current')}<span>${own?'내 사진':'지금 머리 예시'}</span></div><div>${img(ctx.getState().selectedStyle)}<span>하고 싶은 머리</span></div></div></section>`;
}

export function cardContent({ctx,draft,style,img,proposal,service,badge,visitWarning=false,draftLocked=false,now=new Date()}) {
  const state=ctx.getState(), card=state.card, e=ctx.escape;
  const terminal=['completed','cancelled'].includes(card.status);
  const source=!!ctx.ai?.getCardSourceURL(card);
  const record=ctx.ai?.getResult(card.aiResultId);
  const valid=record&&record.styleId===card.styleId&&card.aiSourceId===record.id;
  const requested=card.photoRequest?.requestedAt&&!card.photoRequest?.receivedAt&&!source&&!terminal;
  const policy=consultationPhotoAccess(card);
  const choice=(field,items)=>`<div class="c-choice-group">${items.map(value=>{const active=String(draft[field]||'').split(/\s*[·,]\s*/).includes(value);return `<button type="button" class="c-choice ${active?'is-selected':''}" data-c="toggle-choice" data-field="${field}" data-value="${e(value)}" aria-pressed="${active}">${e(value)}</button>`;}).join('')}</div>`;
  const settings=state.salonSettings||{},localId=settings.id||'local-salon',selectedSalon=draft.salonId||card.salonId||localId;
  const salons=[{id:localId,name:settings.name||'봄결 헤어 성수'}];
  if(selectedSalon!==localId)salons.push({id:selectedSalon,name:draft.salon||card.salon||'기존 미용실'});
  const photoNote=policy.known?`이 기기의 매장 화면에서는 ${e(policy.expiresOn)}까지 사진을 확인할 수 있어요.`:'사진과 상담 기록은 이 브라우저에 보관돼요. 다른 기기로 자동 전송되지 않아요.';
  const {firstDate,lastDate,timeMin,timeChoices,dayNote}=visitControls(draft,{now,warning:visitWarning}),profile=hairProfileDescription(state.hair);
  return `${consultationSteps(card)}${requested?`<section class="c-request-banner"><div><strong>미용실에서 지금 머리 사진을 요청했어요</strong><p>사진만 추가해요. 확정한 상담 내용은 그대로 유지됩니다.</p></div><button class="btn btn-primary" data-c="consult-photo">사진 올리기</button></section>`:''}
    <section class="c-card-section"><div class="c-section-heading"><h2>이런 머리를 하고 싶어요</h2>${badge(card)}</div><div class="c-card-photos"><figure>${source?img('card-source'):`<button class="c-photo-empty" data-c="consult-photo" ${terminal?'disabled':''}>${ctx.icon('image',28)}<span>지금 내 머리</span><small>${terminal?'사진 없음':'사진 올리기'}</small></button>`}<figcaption>지금 머리${source?' · 내 사진':''}${!terminal&&source?'<button class="c-text-btn" data-c="consult-photo">사진 바꾸기</button>':''}</figcaption></figure><figure>${img(valid?'card-result':style.id)}<figcaption>하고 싶은 머리 · ${valid?'내 미리보기':'예시'}${!terminal?'<button class="c-text-btn" data-c="edit-style">머리 바꾸기</button>':''}</figcaption></figure></div><p class="c-local-photo-note">${photoNote}</p></section>
    ${proposal}${card.proposal||card.agreedDurationMinutes||card.agreedPrice?`<section class="c-card-section c-proposal-meta"><h3>시술 안내</h3><p>${card.proposal?.durationMinutes||card.agreedDurationMinutes?`예상 ${e(card.proposal?.durationMinutes||card.agreedDurationMinutes)}분 · `:''}${e(card.proposal?.price||card.agreedPrice||'가격은 매장에서 안내')}</p><p class="c-control-note">모질과 현재 상태에 따라 실제 시간·비용은 방문 상담 후 달라질 수 있어요.</p></section>`:''}${(card.messages||[]).length?`<section class="c-card-section"><h3>함께 나눈 이야기</h3><div class="c-message-history">${card.messages.slice(-8).map(message=>`<div><strong>${message.actor==='salon'?'디자이너':'나'}</strong><p>${e(message.text)}</p></div>`).join('')}</div></section>`:''}${service}
    ${terminal?`<section class="c-card-section"><h3>${card.status==='cancelled'?'취소된 상담입니다':'시술을 마쳤어요'}</h3><p>${e(card.cancellation?.reason||card.cancelReason||'이 상담은 기록으로 남겨두고 새 상담을 시작할 수 있어요.')}</p><dl class="c-readonly-details">${[['고객',card.customerName],['미용실',salonDisplayName(card,state)],['방문 희망일',formatVisitDate(card.preferredDate)],['원하는 점',card.wants],['피하고 싶은 점',card.avoids],['최근 시술',card.treatmentHistory],['전할 말',card.clientNote]].filter(([,v])=>v).map(([k,v])=>`<div><dt>${k}</dt><dd>${e(v)}</dd></div>`).join('')}</dl><button class="btn btn-primary c-full" data-c="new-consultation">${card.status==='completed'?'새 상담 시작':'이 카드로 다시 상담하기'}</button><p class="c-control-note">이전 상담은 그대로 남고, 새로운 상담 번호가 만들어져요.</p></section>`:`<form class="c-card-form" id="c-card-form">${draftLocked?'<fieldset disabled data-customer-draft-locked style="border:0;margin:0;padding:0;min-width:0">':''}
    <section class="c-card-section" id="c-visit-choice" tabindex="-1"><h3>언제, 어디로 가나요?</h3><label class="c-field-label">고객 이름<input class="field" name="customerName" value="${e(draft.customerName)}" maxlength="20" autocomplete="name"></label><label class="c-field-label">미용실<select class="field" name="salonId">${salons.map(salon=>`<option value="${e(salon.id)}" ${selectedSalon===salon.id?'selected':''}>${e(salon.name)}</option>`).join('')}</select></label><div class="c-date-time"><label class="c-field-label">방문 희망일<input class="field" name="preferredDate" type="date" min="${firstDate}" max="${lastDate}" value="${e(draft.preferredDate)}" aria-describedby="c-visit-note"></label><label class="c-field-label">희망 시간<input class="field" type="time" name="preferredTime" ${timeMin?`min="${timeMin}"`:''} value="${e(draft.preferredTime||'')}" aria-describedby="c-visit-note"></label></div><div class="c-visit-slots" aria-label="방문 희망 시간 선택">${timeChoices}</div><p class="c-visit-note" id="c-visit-note" role="status">${dayNote}</p><p class="c-field-help">오늘부터 14일 중 선택해요. 예약 확정은 매장과 별도로 확인해 주세요.</p></section>
    <section class="c-card-section"><h3>원하는 점</h3><p>원하는 만큼 골라주세요.</p>${choice('wants',['묶이는 길이','자연스러운 층','가벼운 볼륨','쉬운 손질'])}<label class="c-field-label">원하는 점 직접 쓰기<textarea class="field" name="wants" rows="2" maxlength="160">${e(draft.wants)}</textarea></label><h3>피하고 싶은 점</h3>${choice('avoids',['과한 숱 정리','너무 짧은 길이','강한 컬','눈 찌르는 앞머리'])}<label class="c-field-label">피하고 싶은 점 직접 쓰기<textarea class="field" name="avoids" rows="2" maxlength="160">${e(draft.avoids)}</textarea></label></section>
    <section class="c-card-section"><h3>최근 1년 시술</h3><p>시술할 수 있는지 미리 확인해요.</p>${choice('treatmentHistory',['없음','펌','염색','탈색','매직'])}<label class="c-field-label">시술 이력 직접 쓰기<textarea class="field" name="treatmentHistory" rows="2" maxlength="400">${e(draft.treatmentHistory)}</textarea></label><div class="c-hair-summary"><div><h3>내 모질</h3><b>${e(profile.summary)}</b></div><button type="button" class="c-text-btn" data-c="hair">${profile.action}</button></div></section>
    <section class="c-card-section"><label class="c-field-label">디자이너에게 전할 말<textarea class="field" name="clientNote" rows="3" maxlength="1000" placeholder="말로 하기 어려웠던 점도 편하게 적어주세요.">${e(draft.clientNote)}</textarea></label><button type="submit" class="btn btn-secondary c-full">작성 내용 저장</button></section>${draftLocked?'</fieldset>':''}</form>
    <p class="c-card-tip">전달한 뒤에도 고칠 수 있어요. 고치면 미용실과 다시 확인합니다.</p><div class="c-card-actions"><button class="btn btn-secondary" data-c="show-card">매장에서 보여주기</button><button class="btn btn-primary" data-c="send-card">${card.sent?'수정하고 다시 전달':'미용실로 전달'}</button></div><div class="c-sent-note">${card.sent?`같은 브라우저의 미용실 화면에 반영됐어요.${['pending','asked'].includes(card.status)&&settings.responseTime&&settings.responseTime!=='안내 안 함'?`<p>미용실 답변 안내: 보통 ${e(settings.responseTime)}. 상황에 따라 달라질 수 있어요.</p>`:''}<button class="c-text-btn" data-c="salon">미용실 화면 확인</button>`:'지금은 같은 브라우저에서 고객·미용실 화면이 연결돼요.'}</div>${card.everSent||card.sent?'<button class="c-text-btn c-cancel-consultation" data-c="cancel-consultation">상담 취소</button>':''}`}`;
}
