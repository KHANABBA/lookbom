import {createSnapARDriver,SnapARError} from './snap-ar.js';

export function createARCamera(ctx) {
  let current=null,disposed=false;
  const e=ctx.escape;
  const icon=(name,size=22)=>ctx.icon?.(name,size)||'';

  function open({onCapture,onCancel,styleId}={}) {
    if(disposed)return;
    stop();
    const session={root:null,dialog:null,ended:false,notified:false,cleanups:[],observer:null,checking:false,config:null,configLoading:true,configError:'',styleId:styleId||ctx.getState?.().selectedStyle||ctx.styles[0]?.id,busy:false,capturing:false,version:0,configController:new AbortController(),onCapture,onCancel,state:{status:'idle',activeLens:false,facing:'user',width:0,height:0,errorCode:null}};
    current=session;
    const driver=createSnapARDriver({onState:state=>{if(!session.ended&&current===session){session.state=state;if(state.styleId)session.styleId=state.styleId;update();}}});
    session.driver=driver;

    function listen(target,type,handler) {target?.addEventListener(type,handler);session.cleanups.push(()=>target?.removeEventListener(type,handler));}
    function valid() {return !disposed&&!session.ended&&current===session&&session.root?.isConnected&&session.dialog?.open&&session.dialog.contains(session.root);}

    function finish({notify=false,close=false}={}) {
      if(session.ended)return session.finishing||Promise.resolve();
      session.ended=true;session.version++;session.configController.abort();
      session.observer?.disconnect();session.cleanups.splice(0).forEach(remove=>remove());
      // stop() invalidates the session and releases all camera tracks synchronously.
      const stopped=driver.dispose();
      if(current===session)current=null;
      if(close&&session.root?.isConnected&&session.dialog?.open&&session.dialog.contains(session.root))ctx.closeModal?.();
      session.finishing=Promise.resolve(stopped).catch(()=>{}).then(()=>{
        if(notify&&!session.notified){session.notified=true;try{session.onCancel?.();}catch{}}
      });
      return session.finishing;
    }
    session.finish=finish;

    function refs(){return session.root?{
      canvas:session.root.querySelector('[data-ar-canvas]'),placeholder:session.root.querySelector('[data-ar-placeholder]'),
      placeholderTitle:session.root.querySelector('[data-ar-title]'),placeholderCopy:session.root.querySelector('[data-ar-copy]'),
      start:session.root.querySelector('[data-ar-start]'),status:session.root.querySelector('[data-ar-status]'),
      capture:session.root.querySelector('[data-ar-capture]'),off:session.root.querySelector('[data-ar-off]'),
      flip:session.root.querySelector('[data-ar-flip]'),badge:session.root.querySelector('[data-ar-live]'),
      styleList:session.root.querySelector('[data-ar-styles]'),fallback:session.root.querySelector('[data-ar-fallback]'),retry:session.root.querySelector('[data-ar-retry]')
    }:{};}

    function configuredStyles(){return session.config?.ready?session.config.styles:[];}
    function live(){return session.state.activeLens&&['playing','capturing'].includes(session.state.status);}

    function update(message) {
      if(!valid())return;
      const ui=refs(),state=session.state,configured=!!session.config?.ready;
      const loading=session.busy||['starting','applying'].includes(state.status);
      ui.canvas.hidden=!live();ui.placeholder.hidden=live();ui.badge.hidden=!live();
      ui.canvas.style.aspectRatio=state.width&&state.height?`${state.width} / ${state.height}`:'4 / 3';
      ui.start.hidden=!configured||live();ui.start.disabled=loading||session.capturing;
      ui.start.textContent=loading?'헤어 체험 연결 중…':'카메라 켜고 헤어 체험';
      ui.capture.disabled=!live()||loading||session.capturing||state.status!=='playing';
      ui.capture.innerHTML=`${icon('camera',22)}${session.capturing?'사진 준비 중…':'AR 사진 담기'}`;
      ui.flip.disabled=!live()||loading||session.capturing;
      ui.flip.setAttribute('aria-label',state.facing==='user'?'후면 카메라로 전환':'전면 카메라로 전환');
      ui.off.disabled=!['starting','playing','applying','capturing'].includes(state.status)||session.capturing;
      ui.retry.hidden=!session.configError;
      if(session.configLoading){ui.placeholderTitle.textContent='실시간 체험을 확인하고 있어요.';ui.placeholderCopy.textContent='준비 상태를 확인하는 동안 카메라는 켜지지 않아요.';}
      else if(!configured){ui.placeholderTitle.textContent='실시간 헤어 체험을 준비 중이에요';ui.placeholderCopy.textContent='지금은 사진을 올리거나 촬영한 뒤 AI로 헤어스타일을 바꿔볼 수 있어요.';}
      else if(loading){ui.placeholderTitle.textContent='헤어 체험을 연결하고 있어요.';ui.placeholderCopy.textContent='카메라 권한과 Snap의 안내가 표시되면 확인해 주세요.';}
      else if(state.status==='error'){ui.placeholderTitle.textContent='헤어 체험을 잠시 멈췄어요.';ui.placeholderCopy.textContent='다른 스타일로 다시 켜거나 사진 AI 체험을 이용해 주세요.';}
      else{ui.placeholderTitle.textContent='움직이는 내 모습에, 다음 헤어.';ui.placeholderCopy.textContent='카메라를 켠 뒤 얼굴과 머리 전체가 화면에 보이도록 맞춰주세요.';}
      const text=message||session.configError||(state.errorCode?new SnapARError(state.errorCode).message:session.configLoading?'실시간 체험 준비 상태 확인 중':!configured?'사진/촬영 방식으로 이동할 수 있어요.':loading?'카메라와 헤어 렌즈를 연결하고 있어요.':live()?'헤어 렌즈가 실행 중이에요. 실제 적용 모습을 화면에서 확인해 주세요.':state.status==='stopped'?'카메라를 껐어요. 다시 켤 수 있어요.':'카메라 켜기를 누를 때만 카메라 권한을 요청합니다.');
      ui.status.textContent=text;ui.status.classList.toggle('lb-ar-error',!!state.errorCode||!!session.configError);
      ui.fallback.hidden=session.configLoading;
      session.root.setAttribute('aria-busy',String(loading||session.capturing||session.configLoading));
      ui.styleList.querySelectorAll('button').forEach(button=>{const selected=button.dataset.arStyle===session.styleId;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));button.disabled=loading||session.capturing;});
    }

    async function loadConfig() {
      if(!valid())return;
      session.configController.abort();
      const requestController=new AbortController();session.configController=requestController;
      session.configLoading=true;session.configError='';session.config=null;update();
      const version=++session.version;
      const timeout=setTimeout(()=>requestController.abort(),12000);
      try{
        const response=await fetch('/api/ar/config',{cache:'no-store',credentials:'same-origin',signal:requestController.signal});
        if(!response.ok)throw new Error('config');
        const config=await response.json();
        if(!valid()||version!==session.version)return;
        const known=new Set(ctx.styles.map(style=>style.id));
        const styles=Array.isArray(config.styles)?config.styles.filter(item=>known.has(item?.styleId)&&typeof item.lensId==='string'&&item.lensId.trim()&&typeof item.groupId==='string'&&item.groupId.trim()):[];
        const ready=config.provider==='snap'&&config.ready===true&&typeof config.apiToken==='string'&&config.apiToken.trim()&&styles.length>0;
        session.config=ready?{provider:'snap',sdkVersion:'1.24.1',ready:true,apiToken:config.apiToken,styles}:{provider:'snap',ready:false,styles:[]};
        if(ready&&!styles.some(item=>item.styleId===session.styleId))session.styleId=styles[0].styleId;
        const list=refs().styleList;
        list.innerHTML=ready?styles.map(item=>{const style=ctx.styles.find(candidate=>candidate.id===item.styleId);return`<button type="button" data-ar-style="${e(style.id)}" aria-pressed="${style.id===session.styleId}"><img src="./assets/style-${e(style.id)}.webp" alt=""><span>${e(style.name)}</span></button>`;}).join(''):'';
        list.closest('.lb-ar-style-section').hidden=!ready;
      }catch{
        if(valid()&&version===session.version)session.configError='실시간 체험 준비 상태를 확인하지 못했어요. 연결을 확인하거나 사진 AI 체험을 이용해 주세요.';
      }finally{
        clearTimeout(timeout);
        if(valid()&&version===session.version){session.configLoading=false;update();}
      }
    }

    async function start(facing=session.state.facing) {
      if(!valid()||session.busy||session.capturing||!session.config?.ready)return;
      if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){update('이 환경에서는 실시간 카메라를 사용할 수 없어요. 최신 브라우저의 HTTPS 주소에서 열거나 사진 AI 체험을 이용해 주세요.');return;}
      session.busy=true;const version=session.version;update();
      try{await driver.start({config:session.config,canvas:refs().canvas,styleId:session.styleId,facing});}
      catch(error){if(valid()&&version===session.version&&driver.getState().status!=='error')update(error instanceof SnapARError?error.message:'실시간 헤어 체험을 시작하지 못했어요. 다시 켜거나 사진 AI 체험을 이용해 주세요.');}
      finally{if(valid()&&version===session.version){session.busy=false;update();}}
    }

    async function applyStyle(id) {
      if(!valid()||session.busy||session.capturing||!configuredStyles().some(style=>style.styleId===id))return;
      session.styleId=id;
      if(!live()){update();return;}
      session.busy=true;update();
      try{await driver.applyStyle(id);}catch{}
      finally{if(valid()){session.busy=false;update();}}
    }

    async function capture() {
      if(!valid()||!live()||session.busy||session.capturing)return;
      session.capturing=true;const version=session.version;update();
      try{
        const result=await driver.capture();
        if(!valid()||version!==session.version)return;
        const callback=session.onCapture;
        await finish({close:true});
        try{await callback?.(result);}catch{ctx.toast?.('촬영한 AR 결과를 이어서 처리하지 못했어요. 다시 시도해 주세요.');}
      }catch(error){if(valid()&&version===session.version)update(error instanceof SnapARError?error.message:'AR 사진을 담지 못했어요. 다시 시도해 주세요.');}
      finally{if(valid()&&version===session.version){session.capturing=false;update();}}
    }

    async function fallback(useCamera=false) {
      if(session.ended||session.capturing)return;
      const selected=session.styleId;
      await finish({notify:true,close:true});
      if(useCamera&&ctx.camera){ctx.camera.open({onCapture:async file=>{try{await ctx.ai.setSourceFile(file);ctx.ai.open({styleId:selected});}catch{ctx.toast?.('촬영 사진을 준비하지 못했어요. 사진을 다시 선택해 주세요.');}}});}
      else if(ctx.ai)ctx.ai.open({styleId:selected});
      else ctx.toast?.('사진 AI 체험을 잠시 후 다시 열어 주세요.');
    }

    function checkOwnership() {
      if(session.ended||session.checking)return;
      session.checking=true;
      queueMicrotask(()=>{session.checking=false;if(!session.ended&&!valid())void finish({notify:true});});
    }

    ctx.openModal(`<section class="lb-ar-camera" data-ar-root aria-label="실시간 헤어 AR 체험"><header class="lb-ar-heading"><span>LOOKBOM · LIVE HAIR</span><h2>내 움직임에 맞춰,<br>헤어스타일을 입혀보세요.</h2><p>웹에서 실행되는 헤어 렌즈로 체험합니다.</p></header><div class="lb-ar-frame"><canvas data-ar-canvas hidden aria-label="실시간 헤어 렌즈 화면"></canvas><div class="lb-ar-placeholder" data-ar-placeholder><span>${icon('face',38)}</span><h3 data-ar-title>실시간 체험을 확인하고 있어요.</h3><p data-ar-copy>준비 상태를 확인하는 동안 카메라는 켜지지 않아요.</p><button class="btn btn-lilac" type="button" data-ar-start hidden>카메라 켜고 헤어 체험</button><button class="lb-ar-retry" type="button" data-ar-retry hidden>다시 확인</button></div><span class="lb-ar-live" data-ar-live hidden>AR 렌즈 실행 중</span></div><p class="lb-ar-status" data-ar-status role="status" aria-live="polite">실시간 체험 준비 상태 확인 중</p><section class="lb-ar-style-section" hidden><div><h3>체험할 수 있는 스타일</h3><p>연결된 헤어 렌즈만 표시됩니다.</p></div><div class="lb-ar-styles" data-ar-styles></div></section><div class="lb-ar-controls"><button class="lb-ar-small" type="button" data-ar-flip aria-label="후면 카메라로 전환" disabled>${icon('refresh',21)}<span>전환</span></button><button class="btn btn-primary" type="button" data-ar-capture disabled>${icon('camera',22)}AR 사진 담기</button><button class="lb-ar-small" type="button" data-ar-off disabled>${icon('close',20)}<span>끄기</span></button></div><div class="lb-ar-fallback" data-ar-fallback hidden><div><strong>사진으로 먼저 체험해도 좋아요.</strong><p>사진을 선택하거나 촬영한 뒤 AI로 스타일을 바꿔볼 수 있어요.</p></div><button class="btn btn-secondary" type="button" data-ar-ai>사진/촬영으로 AI 체험</button><button class="lb-ar-camera-link" type="button" data-ar-plain-camera>${icon('camera',17)}지금 촬영하고 AI로</button></div><footer class="lb-ar-footer"><p>얼굴과 머리 전체가 보이게 맞춰주세요. 움직임과 조명에 따라 미리보기 경계가 달라질 수 있어요. Snap 이용 안내가 표시되면 직접 확인해 주세요.</p><button class="lb-ar-cancel" type="button" data-ar-cancel>취소</button></footer></section>`,{wide:true,onMount(host){
      if(session.ended||current!==session)return;
      session.root=host.querySelector('[data-ar-root]');session.dialog=session.root?.closest('dialog');
      if(!session.root||!session.dialog){void finish({notify:true});return;}
      const ui=refs();
      listen(ui.start,'click',()=>{void start();});
      listen(ui.flip,'click',()=>{void start(session.state.facing==='user'?'environment':'user');});
      listen(ui.capture,'click',()=>{void capture();});
      listen(ui.off,'click',()=>{session.version++;session.busy=false;void driver.stop();update('카메라를 껐어요. 다시 켤 수 있어요.');});
      listen(ui.retry,'click',()=>{void loadConfig();});
      listen(ui.styleList,'click',event=>{const button=event.target.closest('[data-ar-style]');if(button)void applyStyle(button.dataset.arStyle);});
      listen(session.root.querySelector('[data-ar-ai]'),'click',()=>{void fallback();});
      listen(session.root.querySelector('[data-ar-plain-camera]'),'click',()=>{void fallback(true);});
      listen(session.root.querySelector('[data-ar-cancel]'),'click',()=>{void finish({notify:true,close:true});});
      listen(session.dialog,'close',checkOwnership);
      listen(document,'visibilitychange',()=>{if(document.visibilityState==='hidden')void finish({notify:true,close:true});});
      listen(window,'pagehide',()=>{void finish({notify:true});});
      session.observer=new MutationObserver(checkOwnership);session.observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
      update();void loadConfig();
    }});
  }

  function stop(){return current?.finish({notify:true,close:true})||Promise.resolve();}
  function dispose(){if(disposed)return Promise.resolve();disposed=true;return stop();}
  return{open,stop,dispose};
}
