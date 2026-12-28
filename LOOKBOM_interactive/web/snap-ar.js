const COPY = {
  setup_required:'실시간 헤어 체험을 준비 중이에요.',
  cancelled:'카메라 작업이 중단됐어요.',
  busy:'진행 중인 카메라 작업이 끝난 뒤 다시 눌러 주세요.',
  camera_permission:'카메라 권한이 허용되지 않았어요. 브라우저의 사이트 설정에서 카메라를 허용해 주세요.',
  camera_missing:'사용할 수 있는 카메라를 찾지 못했어요. 카메라가 연결된 기기에서 열어 주세요.',
  camera_busy:'카메라를 시작하지 못했어요. 다른 앱에서 카메라를 사용 중인지 확인해 주세요.',
  camera_unavailable:'선택한 카메라를 사용할 수 없어요. 다른 카메라나 기기로 다시 시도해 주세요.',
  camera_ended:'카메라 연결이 끝났어요. 다시 켤 수 있어요.',
  camera_frame:'카메라 영상을 읽지 못했어요. 카메라를 다시 켜 주세요.',
  ar_unsupported:'이 기기에서 실시간 헤어 체험을 실행하지 못했어요. 최신 브라우저에서 열거나 사진 AI 체험을 이용해 주세요.',
  ar_network:'실시간 체험 연결이 끊겼어요. 연결 상태를 확인한 뒤 다시 켜 주세요.',
  ar_throttled:'실시간 체험이 잠시 혼잡해요. 잠시 후 다시 켜거나 사진 AI 체험을 이용해 주세요.',
  lens_unavailable:'선택한 헤어 체험을 실행하지 못했어요. 다른 스타일이나 사진 AI 체험을 이용해 주세요.',
  lens_not_applied:'헤어 렌즈가 적용되지 않았어요. 필요한 안내에 동의했는지 확인하거나 다른 스타일을 선택해 주세요.',
  lens_execution:'헤어 렌즈 실행이 중단됐어요. 촬영하지 않고 카메라를 껐어요. 다른 스타일로 다시 시도해 주세요.',
  capture_unavailable:'헤어 렌즈가 실행되는 동안에만 AR 결과를 촬영할 수 있어요.',
  capture_failed:'AR 사진을 저장하지 못했어요. 체험 화면을 확인한 뒤 다시 촬영해 주세요.'
};

export class SnapARError extends Error {
  constructor(code) { super(COPY[code]||COPY.ar_unsupported);this.name='SnapARError';this.code=code; }
}

function safeError(reason, fallback='ar_unsupported') {
  if(reason instanceof SnapARError)return reason;
  const name=reason?.name||'',message=typeof reason?.message==='string'?reason.message:'';
  if(['NotAllowedError','PermissionDeniedError','SecurityError'].includes(name))return new SnapARError('camera_permission');
  if(['NotFoundError','DevicesNotFoundError'].includes(name))return new SnapARError('camera_missing');
  if(['NotReadableError','TrackStartError'].includes(name))return new SnapARError('camera_busy');
  if(name==='OverconstrainedError')return new SnapARError('camera_unavailable');
  if(/throttl|rate.?limit|\b429\b/i.test(message))return new SnapARError('ar_throttled');
  if(name==='TypeError'||/network|failed to fetch|load failed/i.test(message))return new SnapARError('ar_network');
  return new SnapARError(fallback);
}

function configuredStyle(config,styleId) {
  if(config?.provider!=='snap'||config.ready!==true||typeof config.apiToken!=='string'||!config.apiToken.trim()||!Array.isArray(config.styles))throw new SnapARError('setup_required');
  const style=config.styles.find(item=>item?.styleId===styleId&&typeof item.lensId==='string'&&item.lensId.trim()&&typeof item.groupId==='string'&&item.groupId.trim());
  if(!style)throw new SnapARError('setup_required');
  return style;
}

function defaultVideo() {
  const video=document.createElement('video');
  video.setAttribute('aria-hidden','true');video.setAttribute('playsinline','');video.tabIndex=-1;
  Object.assign(video.style,{position:'fixed',left:'-10000px',top:'0',width:'1px',height:'1px',opacity:'0',pointerEvents:'none'});
  document.body.append(video);return video;
}

function stopTracks(stream) { stream?.getTracks?.().forEach(track=>{try{track.stop();}catch{}}); }
async function destroySession(session) {
  if(!session)return;
  await Promise.allSettled([Promise.resolve().then(()=>session.pause('live')),Promise.resolve().then(()=>session.pause('capture'))]);
  try{await session.destroy();}catch{}
}
async function destroyKit(kit) { try{await kit?.destroy();}catch{} }

/** Lazy Camera Kit driver. No SDK bootstrap or camera request happens until start(). */
export function createSnapARDriver(options={}) {
  const importSDK=options.importSDK||(()=>import('./vendor/snap-camera-kit.js'));
  const getUserMedia=options.getUserMedia||(constraints=>navigator.mediaDevices.getUserMedia(constraints));
  const createVideo=options.createVideo||defaultVideo;
  const createCanvas=options.createCanvas||(()=>document.createElement('canvas'));
  const requestFrame=options.requestFrame||(callback=>requestAnimationFrame(callback));
  const cancelFrame=options.cancelFrame||(id=>cancelAnimationFrame(id));
  const onState=typeof options.onState==='function'?options.onState:()=>{};
  let current=null,epoch=0,disposed=false;
  let state={status:'idle',activeLens:false,styleId:null,facing:'user',width:0,height:0,errorCode:null};

  function getState(){return{...state};}
  function publish(patch){state={...state,...patch};try{onState(getState());}catch{}}
  function owns(resource){return !disposed&&current===resource&&resource.ticket===epoch&&!resource.closed;}
  function guard(resource){if(!owns(resource))throw new SnapARError('cancelled');}

  function cleanup(resource) {
    if(!resource)return Promise.resolve();
    if(resource.cleanupPromise)return resource.cleanupPromise;
    resource.closed=true;resource.activeLens=false;
    resource.cleanups.splice(0).forEach(remove=>{try{remove();}catch{}});
    resource.waiters.forEach(cancel=>cancel());resource.waiters.clear();
    stopTracks(resource.stream);resource.stream=null;
    if(resource.video){try{resource.video.pause();}catch{}resource.video.srcObject=null;resource.video.remove?.();resource.video=null;}
    const session=resource.session,kit=resource.kit;
    resource.session=null;resource.kit=null;resource.source=null;resource.config=null;
    resource.cleanupPromise=(async()=>{await destroySession(session);await destroyKit(kit);})();
    return resource.cleanupPromise;
  }

  function fail(resource,code) {
    if(!owns(resource))return;
    epoch++;current=null;
    // Capture is disabled synchronously, before any asynchronous SDK destruction.
    publish({status:'error',activeLens:false,styleId:null,errorCode:code});
    void cleanup(resource);
  }

  function listen(resource,target,type,listener) {
    target?.addEventListener?.(type,listener);
    resource.cleanups.push(()=>target?.removeEventListener?.(type,listener));
  }

  function frameSize(video){return{width:Number(video?.videoWidth)||0,height:Number(video?.videoHeight)||0};}

  async function readyVideo(resource) {
    const video=resource.video;
    if(frameSize(video).width&&frameSize(video).height&&video.readyState>=2)return;
    await new Promise((resolve,reject)=>{
      let ended=false;
      const finish=reason=>{if(ended)return;ended=true;clearTimeout(timeout);video.removeEventListener('loadedmetadata',check);video.removeEventListener('canplay',check);video.removeEventListener('error',bad);resource.waiters.delete(cancel);reason?reject(reason):resolve();};
      const check=()=>{if(!owns(resource))return finish(new SnapARError('cancelled'));if(frameSize(video).width&&frameSize(video).height&&video.readyState>=2)finish();};
      const bad=()=>finish(new SnapARError('camera_frame'));
      const cancel=()=>finish(new SnapARError('cancelled'));
      const timeout=setTimeout(bad,12000);
      resource.waiters.add(cancel);video.addEventListener('loadedmetadata',check);video.addEventListener('canplay',check);video.addEventListener('error',bad);check();
    });
  }

  function frames(resource,count=2) {
    return new Promise((resolve,reject)=>{
      let id,ended=false;
      const finish=reason=>{if(ended)return;ended=true;if(id!==undefined)cancelFrame(id);resource.waiters.delete(cancel);reason?reject(reason):resolve();};
      const cancel=()=>finish(new SnapARError('cancelled'));
      const tick=()=>{if(!owns(resource))return cancel();if(--count<=0)return finish();id=requestFrame(tick);};
      resource.waiters.add(cancel);id=requestFrame(tick);
    });
  }

  function playing(resource) {
    return owns(resource)&&resource.activeLens===true&&resource.session?.playing?.live===true&&resource.stream?.getVideoTracks?.().some(track=>track.readyState!=='ended');
  }

  async function apply(resource,styleId) {
    guard(resource);
    const entry=configuredStyle(resource.config,styleId);
    const sequence=++resource.lensSequence;
    resource.activeLens=false;
    publish({status:'applying',activeLens:false,styleId:null,errorCode:null});
    const lens=await resource.kit.lensRepository.loadLens(entry.lensId,entry.groupId);
    guard(resource);
    const applied=await resource.session.applyLens(lens);
    guard(resource);
    if(sequence!==resource.lensSequence)throw new SnapARError('cancelled');
    if(applied!==true)throw new SnapARError('lens_not_applied');
    resource.activeLens=true;resource.styleId=styleId;
  }

  async function start({config,canvas,styleId,facing='user'}={}) {
    if(disposed)throw new SnapARError('cancelled');
    try{configuredStyle(config,styleId);}catch(reason){await stop();publish({status:'error',errorCode:'setup_required',activeLens:false});throw safeError(reason,'setup_required');}
    if(!canvas)throw new SnapARError('ar_unsupported');
    const previous=current;
    const resource={ticket:++epoch,config,canvas,kit:null,session:null,source:null,stream:null,video:null,activeLens:false,styleId:null,lensSequence:0,closed:false,busy:true,capturing:false,cleanups:[],waiters:new Set(),cleanupPromise:null};
    current=resource;
    publish({status:'starting',activeLens:false,styleId:null,facing:facing==='environment'?'environment':'user',width:0,height:0,errorCode:null});
    await cleanup(previous);
    try{
      guard(resource);
      const sdk=await importSDK();guard(resource);
      if(typeof sdk.bootstrapCameraKit!=='function'||typeof sdk.createMediaStreamSource!=='function')throw new SnapARError('ar_unsupported');
      const kit=await sdk.bootstrapCameraKit({apiToken:config.apiToken});
      if(!owns(resource)){await destroyKit(kit);throw new SnapARError('cancelled');}resource.kit=kit;
      const stream=await getUserMedia({audio:false,video:{facingMode:{ideal:facing==='environment'?'environment':'user'},width:{ideal:1280},height:{ideal:960}}});
      if(!owns(resource)){stopTracks(stream);throw new SnapARError('cancelled');}resource.stream=stream;
      const track=stream.getVideoTracks()[0];if(!track)throw new SnapARError('camera_missing');
      const cameraFacing=track.getSettings?.().facingMode;
      resource.facing=['user','environment'].includes(cameraFacing)?cameraFacing:facing==='environment'?'environment':'user';
      listen(resource,track,'ended',()=>fail(resource,'camera_ended'));
      const video=createVideo();resource.video=video;video.muted=true;video.playsInline=true;video.srcObject=stream;
      await video.play();guard(resource);await readyVideo(resource);guard(resource);
      const size=frameSize(video);canvas.width=size.width;canvas.height=size.height;
      const session=await kit.createSession({liveRenderTarget:canvas});
      if(!owns(resource)){await destroySession(session);throw new SnapARError('cancelled');}resource.session=session;
      listen(resource,session.events,'error',event=>{if(event?.detail?.error?.name==='LensExecutionError')fail(resource,'lens_execution');});
      const source=sdk.createMediaStreamSource(stream,{cameraType:resource.facing,disableSourceAudio:true,fpsLimit:30,...(resource.facing==='user'?{transform:sdk.Transform2D.MirrorX}:{})});
      const attachedSource=await session.setSource(source);guard(resource);resource.source=attachedSource;
      await apply(resource,styleId);
      await session.play('live');guard(resource);
      await resource.source.setRenderSize(size.width,size.height);guard(resource);
      await frames(resource);guard(resource);
      if(!playing(resource))throw new SnapARError('lens_not_applied');
      resource.busy=false;
      publish({status:'playing',activeLens:true,styleId:resource.styleId,facing:resource.facing,width:size.width,height:size.height,errorCode:null});
      return getState();
    }catch(reason){
      const failure=safeError(reason,'lens_unavailable');
      if(owns(resource)){current=null;epoch++;publish({status:'error',activeLens:false,styleId:null,errorCode:failure.code});}
      await cleanup(resource);throw failure;
    }
  }

  async function applyStyle(styleId) {
    const resource=current;
    if(!resource||!playing(resource)||resource.busy||resource.capturing)throw new SnapARError('capture_unavailable');
    resource.busy=true;
    try{
      await apply(resource,styleId);guard(resource);
      await resource.session.play('live');guard(resource);await frames(resource);guard(resource);
      if(!playing(resource))throw new SnapARError('lens_not_applied');
      publish({status:'playing',activeLens:true,styleId:resource.styleId,errorCode:null});return getState();
    }catch(reason){
      const failure=safeError(reason,'lens_unavailable');
      if(owns(resource)){current=null;epoch++;resource.activeLens=false;publish({status:'error',activeLens:false,styleId:null,width:0,height:0,errorCode:failure.code});await cleanup(resource);}
      throw failure;
    }finally{resource.busy=false;}
  }

  function jpeg(canvas){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?.size?resolve(blob):reject(new SnapARError('capture_failed')),'image/jpeg',.92));}

  async function capture() {
    const resource=current;
    if(!resource||!playing(resource)||resource.busy||resource.capturing)throw new SnapARError('capture_unavailable');
    resource.capturing=true;publish({status:'capturing',activeLens:true,errorCode:null});
    const sourceCanvas=createCanvas(),resultCanvas=createCanvas();
    try{
      const size=frameSize(resource.video);if(!size.width||!size.height||resource.video.readyState<2)throw new SnapARError('camera_frame');
      await resource.source.setRenderSize(size.width,size.height);guard(resource);
      await resource.session.play('capture');guard(resource);await frames(resource);
      if(!playing(resource)||resource.session.playing.capture!==true)throw new SnapARError('capture_unavailable');
      const rendered=resource.session.output.capture;
      if(!rendered?.width||!rendered.height||rendered.width!==size.width||rendered.height!==size.height)throw new SnapARError('capture_failed');
      sourceCanvas.width=size.width;sourceCanvas.height=size.height;resultCanvas.width=rendered.width;resultCanvas.height=rendered.height;
      const sourceDrawing=sourceCanvas.getContext('2d',{alpha:false}),resultDrawing=resultCanvas.getContext('2d',{alpha:false});
      if(!sourceDrawing||!resultDrawing)throw new SnapARError('capture_failed');
      // The original is the full, unmirrored camera frame. Preview mirroring belongs to the SDK only.
      sourceDrawing.drawImage(resource.video,0,0,size.width,size.height);
      // Save in the original-camera direction, undoing only the SDK's front-camera mirror in this copy.
      if(resource.facing==='user'){resultDrawing.translate(resultCanvas.width,0);resultDrawing.scale(-1,1);}
      resultDrawing.drawImage(rendered,0,0,resultCanvas.width,resultCanvas.height);
      const [sourceBlob,resultBlob]=await Promise.all([jpeg(sourceCanvas),jpeg(resultCanvas)]);
      if(!playing(resource)||!resource.activeLens)throw new SnapARError('capture_unavailable');
      const result={sourceFile:new File([sourceBlob],`lookbom-source-${Date.now()}.jpg`,{type:'image/jpeg'}),resultFile:new File([resultBlob],`lookbom-snap-${Date.now()}.jpg`,{type:'image/jpeg'}),styleId:resource.styleId,provider:'snap'};
      const stopped=stop(),captureEpoch=epoch;
      await stopped;
      if(disposed||epoch!==captureEpoch)throw new SnapARError('cancelled');
      return result;
    }catch(reason){
      const failure=safeError(reason,'capture_failed');
      if(owns(resource)){resource.capturing=false;try{await resource.session.pause('capture');}catch{}if(playing(resource))publish({status:'playing',activeLens:true,errorCode:failure.code});}
      throw failure;
    }finally{sourceCanvas.width=0;sourceCanvas.height=0;resultCanvas.width=0;resultCanvas.height=0;}
  }

  function stop() {
    epoch++;const resource=current;current=null;
    publish({status:'stopped',activeLens:false,styleId:null,width:0,height:0,errorCode:null});
    return cleanup(resource);
  }
  function dispose(){if(disposed)return Promise.resolve();disposed=true;return stop();}
  return{start,applyStyle,capture,stop,dispose,getState};
}
