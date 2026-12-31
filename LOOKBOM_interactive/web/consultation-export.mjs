/** Explicit public fields only: salonMemo never belongs in a customer handoff. */
export function publicConsultationDetails(card={},hair={},styles=[],{omitEmpty=false}={}) {
  hair=card.hairSnapshot||hair;
  const rows=[
    ['원하는 점',card.wants||'상담하며 정할게요'],
    ['피하고 싶은 점',card.avoids||'없음'],
    ['방문 희망일',card.preferredDate?`${card.preferredDate} · 예약 확정 아님`:'매장과 상의'],
    ['최근 1년 시술 이력',card.treatmentHistory||'미기입'],
    ['고객 확인 모질',hair.texture||'미기입'],
    ['모발 굵기',hair.thickness||'미기입'],
    ['모발 숱',hair.density||'미기입'],
    ['손상도',hair.damage||'미기입'],
    ['아침 손질',hair.time||'미기입'],
    ['상담 미용실',card.salon||'미선택']
  ];
  if(card.clientNote)rows.push(['추가 요청',card.clientNote]);
  if(card.bangs)rows.push(['앞머리',card.bangs]);
  if(card.tone)rows.push(['컬러',card.tone]);
  if(card.originalStyleId&&card.originalStyleId!==card.styleId)rows.push(['처음 고른 스타일',styles.find(style=>style.id===card.originalStyleId)?.name||'스타일 확인 필요']);
  if(card.proposal){
    const name=styles.find(style=>style.id===card.proposal.styleId)?.name||'스타일 확인 필요';
    rows.push(['디자이너 제안 스타일',name]);
    if(card.proposal.note)rows.push(['디자이너 제안',card.proposal.note]);
    if(card.proposal.durationMinutes)rows.push(['예상 시술 시간',`${card.proposal.durationMinutes}분`]);
    rows.push(['예상 가격',card.proposal.price||'매장에서 안내']);
  }else if(card.designerNote)rows.push(['디자이너 안내',card.designerNote]);
  if(!card.proposal&&['confirmed','completed'].includes(card.status)){
    if(card.agreedDurationMinutes)rows.push(['예상 시술 시간',`${card.agreedDurationMinutes}분`]);
    if(typeof card.agreedPrice==='string')rows.push(['예상 가격',card.agreedPrice||'매장에서 안내']);
  }
  const service=card.serviceRecord||{};
  if(card.status==='completed'){
    if(service.services)rows.push(['진행한 시술',service.services]);
    if(service.resultNote)rows.push(['시술 결과 안내',service.resultNote]);
    if(service.nextVisit)rows.push(['다음 방문 추천',service.nextVisit]);
  }
  if(card.status==='cancelled'&&card.cancellation){rows.push(['상담 취소',card.cancellation.by==='salon'?'미용실이 취소했어요':'고객이 취소했어요']);if(card.cancellation.reason)rows.push(['취소 안내',card.cancellation.reason]);}
  if(!omitEmpty)return rows;
  const optional=new Map([
    ['원하는 점',card.wants],['피하고 싶은 점',card.avoids],['방문 희망일',card.preferredDate],
    ['최근 1년 시술 이력',card.treatmentHistory],['상담 미용실',card.salon],
    ['고객 확인 모질',hair.texture],['모발 굵기',hair.thickness],['모발 숱',hair.density],
    ['손상도',hair.damage],['아침 손질',hair.time]
  ]);
  return rows.filter(([label])=>!optional.has(label)||String(optional.get(label)||'').trim());
}
