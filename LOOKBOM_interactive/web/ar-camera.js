import { SIDE_BACK_PREVIEW_ENABLED } from './browser-hair/features.mjs';
import {createSnapARDriver, SnapARError} from './snap-ar.js';
import {createBrowserARDriver} from './browser-ar.js';
import {HAIR_STYLE_IDS} from './browser-hair/styles.mjs';

const BROWSER_PROVIDER = 'lookbom-web-ar';
const BROWSER_STYLES = new Set(HAIR_STYLE_IDS);
const BUSY_STATES = new Set(['starting', 'applying', 'loading']);
const RUNNING_STATES = new Set(['playing', 'capturing', 'tracking', 'searching', 'no-face']);
const BROWSER_ERRORS = {
  setup_required:'선택한 스타일의 실시간 체험을 준비 중이에요. 아래에서 체험할 수 있는 스타일을 선택해 주세요.',
  style_unavailable:'이 스타일의 실시간 체험은 준비 중이에요. 체험할 수 있는 스타일을 선택해 주세요.',
  camera_permission:'카메라 사용이 허용되지 않았어요. 아래 도움말에서 휴대폰 앱 권한과 사이트 권한을 확인하거나 Chrome·Safari에서 직접 열어주세요.',
  camera_playback:'카메라는 허용됐지만 미리보기 재생이 차단됐어요. 카메라 켜기를 다시 누르거나 Chrome·Safari에서 직접 열어주세요.',
  camera_policy:'현재 열린 화면에서는 카메라 사용이 차단돼 있어요. 아래 모바일 주소를 복사해 Chrome·Safari에서 직접 열어주세요.',
  camera_context:'이 환경에서는 실시간 카메라를 사용할 수 없어요. 아래 주소를 복사해 최신 Chrome·Safari의 HTTPS 화면에서 직접 열어주세요.',
  camera_missing:'사용할 수 있는 카메라를 찾지 못했어요. 스마트폰에서 다시 열어 주세요.',
  camera_busy:'카메라를 시작하지 못했어요. 다른 앱에서 카메라를 사용 중인지 확인해 주세요.',
  camera_unavailable:'선택한 카메라를 사용할 수 없어요. 다른 카메라나 기기로 다시 시도해 주세요.',
  camera_ended:'카메라 연결이 끝났어요. 다시 켤 수 있어요.',
  camera_frame:'카메라 영상을 읽지 못했어요. 카메라를 다시 켜 주세요.',
  ar_unsupported:'이 기기에서 실시간 체험을 실행하지 못했어요. 최신 Safari나 Chrome에서 다시 열어 주세요.',
  ar_network:'체험에 필요한 파일을 불러오지 못했어요. 연결을 확인하고 다시 켜 주세요.',
  model_unavailable:'헤어스타일을 불러오지 못했어요. 연결을 확인하고 다시 켜 주세요.',
  tracking_unavailable:'얼굴 움직임을 읽지 못했어요. 카메라를 다시 켜 주세요.',
  face_not_found:'얼굴과 머리 전체가 화면 안에 보이도록 맞춰주세요. 얼굴을 찾으면 사진을 담을 수 있어요.',
  pose_invalid:'얼굴을 정면으로 맞춰주세요. 헤어가 얼굴을 따라가는 상태에서 사진을 담을 수 있어요.',
  alignment_invalid:'헤어 조절 값을 적용하지 못했어요. 슬라이더를 다시 움직여 주세요.',
  capture_unavailable:'얼굴을 찾은 뒤 헤어가 따라가는 상태에서만 사진을 담을 수 있어요.',
  capture_failed:'헤어 체험 사진을 담지 못했어요. 화면을 확인한 뒤 다시 시도해 주세요.'
};
const STARTUP_COPY = {
  permission:{title:'카메라 사용 허용을 기다리고 있어요.',copy:'카메라 허용창이 나타나면 허용을 눌러주세요. 허용창이 없거나 설정을 바꿀 수 없다면 아래 도움말을 열어주세요.',button:'카메라 허용 확인 중…',status:'카메라 권한 요청 중 · 휴대폰의 허용창을 확인해 주세요.'},
  models:{title:'헤어 체험을 준비하고 있어요.',copy:'카메라는 허용됐어요. 얼굴 추적과 헤어 파일을 준비하는 중이에요. 처음 실행할 때는 시간이 걸릴 수 있어요.',button:'헤어 파일 준비 중…',status:'카메라 허용 완료 · 처음 실행할 때는 헤어 파일 준비에 시간이 걸릴 수 있어요.'},
  video:{title:'카메라 미리보기를 재생하고 있어요.',copy:'허용된 카메라의 영상을 연결하고 있어요. 재생이 막히면 안내를 확인한 뒤 카메라 켜기를 다시 눌러주세요.',button:'미리보기 재생 중…',status:'카메라 허용 완료 · 미리보기 재생을 준비하고 있어요.'}
};
const PERMISSION_HELP_ERRORS = new Set(['camera_permission','camera_playback','camera_policy','camera_context']);

export function createARCamera(ctx, {createBrowserDriver = createBrowserARDriver} = {}) {
  let current = null, disposed = false;
  const e = ctx.escape;
  const icon = (name, size = 22) => ctx.icon?.(name, size) || '';

  function open({onCapture, onCancel, styleId} = {}) {
    if (disposed) return;
    stop();
    const session = {
      root:null, dialog:null, ended:false, notified:false, cleanups:[], observer:null, checking:false,
      config:null, configLoading:true, configError:'', provider:BROWSER_PROVIDER, driver:null, driverEpoch:0,
      styleId:styleId || ctx.getState?.().selectedStyle || ctx.styles[0]?.id,
      busy:false, capturing:false, notice:'', localErrorCode:null, lastHelpError:null, version:0, configController:new AbortController(), onCapture, onCancel,
      state:{status:'idle', startupStage:null, previewMode:'none', activeLens:false, facing:'user', width:0, height:0, errorCode:null, faceDetected:false, poseValid:false}
    };
    current = session;

    function listen(target, type, handler) {
      target?.addEventListener(type, handler);
      session.cleanups.push(() => target?.removeEventListener(type, handler));
    }
    function valid() {
      return !disposed && !session.ended && current === session && session.root?.isConnected &&
        session.dialog?.open && session.dialog.contains(session.root);
    }
    function browserMode() { return session.provider === BROWSER_PROVIDER; }
    function selectedStyle() { return ctx.styles.find(style => style.id === session.styleId); }
    function configuredStyles() { return session.config?.ready ? session.config.styles : []; }
    function supported() { return configuredStyles().some(style => style.styleId === session.styleId); }
    function rawPreview() { return browserMode() && session.state.previewMode === 'raw-loading'; }
    function arReady() { return !browserMode() || session.state.previewMode === 'ar'; }
    function previewActive() {
      const visible = browserMode()
        ? rawPreview() || arReady() && RUNNING_STATES.has(session.state.status)
        : RUNNING_STATES.has(session.state.status) && session.state.activeLens === true;
      return visible && session.state.width > 0 && session.state.height > 0;
    }
    function poseReady() {
      return !browserMode() || (arReady() && session.state.faceDetected === true && session.state.poseValid === true && session.state.showHair !== false);
    }
    function canCapture() {
      return supported() && arReady() && previewActive() && session.state.activeLens === true && poseReady() &&
        session.state.status === 'playing' && !session.busy && !session.capturing;
    }
    function canAdjust() {
      return browserMode() && arReady() && previewActive() && session.state.status === 'playing' &&
        !session.busy && !session.capturing && typeof session.driver?.setAlignment === 'function';
    }
    function errorMessage(error, fallback) {
      if (!browserMode()) return error instanceof SnapARError ? error.message : fallback;
      return BROWSER_ERRORS[error?.code] ||
        (error?.name === 'BrowserARError' && /[가-힣]/.test(error.message || '') ? error.message : fallback);
    }
    function installDriver(provider) {
      const epoch = ++session.driverEpoch;
      const previous = session.driver;
      session.driver = null;
      void Promise.resolve(previous?.dispose()).catch(() => {});
      session.provider = provider;
      const factory = provider === 'snap' ? createSnapARDriver : createBrowserDriver;
      session.driver = factory({onState(state) {
        if (session.ended || current !== session || epoch !== session.driverEpoch) return;
        const previousState = session.state;
        session.state = state;
        // The selected style changes only after a deliberate user selection.
        if (['status','startupStage','previewMode','activeLens','facing','width','height','errorCode','faceDetected','poseValid','showHair','trackingStatus','alignmentScale','alignmentLift','removeHair','hairCleanupStatus','hairCleanupApplied','sideBack','hybridSideBackStatus','hybridSideBackApplied'].some(key => previousState[key] !== state[key])) update();
      }});
      session.state = session.driver.getState();
    }
    function finish({notify = false, close = false} = {}) {
      if (session.ended) return session.finishing || Promise.resolve();
      session.ended = true; session.version++; session.driverEpoch++; session.configController.abort();
      session.observer?.disconnect(); session.cleanups.splice(0).forEach(remove => remove());
      // Drivers stop camera tracks synchronously before asynchronous renderer cleanup.
      const stopped = session.driver?.dispose();
      if (current === session) current = null;
      if (close && session.root?.isConnected && session.dialog?.open && session.dialog.contains(session.root)) ctx.closeModal?.();
      session.finishing = Promise.resolve(stopped).catch(() => {}).then(() => {
        if (notify && !session.notified) { session.notified = true; try { session.onCancel?.(); } catch {} }
      });
      return session.finishing;
    }
    session.finish = finish;
    function refs() {
      if (!session.root) return {};
      const find = key => session.root.querySelector(`[data-ar-${key}]`);
      return {
        canvas:find('canvas'), placeholder:find('placeholder'), placeholderTitle:find('title'), placeholderCopy:find('copy'),
        start:find('start'), status:find('status'), capture:find('capture'), off:find('off'), flip:find('flip'), badge:find('live'),
        styleList:find('styles'), fallback:find('fallback'), retry:find('retry'), availability:find('availability'),
        subtitle:find('subtitle'), styleCopy:find('styles-copy'), privacy:find('privacy'), footerNote:find('footer-note'), compare:find('compare'),
        fit:find('fit'), scale:find('scale'), lift:find('lift'), scaleValue:find('scale-value'), liftValue:find('lift-value'), fitNote:find('fit-note'),
        cleanup:find('cleanup'), cleanupStatus:find('cleanup-status'),
        sideBack:find('sideback'),sideBackStatus:find('sideback-status'),
        help:find('permission-help'), helpURL:find('help-url'), helpCopy:find('help-copy'), helpCopyStatus:find('help-copy-status')
      };
    }
    function update(message) {
      if (!valid()) return;
      if (typeof message === 'string') session.notice = message;
      const ui = refs(), state = session.state, configured = !!session.config?.ready, isBrowser = browserMode();
      const raw = rawPreview(), running = previewActive(), loading = raw || session.busy || BUSY_STATES.has(state.status), readyPose = poseReady();
      const startup = loading && isBrowser ? STARTUP_COPY[state.startupStage] : null;
      const errorCode = session.localErrorCode || state.errorCode;
      ui.canvas.hidden = !running; ui.placeholder.hidden = running; ui.badge.hidden = !running;
      ui.canvas.style.aspectRatio = state.width && state.height ? `${state.width} / ${state.height}` : '3 / 4';
      ui.start.hidden = !configured || running;
      ui.start.disabled = !supported() || loading || session.capturing;
      ui.start.textContent = startup?.button || (loading ? '헤어 체험 준비 중…' : !supported() ? '체험할 스타일을 선택해 주세요' : '카메라 켜고 헤어 체험');
      ui.capture.disabled = !canCapture();
      ui.capture.innerHTML = `${icon('camera', 22)}${session.capturing ? '사진 준비 중…' : '체험 사진 담기'}`;
      ui.flip.disabled = !running || loading || session.capturing;
      ui.flip.setAttribute('aria-label', state.facing === 'user' ? '후면 카메라로 전환' : '전면 카메라로 전환');
      ui.off.disabled = !(running || loading) || session.capturing;
      ui.retry.hidden = !session.configError;
      ui.compare.hidden = !isBrowser || !running || raw;
      ui.compare.querySelectorAll('button').forEach(button => {
        const selected = (button.dataset.arView === 'hair') === (state.showHair !== false);
        button.setAttribute('aria-pressed', String(selected)); button.classList.toggle('selected', selected);
        button.disabled = loading || session.capturing || !arReady();
      });
      const scale = Number.isFinite(state.alignmentScale) ? state.alignmentScale : 1.08;
      const lift = Number.isFinite(state.alignmentLift) ? state.alignmentLift : 1.4;
      const liftLabel = Math.abs(lift - 1.4) < 0.05 ? '기본' : lift > 1.4 ? '위로' : '아래로';
      ui.fit.hidden = !isBrowser || !configured || !supported() || raw;
      ui.scale.disabled = ui.lift.disabled = !canAdjust();
      ui.scale.value = String(scale); ui.lift.value = String(lift);
      ui.scaleValue.textContent = `${Math.round(scale * 100)}%`; ui.liftValue.textContent = liftLabel;
      ui.scale.setAttribute('aria-valuetext', `${Math.round(scale * 100)}퍼센트`);
      ui.lift.setAttribute('aria-valuetext', liftLabel === '기본' ? '기본 높이' : `기본보다 ${liftLabel}`);
      ui.fitNote.textContent = state.showHair === false && running
        ? '원본 보기에서는 조절이 보이지 않아요. 헤어 보기로 돌아오면 적용돼요.'
        : running ? '크기와 높이를 조금씩 움직여 나에게 맞춰보세요.' : '카메라를 켠 뒤 크기와 높이를 맞춰보세요.';
      ui.cleanup.checked = state.removeHair === true;
      ui.cleanup.disabled = !canAdjust() || typeof session.driver?.setHairCleanup !== 'function';
      const cleanupMessages = {off:'기존 머리 정리는 꺼져 있어요.', loading:'머리 영역을 준비하고 있어요.', ready:'직접 확인된 배경으로 머리 주변을 보완했어요.', partial:'직접 확인한 배경이 있는 부분만 정리해요. 가려진 머리는 남을 수 있어요.', unavailable:'이 환경에서는 머리 영역을 정리하지 못했어요. 헤어 미리보기는 계속할 수 있어요.'};
      ui.cleanupStatus.textContent = state.showHair === false && running
        ? '원본 보기에는 머리 정리를 적용하지 않아요.'
        : state.removeHair && !state.hairCleanupApplied && ['partial','ready'].includes(state.hairCleanupStatus)
          ? '아직 직접 확인한 배경이 없어요. 정리할 근거가 없는 부분은 그대로 두고 있어요.'
          : cleanupMessages[state.hairCleanupStatus] || cleanupMessages.off;
      ui.sideBack.checked=state.sideBack===true;
      ui.sideBack.disabled=!canAdjust()||state.showHair===false||typeof session.driver?.setSideBack!=='function';
      const sideBackMessages={off:'옆모습 보완은 꺼져 있어요.',ready:'켜졌어요. 얼굴을 옆으로 움직이면 가상 모발로 볼륨을 보완해요.',active:'가상 모발로 옆모습 볼륨을 보완하고 있어요.',unavailable:'이 스타일에서는 옆모습 보완을 사용할 수 없어요. 기본 미리보기는 계속할 수 있어요.'};
      const sideBackCopy=state.showHair===false&&running?'원본 보기에는 옆모습 보완을 적용하지 않아요.':sideBackMessages[state.hybridSideBackStatus]||sideBackMessages.off;
      if(ui.sideBackStatus.textContent!==sideBackCopy)ui.sideBackStatus.textContent=sideBackCopy;
      ui.subtitle.textContent = isBrowser ? `스마트폰 카메라로, ${selectedStyle()?.name || '선택한 헤어'}를 움직이며 만나보세요.` : '웹에서 실행되는 헤어 렌즈로 체험합니다.';
      ui.styleCopy.textContent = isBrowser ? '기존 스타일 카드와 연결된 여섯 가지 헤어를 체험해보세요.' : '연결된 헤어 렌즈만 표시됩니다.';
      ui.privacy.hidden = !isBrowser;
      ui.footerNote.textContent = isBrowser
        ? '두상 곡면에 맞춘 헤어 미리보기예요. 정리할 수 없는 기존 머리는 남을 수 있으며 실제 시술 결과와는 달라요. 밝은 곳에서 얼굴과 머리 전체를 화면에 맞춰주세요.'
        : '얼굴과 머리 전체가 보이게 맞춰주세요. 움직임과 조명에 따라 미리보기 경계가 달라질 수 있어요. Snap 이용 안내가 표시되면 직접 확인해 주세요.';
      const unavailable = configured && !supported();
      ui.availability.hidden = !unavailable;
      if (unavailable) {
        const availableName = ctx.styles.find(style => style.id === configuredStyles()[0]?.styleId)?.name || '헤어스타일';
        ui.availability.textContent = `선택한 ${selectedStyle()?.name || '스타일'}의 실시간 체험은 준비 중이에요. 아래에서 ${availableName}을 직접 선택하면 체험할 수 있어요.`;
      }
      if (session.configLoading) {
        ui.placeholderTitle.textContent = '실시간 체험을 확인하고 있어요.';
        ui.placeholderCopy.textContent = '준비 상태를 확인하는 동안 카메라는 켜지지 않아요.';
      } else if (!configured) {
        ui.placeholderTitle.textContent = '실시간 헤어 체험을 준비 중이에요';
        ui.placeholderCopy.textContent = '지금은 사진을 올리거나 촬영한 뒤 AI로 헤어스타일을 바꿔볼 수 있어요.';
      } else if (loading) {
        ui.placeholderTitle.textContent = startup?.title || '카메라와 헤어스타일을 준비하고 있어요.';
        ui.placeholderCopy.textContent = startup?.copy || (isBrowser ? '카메라를 켜고 헤어스타일을 연결하고 있어요.' : '카메라 권한과 Snap의 안내가 표시되면 확인해 주세요.');
      } else if (state.status === 'error' || errorCode) {
        ui.placeholderTitle.textContent = errorCode === 'camera_playback' ? '카메라 영상이 아직 재생되지 않았어요.' : PERMISSION_HELP_ERRORS.has(errorCode) ? '카메라를 사용할 수 있는 화면에서 열어주세요.' : '헤어 체험을 잠시 멈췄어요.';
        ui.placeholderCopy.textContent = PERMISSION_HELP_ERRORS.has(errorCode) ? BROWSER_ERRORS[errorCode] : '다시 켜거나 사진 AI 체험을 이용해 주세요.';
      } else {
        ui.placeholderTitle.textContent = unavailable ? '다음 스타일을 준비하고 있어요.' : '움직이는 내 모습에, 다음 헤어.';
        ui.placeholderCopy.textContent = unavailable ? '체험할 수 있는 스타일을 아래에서 선택해 주세요.' : '카메라를 켠 뒤 얼굴과 머리 전체가 화면에 보이도록 맞춰주세요.';
      }
      ui.badge.textContent = !isBrowser ? 'AR 렌즈 실행 중' : raw ? '원본 카메라 · 헤어 준비 중' : state.showHair === false ? '원본 카메라' : readyPose ? '내 움직임을 따라가는 중' : state.faceDetected ? '얼굴을 정면으로 맞춰주세요' : '얼굴을 찾고 있어요';
      ui.badge.classList.toggle('is-tracking', isBrowser && readyPose);
      ui.badge.classList.toggle('is-searching', isBrowser && !raw && !readyPose);
      let text = session.notice || session.configError;
      if (!text && errorCode) text = (session.localErrorCode || isBrowser) ? BROWSER_ERRORS[errorCode] || '실시간 체험을 실행하지 못했어요. 다시 켜 주세요.' : new SnapARError(errorCode).message;
      if (!text && raw) text = '카메라는 연결됐어요. 헤어를 준비하고 있어요.';
      if (!text) text = session.configLoading ? '실시간 체험 준비 상태 확인 중' : !configured ? '사진/촬영 방식으로 이동할 수 있어요.' : unavailable ? '스타일을 선택하면 카메라 켜기 버튼이 활성화돼요.' : loading ? startup?.status || '카메라와 헤어스타일을 연결하고 있어요.' : running ? isBrowser ? state.showHair === false ? '원래 머리와 비교하고 있어요. 헤어 보기를 선택하면 체험 사진을 담을 수 있어요.' : readyPose ? `${selectedStyle()?.name || '선택한 헤어'}가 얼굴을 따라가고 있어요. 마음에 드는 순간을 사진으로 담아보세요.` : '얼굴과 머리 전체를 화면에 맞춰주세요. 얼굴을 찾으면 선택한 헤어가 나타나고 사진을 담을 수 있어요.' : '헤어 렌즈가 실행 중이에요. 실제 적용 모습을 화면에서 확인해 주세요.' : state.status === 'stopped' ? '카메라를 껐어요. 다시 켤 수 있어요.' : '카메라 켜기를 누를 때만 카메라 권한을 요청해요.';
      // Text nodes change only when needed, so tracking updates do not repeatedly announce identical copy.
      if (ui.status.textContent !== text) ui.status.textContent = text;
      ui.status.classList.toggle('lb-ar-error', !!errorCode || !!session.configError);
      if (PERMISSION_HELP_ERRORS.has(errorCode) && session.lastHelpError !== errorCode) ui.help.open = true;
      session.lastHelpError = errorCode || null;
      ui.fallback.hidden = session.configLoading;
      session.root.setAttribute('aria-busy', String(loading || session.capturing || session.configLoading));
      ui.styleList.querySelectorAll('button').forEach(button => {
        const selected = button.dataset.arStyle === session.styleId;
        button.classList.toggle('selected', selected); button.setAttribute('aria-pressed', String(selected));
        button.disabled = loading || session.capturing;
      });
    }
    async function loadConfig() {
      if (!valid()) return;
      session.configController.abort();
      const requestController = new AbortController(); session.configController = requestController;
      session.configLoading = true; session.configError = ''; session.notice = ''; session.config = null; update();
      const version = ++session.version, timeout = setTimeout(() => requestController.abort(), 12000);
      try {
        const response = await fetch('/api/ar/config', {cache:'no-store', credentials:'same-origin', signal:requestController.signal});
        if (!response.ok) throw new Error('config');
        const config = await response.json();
        if (!valid() || version !== session.version) return;
        const known = new Set(ctx.styles.map(style => style.id));
        const isBrowser = config.provider === BROWSER_PROVIDER, isSnap = config.provider === 'snap';
        const styles = Array.isArray(config.styles) ? config.styles.filter(item => known.has(item?.styleId) &&
          (isBrowser ? BROWSER_STYLES.has(item.styleId) && item.profileId === item.styleId && Object.keys(item).every(key => ['styleId','profileId'].includes(key)) : isSnap && typeof item.lensId === 'string' && item.lensId.trim() && typeof item.groupId === 'string' && item.groupId.trim())) : [];
        const ready = config.ready === true && styles.length > 0 && (isBrowser || isSnap && typeof config.apiToken === 'string' && !!config.apiToken.trim());
        session.provider = isSnap ? 'snap' : BROWSER_PROVIDER;
        session.config = ready ? isBrowser
          ? {provider:BROWSER_PROVIDER, ready:true, experimental:true, trackerVersion:config.trackerVersion, rendererVersion:config.rendererVersion, assetVersion:config.assetVersion, styles}
          : {provider:'snap', sdkVersion:'1.24.1', ready:true, apiToken:config.apiToken, styles}
          : {provider:session.provider, ready:false, styles:[]};
        if (ready) installDriver(session.provider);
        const list = refs().styleList;
        list.innerHTML = ready ? styles.map(item => {
          const style = ctx.styles.find(candidate => candidate.id === item.styleId);
          return `<button type="button" data-ar-style="${e(style.id)}" aria-pressed="${style.id === session.styleId}"><img src="./assets/style-${e(style.id)}.webp" alt=""><span>${e(style.name)}</span><small>체험하기</small></button>`;
        }).join('') : '';
        list.closest('.lb-ar-style-section').hidden = !ready;
      } catch {
        if (valid() && version === session.version) session.configError = '실시간 체험 준비 상태를 확인하지 못했어요. 연결을 확인하거나 사진 AI 체험을 이용해 주세요.';
      } finally {
        clearTimeout(timeout);
        if (valid() && version === session.version) { session.configLoading = false; update(); }
      }
    }
    async function start(facing = session.state.facing || 'user') {
      if (!valid() || session.busy || session.capturing || !session.config?.ready || !supported() || !session.driver) return;
      session.localErrorCode = null;
      const policy = document.permissionsPolicy || document.featurePolicy;
      try {
        if (typeof policy?.allowsFeature === 'function' && policy.allowsFeature('camera') === false) { session.localErrorCode = 'camera_policy'; update(BROWSER_ERRORS.camera_policy); return; }
      } catch {}
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { session.localErrorCode = 'camera_context'; update(BROWSER_ERRORS.camera_context); return; }
      session.busy = true; session.notice = ''; const version = session.version; update();
      try { await session.driver.start({config:session.config, canvas:refs().canvas, styleId:session.styleId, facing}); }
      catch (error) { if (valid() && version === session.version) update(errorMessage(error, '실시간 헤어 체험을 시작하지 못했어요. 다시 켜거나 사진 AI 체험을 이용해 주세요.')); }
      finally { if (valid() && version === session.version) { session.busy = false; update(); } }
    }
    async function applyStyle(id) {
      if (!valid() || rawPreview() || session.busy || session.capturing || !configuredStyles().some(style => style.styleId === id)) return;
      session.styleId = id; session.notice = '';
      if (!previewActive()) { update(); return; }
      session.busy = true; update();
      try { await session.driver.applyStyle(id); }
      catch (error) { if (valid()) update(errorMessage(error, '선택한 스타일을 적용하지 못했어요. 카메라를 다시 켜 주세요.')); }
      finally { if (valid()) { session.busy = false; update(); } }
    }
    function adjustAlignment() {
      if (!valid() || !canAdjust()) return;
      const ui = refs();
      session.notice = '';
      try {
        session.driver.setAlignment({scale:Number(ui.scale.value), lift:Number(ui.lift.value)});
        update();
      } catch (error) {
        update(errorMessage(error, '헤어 위치를 맞추지 못했어요. 다시 조절하거나 카메라를 켜 주세요.'));
      }
    }
    async function capture() {
      if (!valid() || !canCapture()) return;
      session.capturing = true; session.notice = ''; const version = session.version; update();
      try {
        const result = await session.driver.capture();
        if (!valid() || version !== session.version) return;
        if (result?.styleId !== session.styleId || result?.provider !== session.provider) throw new Error('capture_metadata');
        const callback = session.onCapture;
        const payload = {...result, provider:session.provider, model:browserMode() ? 'LOOKBOM WebAR' : 'Snap Camera Kit AR'};
        await finish({close:true});
        try { await callback?.(payload); } catch { ctx.toast?.('촬영한 체험 사진을 이어서 처리하지 못했어요. 다시 시도해 주세요.'); }
      } catch (error) {
        if (valid() && version === session.version) {
          // These states recover as soon as the next tracked face is valid.
          if (browserMode() && ['face_required','fit_rejected','face_not_found','pose_invalid'].includes(error?.code)) update();
          else update(errorMessage(error, '헤어 체험 사진을 담지 못했어요. 다시 시도해 주세요.'));
        }
      }
      finally { if (valid() && version === session.version) { session.capturing = false; update(); } }
    }
    async function fallback(useCamera = false) {
      if (session.ended || session.capturing) return;
      const selected = session.styleId;
      await finish({notify:true, close:true});
      if (useCamera && ctx.camera) ctx.camera.open({onCapture:async file => {
        try { await ctx.ai.setSourceFile(file); ctx.ai.open({styleId:selected}); }
        catch { ctx.toast?.('촬영 사진을 준비하지 못했어요. 사진을 다시 선택해 주세요.'); }
      }});
      else if (ctx.ai) ctx.ai.open({styleId:selected});
      else ctx.toast?.('사진 AI 체험을 잠시 후 다시 열어 주세요.');
    }
    function checkOwnership() {
      if (session.ended || session.checking) return;
      session.checking = true;
      queueMicrotask(() => { session.checking = false; if (!session.ended && !valid()) void finish({notify:true}); });
    }
    const mobileURL = new URL('/mobile.html#customer', window.location.origin).href;
    const permissionHelp = `<details class="lb-ar-permission-help" data-ar-permission-help>
      <summary>카메라 허용이 안 되나요?</summary>
      <div class="lb-ar-help-body">
        <p>카메라 허용은 이 화면에서 강제로 바꿀 수 없어요. 허용창이 없거나 설정을 바꿀 수 없다면, 아래 주소를 복사해 브라우저 앱에서 직접 열어주세요.</p>
        <label class="lb-ar-help-url">룩봄 모바일 주소<input type="text" data-ar-help-url value="${e(mobileURL)}" readonly aria-label="룩봄 모바일 주소"></label>
        <div class="lb-ar-help-actions"><button class="btn btn-secondary" type="button" data-ar-help-copy>${icon('share',17)}주소 복사</button><a href="${e(mobileURL)}" target="_blank" rel="noopener" class="lb-ar-help-link">새 탭에서 열기</a></div>
        <p class="lb-ar-help-copy-status" data-ar-help-copy-status role="status" aria-live="polite"></p>
        <section><h3>Android · Chrome</h3><ol><li>휴대폰의 <strong>Chrome 앱을 직접 실행</strong>하고 복사한 주소를 주소창에 붙여넣어 열어주세요.</li><li>카메라 허용이 계속 안 되면 휴대폰 <strong>설정 앱 → 앱 → Chrome → 권한 → 카메라 → 앱 사용 중에만 허용</strong>을 확인해 주세요.</li><li>Chrome의 <strong>설정 → 사이트 설정 → 카메라</strong>에서 카메라 사용을 켜고, 차단 목록에 룩봄이 있다면 해당 사이트의 카메라를 허용해 주세요.</li></ol></section>
        <section><h3>iPhone · Safari</h3><p><strong>Safari 앱을 직접 열어</strong> 주소를 붙여넣어 주세요. 주소창의 페이지 메뉴에서 <strong>웹사이트 설정 → 카메라 → 허용</strong>을 확인해 주세요.</p></section>
        <p class="lb-ar-help-note">텔레그램·카카오톡 등 앱 안의 브라우저나 다른 화면 안에 열린 페이지는 카메라가 제한될 수 있어요. 앱 메뉴의 ‘외부 브라우저로 열기’를 쓰거나 Chrome·Safari에 주소를 직접 붙여넣어 주세요.</p>
      </div>
    </details>`;
    ctx.openModal(`<section class="lb-ar-camera" data-ar-root aria-label="실시간 헤어 체험"><header class="lb-ar-heading"><span>LOOKBOM · LIVE HAIR</span><h2>내 움직임에 맞춰,<br>다음 헤어를 만나보세요.</h2><p data-ar-subtitle>스마트폰 카메라로, 선택한 헤어를 움직이며 만나보세요.</p></header><div class="lb-ar-frame"><canvas data-ar-canvas hidden aria-label="실시간 헤어 체험 화면"></canvas><div class="lb-ar-placeholder" data-ar-placeholder><span>${icon('face',38)}</span><h3 data-ar-title>실시간 체험을 확인하고 있어요.</h3><p data-ar-copy>준비 상태를 확인하는 동안 카메라는 켜지지 않아요.</p><button class="btn btn-lilac" type="button" data-ar-start hidden>카메라 켜고 헤어 체험</button><button class="lb-ar-retry" type="button" data-ar-retry hidden>다시 확인</button></div><span class="lb-ar-live" data-ar-live hidden>얼굴을 찾고 있어요</span><div class="lb-ar-compare" data-ar-compare role="group" aria-label="실시간 원본 비교" hidden><button type="button" data-ar-view="hair" aria-pressed="true" class="selected">헤어 보기</button><button type="button" data-ar-view="original" aria-pressed="false">원본 보기</button></div></div><p class="lb-ar-status" data-ar-status role="status" aria-live="polite">실시간 체험 준비 상태 확인 중</p>${permissionHelp}<p class="lb-ar-lab-link"><a href="./hair-lab.html" target="_blank" rel="noopener">카메라 없이 합성 두상으로 먼저 비교하기</a></p><p class="lb-ar-availability" data-ar-availability hidden></p><section class="lb-ar-fit" data-ar-fit aria-label="헤어 맞춤" hidden><div class="lb-ar-fit-grid"><label class="lb-ar-fit-control" for="lb-ar-fit-scale"><span>헤어 크기<output data-ar-scale-value for="lb-ar-fit-scale">108%</output></span><input id="lb-ar-fit-scale" data-ar-scale type="range" min="0.65" max="1.45" step="0.01" value="1.08" aria-describedby="lb-ar-fit-note" disabled><span class="lb-ar-fit-ends"><small>작게 −</small><small>+ 크게</small></span></label><label class="lb-ar-fit-control" for="lb-ar-fit-lift"><span>높이 맞추기<output data-ar-lift-value for="lb-ar-fit-lift">기본</output></span><input id="lb-ar-fit-lift" data-ar-lift type="range" min="-3" max="5" step="0.1" value="1.4" aria-describedby="lb-ar-fit-note" disabled><span class="lb-ar-fit-ends"><small>아래로 ↓</small><small>↑ 위로</small></span></label></div><p id="lb-ar-fit-note" data-ar-fit-note>카메라를 켠 뒤 크기와 높이를 맞춰보세요.</p><p class="lb-ar-fit-tip">긴 머리는 뒤로 묶으면 미리보기를 보기 편해요.</p><div class="lb-ar-cleanup"><label><input type="checkbox" data-ar-cleanup aria-describedby="lb-ar-cleanup-help" disabled><span>기존 머리 자동 정리 · 실험</span></label><p id="lb-ar-cleanup-help">카메라가 고정돼 있을 때 방금 보였던 실제 배경만 활용해요. 처음부터 가려져 있던 배경·목·옷은 복원하지 못해요.</p><p class="lb-ar-cleanup-status" data-ar-cleanup-status role="status">기존 머리 정리는 꺼져 있어요.</p></div><div class="lb-ar-cleanup lb-ar-sideback"${SIDE_BACK_PREVIEW_ENABLED?'':' hidden'}><label><input type="checkbox" data-ar-sideback aria-describedby="lb-ar-sideback-help" disabled><span>옆모습 볼륨 보완 · 실험</span></label><p id="lb-ar-sideback-help">정면 헤어에 가상의 옆·뒤 볼륨을 더해요. 실제 뒷머리를 복원하지 않으며 기존 머리가 남거나 겹칠 수 있어요.</p><p class="lb-ar-cleanup-status" data-ar-sideback-status role="status">옆모습 보완은 꺼져 있어요.</p></div></section><section class="lb-ar-style-section" hidden><div><h3>체험할 수 있는 스타일</h3><p data-ar-styles-copy>기존 스타일 카드와 연결된 여섯 가지 헤어를 체험해보세요.</p></div><div class="lb-ar-styles" data-ar-styles></div></section><div class="lb-ar-controls"><button class="lb-ar-small" type="button" data-ar-flip aria-label="후면 카메라로 전환" disabled>${icon('refresh',21)}<span>전환</span></button><button class="btn btn-primary" type="button" data-ar-capture disabled>${icon('camera',22)}체험 사진 담기</button><button class="lb-ar-small" type="button" data-ar-off disabled>${icon('close',20)}<span>끄기</span></button></div><p class="lb-ar-privacy" data-ar-privacy>별도 AI 토큰이나 로그인 없이 사용할 수 있어요. 얼굴 영상과 움직임 정보는 이 기기에서 처리하며 서버로 보내지 않아요. 담은 사진은 이 브라우저에 저장돼요. 사진 AI 체험은 별도의 전송 동의를 받아요.</p><div class="lb-ar-fallback" data-ar-fallback hidden><div><strong>사진으로 먼저 체험해도 좋아요.</strong><p>사진을 선택하거나 촬영한 뒤 AI로 스타일을 바꿔볼 수 있어요.</p></div><button class="btn btn-secondary" type="button" data-ar-ai>사진/촬영으로 AI 체험</button><button class="lb-ar-camera-link" type="button" data-ar-plain-camera>${icon('camera',17)}지금 촬영하고 AI로</button></div><footer class="lb-ar-footer"><p data-ar-footer-note>선택한 헤어를 겹쳐보는 미리보기예요. 기존 머리와 경계의 흔적이 남을 수 있으며 실제 시술 결과와는 달라요.</p><button class="lb-ar-cancel" type="button" data-ar-cancel>취소</button></footer></section>`, {wide:true, onMount(host) {
      if (session.ended || current !== session) return;
      session.root = host.querySelector('[data-ar-root]'); session.dialog = session.root?.closest('dialog');
      if (!session.root || !session.dialog) { void finish({notify:true}); return; }
      const ui = refs();
      listen(ui.helpCopy, 'click', async () => {
        ui.helpCopy.disabled = true;
        try {
          if (typeof navigator.clipboard?.writeText !== 'function') throw new Error('clipboard_unavailable');
          await navigator.clipboard.writeText(mobileURL);
          if (valid()) ui.helpCopyStatus.textContent = '주소를 복사했어요. Chrome·Safari를 열어 주소창에 붙여넣어 주세요.';
        } catch {
          if (valid()) {
            ui.helpURL.focus(); ui.helpURL.select();
            ui.helpCopyStatus.textContent = '자동으로 복사하지 못했어요. 위 주소를 길게 눌러 직접 복사해 주세요.';
          }
        } finally { if (valid()) ui.helpCopy.disabled = false; }
      });
      listen(ui.start, 'click', () => { void start(); });
      listen(ui.flip, 'click', () => { void start(session.state.facing === 'user' ? 'environment' : 'user'); });
      listen(ui.capture, 'click', () => { void capture(); });
      listen(ui.scale, 'input', adjustAlignment);
      listen(ui.lift, 'input', adjustAlignment);
      listen(ui.cleanup, 'change', () => {
        if (!valid() || !canAdjust() || typeof session.driver?.setHairCleanup !== 'function') return;
        session.notice = '';
        try { session.driver.setHairCleanup(ui.cleanup.checked); update(); }
        catch (error) { update(errorMessage(error, '기존 머리 정리를 바꾸지 못했어요. 다시 시도해 주세요.')); }
      });
      listen(ui.sideBack,'change',()=>{
        if(!valid()||!canAdjust()||typeof session.driver?.setSideBack!=='function')return;
        session.notice='';
        try{session.driver.setSideBack(ui.sideBack.checked);update();}
        catch(error){update(errorMessage(error,'옆모습 보완을 바꾸지 못했어요. 다시 시도해 주세요.'));}
      });
      listen(ui.compare, 'click', event => {
        const button = event.target.closest('[data-ar-view]');
        if (!button || !browserMode() || !arReady() || !previewActive() || session.busy || session.capturing) return;
        session.notice = '';
        try { session.driver.setShowHair(button.dataset.arView === 'hair'); update(); }
        catch { update('원본 비교를 바꾸지 못했어요. 카메라를 다시 켜 주세요.'); }
      });
      listen(ui.off, 'click', () => { session.version++; session.busy = false; session.notice = ''; void session.driver?.stop(); update(); });
      listen(ui.retry, 'click', () => { void loadConfig(); });
      listen(ui.styleList, 'click', event => { const button = event.target.closest('[data-ar-style]'); if (button) void applyStyle(button.dataset.arStyle); });
      listen(session.root.querySelector('[data-ar-ai]'), 'click', () => { void fallback(); });
      listen(session.root.querySelector('[data-ar-plain-camera]'), 'click', () => { void fallback(true); });
      listen(session.root.querySelector('[data-ar-cancel]'), 'click', () => { void finish({notify:true, close:true}); });
      listen(session.dialog, 'close', checkOwnership);
      listen(document, 'visibilitychange', () => { if (document.visibilityState === 'hidden') void finish({notify:true, close:true}); });
      listen(window, 'pagehide', () => { void finish({notify:true}); });
      session.observer = new MutationObserver(checkOwnership);
      session.observer.observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['open']});
      update(); void loadConfig();
    }});
  }
  function stop() { return current?.finish({notify:true, close:true}) || Promise.resolve(); }
  function dispose() { if (disposed) return Promise.resolve(); disposed = true; return stop(); }
  return {open, stop, dispose};
}
