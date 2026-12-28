/** Explicit public fields only: salonMemo never belongs in a customer handoff. */
export function publicConsultationDetails(card={},hair={},styles=[]) {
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
  if(card.proposal){
    const name=styles.find(style=>style.id===card.proposal.styleId)?.name||'스타일 확인 필요';
    rows.push(['디자이너 제안 스타일',name]);
    if(card.proposal.note)rows.push(['디자이너 제안',card.proposal.note]);
  }else if(card.designerNote)rows.push(['디자이너 안내',card.designerNote]);
  const service=card.serviceRecord||{};
  if(card.status==='completed'){
    if(service.services)rows.push(['진행한 시술',service.services]);
    if(service.resultNote)rows.push(['시술 결과 안내',service.resultNote]);
    if(service.nextVisit)rows.push(['다음 방문 추천',service.nextVisit]);
  }
  return rows;
}
