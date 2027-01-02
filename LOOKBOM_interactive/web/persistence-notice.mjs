export function persistenceNoticeView(status={}) {
  if(!status.pending)return {hidden:true,title:'',message:'',button:''};
  const removing=status.operation==='remove';
  return {
    hidden:false,
    title:removing?'초기화가 아직 저장되지 않았어요':'변경 내용을 아직 저장하지 못했어요',
    message:status.conflict
      ?removing?'다른 탭의 기록도 바뀌었어요. 아래 버튼을 누르면 그 기록도 이 기기에서 지워져요.':'다른 탭에서 저장한 내용이 있어요. 아래 버튼을 누르면 이 화면의 내용으로 덮어써요.'
      :removing?'이 화면은 초기화됐지만 이전 기록이 다시 나타날 수 있어요. 이 기기에서 지우기를 다시 시도해 주세요.':'작성한 내용은 이 화면에 남아 있어요. 창을 닫거나 새로고침하기 전에 다시 저장해 주세요.',
    button:removing?'이 기기의 기록 다시 지우기':status.conflict?'이 화면 내용으로 덮어쓰기':'다시 저장'
  };
}

// Only persistence-success messages are substituted. Validation and other
// independently completed operations keep their original, useful messages.
export function persistenceToastMessage(message,options={},status={}) {
  return status.pending&&options.kind==='success'
    ?persistenceNoticeView(status).title+'. 저장 안내에서 다시 시도해 주세요.'
    :String(message??'');
}

/** Owns only the notice host, never customer/salon forms or their focus. */
export function mountPersistenceNotice(root,store,{onRecovered,lifecycle=globalThis.window}={}) {
  if(!root)return()=>{};
  let disposed=false,unloadAttached=false;
  function beforeUnload(event){
    if(disposed||!store.getPersistenceState().pending)return;
    event.preventDefault();event.returnValue=true;
  }
  function syncUnload(pending){
    if(typeof lifecycle?.addEventListener!=='function'||typeof lifecycle?.removeEventListener!=='function')return;
    if(pending&&!unloadAttached){try{lifecycle.addEventListener('beforeunload',beforeUnload);unloadAttached=true;}catch{}}
    if(!pending&&unloadAttached){try{lifecycle.removeEventListener('beforeunload',beforeUnload);}catch{}unloadAttached=false;}
  }
  function render(){
    if(disposed)return;
    const status=store.getPersistenceState(),view=persistenceNoticeView(status);
    syncUnload(status.pending===true);
    root.hidden=view.hidden;
    root.setAttribute?.('data-persistence-caution',String(status.conflict===true||status.operation==='remove'));
    if(view.hidden){root.replaceChildren();return;}
    root.innerHTML=`<div><strong class="persistence-title-full">${view.title}</strong><strong class="persistence-title-compact" aria-hidden="true">아직 저장하지 못했어요</strong><p>${view.message}</p></div><button type="button" class="btn btn-secondary" data-persistence-retry>${view.button}</button>`;
  }
  function click(event){
    const button=event.target.closest?.('[data-persistence-retry]');
    if(!button||!root.contains(button)||disposed)return;
    const before=store.getPersistenceState();
    if(!before.pending)return;
    store.retryPersistence({overwrite:before.conflict===true});
    if(!store.getPersistenceState().pending)onRecovered?.(before.operation==='remove'?'이 기기의 기록 초기화를 반영했어요.':'이 화면의 변경 내용을 이 기기에 저장했어요.');
  }
  root.addEventListener('click',click);
  const unsubscribe=store.subscribePersistence(render);render();
  return()=>{disposed=true;syncUnload(false);unsubscribe?.();root.removeEventListener('click',click);};
}
