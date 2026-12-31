import {consultationEditChanged} from './consultation.mjs';

// Shared customer editing boundary for AI panels outside the consultation view.
export function createCustomerEditor(ctx) {
  return function applyCustomerEdit(patch,{onApplied}={}) {
    const card=ctx.getState().card;
    if(['completed','cancelled'].includes(card.status)) {
      ctx.toast('기존 기록을 남겨 두고 새 상담을 시작해 주세요.');
      return false;
    }
    if(!consultationEditChanged(card,patch))return false;
    const id=card.id,revision=card.revision;
    let active=true;
    function apply(confirmed=false) {
      if(!active)return false;
      const current=ctx.getState().card;
      if(current.id!==id||current.revision!==revision) {
        active=false;ctx.closeModal();ctx.toast('상담 내용이 바뀌었어요. 새 내용을 확인한 뒤 다시 진행해 주세요.');return false;
      }
      try {
        ctx.consultationAction('edit',patch,{cardId:id,expectedRevision:revision,...(confirmed?{confirmEdit:true}:{})});
        active=false;onApplied?.();return true;
      } catch(error) {ctx.toast(error?.message||'상담 내용을 다시 확인해 주세요.');return false;}
    }
    if(card.status==='draft')return apply();
    const message=card.status==='confirmed'?'확정이 풀려요. 카드를 고칠까요?':'수정한 내용은 미용실에 다시 전달해야 해요. 카드를 고칠까요?';
    ctx.openModal(`<section class="about-modal"><h2>상담 카드 고치기</h2><p>${message}</p><button type="button" class="btn btn-primary" data-customer-edit-confirm>카드 고치기</button><button type="button" class="btn btn-secondary" data-customer-edit-cancel>계속 보기</button></section>`,{onMount:element=>{
      element.querySelector('[data-customer-edit-cancel]').addEventListener('click',()=>{active=false;ctx.closeModal();});
      element.querySelector('[data-customer-edit-confirm]').addEventListener('click',event=>{event.currentTarget.disabled=true;if(apply(true))ctx.closeModal();else event.currentTarget.disabled=false;});
    }});
    return false;
  };
}
