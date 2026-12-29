import { SIDE_BACK_PREVIEW_ENABLED } from './browser-hair/features.mjs';
import { HAIR_STYLE_IDS, HAIR_STYLE_PROFILES } from './browser-hair/styles.mjs';

const VISION='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const element=id=>document.getElementById(id);
const ui={shell:document.querySelector('.lab-shell'),stage:element('lab-stage'),canvas:element('lab-canvas'),empty:element('lab-empty'),status:element('lab-status'),retry:element('lab-retry'),styles:element('lab-styles'),baseline:element('lab-baseline'),side:element('lab-side'),view:element('lab-view-label'),caption:element('lab-layer-caption'),current:element('lab-current-style'),badge:element('lab-pose-badge')};
const shortLabels={layered:'레이어드',bob:'슬릭 보브',parting:'가르마',softbob:'소프트 단발',wave:'웨이브',color:'애쉬 브라운'};
let session=null,epoch=0,startup=null,selectedStyle='bob',sideEnabled=false,pose={yaw:0,pitch:0,roll:0};
const angle=value=>value*Math.PI/180;
const active=s=>session===s&&!s.disposed&&s.ticket===epoch;

function setStatus(message,state='loading'){
  ui.status.textContent=message;ui.shell.dataset.state=state;
  ui.retry.hidden=!['error','partial','closed'].includes(state);
}
function dependency(name,text,state){const node=element('lab-dep-'+name);node.textContent=text;node.dataset.status=state;}
function setEmpty(message,error=false){ui.empty.hidden=!message;ui.empty.classList.toggle('error',error);ui.empty.querySelector('p').textContent=message||'';}
function syncControls(){
  for(const button of ui.styles.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.style===selectedStyle));
  ui.baseline.setAttribute('aria-pressed',String(!sideEnabled));ui.side.setAttribute('aria-pressed',String(sideEnabled));
  ui.view.textContent=sideEnabled?'측면 보완 · 실험':'기본 보기';
  ui.caption.textContent=sideEnabled?'참조 헤어 + 자체 측면 모발':'참조 헤어 + 회색 합성 두상';
  if(session?.frontLibrary&&!session.front)ui.caption.textContent=sideEnabled?'참조 앞면 없음 · 측면 모형만':'합성 두상 · 앞면 헤어 준비 안 됨';
  ui.current.textContent=HAIR_STYLE_PROFILES[selectedStyle].label;
  for(const key of ['yaw','pitch','roll']){element('lab-'+key).value=String(pose[key]);element('lab-'+key+'-value').value=pose[key]+'°';element('lab-'+key).setAttribute('aria-valuetext',pose[key]+'도');}
  ui.badge.textContent=`좌우 ${pose.yaw}° · 상하 ${pose.pitch}° · 기울기 ${pose.roll}°`;
}
for(const id of HAIR_STYLE_IDS){
  const button=document.createElement('button');button.type='button';button.className='style-button';button.dataset.style=id;button.setAttribute('aria-label',HAIR_STYLE_PROFILES[id].label);button.setAttribute('aria-pressed',String(id===selectedStyle));
  const image=document.createElement('img');image.src='./assets/style-'+id+'.webp';image.alt='';image.width=100;image.height=100;image.loading='lazy';
  const label=document.createElement('span');label.textContent=shortLabels[id];button.append(image,label);button.addEventListener('click',()=>setStyle(id));ui.styles.append(button);
}

function disposeStyles(s){
  if(s.front){s.head?.remove(s.front);s.disposeFront?.(s.front);s.front=null;}
  if(s.side){s.head?.remove(s.side);s.sideLibrary?.disposeStyle(s.side);s.side=null;}
}
function disposeSession(s){
  if(!s||s.disposed)return;s.disposed=true;
  if(s.frame!==null)cancelAnimationFrame(s.frame);s.frame=null;
  s.observer?.disconnect();s.removeContextListener?.();disposeStyles(s);
  s.controller.abort();s.frontLibrary?.dispose();s.sideLibrary?.dispose();
  for(const geometry of s.guideGeometries)geometry.dispose();for(const material of s.guideMaterials)material.dispose();
  s.guideGeometries.clear();s.guideMaterials.clear();s.renderer?.dispose();s.renderer?.forceContextLoss();
  s.renderer=s.scene=s.head=null;
}
function requestRender(s=session){
  if(!s||!active(s)||!s.renderer||s.frame!==null)return;
  s.frame=requestAnimationFrame(()=>{s.frame=null;if(!active(s)||!s.renderer)return;render(s);});
}
function render(s){
  s.head.rotation.set(angle(pose.pitch),angle(pose.yaw),angle(pose.roll),'YXZ');
  if(s.side){s.sideLibrary.updateStyle(s.side,angle(pose.yaw));if(!sideEnabled)s.side.visible=false;}
  s.renderer.render(s.scene,s.camera);
  s.lastFrame={styleId:selectedStyle,pose:{...pose},sideEnabled,sideVisible:s.side?.visible===true,sideOpacity:sideEnabled?s.side?.userData.hybrid?.opacity||0:0,renderedTriangles:s.renderer.info.render.triangles};
}
function resize(s){
  if(!active(s)||!s.renderer)return;
  const bounds=ui.stage.getBoundingClientRect(),width=Math.max(1,Math.round(bounds.width)),height=Math.max(1,Math.round(bounds.height));
  s.renderer.setSize(width,height,false);
  const top=17,bottom=Math.min(-18,HAIR_STYLE_PROFILES[selectedStyle].endY-5.5),aspect=width/height;
  // Short styles still need horizontal room on a portrait screen. Keep one
  // framing for all rotations so moving the slider does not zoom the model.
  const centerY=(top+bottom)/2,span=Math.max(top-bottom,44/aspect),halfWidth=span*aspect/2;
  s.camera.left=-halfWidth;s.camera.right=halfWidth;s.camera.top=centerY+span/2;s.camera.bottom=centerY-span/2;s.camera.updateProjectionMatrix();requestRender(s);
}
function replaceStyle(s){
  if(!active(s)||!s.head)return;
  disposeStyles(s);
  s.front=s.frontLibrary?.createStyle(selectedStyle)||null;
  if(s.front){s.front.scale.setScalar(1);s.front.position.set(0,0,0);s.head.add(s.front);}
  s.side=s.sideLibrary?.createStyle(selectedStyle)||null;
  if(s.side){s.side.scale.setScalar(1.08);s.side.position.set(0,1.4,-.3);s.head.add(s.side);}
  syncControls();resize(s);
}
function setStyle(id){
  if(!HAIR_STYLE_IDS.includes(id))throw new Error('style_unavailable');
  if(selectedStyle===id)return getState();selectedStyle=id;syncControls();
  try{if(session)replaceStyle(session);}catch{setStatus('이 스타일의 모형을 준비하지 못했어요. 다른 스타일을 선택하거나 다시 불러와 주세요.','partial');}
  return getState();
}
function setPose(next={}){
  const proposed={...pose,...next};
  if(Object.keys(next).some(key=>!['yaw','pitch','roll'].includes(key))||!Object.entries(proposed).every(([key,value])=>Number.isFinite(value)&&Math.abs(value)<=(key==='yaw'?60:20)))throw new Error('invalid_lab_pose');
  pose=proposed;syncControls();requestRender();return getState();
}
function setSideEnabled(enabled){
  sideEnabled=enabled===true&&Boolean(session?.sideLibrary);syncControls();requestRender();return getState();
}
function getState(){
  const s=session&&active(session)?session:null;
  return {status:ui.shell.dataset.state||'loading',styleId:selectedStyle,pose:{...pose},sideEnabled,syntheticHead:true,cameraRequested:false,photoUpload:false,naturalnessValidated:false,sideBackReleased:SIDE_BACK_PREVIEW_ENABLED,dependencies:{graphics:Boolean(s?.renderer),front:Boolean(s?.frontLibrary?.availableStyles().length),side:Boolean(s?.sideLibrary)},availableStyles:s?.frontLibrary?.availableStyles()||[],frame:s?.lastFrame?{...s.lastFrame,pose:{...s.lastFrame.pose}}:null};
}
function progress(s,name){
  if(!active(s))return;
  const id=HAIR_STYLE_IDS.find(style=>name==='photo_hair_'+style),index=id?HAIR_STYLE_IDS.indexOf(id)+1:0;
  const message=index?`모발 윤곽을 준비하고 있어요. ${index}/6`:name==='photo_hair_face_model'?'참조 헤어의 위치를 맞추고 있어요.':name==='photo_hair_segmentation'?'모발 윤곽 모델을 불러오고 있어요.':'헤어 레퍼런스를 준비하고 있어요.';
  setStatus(message);dependency('front',index?`참조 헤어 ${index}/6`:'참조 헤어 준비 중','loading');
}
function createGuides(s,THREE){
  const body=new THREE.Group();s.head.add(body);
  const material=new THREE.MeshStandardMaterial({color:0xb6beb9,roughness:.95,metalness:0});s.guideMaterials.add(material);
  const detail=new THREE.MeshStandardMaterial({color:0x98a59e,roughness:1,metalness:0});s.guideMaterials.add(detail);
  function ellipsoid(position,scale,mat=material){const geometry=new THREE.SphereGeometry(1,40,28);s.guideGeometries.add(geometry);const mesh=new THREE.Mesh(geometry,mat);mesh.position.set(...position);mesh.scale.set(...scale);mesh.renderOrder=0;body.add(mesh);return mesh;}
  ellipsoid([0,.3,-3.4],[5.9,8.8,5.8]);
  for(const sign of [-1,1])ellipsoid([sign*6.4,-.6,-1.4],[.7,1.4,.7]);
  ellipsoid([0,-9.5,-3.2],[2.4,3.5,2.3]);
  // Simple grey orientation cues, not a human face or measured anatomy.
  ellipsoid([0,.4,2.05],[.55,1,.8]);
  for(const sign of [-1,1])ellipsoid([sign*2.05,1.9,1.75],[.48,.15,.12],detail);
}
async function prepare(){
  const old=session;++epoch;disposeSession(old);
  const freshCanvas=ui.canvas.cloneNode(false);ui.canvas.replaceWith(freshCanvas);ui.canvas=freshCanvas;
  const s={ticket:epoch,controller:new AbortController(),disposed:false,frame:null,renderer:null,scene:null,head:null,camera:null,front:null,side:null,frontLibrary:null,sideLibrary:null,disposeFront:null,guideGeometries:new Set(),guideMaterials:new Set(),observer:null,lastFrame:null};session=s;
  sideEnabled=false;syncControls();ui.side.disabled=true;ui.stage.setAttribute('aria-busy','true');
  setEmpty('헤어 실험실을 준비하고 있어요.');setStatus('합성 두상과 화면을 준비하고 있어요.');
  for(const [name,text] of [['graphics','화면 준비 중'],['front','참조 헤어 준비 중'],['side','측면 모형 준비 중']])dependency(name,text,'loading');
  try{
    const THREE=await import('three');if(!active(s))return getState();
    s.renderer=new THREE.WebGLRenderer({canvas:ui.canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});s.renderer.setPixelRatio(1);s.renderer.setClearColor(0x000000,0);s.renderer.outputColorSpace=THREE.SRGBColorSpace;
    s.scene=new THREE.Scene();s.head=new THREE.Group();s.scene.add(s.head);s.camera=new THREE.OrthographicCamera(-22,22,17,-39,.1,1000);s.camera.position.z=100;
    s.scene.add(new THREE.HemisphereLight(0xffffff,0x64715f,2.2));const light=new THREE.DirectionalLight(0xffffff,2.5);light.position.set(-8,18,28);s.scene.add(light);createGuides(s,THREE);
    const contextLost=event=>{event.preventDefault();if(active(s)){setStatus('그래픽 연결이 중단됐어요. 다시 불러오면 미리보기를 새로 시작합니다.','error');setEmpty('화면을 다시 준비해 주세요.',true);}};
    const renderCanvas=ui.canvas;renderCanvas.addEventListener('webglcontextlost',contextLost);s.removeContextListener=()=>renderCanvas.removeEventListener('webglcontextlost',contextLost);
    s.observer=new ResizeObserver(()=>resize(s));s.observer.observe(ui.stage);resize(s);setEmpty('');dependency('graphics','합성 두상 준비됨','ready');
    const sidePromise=(async()=>{
      if(!SIDE_BACK_PREVIEW_ENABLED){dependency('side','측면 모형 개선 중','pending');return;}
      try{const module=await import('./browser-hair/hybrid-hair.mjs');const library=await module.createHybridHairLibrary({signal:s.controller.signal,maxCards:120});if(!active(s)){library.dispose();return;}s.sideLibrary=library;dependency('side','측면 모형 준비됨','ready');ui.side.disabled=false;replaceStyle(s);}
      catch{if(active(s))dependency('side','측면 모형 준비 실패','failed');}
    })();
    try{
      const vision=await import(VISION+'/vision_bundle.mjs');if(!active(s))return getState();
      const fileset=await vision.FilesetResolver.forVisionTasks(VISION+'/wasm');if(!active(s))return getState();
      const photo=await import('./browser-hair/photo-hair.mjs');s.disposeFront=photo.disposePhotoHairStyle;
      const library=await photo.createPhotoHairLibrary({FaceLandmarker:vision.FaceLandmarker,ImageSegmenter:vision.ImageSegmenter,fileset,signal:s.controller.signal,onLoad:name=>progress(s,name)});
      if(!active(s)){library.dispose();return getState();}s.frontLibrary=library;
      const available=library.availableStyles();dependency('front',`참조 헤어 ${available.length}/6 준비됨`,available.length?'ready':'failed');
      replaceStyle(s);
    }catch{if(active(s))dependency('front','참조 헤어 준비 실패','failed');}
    await sidePromise;if(!active(s))return getState();
    const available=s.frontLibrary?.availableStyles()||[];
    if(available.length===6)setStatus('준비됐어요. 스타일을 고르고 합성 두상의 각도를 움직여 보세요.','ready');
    else if(available.length)setStatus('일부 모형을 불러오지 못했어요. 준비된 참조 헤어로 미리볼 수 있습니다.','partial');
    else setStatus('참조 헤어를 불러오지 못했어요. 현재는 합성 두상만 표시됩니다. 연결을 확인하고 다시 불러와 주세요.','partial');
    ui.stage.setAttribute('aria-busy','false');syncControls();requestRender(s);return getState();
  }catch{
    if(active(s)){disposeSession(s);dependency('graphics','화면 준비 실패','failed');dependency('front','참조 헤어 대기','failed');dependency('side','측면 모형 대기','failed');ui.stage.setAttribute('aria-busy','false');setEmpty('이 브라우저에서 화면을 준비하지 못했어요.',true);setStatus('그래픽 기능이나 필수 파일을 불러오지 못했어요. 최신 브라우저와 연결 상태를 확인해 주세요.','error');}
    return getState();
  }
}
function restart(){startup=prepare();return startup;}
function dispose(){++epoch;disposeSession(session);session=null;sideEnabled=false;ui.side.disabled=true;syncControls();ui.stage.setAttribute('aria-busy','false');setEmpty('미리보기를 닫았어요.',true);setStatus('다시 불러오기를 누르면 미리보기를 새로 시작합니다.','closed');}
for(const key of ['yaw','pitch','roll'])element('lab-'+key).addEventListener('input',event=>setPose({[key]:Number(event.target.value)}));
for(const button of document.querySelectorAll('[data-lab-yaw]'))button.addEventListener('click',()=>setPose({yaw:Number(button.dataset.labYaw)}));
ui.baseline.addEventListener('click',()=>setSideEnabled(false));ui.side.addEventListener('click',()=>setSideEnabled(true));ui.retry.addEventListener('click',restart);
element('lab-reset').addEventListener('click',()=>{setPose({yaw:0,pitch:0,roll:0});setSideEnabled(false);});
window.addEventListener('pagehide',()=>{++epoch;disposeSession(session);});window.addEventListener('pageshow',event=>{if(event.persisted)restart();});
// Explicit simulator controls for review automation. No camera or user-image API.
window.__lookbomHairLab=Object.freeze({getState,setStyle,setPose,setSideEnabled,restart,dispose,whenReady:()=>startup});
syncControls();restart();
