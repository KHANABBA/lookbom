// Browser-local consultation state. This module performs no network or identity work.
const STYLE_IDS = new Set(['layered', 'bob', 'parting', 'softbob', 'wave', 'color']);
const STATUSES = new Set(['draft', 'pending', 'proposed', 'confirmed', 'completed']);
const EDIT_FIELDS = new Set(['customerName', 'styleId', 'wants', 'avoids', 'clientNote', 'salon', 'preferredDate', 'treatmentHistory', 'photoId', 'aiSourceId', 'aiResultId', 'aiModel', 'aiGeneratedAt']);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' ? value.replace(/\r\n?/g, '\n') : '';
const id = value => typeof value === 'string' && value.trim() && value.length <= 240 ? value.trim() : null;
const error = message => { throw new Error(message); };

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
    ? { styleId: input.proposal.styleId, note: text(input.proposal.note) } : null;
  if (!own(input, 'proposal') && status === 'proposed' && designerNote && STYLE_IDS.has(input.styleId)) {
    proposal = { styleId: input.styleId, note: designerNote };
  }
  const service = isObject(input.serviceRecord) ? input.serviceRecord : {};
  const nonFinal = ['draft', 'pending'].includes(status);
  return {
    ...input,
    styleId: STYLE_IDS.has(input.styleId) ? input.styleId : 'layered',
    sent: input.sent === true,
    status,
    designerNote,
    clientNote: text(input.clientNote),
    preferredDate: text(input.preferredDate).trim(),
    treatmentHistory: text(input.treatmentHistory),
    photoId: id(input.photoId),
    proposal: status === 'draft' ? null : proposal,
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
    if (key === 'styleId') {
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
      if (key === 'customerName') patch[key] = patch[key].trim();
      if (typeof patch[key] === 'string' && patch[key].length > 4000) error('상담 내용이 너무 길어요. 조금 줄여 주세요.');
    }
  }
  return patch;
}

/** Returns a new full card. options.today supports deterministic tests; it is not persisted. */
export function transitionCard(value, action, payload = {}, options = {}) {
  const card = normalizeCard(value);
  if (!isObject(payload)) error('상담 요청 내용을 확인해 주세요.');
  const today = options.today === undefined ? localCalendarDate() : options.today;
  if (!isCalendarDate(today)) error('기준 날짜를 확인하지 못했어요.');
  switch (action) {
    case 'send':
      validateDate(card.preferredDate, '방문 희망일', today, true);
      return { ...card, sent: true, status: 'pending', proposal: null, customerApproved: false, salonApproved: false, designerNote: '' };
    case 'propose': {
      if (card.status === 'completed') error('완료된 상담은 다시 연 뒤 새 제안을 보내 주세요.');
      if (!STYLE_IDS.has(payload.styleId)) error('제안할 스타일을 선택해 주세요.');
      const note = text(payload.note).trim();
      if (!note) error('고객에게 전달할 제안 내용을 입력해 주세요.');
      if (note.length > 4000) error('제안 내용이 너무 길어요. 조금 줄여 주세요.');
      return { ...card, status: 'proposed', proposal: { styleId: payload.styleId, note }, designerNote: note, salonApproved: true, customerApproved: false };
    }
    case 'accept': {
      if (card.status !== 'proposed' || !card.proposal || !card.salonApproved) error('디자이너가 보낸 제안을 먼저 확인해 주세요.');
      const proposal = card.proposal;
      return { ...card, ...invalidateGeneratedResult(card, proposal.styleId), styleId: proposal.styleId, status: 'confirmed', proposal: null, designerNote: proposal.note, customerApproved: true, salonApproved: true };
    }
    case 'keep-original':
      return { ...card, status: 'pending', proposal: null, designerNote: '', customerApproved: false, salonApproved: false };
    case 'ask': {
      const note = text(payload.note).trim();
      if (!note) error('디자이너에게 물어볼 내용을 입력해 주세요.');
      if (note.length > 1000) error('질문이 너무 길어요. 조금 줄여 주세요.');
      const clientNote = [card.clientNote.trim(), `[질문] ${note}`].filter(Boolean).join('\n');
      if (clientNote.length > 4000) error('추가 요청이 너무 길어요. 기존 내용을 정리한 뒤 다시 질문해 주세요.');
      return { ...card, status: 'pending', clientNote, customerApproved: false, salonApproved: false };
    }
    case 'confirm': {
      if (card.status === 'completed') error('완료된 상담은 다시 연 뒤 확인해 주세요.');
      if (card.customerApproved) return { ...card, status: 'confirmed', salonApproved: true };
      const note = text(payload.note).trim() || card.designerNote.trim() || '고객님이 선택한 스타일과 상담 내용을 확인해 주세요.';
      return { ...card, status: 'proposed', proposal: { styleId: card.styleId, note }, designerNote: note, salonApproved: true, customerApproved: false };
    }
    case 'complete': {
      if (card.status !== 'confirmed' || !card.customerApproved || !card.salonApproved) error('고객과 디자이너가 상담 내용을 함께 확정한 뒤 완료해 주세요.');
      const incoming = isObject(payload.serviceRecord) ? payload.serviceRecord : payload;
      const serviceRecord = {
        services: own(incoming, 'services') ? text(incoming.services).trim() : card.serviceRecord.services,
        resultNote: own(incoming, 'resultNote') ? text(incoming.resultNote).trim() : card.serviceRecord.resultNote,
        nextVisit: own(incoming, 'nextVisit') ? text(incoming.nextVisit).trim() : card.serviceRecord.nextVisit,
      };
      if (!serviceRecord.services.trim()) error('실제로 진행한 시술을 입력해 주세요.');
      if (serviceRecord.services.length > 2000 || serviceRecord.resultNote.length > 4000) error('시술 기록이 너무 길어요. 조금 줄여 주세요.');
      validateDate(serviceRecord.nextVisit, '다음 방문 희망일', today, true);
      return { ...card, status: 'completed', serviceRecord };
    }
    case 'reopen':
      return { ...card, sent: true, status: 'pending', proposal: null, customerApproved: false, salonApproved: false };
    case 'edit': {
      const patch = editPatch(payload);
      const changed = payload.hairChanged === true || Object.entries(patch).some(([key, field]) => card[key] !== field);
      if (!changed) return card;
      const newMatchedResult = !!patch.aiResultId && patch.aiSourceId === patch.aiResultId;
      const invalidated = newMatchedResult ? {} : invalidateGeneratedResult(card, patch.styleId || card.styleId);
      return { ...card, ...patch, ...invalidated, status: 'draft', sent: false, proposal: null, designerNote: '', customerApproved: false, salonApproved: false };
    }
    default:
      error('지원하지 않는 상담 작업이에요.');
  }
}
