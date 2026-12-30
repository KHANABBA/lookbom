import { HAIR_STYLE_IDS } from './browser-hair/styles.mjs';

const STYLE_IDS = new Set(HAIR_STYLE_IDS);
const CLEANUP_STATUSES = new Set(['off', 'loading', 'ready', 'partial', 'unavailable']);
const SIDE_BACK_STATUSES = new Set(['off','ready','active','unavailable']);
const COPY = {
  setup_required:'실시간 헤어 체험을 준비 중이에요.',
  style_unavailable:'이 스타일의 실시간 체험은 아직 준비 중이에요. 체험할 수 있는 스타일을 선택해 주세요.',
  cancelled:'카메라 작업이 중단됐어요.',
  busy:'진행 중인 카메라 작업이 끝난 뒤 다시 눌러 주세요.',
  camera_permission:'카메라 권한이 허용되지 않았어요. 브라우저의 사이트 설정에서 카메라를 허용해 주세요.',
  camera_playback:'카메라는 연결됐지만 영상을 재생하지 못했어요. 브라우저에서 다시 켜 주세요.',
  camera_missing:'사용할 수 있는 카메라를 찾지 못했어요. 카메라가 연결된 기기에서 열어 주세요.',
  camera_busy:'카메라를 시작하지 못했어요. 다른 앱에서 카메라를 사용 중인지 확인해 주세요.',
  camera_unavailable:'선택한 카메라를 사용할 수 없어요. 다른 카메라로 다시 시도해 주세요.',
  camera_ended:'카메라 연결이 끝났어요. 다시 켤 수 있어요.',
  camera_frame:'카메라 영상을 읽지 못했어요. 카메라를 다시 켜 주세요.',
  ar_unsupported:'이 기기에서 실시간 헤어 체험을 실행하지 못했어요. 최신 브라우저에서 열거나 사진 AI 체험을 이용해 주세요.',
  ar_network:'헤어 체험 파일을 불러오지 못했어요. 연결 상태를 확인한 뒤 다시 켜 주세요.',
  face_required:'얼굴과 머리 전체가 화면에서 확인될 때 촬영해 주세요.',
  fit_rejected:'머리 위치를 맞추지 못했어요. 정면을 보고 얼굴 전체가 보이도록 맞춰 주세요.',
  capture_unavailable:'헤어스타일이 얼굴에 적용된 상태에서 촬영해 주세요.',
  capture_failed:'AR 사진을 저장하지 못했어요. 체험 화면을 확인한 뒤 다시 촬영해 주세요.',
  alignment_invalid:'크기와 높이는 표시된 조절 범위 안의 숫자로 선택해 주세요.',
};

// Manual placement controls, not a biometric measurement or inferred head size.
const DEFAULT_ALIGNMENT = Object.freeze({ scale:1.08, lift:1.4 });

export class BrowserARError extends Error {
  constructor(code) {
    super(COPY[code] || COPY.ar_unsupported);
    this.name = 'BrowserARError';
    this.code = code;
  }
}

function safeError(reason, fallback = 'ar_unsupported') {
  if (reason instanceof BrowserARError) return reason;
  const name = reason?.name;
  if (['NotAllowedError','PermissionDeniedError','SecurityError'].includes(name)) return new BrowserARError('camera_permission');
  if (['NotFoundError','DevicesNotFoundError'].includes(name)) return new BrowserARError('camera_missing');
  if (['NotReadableError','TrackStartError'].includes(name)) return new BrowserARError('camera_busy');
  if (name === 'OverconstrainedError') return new BrowserARError('camera_unavailable');
  if (name === 'AbortError') return new BrowserARError('cancelled');
  if (reason?.code === 'initialization_cancelled') return new BrowserARError('cancelled');
  if (['asset_origin_rejected','external_material_asset_rejected'].includes(reason?.code)) return new BrowserARError('setup_required');
  if (reason?.code === 'mesh_unavailable' || name === 'TypeError') return new BrowserARError('ar_network');
  return new BrowserARError(fallback);
}

function configuredStyle(config, styleId) {
  if (config?.provider !== 'lookbom-web-ar' || config.ready === false || !Array.isArray(config.styles)) throw new BrowserARError('setup_required');
  if (!STYLE_IDS.has(styleId)) throw new BrowserARError('style_unavailable');
  const entries = config.styles.filter(item => item?.styleId === styleId);
  const entry = entries[0];
  if (!entry) throw new BrowserARError('style_unavailable');
  if (entries.length !== 1 || entry.profileId !== styleId ||
      Object.keys(entry).some(key => key !== 'styleId' && key !== 'profileId')) throw new BrowserARError('setup_required');
  return { styleId, profileId:styleId };
}

function defaultVideo() {
  const video = document.createElement('video');
  video.setAttribute('aria-hidden', 'true');
  video.setAttribute('playsinline', '');
  video.tabIndex = -1;
  Object.assign(video.style, { position:'fixed', left:'-10000px', top:'0', width:'1px', height:'1px', opacity:'0', pointerEvents:'none' });
  document.body.append(video);
  return video;
}

function stopTracks(stream) {
  for (const track of stream?.getTracks?.() || []) { try { track.stop(); } catch {} }
}

async function disposeEngine(engine) { try { await engine?.dispose(); } catch {} }

function frameSize(video) {
  const width = Number(video?.videoWidth) || 0, height = Number(video?.videoHeight) || 0;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      width > 8192 || height > 8192 || width * height > 16_777_216) return { width:0, height:0 };
  return { width, height };
}

function photoSize(width, height) {
  const ratio = Math.min(1, 1536 / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}

function previewSize(video) {
  const actual = frameSize(video);
  if (!actual.width) return actual;
  const ratio = Math.min(1, 960 / Math.max(actual.width, actual.height));
  return {width:Math.max(1,Math.round(actual.width*ratio)),height:Math.max(1,Math.round(actual.height*ratio))};
}

/** Lazy, on-device hair preview. Creating a driver requests no camera or model. */
export function createBrowserARDriver(options = {}) {
  const importEngine = options.importEngine || (() => import('./browser-hair/engine.mjs'));
  const getUserMedia = options.getUserMedia || (constraints => {
    if (!globalThis.navigator?.mediaDevices?.getUserMedia) throw new BrowserARError('ar_unsupported');
    return navigator.mediaDevices.getUserMedia(constraints);
  });
  const createVideo = options.createVideo || defaultVideo;
  const createCanvas = options.createCanvas || (() => document.createElement('canvas'));
  const requestFrame = options.requestFrame || (callback => requestAnimationFrame(callback));
  const cancelFrame = options.cancelFrame || (id => cancelAnimationFrame(id));
  const now = options.now || (() => performance.now());
  const onState = typeof options.onState === 'function' ? options.onState : () => {};
  const intervalMs = Number.isFinite(options.intervalMs) ? Math.max(0, options.intervalMs) : 50;
  let current = null, epoch = 0, disposed = false;
  const pendingCleanups = new Set();
  let state = {
    status:'idle', startupStage:null, previewMode:'none', activeLens:false, styleId:null, facing:'user', width:0, height:0,
    errorCode:null, faceDetected:false, poseValid:false, trackingStatus:'stopped', showHair:true,
    alignmentScale:DEFAULT_ALIGNMENT.scale, alignmentLift:DEFAULT_ALIGNMENT.lift,
    removeHair:false, hairCleanupStatus:'off', hairCleanupApplied:false,
    sideBack:false, hybridSideBackStatus:'off', hybridSideBackApplied:false,
  };

  function getState() { return { ...state }; }
  function publish(patch) {
    if (!Object.keys(patch).some(key => state[key] !== patch[key])) return;
    state = { ...state, ...patch };
    try { onState(getState()); } catch {}
  }
  function owns(resource) { return !disposed && current === resource && resource.ticket === epoch && !resource.closed; }
  function guard(resource) { if (!owns(resource)) throw new BrowserARError('cancelled'); }
  function liveStream(resource) { return resource.stream?.getVideoTracks?.().some(track => track.readyState !== 'ended') === true; }
  function running(resource) { return owns(resource) && resource.arReady && resource.engine && resource.video && liveStream(resource); }
  function timestamp(resource) {
    const next = Number(now());
    resource.lastTimestamp = Math.max(resource.lastTimestamp + 1, Number.isFinite(next) ? next : 0);
    return resource.lastTimestamp;
  }

  function cleanup(resource) {
    if (!resource) return Promise.all([...pendingCleanups]).then(() => {});
    if (resource.cleanupPromise) return resource.cleanupPromise;
    resource.closed = true;
    resource.controller.abort();
    resource.frameGeneration++;
    if (resource.frame !== null) { cancelFrame(resource.frame); resource.frame = null; }
    resource.cleanups.splice(0).forEach(remove => { try { remove(); } catch {} });
    resource.waiters.forEach(cancel => cancel()); resource.waiters.clear();
    // Hardware is released synchronously, before awaiting model/renderer teardown.
    stopTracks(resource.stream); resource.stream = null;
    if (resource.video) {
      try { resource.video.pause(); } catch {}
      resource.video.srcObject = null;
      resource.video.remove?.();
      resource.video = null;
    }
    for (const canvas of [resource.frameCanvas, resource.overlayCanvas]) {
      if (canvas) { canvas.width = 0; canvas.height = 0; }
    }
    if (resource.mirrorApplied && resource.canvas?.style) {
      resource.canvas.style.transform = resource.previousTransform;
      resource.canvas.style.transformOrigin = resource.previousTransformOrigin;
    }
    const engine = resource.engine;
    resource.engine = null; resource.arReady = false; resource.config = null; resource.lastStats = null; resource.lastSize = null;
    resource.cleanupPromise = disposeEngine(engine);
    pendingCleanups.add(resource.cleanupPromise);
    void resource.cleanupPromise.then(() => pendingCleanups.delete(resource.cleanupPromise));
    return resource.cleanupPromise;
  }

  function fail(resource, code) {
    if (!owns(resource)) return;
    ++epoch; current = null;
    publish({ status:'error', startupStage:null, previewMode:'none', activeLens:false, styleId:null, faceDetected:false, poseValid:false, trackingStatus:'stopped', errorCode:code,
      removeHair:false, hairCleanupStatus:'off', hairCleanupApplied:false,
      sideBack:false, hybridSideBackStatus:'off', hybridSideBackApplied:false });
    void cleanup(resource);
  }

  function listen(resource, target, type, handler) {
    target?.addEventListener?.(type, handler);
    resource.cleanups.push(() => target?.removeEventListener?.(type, handler));
  }

  async function readyVideo(resource) {
    const video = resource.video;
    if (frameSize(video).width && video.readyState >= 2) return;
    await new Promise((resolve, reject) => {
      let finished = false;
      const finish = error => {
        if (finished) return;
        finished = true; clearTimeout(timeout);
        video.removeEventListener('loadedmetadata', check);
        video.removeEventListener('canplay', check);
        video.removeEventListener('error', bad);
        resource.waiters.delete(cancel);
        error ? reject(error) : resolve();
      };
      const check = () => {
        if (!owns(resource)) return finish(new BrowserARError('cancelled'));
        if (frameSize(video).width && video.readyState >= 2) finish();
      };
      const bad = () => finish(new BrowserARError('camera_frame'));
      const cancel = () => finish(new BrowserARError('cancelled'));
      const timeout = setTimeout(bad, 12000);
      resource.waiters.add(cancel);
      video.addEventListener('loadedmetadata', check); video.addEventListener('canplay', check); video.addEventListener('error', bad);
      check();
    });
  }

  function tracking(resource, stats) {
    const faces = Number.isInteger(stats?.faces) && stats.faces > 0 ? stats.faces : 0;
    const faceDetected = faces > 0;
    const poseValid = faces === 1 && stats?.state === 'tracked';
    const trackingStatus = !faceDetected ? 'no_face' : poseValid ? 'tracked' : 'fit_rejected';
    const activeLens = poseValid && stats?.rendered === true && resource.showHair;
    // Only categorical tracking state is exposed; no landmarks, pose, or face images.
    const hairCleanupStatus = resource.removeHair && CLEANUP_STATUSES.has(stats?.hairCleanupStatus)
      ? stats.hairCleanupStatus : resource.removeHair ? 'unavailable' : 'off';
    let hybridSideBackStatus = resource.sideBack && resource.showHair
      ? SIDE_BACK_STATUSES.has(stats?.hybridSideBackStatus) ? stats.hybridSideBackStatus : 'unavailable'
      : 'off';
    if(hybridSideBackStatus==='active'&&!activeLens)hybridSideBackStatus='ready';
    resource.lastStats = { faceDetected, poseValid, activeLens, trackingStatus,
      hairCleanupStatus, hairCleanupApplied:resource.removeHair && stats?.hairCleanupApplied === true,
      hybridSideBackStatus,hybridSideBackApplied:hybridSideBackStatus==='active'&&activeLens&&stats?.hybridSideBackApplied===true };
    const recovered = activeLens && ['face_required','fit_rejected','capture_unavailable'].includes(state.errorCode);
    // The first process/compose commits together with AR readiness in start().
    // Until then an assigned engine may still be awaiting its VIDEO mode.
    if (resource.arReady) publish({ ...resource.lastStats, showHair:resource.showHair, removeHair:resource.removeHair,sideBack:resource.sideBack,...(recovered ? { errorCode:null } : {}) });
    return resource.lastStats;
  }

  function drawOriginal(resource, size) {
    guard(resource);
    if (!size.width || !size.height) throw new BrowserARError('camera_frame');
    if (resource.canvas.width !== size.width) resource.canvas.width = size.width;
    if (resource.canvas.height !== size.height) resource.canvas.height = size.height;
    const drawing = resource.canvas.getContext('2d', { alpha:false });
    if (!drawing) throw new BrowserARError('ar_unsupported');
    try { drawing.drawImage(resource.video, 0, 0, size.width, size.height); }
    catch { throw new BrowserARError('camera_frame'); }
  }

  function compose(resource, source, size) {
    if (resource.canvas.width !== size.width) resource.canvas.width = size.width;
    if (resource.canvas.height !== size.height) resource.canvas.height = size.height;
    const drawing = resource.canvas.getContext('2d', { alpha:false });
    if (!drawing) throw new BrowserARError('ar_unsupported');
    // Engine-owned cleanup pixels must describe this exact process/redraw frame.
    // Original comparison always shows the untouched source.
    const processed = resource.removeHair && resource.showHair ? resource.engine.getProcessedSource?.() : null;
    const base = processed && processed.width === size.width && processed.height === size.height ? processed : source;
    drawing.drawImage(base, 0, 0, size.width, size.height);
    drawing.drawImage(resource.overlayCanvas, 0, 0, size.width, size.height);
  }

  function process(resource, source, size, {smoothPose = true} = {}) {
    guard(resource);
    const stats = resource.engine.process(source, {
      width:size.width, height:size.height, timestamp:timestamp(resource),
      showHair:resource.showHair, removeHair:resource.removeHair,sideBack:resource.sideBack,occlusion:true,
      scale:resource.alignment.scale, lift:resource.alignment.lift,
      smoothPose,
    });
    if (resource.overlayCanvas.width !== size.width || resource.overlayCanvas.height !== size.height) throw new BrowserARError('camera_frame');
    // The reusable engine emits transparent 3D pixels. Compose the original in a
    // separate 2D target; never ask one canvas to own both WebGL and 2D contexts.
    compose(resource, source, size);
    if (source !== resource.frameCanvas) {
      resource.frameCanvas.width = size.width; resource.frameCanvas.height = size.height;
      const drawing = resource.frameCanvas.getContext('2d', { alpha:false });
      if (!drawing) throw new BrowserARError('camera_frame');
      drawing.drawImage(source, 0, 0, size.width, size.height);
    }
    resource.lastSize = size;
    return tracking(resource, stats);
  }

  function processVideo(resource, size) {
    const snapshot = resource.frameCanvas;
    if (snapshot.width !== size.width) snapshot.width = size.width;
    if (snapshot.height !== size.height) snapshot.height = size.height;
    const drawing = snapshot.getContext('2d', { alpha:false });
    if (!drawing) throw new BrowserARError('camera_frame');
    drawing.drawImage(resource.video, 0, 0, size.width, size.height);
    return process(resource, snapshot, size);
  }

  function loop(resource) {
    if (!owns(resource) || resource.capturing || resource.frame !== null) return;
    const generation = ++resource.frameGeneration;
    const tick = () => {
      if (!owns(resource) || generation !== resource.frameGeneration) return;
      resource.frame = null;
      if (resource.capturing) return;
      if (!liveStream(resource)) return fail(resource, 'camera_ended');
      const size = previewSize(resource.video);
      if (!size.width || resource.video.readyState < 2) return fail(resource, 'camera_frame');
      const time = now();
      if (!resource.arReady) {
        try {
          drawOriginal(resource, size);
          publish({ width:size.width, height:size.height });
        } catch (_) { fail(resource, 'camera_frame'); return; }
      } else if (time - resource.lastProcessedAt >= intervalMs) {
        try {
          processVideo(resource, size);
          resource.lastProcessedAt = time;
          publish({ width:size.width, height:size.height });
        } catch (_) { fail(resource, 'camera_frame'); return; }
      }
      if (owns(resource) && generation === resource.frameGeneration) resource.frame = requestFrame(tick);
    };
    resource.frame = requestFrame(tick);
  }

  async function start({ config, canvas, styleId, facing = 'user' } = {}) {
    if (disposed) throw new BrowserARError('cancelled');
    let entry;
    try { entry = configuredStyle(config, styleId); }
    catch (reason) {
      const stopping = stop(), failureEpoch = epoch;
      await stopping;
      const error = safeError(reason, 'setup_required');
      if (!disposed && epoch === failureEpoch) publish({ status:'error', errorCode:error.code });
      throw error;
    }
    if (!canvas) throw new BrowserARError('ar_unsupported');
    const previous = current;
    const resource = {
      ticket:++epoch, canvas, config, engine:null, stream:null, video:null,
      controller:new AbortController(), cleanups:[], waiters:new Set(), cleanupPromise:null,
      frame:null, frameGeneration:0, closed:false, capturing:false, busy:true, arReady:false, showHair:true, removeHair:true,sideBack:false,lastStats:null,
      lastTimestamp:-1, lastProcessedAt:-Infinity, mirrorApplied:false,
      overlayCanvas:null, frameCanvas:null, lastSize:null,
      alignment:{ ...DEFAULT_ALIGNMENT },
      facing:facing === 'environment' ? 'environment' : 'user', styleId:entry.styleId,
    };
    current = resource;
    publish({ status:'starting', startupStage:null, previewMode:'none', activeLens:false, styleId:entry.styleId, facing:resource.facing, width:0, height:0,
      faceDetected:false, poseValid:false, trackingStatus:'loading', errorCode:null, showHair:true,
      removeHair:true, hairCleanupStatus:'loading', hairCleanupApplied:false,
      sideBack:false, hybridSideBackStatus:'off', hybridSideBackApplied:false,
      alignmentScale:DEFAULT_ALIGNMENT.scale, alignmentLift:DEFAULT_ALIGNMENT.lift });
    listen(resource, globalThis.document, 'visibilitychange', () => { if (globalThis.document?.visibilityState === 'hidden') void stop(); });
    listen(resource, globalThis.window, 'pagehide', () => { void stop(); });
    if (globalThis.document?.visibilityState === 'hidden') void stop();
    await cleanup(previous);
    await cleanup(null);
    try {
      guard(resource);
      // Ask for permission before downloading or initializing any hair model.
      // Cancellation still owns and stops a stream returned after this request.
      publish({ startupStage:'permission' }); guard(resource);
      const stream = await getUserMedia({ audio:false, video:{ facingMode:{ ideal:resource.facing }, width:{ ideal:1280 }, height:{ ideal:960 } } });
      if (!owns(resource)) { stopTracks(stream); throw new BrowserARError('cancelled'); }
      resource.stream = stream;
      const track = stream.getVideoTracks()[0];
      if (!track) throw new BrowserARError('camera_missing');
      const actualFacing = track.getSettings?.().facingMode;
      if (actualFacing === 'user' || actualFacing === 'environment') resource.facing = actualFacing;
      listen(resource, track, 'ended', () => fail(resource, 'camera_ended'));
      if (!liveStream(resource)) throw new BrowserARError('camera_ended');
      if (!canvas.getContext('2d', { alpha:false })) throw new BrowserARError('ar_unsupported');
      const video = createVideo(); resource.video = video;
      video.muted = true; video.playsInline = true; video.srcObject = stream;
      publish({ startupStage:'video' }); guard(resource);
      try { await video.play(); }
      catch (reason) {
        guard(resource);
        if (['NotAllowedError','PermissionDeniedError','SecurityError'].includes(reason?.name)) throw new BrowserARError('camera_playback');
        throw reason;
      }
      guard(resource);
      await readyVideo(resource); guard(resource);
      if (canvas.style) {
        resource.previousTransform = canvas.style.transform || '';
        resource.previousTransformOrigin = canvas.style.transformOrigin || '';
        resource.mirrorApplied = true;
        canvas.style.transform = resource.facing === 'user' ? 'scaleX(-1)' : '';
        canvas.style.transformOrigin = 'center';
      }
      const size = previewSize(video);
      // Show only the permitted original while the existing hair resources load.
      // Raw drawing owns neither AR timestamps nor tracking/capture readiness.
      drawOriginal(resource, size);
      publish({ startupStage:'models', previewMode:'raw-loading', width:size.width, height:size.height, facing:resource.facing });
      loop(resource);
      guard(resource);
      const module = await importEngine(); guard(resource);
      if (typeof module.createBrowserHairEngine !== 'function') throw new BrowserARError('ar_unsupported');
      resource.overlayCanvas = createCanvas(); resource.frameCanvas = createCanvas();
      const engine = await module.createBrowserHairEngine({
        canvas:resource.overlayCanvas, signal:resource.controller.signal, styleId:entry.styleId,
      });
      if (!owns(resource)) { await disposeEngine(engine); throw new BrowserARError('cancelled'); }
      resource.engine = engine;
      await engine.setMode('VIDEO'); guard(resource);
      // Do not inherit a raw-frame marker or wait for a new video.currentTime.
      // This first current-frame compose precedes the single readiness commit.
      const readySize = previewSize(video);
      if (!liveStream(resource)) throw new BrowserARError('camera_ended');
      if (!readySize.width || video.readyState < 2) throw new BrowserARError('camera_frame');
      processVideo(resource, readySize);
      guard(resource);
      resource.arReady = true;
      resource.lastProcessedAt = now();
      resource.busy = false;
      publish({ ...resource.lastStats, status:'playing', startupStage:null, previewMode:'ar', styleId:resource.styleId, facing:resource.facing, width:readySize.width, height:readySize.height, errorCode:null });
      return getState();
    } catch (reason) {
      const error = safeError(reason, 'ar_unsupported');
      if (owns(resource)) {
        current = null; ++epoch;
        publish({ status:'error', startupStage:null, previewMode:'none', activeLens:false, styleId:null, faceDetected:false, poseValid:false, trackingStatus:'stopped', errorCode:error.code,
          removeHair:false, hairCleanupStatus:'off', hairCleanupApplied:false,
          sideBack:false, hybridSideBackStatus:'off', hybridSideBackApplied:false });
      }
      await cleanup(resource);
      throw error;
    }
  }

  async function applyStyle(styleId) {
    if (!STYLE_IDS.has(styleId)) throw new BrowserARError('style_unavailable');
    const resource = current;
    if (!resource || !running(resource) || resource.busy || resource.capturing) throw new BrowserARError('capture_unavailable');
    configuredStyle(resource.config, styleId);
    try {
      resource.engine.setStyle(styleId);
      const stats = resource.engine.redraw({ showHair:resource.showHair, removeHair:resource.removeHair,sideBack:resource.sideBack,occlusion:true,
        scale:resource.alignment.scale, lift:resource.alignment.lift });
      if (resource.lastSize) compose(resource, resource.frameCanvas, resource.lastSize);
      resource.styleId = styleId;
      tracking(resource, stats);
      publish({ styleId, errorCode:null });
      return getState();
    } catch (_) {
      fail(resource, 'camera_frame');
      throw new BrowserARError('camera_frame');
    }
  }

  function setShowHair(show) {
    const resource = current;
    if (!resource || !running(resource) || resource.busy || resource.capturing) throw new BrowserARError('busy');
    resource.showHair = show !== false;
    try {
      const stats = resource.engine.redraw({ showHair:resource.showHair, removeHair:resource.removeHair,sideBack:resource.sideBack,occlusion:true,
        scale:resource.alignment.scale, lift:resource.alignment.lift });
      if (resource.lastSize) compose(resource, resource.frameCanvas, resource.lastSize);
      tracking(resource, stats);
      publish({ showHair:resource.showHair, errorCode:null });
    } catch (_) {
      fail(resource, 'camera_frame');
      throw new BrowserARError('camera_frame');
    }
    return getState();
  }

  function setHairCleanup(enabled) {
    const resource = current;
    if (!resource || !running(resource) || resource.busy || resource.capturing) throw new BrowserARError('busy');
    if (typeof enabled !== 'boolean') throw new BrowserARError('alignment_invalid');
    resource.removeHair = enabled;
    try {
      const stats = resource.engine.redraw({ showHair:resource.showHair, removeHair:enabled,sideBack:resource.sideBack,occlusion:true,
        scale:resource.alignment.scale, lift:resource.alignment.lift });
      if (resource.lastSize) compose(resource, resource.frameCanvas, resource.lastSize);
      tracking(resource, stats);
      publish({ removeHair:enabled, errorCode:null });
      return getState();
    } catch (_) {
      fail(resource, 'camera_frame');
      throw new BrowserARError('camera_frame');
    }
  }

  function setSideBack(enabled) {
    const resource=current;
    if(!resource||!running(resource)||resource.busy||resource.capturing)throw new BrowserARError('busy');
    if(typeof enabled!=='boolean')throw new BrowserARError('alignment_invalid');
    resource.sideBack=enabled;
    try{
      const stats=resource.engine.redraw({showHair:resource.showHair,removeHair:resource.removeHair,sideBack:enabled,occlusion:true,
        scale:resource.alignment.scale,lift:resource.alignment.lift});
      if(resource.lastSize)compose(resource,resource.frameCanvas,resource.lastSize);
      tracking(resource,stats);publish({sideBack:enabled,errorCode:null});return getState();
    }catch(_){fail(resource,'camera_frame');throw new BrowserARError('camera_frame');}
  }

  function setAlignment(value) {
    const resource = current;
    if (!resource || !running(resource) || resource.busy || resource.capturing) throw new BrowserARError('busy');
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BrowserARError('alignment_invalid');
    const keys = Object.keys(value);
    if (!keys.length || keys.some(key => key !== 'scale' && key !== 'lift')) throw new BrowserARError('alignment_invalid');
    const ownsScale = Object.prototype.hasOwnProperty.call(value, 'scale');
    const ownsLift = Object.prototype.hasOwnProperty.call(value, 'lift');
    const scale = ownsScale ? value.scale : resource.alignment.scale;
    const lift = ownsLift ? value.lift : resource.alignment.lift;
    // Validate the complete proposed update before touching state or the engine.
    if (typeof scale !== 'number' || !Number.isFinite(scale) || scale < .65 || scale > 1.45 ||
        typeof lift !== 'number' || !Number.isFinite(lift) || lift < -3 || lift > 5) {
      throw new BrowserARError('alignment_invalid');
    }
    try {
      const stats = resource.engine.redraw({ showHair:resource.showHair, removeHair:resource.removeHair,sideBack:resource.sideBack,occlusion:true,scale,lift });
      if (resource.lastSize) compose(resource, resource.frameCanvas, resource.lastSize);
      resource.alignment = { scale, lift };
      tracking(resource, stats);
      publish({ alignmentScale:scale, alignmentLift:lift });
    } catch (_) {
      fail(resource, 'camera_frame');
      throw new BrowserARError('camera_frame');
    }
    return getState();
  }

  function jpeg(canvas) {
    return new Promise((resolve, reject) => {
      try { canvas.toBlob(blob => blob?.size ? resolve(blob) : reject(new BrowserARError('capture_failed')), 'image/jpeg', .92); }
      catch (_) { reject(new BrowserARError('capture_failed')); }
    });
  }

  async function capture() {
    const resource = current;
    if (!resource || !running(resource) || resource.busy || resource.capturing || !resource.showHair || !state.activeLens || !state.poseValid || !state.faceDetected) {
      throw new BrowserARError('capture_unavailable');
    }
    resource.capturing = true;
    resource.frameGeneration++;
    if (resource.frame !== null) { cancelFrame(resource.frame); resource.frame = null; }
    publish({ status:'capturing', errorCode:null });
    const sourceCanvas = createCanvas(), resultCanvas = createCanvas(), trackingCanvas = createCanvas();
    try {
      guard(resource);
      const actual = frameSize(resource.video);
      if (!actual.width || resource.video.readyState < 2) throw new BrowserARError('camera_frame');
      const size = photoSize(actual.width, actual.height);
      const analysisSize = previewSize(resource.video);
      sourceCanvas.width = size.width; sourceCanvas.height = size.height;
      resultCanvas.width = size.width; resultCanvas.height = size.height;
      trackingCanvas.width = analysisSize.width; trackingCanvas.height = analysisSize.height;
      const sourceDrawing = sourceCanvas.getContext('2d', { alpha:false });
      const resultDrawing = resultCanvas.getContext('2d', { alpha:false });
      const trackingDrawing = trackingCanvas.getContext('2d', {alpha:false});
      if (!sourceDrawing || !resultDrawing || !trackingDrawing) throw new BrowserARError('capture_failed');
      // Freeze one whole, unmirrored frame. Run tracking and render on that exact
      // snapshot, then copy the rendered pixels before either asynchronous JPEG.
      sourceDrawing.drawImage(resource.video, 0, 0, size.width, size.height);
      // Analyze this exact frozen frame at the live preview coordinates. A larger
      // saved source must not reset the observed-background cache at capture.
      // The saved result scales this <=960px render; it adds no unseen detail.
      trackingDrawing.drawImage(sourceCanvas, 0, 0, analysisSize.width, analysisSize.height);
      const check = process(resource, trackingCanvas, analysisSize, {smoothPose:false});
      if (!check.faceDetected) throw new BrowserARError('face_required');
      if (!check.poseValid) throw new BrowserARError('fit_rejected');
      if (!check.activeLens || resource.canvas.width !== analysisSize.width || resource.canvas.height !== analysisSize.height) throw new BrowserARError('capture_unavailable');
      resultDrawing.drawImage(resource.canvas, 0, 0, size.width, size.height);
      const [sourceBlob, resultBlob] = await Promise.all([jpeg(sourceCanvas), jpeg(resultCanvas)]);
      guard(resource);
      if (!running(resource)) throw new BrowserARError('camera_ended');
      const createdAt = Date.now();
      const payload = {
        sourceFile:new File([sourceBlob], 'lookbom-source-' + createdAt + '.jpg', { type:'image/jpeg' }),
        resultFile:new File([resultBlob], 'lookbom-webar-' + createdAt + '.jpg', { type:'image/jpeg' }),
        styleId:resource.styleId, provider:'lookbom-web-ar', model:'LOOKBOM WebAR',
      };
      const stopping = stop(), captureEpoch = epoch;
      await stopping;
      if (disposed || epoch !== captureEpoch) throw new BrowserARError('cancelled');
      return payload;
    } catch (reason) {
      const error = safeError(reason, 'capture_failed');
      if (owns(resource)) {
        resource.capturing = false;
        publish({ status:'playing', errorCode:error.code });
        loop(resource);
      }
      throw error;
    } finally {
      sourceCanvas.width = 0; sourceCanvas.height = 0;
      resultCanvas.width = 0; resultCanvas.height = 0;
      trackingCanvas.width = 0; trackingCanvas.height = 0;
    }
  }

  function stop() {
    ++epoch;
    const resource = current; current = null;
    publish({ status:'stopped', startupStage:null, previewMode:'none', activeLens:false, styleId:null, width:0, height:0,
      faceDetected:false, poseValid:false, trackingStatus:'stopped', errorCode:null,
      removeHair:false, hairCleanupStatus:'off', hairCleanupApplied:false,
      sideBack:false, hybridSideBackStatus:'off', hybridSideBackApplied:false });
    return cleanup(resource);
  }
  function dispose() { if (disposed) return cleanup(null); disposed = true; return stop(); }
  return { start, applyStyle, capture, stop, dispose, getState, setShowHair, setAlignment, setHairCleanup,setSideBack };
}
