// Browser-local consultation state. This module performs no network or identity work.
const STYLE_IDS = new Set(['layered', 'bob', 'parting', 'softbob', 'wave', 'color']);
const STATUSES = new Set(['draft', 'pending', 'asked', 'proposed', 'confirmed', 'completed', 'cancelled']);
const EDIT_FIELDS = new Set(['customerName', 'styleId', 'styleOptions', 'bangs', 'tone', 'wants', 'avoids', 'clientNote', 'salon', 'salonId', 'preferredDate', 'preferredTime', 'treatmentHistory', 'photoId', 'aiSourceId', 'aiResultId', 'aiModel', 'aiGeneratedAt']);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' ? value.replace(/\r\n?/g, '\n') : '';
const id = value => typeof value === 'string' && value.trim() && value.length <= 240 ? value.trim() : null;
const error = message => { throw new Error(message); };
const timestamp = value => typeof value === 'string' && value.includes('T') && Number.isFinite(Date.parse(value)) ? value : null;
const hairKeys = ['texture','thickness','density','damage','time'];
const hairSnapshot = value => isObject(value) ? Object.fromEntries(hairKeys.map(key=>[key,text(value[key])])) : null;
const emptyResultPhoto = () => ({photoId:null,consentScope:null,consentedAt:null,promotionRevokedAt:null,deletedAt:null,takedownRequestedAt:null,takedownConfirmedAt:null});
const limited = (value,max,label) => { const result=text(value).trim();if(result.length>max)error(`${label}이 너무 길어요.`);return result; };

function resultPhoto(value) {
  if(!isObject(value))return emptyResultPhoto();
  const scope=['record','promotion'].includes(value.consentScope)?value.consentScope:null;
  return {...emptyResultPhoto(),photoId:scope?id(value.photoId):null,consentScope:scope,...Object.fromEntries(['consentedAt','promotionRevokedAt','deletedAt','takedownRequestedAt','takedownConfirmedAt'].map(key=>[key,timestamp(value[key])]))};
}

function appendMessage(card,actor,content,at,type) {
  const message={id:`message-${card.messages.length+1}-${at}`,actor,text:content,at,type};
  return [...card.messages,message];
}

export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

export function localCalendarDate(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) error('기준 날짜를 확인하지 못했어요.');
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export const VISIT_TIME_SLOTS = Object.freeze(['11:00','12:00','13:00','14:00','15:30','16:30','17:30','18:30']);

/** Device-local choice policy; an empty date stays optional and custom future times stay valid. */
export function visitTimeExpired(day,time,{now=new Date(),today=localCalendarDate(now)}={}) {
  if(!isCalendarDate(today)||!(now instanceof Date)||Number.isNaN(now.getTime()))error('기준 날짜를 확인하지 못했어요.');
  if(!day)return false;
  if(day!==today)return day<today;
  const [hours,minutes]=(time||VISIT_TIME_SLOTS.at(-1)).split(':').map(Number);
  return hours*60+minutes<=now.getHours()*60+now.getMinutes();
}

/** Presentation only: the stored civil date is never parsed as a UTC instant. */
export function formatVisitDate(value,{today=localCalendarDate()}={}) {
  if(!isCalendarDate(value))return '방문 날짜 미정';
  if(value===today)return '오늘';
  const [year,month,day]=value.split('-').map(Number),date=new Date(0);
  date.setUTCHours(12,0,0,0);date.setUTCFullYear(year,month-1,day);
  return `${month}월 ${day}일 ${'일월화수목금토'[date.getUTCDay()]}요일`;
}

export function calendarDatePlusDays(value,days) {
  if(!isCalendarDate(value)||!Number.isInteger(days)||Math.abs(days)>36600)error('사진 기한의 기준 날짜를 확인해 주세요.');
  const [year,month,day]=value.split('-').map(Number),date=new Date(0);
  date.setUTCHours(12,0,0,0);date.setUTCFullYear(year,month-1,day+days);
  const result=`${String(date.getUTCFullYear()).padStart(4,'0')}-${String(date.getUTCMonth()+1).padStart(2,'0')}-${String(date.getUTCDate()).padStart(2,'0')}`;
  if(!isCalendarDate(result))error('사진 기한의 기준 날짜를 확인해 주세요.');return result;
}

/** Local UI policy only. It is not authentication, remote deletion or a server access rule. */
export function consultationPhotoAccess(value,{today=localCalendarDate()}={}) {
  if(!isCalendarDate(today))error('기준 날짜를 확인하지 못했어요.');
  const card=normalizeCard(value);
  const dateOf=(day,at)=>isCalendarDate(day)?day:timestamp(at)?localCalendarDate(new Date(at)):null;
  let basis='unknown',base=null;
  if(card.status==='completed'){base=dateOf(card.completedOn,card.completedAt);if(base)basis='completed';}
  else if(isCalendarDate(card.preferredDate)){base=card.preferredDate;basis='preferred-date';}
  else {base=dateOf(card.sentOn,card.sentAt);if(base)basis='sent';}
  if(!base)return {known:false,expiresOn:null,expired:false,basis:'unknown'};
  const expiresOn=calendarDatePlusDays(base,30);
  return {known:true,expiresOn,expired:today>expiresOn,basis};
}

function validateDate(value, label, today, future = false) {
  if (value === '') return;
  if (!isCalendarDate(value)) error(`${label}을 올바른 날짜로 입력해 주세요.`);
  if (future && value < today) error(`${label}은 오늘 또는 이후 날짜로 입력해 주세요.`);
}

/** Adds v7 fields while retaining existing IDs, source links and public notes. */
export function normalizeCard(value = {}) {
  const input = isObject(value) ? value : {};
  const status = STATUSES.has(input.status) ? input.status : 'draft';
  const legacyApprovals = !own(input, 'customerApproved') && !own(input, 'salonApproved');
  const legacyFinal = legacyApprovals && ['confirmed', 'completed'].includes(status);
  const designerNote = text(input.designerNote);
  let proposal = isObject(input.proposal) && STYLE_IDS.has(input.proposal.styleId)
    ? { styleId: input.proposal.styleId, note: text(input.proposal.note),durationMinutes:Number.isInteger(input.proposal.durationMinutes)&&input.proposal.durationMinutes>0?input.proposal.durationMinutes:null,price:text(input.proposal.price) } : null;
  if (!own(input, 'proposal') && status === 'proposed' && designerNote && STYLE_IDS.has(input.styleId)) {
    proposal = { styleId: input.styleId, note: designerNote,durationMinutes:null,price:'' };
  }
  const service = isObject(input.serviceRecord) ? input.serviceRecord : {};
  const nonFinal = ['draft', 'pending'].includes(status);
  return {
    ...input,
    styleId: STYLE_IDS.has(input.styleId) ? input.styleId : 'layered',
    styleSelected:input.styleSelected!==false,
    sent: input.sent === true,
    everSent: input.everSent===true||input.sent===true||['pending','asked','proposed','confirmed','completed','cancelled'].includes(status),
    revision:Number.isSafeInteger(input.revision)&&input.revision>=0?input.revision:0,
    originalStyleId:own(input,'originalStyleId')?(STYLE_IDS.has(input.originalStyleId)?input.originalStyleId:null):(STYLE_IDS.has(input.styleId)?input.styleId:null),
    requestedStyleId:own(input,'requestedStyleId')?(STYLE_IDS.has(input.requestedStyleId)?input.requestedStyleId:null):(STYLE_IDS.has(input.styleId)?input.styleId:null),
    bangs:own(input,'bangs')?text(input.bangs):text(input.styleOptions?.bangs),tone:own(input,'tone')?text(input.tone):text(input.styleOptions?.tone),
    styleOptions:{bangs:own(input,'bangs')?text(input.bangs):text(input.styleOptions?.bangs),tone:own(input,'tone')?text(input.tone):text(input.styleOptions?.tone)},
    preferredTime:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input.preferredTime)?input.preferredTime:'',
    sentAt:timestamp(input.sentAt),sentOn:isCalendarDate(input.sentOn)?input.sentOn:null,
    completedAt:timestamp(input.completedAt),completedOn:isCalendarDate(input.completedOn)?input.completedOn:null,
    confirmedAt:timestamp(input.confirmedAt),confirmedVia:text(input.confirmedVia),
    hairSnapshot:hairSnapshot(input.hairSnapshot),
    messages:Array.isArray(input.messages)?input.messages.filter(message=>isObject(message)&&['customer','salon'].includes(message.actor)&&typeof message.text==='string').map(message=>({id:id(message.id)||`legacy-message-${input.messages.indexOf(message)}`,actor:message.actor,text:message.text,at:timestamp(message.at),type:text(message.type)})):(designerNote?[{id:'legacy-designer-note',actor:'salon',text:designerNote,at:null,type:'legacy-reply'}]:[]),
    photoRequest:{requestedAt:timestamp(input.photoRequest?.requestedAt),receivedAt:timestamp(input.photoRequest?.receivedAt)},
    cancellation:isObject(input.cancellation)&&['customer','salon'].includes(input.cancellation.by)?{by:input.cancellation.by,reason:text(input.cancellation.reason),reasonCode:text(input.cancellation.reasonCode),at:timestamp(input.cancellation.at)}:null,
    resultPhoto:resultPhoto(input.resultPhoto),
    status,
    designerNote,
    clientNote: text(input.clientNote),
    salonId:typeof input.salonId==='string'&&input.salonId.trim()?input.salonId.trim():null,
    preferredDate: text(input.preferredDate).trim(),
    treatmentHistory: text(input.treatmentHistory),
    photoId: id(input.photoId),
    proposal,
    customerApproved: !nonFinal && (input.customerApproved === true || legacyFinal),
    salonApproved: !nonFinal && (input.salonApproved === true || legacyFinal || legacyApprovals && status === 'proposed' && !!proposal),
    salonMemo: text(input.salonMemo),
    serviceRecord: { services: text(service.services), resultNote: text(service.resultNote), nextVisit: text(service.nextVisit).trim() },
  };
}

function invalidateGeneratedResult(card, nextStyleId) {
  if (nextStyleId === card.styleId) return {};
  // photoId and aiSourceId deliberately survive: they may be the only source-photo link.
  return { aiResultId: null, aiModel: null, aiGeneratedAt: null };
}

function editPatch(payload) {
  if (!isObject(payload)) error('수정할 상담 내용을 확인해 주세요.');
  for (const key of Object.keys(payload)) {
    if (!EDIT_FIELDS.has(key) && key !== 'hairChanged') error('수정할 수 없는 상담 항목이에요.');
  }
  if (own(payload, 'hairChanged') && typeof payload.hairChanged !== 'boolean') error('모질 변경 정보를 확인해 주세요.');
  const patch = {};
  for (const [key, value] of Object.entries(payload)) {
    if (key === 'hairChanged') continue;
    if(key==='styleOptions'){
      if(!isObject(value)||Object.keys(value).some(name=>!['bangs','tone'].includes(name)))error('앞머리와 컬러 선택을 확인해 주세요.');
      for(const name of Object.keys(value)){if(typeof value[name]!=='string'||value[name].length>100)error('앞머리와 컬러 선택을 확인해 주세요.');patch[name]=value[name];}
    } else if (key === 'styleId') {
      if (!STYLE_IDS.has(value)) error('선택한 스타일을 확인해 주세요.');
      patch[key] = value;
    } else if (['photoId', 'aiSourceId', 'aiResultId'].includes(key)) {
      if (value !== null && id(value) === null) error('사진 연결 정보를 확인해 주세요.');
      patch[key] = id(value);
    } else {
      if (typeof value !== 'string' && value !== null) error('상담 내용을 올바른 글자로 입력해 주세요.');
      patch[key] = value === null && ['aiModel', 'aiGeneratedAt'].includes(key) ? null : text(value);
      if (key === 'preferredDate') {
        patch[key] = patch[key].trim();
        validateDate(patch[key], '방문 희망일');
      }
      if(key==='preferredTime'&&patch[key]!==''&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(patch[key]))error('방문 희망 시간을 확인해 주세요.');
      if (key === 'customerName') patch[key] = patch[key].trim();
      if (typeof patch[key] === 'string' && patch[key].length > 4000) error('상담 내용이 너무 길어요. 조금 줄여 주세요.');
    }
  }
  return patch;
}

/** Controller/store preflight. Does not mutate the card or grant edit permission. */
export function consultationEditChanged(value,payload={}) {
  const card=normalizeCard(value),patch=editPatch(payload);
  return payload.hairChanged===true||own(patch,'styleId')&&!card.styleSelected||Object.entries(patch).some(([key,field])=>{
    // A renamed label is presentation; only a different stable salon ID changes the choice.
    if(key==='salon'&&card.salonId&&(!own(patch,'salonId')||patch.salonId===card.salonId))return false;
    return card[key]!==field;
  });
}

/** Returns a new full card. options.today supports deterministic tests; it is not persisted. */
export function transitionCard(value, action, payload = {}, options = {}) {
  const card = normalizeCard(value);
  if (!isObject(payload)) error('상담 요청 내용을 확인해 주세요.');
  const clock=options.now===undefined?new Date():new Date(options.now);
  const today = options.today === undefined ? localCalendarDate(clock) : options.today;
  if (!isCalendarDate(today)) error('기준 날짜를 확인하지 못했어요.');
  const now=options.now===undefined?clock.toISOString():timestamp(options.now);
  if(!now)error('처리 시각을 확인하지 못했어요.');
  const terminal=['completed','cancelled'].includes(card.status);
  const rightsActions=['save-salon-memo','remove-media','withdraw-promotion','delete-result-photo','confirm-takedown','result-photo'];
  if(terminal&&!rightsActions.includes(action))error(card.status==='cancelled'?'취소한 상담은 바꿀 수 없어요. 새 상담으로 이어가 주세요.':'시술을 마친 상담은 바꿀 수 없어요. 새 상담을 시작해 주세요.');
  switch (action) {
    case 'send':
      if(!card.styleSelected)error('하고 싶은 스타일을 먼저 골라 주세요.');
      // Clicking resend without an edit must not erase a reply or either approval.
      if(card.sent&&card.status!=='draft')return card;
      if(!card.customerName.trim())throw Object.assign(new Error('상담을 전달할 이름을 적어 주세요.'),{code:'CUSTOMER_NAME_REQUIRED'});
      validateDate(card.preferredDate, '방문 희망일', today, true);
      if(card.preferredDate&&card.preferredDate>calendarDatePlusDays(today,13))error('방문 희망일은 오늘부터 14일 안에서 선택해 주세요.');
      if(visitTimeExpired(card.preferredDate,card.preferredTime,{now:clock,today}))throw Object.assign(new Error('골라둔 시간이 지났어요. 다시 골라주세요.'),{code:'VISIT_TIME_EXPIRED'});
      return { ...card, sent: true,everSent:true,sentAt:card.sentAt||now,sentOn:card.sentOn||today,originalStyleId:card.originalStyleId||card.styleId,requestedStyleId:card.styleId, status: 'pending', proposal: null, customerApproved: false, salonApproved: false, designerNote: '' };
    case 'reply':
    case 'propose': {
      if (!STYLE_IDS.has(payload.styleId)) error('제안할 스타일을 선택해 주세요.');
      const note = text(payload.note).trim();
      if (!note) error('고객에게 전달할 제안 내용을 입력해 주세요.');
      if (note.length > 4000) error('제안 내용이 너무 길어요. 조금 줄여 주세요.');
      const duration=payload.durationMinutes??payload.estimatedMinutes;
      if(action==='reply'&&(!Number.isInteger(duration)||duration<5||duration>720))error('예상 시술 시간을 선택해 주세요.');
      if(duration!==undefined&&(!Number.isInteger(duration)||duration<5||duration>720))error('예상 시술 시간을 선택해 주세요.');
      if(action==='reply'&&(!card.everSent||card.status==='draft'))error('고객이 전달한 상담에 답장해 주세요.');
      const price=limited(payload.price,100,'가격 안내');
      return { ...card, status: 'proposed', proposal: { styleId: payload.styleId, note,durationMinutes:duration??null,price }, designerNote: note,messages:appendMessage(card,'salon',note,now,'reply'), salonApproved: true, customerApproved: false };
    }
    case 'accept': {
      if(Object.keys(payload).length)error('작성 중인 변경을 먼저 확인한 뒤 저장된 제안을 확정해 주세요.');
      if (card.status !== 'proposed' || !card.proposal || !card.salonApproved) error('디자이너가 보낸 제안을 먼저 확인해 주세요.');
      const proposal = card.proposal;
      return { ...card, ...invalidateGeneratedResult(card, proposal.styleId),originalStyleId:card.originalStyleId||card.styleId,requestedStyleId:card.requestedStyleId||card.styleId, styleId: proposal.styleId, status: 'confirmed', proposal: null, designerNote: proposal.note,confirmedAt:now,confirmedVia:'customer-app',agreedDurationMinutes:proposal.durationMinutes,agreedPrice:proposal.price, customerApproved: true, salonApproved: true };
    }
    case 'keep-original':
      return { ...card, status: 'asked', proposal: null, designerNote: '',messages:appendMessage(card,'customer','처음 고른 머리로 다시 상담하고 싶어요.',now,'keep-original'), customerApproved: false, salonApproved: false };
    case 'ask': {
      const note = text(payload.note).trim();
      if (!note) error('디자이너에게 물어볼 내용을 입력해 주세요.');
      if (note.length > 1000) error('질문이 너무 길어요. 조금 줄여 주세요.');
      const clientNote = [card.clientNote.trim(), `[질문] ${note}`].filter(Boolean).join('\n');
      if (clientNote.length > 4000) error('추가 요청이 너무 길어요. 기존 내용을 정리한 뒤 다시 질문해 주세요.');
      return { ...card, status: 'asked', clientNote,messages:appendMessage(card,'customer',note,now,'question'), customerApproved: false, salonApproved: false };
    }
    case 'confirm': {
      if (card.customerApproved) return { ...card, status: 'confirmed', salonApproved: true };
      const note = text(payload.note).trim() || card.designerNote.trim() || '고객님이 선택한 스타일과 상담 내용을 확인해 주세요.';
      return { ...card, status: 'proposed', proposal: { styleId: card.styleId, note,durationMinutes:null,price:'' }, designerNote: note,messages:appendMessage(card,'salon',note,now,'reply'), salonApproved: true, customerApproved: false };
    }
    case 'confirm-together': {
      if(!card.everSent||!['pending','asked','proposed'].includes(card.status))error('전달된 상담을 고객과 함께 확인해 주세요.');
      const chosen=payload.styleId||card.proposal?.styleId||card.styleId;
      if(!STYLE_IDS.has(chosen)||![card.styleId,card.proposal?.styleId].includes(chosen))error('상담에서 확인한 스타일을 선택해 주세요.');
      return {...card,...invalidateGeneratedResult(card,chosen),originalStyleId:card.originalStyleId||card.styleId,requestedStyleId:card.requestedStyleId||card.styleId,styleId:chosen,status:'confirmed',proposal:null,designerNote:card.proposal?.note||card.designerNote,agreedDurationMinutes:card.proposal?.durationMinutes??null,agreedPrice:card.proposal?.price||'',customerApproved:true,salonApproved:true,confirmedAt:now,confirmedVia:'salon-together'};
    }
    case 'complete': {
      if (card.status !== 'confirmed' || !card.customerApproved || !card.salonApproved) error('고객과 디자이너가 상담 내용을 함께 확정한 뒤 완료해 주세요.');
      const incoming = isObject(payload.serviceRecord) ? payload.serviceRecord : payload;
      const serviceRecord = {
        services: own(incoming, 'services') ? text(incoming.services).trim() : card.serviceRecord.services,
        resultNote: own(incoming, 'resultNote') ? text(incoming.resultNote).trim() : card.serviceRecord.resultNote,
        nextVisit: own(incoming, 'nextVisit') ? text(incoming.nextVisit).trim() : card.serviceRecord.nextVisit,
      };
      if (serviceRecord.services.length > 2000 || serviceRecord.resultNote.length > 4000) error('시술 기록이 너무 길어요. 조금 줄여 주세요.');
      validateDate(serviceRecord.nextVisit, '다음 방문 희망일', today, true);
      return { ...card, status: 'completed', serviceRecord,completedAt:now,completedOn:today,...(own(payload,'salonMemo')?{salonMemo:limited(payload.salonMemo,4000,'매장 메모')}:{}) };
    }
    case 'reopen':
      error('기존 상담은 남겨 두고 새 상담을 시작해 주세요.');
    case 'cancel': {
      if(!card.everSent)error('전달한 상담만 취소할 수 있어요.');
      if(!['customer','salon'].includes(payload.by))error('취소한 쪽을 확인해 주세요.');
      const reason=limited(payload.reason,2000,'취소 사유');
      if(payload.by==='salon'&&!reason)error('고객에게 보낼 취소 사유를 적어 주세요.');
      const reasonCode=limited(payload.reasonCode,60,'취소 사유');
      return {...card,status:'cancelled',sent:true,cancellation:{by:payload.by,reason,reasonCode,at:now},customerApproved:false,salonApproved:false};
    }
    case 'request-photo': {
      if(!card.everSent)error('전달받은 상담에서 사진을 요청해 주세요.');
      if(card.photoId||card.aiSourceId||card.aiResultId)error('이미 사진이 있는 상담이에요.');
      if(card.photoRequest.requestedAt)error('이 상담에는 이미 사진을 요청했어요.');
      return {...card,photoRequest:{requestedAt:now,receivedAt:null}};
    }
    case 'attach-photo': {
      if(!card.photoRequest.requestedAt)error('사진 요청을 먼저 확인해 주세요.');
      if(card.photoRequest.receivedAt)error('요청한 사진을 이미 보냈어요.');
      if(!id(payload.photoId)||Object.keys(payload).some(key=>key!=='photoId'))error('요청한 사진만 보낼 수 있어요.');
      if(card.photoId||card.aiSourceId||card.aiResultId)error('이미 사진이 있는 상담이에요.');
      return {...card,photoId:id(payload.photoId),photoRequest:{...card.photoRequest,receivedAt:now}};
    }
    case 'save-salon-memo':
      return {...card,salonMemo:limited(payload.salonMemo,4000,'매장 메모')};
    case 'result-photo': {
      if(!['confirmed','completed'].includes(card.status))error('함께 확정한 상담에서 결과 사진을 남겨 주세요.');
      if(!id(payload.photoId)||!['record','promotion'].includes(payload.consentScope)||!timestamp(payload.consentedAt))error('고객이 직접 사진 사용 범위를 고른 뒤 촬영해 주세요.');
      if(card.resultPhoto.photoId){if(card.resultPhoto.photoId===payload.photoId&&card.resultPhoto.consentScope===payload.consentScope&&card.resultPhoto.consentedAt===payload.consentedAt)return card;error('기존 결과 사진을 확인해 주세요.');}
      return {...card,resultPhoto:{...emptyResultPhoto(),photoId:id(payload.photoId),consentScope:payload.consentScope,consentedAt:payload.consentedAt}};
    }
    case 'withdraw-promotion': {
      if(!card.resultPhoto.photoId||card.resultPhoto.consentScope!=='promotion'||card.resultPhoto.deletedAt)error('홍보에 동의한 결과 사진이 없어요.');
      if(card.resultPhoto.promotionRevokedAt)return card;
      return {...card,resultPhoto:{...card.resultPhoto,promotionRevokedAt:now,takedownRequestedAt:now}};
    }
    case 'delete-result-photo': {
      if(!card.resultPhoto.photoId){if(card.resultPhoto.deletedAt)return card;error('지울 결과 사진이 없어요.');}
      const promotion=card.resultPhoto.consentScope==='promotion';
      return {...card,resultPhoto:{...card.resultPhoto,photoId:null,deletedAt:now,promotionRevokedAt:promotion?(card.resultPhoto.promotionRevokedAt||now):null,takedownRequestedAt:promotion?(card.resultPhoto.takedownRequestedAt||now):null}};
    }
    case 'confirm-takedown': {
      if(!card.resultPhoto.takedownRequestedAt)error('홍보 사진 게시 중단 요청이 없어요.');
      if(card.resultPhoto.takedownConfirmedAt)return card;
      return {...card,resultPhoto:{...card.resultPhoto,takedownConfirmedAt:now}};
    }
    case 'remove-media': {
      if(payload.all!==true&&(!Array.isArray(payload.ids)||payload.ids.some(value=>!id(value))))error('지울 사진 연결을 확인해 주세요.');
      const removing=new Set(payload.ids||[]),matches=value=>payload.all===true||removing.has(value);
      const patch={};for(const key of ['photoId','aiSourceId','aiResultId'])if(card[key]&&matches(card[key]))patch[key]=null;
      if(patch.aiResultId===null){patch.aiModel=null;patch.aiGeneratedAt=null;}
      if(card.resultPhoto.photoId&&matches(card.resultPhoto.photoId)){
        const promotion=card.resultPhoto.consentScope==='promotion';
        patch.resultPhoto={...card.resultPhoto,photoId:null,deletedAt:now,promotionRevokedAt:promotion?(card.resultPhoto.promotionRevokedAt||now):null,takedownRequestedAt:promotion?(card.resultPhoto.takedownRequestedAt||now):null};
      }
      return {...card,...patch};
    }
    case 'edit': {
      const patch = editPatch(payload);
      const changed = consultationEditChanged(card,payload);
      if (!changed) return card;
      const newMatchedResult = !!patch.aiResultId && patch.aiSourceId === patch.aiResultId;
      const invalidated = newMatchedResult ? {} : invalidateGeneratedResult(card, patch.styleId || card.styleId);
      return { ...card, ...patch, ...invalidated,styleOptions:{bangs:patch.bangs??card.bangs,tone:patch.tone??card.tone},...(own(patch,'styleId')?{styleSelected:true}:{}), status: 'draft', sent: false,customerApproved: false, salonApproved: false };
    }
    default:
      error('지원하지 않는 상담 작업이에요.');
  }
}
