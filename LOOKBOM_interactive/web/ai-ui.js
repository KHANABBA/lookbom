import {signInURL} from './navigation.mjs';
import {selectedHairValues} from './hair-profile.mjs';

const DB_NAME = 'lookbom-ai-media-v1';
const DB_STORE = 'media';
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_OUTGOING_BYTES = 6 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const BANGS = ['기본', '시스루', '커튼 뱅', '앞머리 없음'];
const TONES = ['내추럴', '초코 브라운', '애쉬 브라운', '로즈 브라운'];
const NETWORK_MESSAGE = '서버 연결이 끊겼어요. 연결을 확인한 뒤 다시 시도해 주세요.';

function requestMessage(reason, fallback) {
  const message = typeof reason?.message === 'string' ? reason.message : '';
  if (reason?.name === 'TypeError' || reason?.name === 'NetworkError' || /failed to fetch|failed to load|load failed|network(?:error| request failed)/i.test(message)) return NETWORK_MESSAGE;
  // Provider errors are translated by the server; browser internals are not useful UI copy.
  return /[가-힣]/.test(message) ? message : fallback;
}

function canvasBlob(canvas, quality = .88) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('사진을 준비하지 못했어요. 다른 사진을 선택해 주세요.')), 'image/jpeg', quality));
}

async function decodeImage(blob) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob, {imageOrientation:'from-image'}); } catch {}
  }
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(blob);
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('사진을 읽을 수 없어요. JPG, PNG, WebP 사진을 선택해 주세요.')); };
    image.src = url;
  });
}

async function normalizePhoto(file, {maxBytes=MAX_OUTGOING_BYTES,maxEdge=1536}={}) {
  if (!ALLOWED_TYPES.has(file.type)) throw new Error('JPG, PNG, WebP 사진을 선택해 주세요.');
  if (file.size > MAX_FILE_BYTES) throw new Error('15MB 이하의 사진을 선택해 주세요.');
  if (!file.size) throw new Error('비어 있는 사진이에요. 다른 파일을 선택해 주세요.');
  const image = await decodeImage(file);
  try {
    const width = image.width || image.naturalWidth, height = image.height || image.naturalHeight;
    if (!width || !height || width * height > 45_000_000) throw new Error('사진의 해상도가 너무 커요. 크기를 줄여 다시 올려주세요.');
    const scale = Math.min(1, maxEdge / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const drawing = canvas.getContext('2d');
    if (!drawing) throw new Error('이 브라우저에서 사진을 준비할 수 없어요.');
    drawing.fillStyle = '#ffffff'; drawing.fillRect(0, 0, canvas.width, canvas.height);
    drawing.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await canvasBlob(canvas);
    if (blob.size > maxBytes) throw new Error('사진 용량을 더 줄인 후 다시 선택해 주세요.');
    return new File([blob], 'lookbom-photo.jpg', {type:'image/jpeg'});
  } finally { image.close?.(); }
}

async function hairstyleReference(style) {
  const response = await fetch(`./assets/style-${encodeURIComponent(style.id)}.webp`, {cache:'force-cache'});
  if (!response.ok) throw new Error('스타일 사진을 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.');
  return new File([await response.blob()], 'lookbom-style.webp', {type:'image/webp'});
}

function imageDataBlob(dataURL) {
  const match = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataURL));
  if (!match || match[2].length > 20 * 1024 * 1024) throw new Error('합성 결과를 읽지 못했어요.');
  const raw = atob(match[2]), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new Blob([bytes], {type:match[1]});
}

/** Browser-only photos and an authenticated same-origin image-edit request. */
export function createAI(ctx) {
  const e = ctx.escape;
  const icon = (name, size = 22) => ctx.icon(name, size);
  const records = new Map();
  const listeners = new Set();
  let databasePromise;
  let disposed = false;
  let sourceFile = null, sourceURL = '', sourceName = '', sourceResultId = null;
  let sourceVersion = 0, storageEpoch = 0, recordRevision = 0;
  let mediaSelectionVersion=0;
  const unsavedIds = new Set();
  let ready = null, authenticated = null, checking = false, busy = false, preparing = false, error = '';
  let referenceFile=null,referenceURL='',referenceName='',referenceId=null,referenceVersion=0;
  let storageWarning = '', currentResultId = null, controller = null;
  let startedAt = 0, ticker = null, hydrationPromise = null, healthPromise = null;
  let panel = {styleId:ctx.styles[0]?.id, bangs:'기본', tone:'내추럴', consent:false, compare:50, referenceMode:'catalog'};
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('lookbom-ai-media') : null;
  channel?.addEventListener('message', event => {
    if(disposed)return;
    const data=event?.data;
    if(['deleted','cleared'].includes(data?.type)&&Array.isArray(data.ids)){
      // An earlier unrelated persistence warning must not keep a photograph
      // visible in another tab after its owner explicitly removed it.
      data.ids.filter(id=>typeof id==='string').forEach(release);
      if(data.type==='cleared'){
        storageEpoch++;sourceVersion++;referenceVersion++;controller?.abort();
        if(sourceURL)URL.revokeObjectURL(sourceURL);
        if(referenceURL)URL.revokeObjectURL(referenceURL);
        sourceFile=null;sourceURL='';sourceName='';sourceResultId=null;currentResultId=null;
        referenceFile=null;referenceURL='';referenceName='';referenceId=null;panel.consent=false;panel.referenceMode='catalog';
        if(data.persistentDeleted===false)storageWarning='다른 탭의 브라우저 사진 삭제를 확인하지 못했어요. 사이트 데이터 설정도 확인해 주세요.';
      }
      notify();rerender();
      if(data.persistentDeleted===false)return;
    }
    if(!busy)hydrate();
  });

  const styleFor = id => ctx.styles.find(style => style.id === id) || ctx.styles[0];
  const isARRecord = record => ['lookbom-web-ar','snap'].includes(record?.provider);
  const isServicePhoto = record => record?.kind==='service-photo';
  const isResult = record => !isServicePhoto(record)&&record?.resultBlob instanceof Blob;
  const publicRecord = record => record ? {id:record.id, kind:record.kind||'result', styleId:record.styleId, provider:record.provider||'', model:record.model, requestId:record.requestId, createdAt:record.createdAt, bangs:record.bangs, tone:record.tone, referenceMode:record.referenceMode||'catalog', sourceURL:record.sourceURL, resultURL:record.resultURL} : null;
  const sortedRecords = () => Array.from(records.values()).sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const sortedResults = () => sortedRecords().filter(isResult);
  const getCardSourceURL = (card=ctx.getState().card) => [card?.photoId,card?.aiSourceId,card?.aiResultId].map(id=>records.get(id)).filter(record=>!isServicePhoto(record)).map(record=>record?.sourceURL).find(Boolean)||'';
  const publicServicePhoto=record=>isServicePhoto(record)?{id:record.id,kind:record.kind,sourceURL:record.sourceURL,photoURL:record.sourceURL,consentScope:record.consentScope,consentedAt:record.consentedAt,cardId:record.cardId,createdAt:record.createdAt}:null;
  function getState() { return {ready, authenticated, checking, busy, preparing, error, sourceURL, sourceName, currentResultId, storageWarning, results:sortedResults().map(publicRecord)}; }
  function notify() { if (!disposed) listeners.forEach(fn => fn(getState())); }
  function isPanelOpen() { const host=document.querySelector('[data-ai-root]'); return !!host&&host.closest('dialog')?.open===true; }
  function rerender() { if (!disposed && isPanelOpen()) render(); }

  function openDatabase() {
    if (databasePromise) return databasePromise;
    databasePromise = new Promise((resolve,reject) => {
      if (!globalThis.indexedDB) return reject(new Error('브라우저 사진 저장소를 사용할 수 없어요.'));
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(DB_STORE)) request.result.createObjectStore(DB_STORE, {keyPath:'id'}); };
      request.onerror = () => reject(new Error('브라우저 사진 저장소를 열지 못했어요.'));
      request.onblocked = () => reject(new Error('다른 탭 때문에 사진 저장소를 열지 못했어요.'));
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => { database.close(); databasePromise = null; };
        resolve(database);
      };
    }).catch(reason => { databasePromise = null; throw reason; });
    return databasePromise;
  }

  async function readSaved() {
    const database = await openDatabase();
    return new Promise((resolve,reject) => {
      const transaction = database.transaction(DB_STORE, 'readonly');
      const request = transaction.objectStore(DB_STORE).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error('저장된 사진을 읽지 못했어요.'));
    });
  }

  async function saveRecord(record) {
    const database = await openDatabase();
    const {sourceURL:_sourceURL, resultURL:_resultURL, ...saved} = record;
    return new Promise((resolve,reject) => {
      const transaction = database.transaction(DB_STORE,'readwrite');
      transaction.objectStore(DB_STORE).put(saved);
      transaction.oncomplete = () => resolve();
      transaction.onerror = transaction.onabort = () => reject(new Error('사진을 브라우저에 저장하지 못했어요.'));
    });
  }

  async function removeRecords(ids) {
    const database = await openDatabase();
    return new Promise((resolve,reject) => {
      const transaction = database.transaction(DB_STORE,'readwrite');
      const store = transaction.objectStore(DB_STORE);
      ids.forEach(id => store.delete(id));
      transaction.oncomplete = () => resolve();
      transaction.onerror = transaction.onabort = () => reject(new Error('저장된 사진을 지우지 못했어요.'));
    });
  }

  function remember(record) {
    const previous = records.get(record.id);
    if (previous) return previous;
    const entry = {...record, sourceURL:URL.createObjectURL(record.sourceBlob), resultURL:isResult(record)?URL.createObjectURL(record.resultBlob):''};
    records.set(entry.id,entry);recordRevision++;
    return entry;
  }

  function release(id) {
    const record = records.get(id);
    if (record) { URL.revokeObjectURL(record.sourceURL); URL.revokeObjectURL(record.resultURL); records.delete(id); unsavedIds.delete(id); recordRevision++; }
  }

  async function prune(extraIds=[]) {
    const epoch=storageEpoch;
    const cards = ctx.getAllConsultations?.()||[ctx.getState().card];
    const ordered = sortedRecords();
    // Referenced history and service photographs are never evicted to fit the
    // six-item convenience cache. Service-photo deletion requires its own API.
    const keep = new Set([...cards.flatMap(card=>[card?.photoId,card?.aiSourceId,card?.aiResultId,card?.resultPhoto?.photoId]),...ordered.filter(isServicePhoto).map(record=>record.id),currentResultId,sourceResultId,...extraIds].filter(id=>records.has(id)));
    for(const record of ordered){if(keep.size>=6)break;keep.add(record.id);}
    const remove = ordered.filter(record => !keep.has(record.id)).map(record => record.id);
    if (remove.length) {
      try {
        await removeRecords(remove);
        if(epoch===storageEpoch)remove.forEach(release);
      } catch {
        // Keep the in-memory result when persistent cleanup fails; do not revoke a photo still in use.
        if(epoch===storageEpoch)storageWarning = '사진 보관함을 정리하지 못했어요. 중요한 결과는 내려받아 주세요.';
      }
    }
  }

  async function hydrate() {
    if (hydrationPromise) return hydrationPromise;
    const epoch=storageEpoch, revision=recordRevision;
    hydrationPromise = (async () => {
      try {
        const saved = await readSaved();
        if (disposed || epoch!==storageEpoch) return getState();
        const valid = saved.filter(record => record?.id && record.sourceBlob instanceof Blob && (isResult(record)||record.kind==='consultation-photo'||isServicePhoto(record)) && styleFor(record.styleId)?.id === record.styleId);
        const incoming = new Set(valid.map(record => record.id));
        // Do not discard a successful memory-only result after a storage failure.
        if (!storageWarning && revision===recordRevision) Array.from(records.keys()).filter(id => !incoming.has(id) && !unsavedIds.has(id)).forEach(release);
        valid.forEach(remember);
        if (currentResultId && !records.has(currentResultId)) currentResultId=null;
        // A fresh upload must stay a fresh upload instead of showing an older person's result.
        if (!sourceFile) {
          const match=sortedResults().find(record=>record.styleId===panel.styleId&&(record.bangs||'기본')===panel.bangs&&(record.tone||'내추럴')===panel.tone&&(record.referenceMode||'catalog')===panel.referenceMode&&(panel.referenceMode!=='custom'||record.referenceId===referenceId));
          const card=ctx.getState().card;
          const attached=[card?.photoId,card?.aiSourceId,card?.aiResultId].map(id=>records.get(id)).find(record=>record&&!isServicePhoto(record));
          currentResultId=attached?(attached.id===match?.id?match.id:null):match?.id||null;
          const latest = attached||match||sortedRecords().find(record=>!isServicePhoto(record));
          if(latest){
          sourceFile = new File([latest.sourceBlob], 'lookbom-photo.jpg', {type:latest.sourceBlob.type});
          sourceURL = URL.createObjectURL(sourceFile); sourceName = '저장한 원본 사진';
          sourceResultId = latest.id;
          }
        }
        await prune();
      } catch {
        storageWarning = '사진을 이 브라우저에 저장할 수 없어요. 생성 후 결과를 내려받아 주세요.';
      }
      notify(); rerender(); return getState();
    })().finally(() => { hydrationPromise = null; });
    return hydrationPromise;
  }

  async function checkHealth() {
    if (healthPromise) return healthPromise;
    checking = true; notify();
    healthPromise = (async () => {
      try {
        const response = await fetch('/api/health', {cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000)});
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error?.message || 'AI 연결 상태를 확인하지 못했어요.');
        ready = data.ready === true; authenticated = data.authenticated === true;
      } catch (reason) {
        ready = false;
        if (!busy) error = reason?.name === 'TimeoutError' ? 'AI 연결 확인에 시간이 걸리고 있어요. 잠시 후 다시 확인해 주세요.' : requestMessage(reason,'AI 연결 상태를 확인하지 못했어요.');
      } finally { checking = false; healthPromise = null; notify(); rerender(); }
      return ready;
    })();
    return healthPromise;
  }

  function selectResult(id) {
    const record = records.get(id); if (!isResult(record) || busy||disposed) return false;
    mediaSelectionVersion++;referenceVersion++;
    currentResultId = id;
    restoreReference(record);
    panel = {...panel,styleId:record.styleId,bangs:record.bangs || '기본',tone:record.tone || '내추럴',compare:50,consent:false};
    if (sourceURL) URL.revokeObjectURL(sourceURL);
    sourceFile = new File([record.sourceBlob], 'lookbom-photo.jpg', {type:record.sourceBlob.type});
    sourceURL = URL.createObjectURL(sourceFile); sourceName = '저장한 원본 사진';
    sourceResultId = record.id;
    sourceVersion++; error = ''; notify(); render();return true;
  }

  async function openResult(resultId){
    if(disposed||busy||preparing)return false;
    const selection=++mediaSelectionVersion;await hydrate();
    if(disposed||busy||preparing||selection!==mediaSelectionVersion)return false;
    return selectResult(resultId);
  }

  async function selectCardMedia(card){
    if(disposed||!card?.id)return false;
    const cardId=card.id,selection=++mediaSelectionVersion,version=sourceVersion;
    const snapshot={revision:card.revision,photoId:card.photoId??null,aiSourceId:card.aiSourceId??null,aiResultId:card.aiResultId??null};
    await hydrate();
    const active=ctx.getState().card;
    if(disposed||active?.id!==cardId||selection!==mediaSelectionVersion||version!==sourceVersion)return false;
    if(snapshot.revision!==undefined&&active.revision!==snapshot.revision||['photoId','aiSourceId','aiResultId'].some(key=>(active[key]??null)!==snapshot[key]))return false;
    const source=[active.photoId,active.aiSourceId,active.aiResultId].map(id=>records.get(id)).find(record=>record?.sourceBlob instanceof Blob&&!isServicePhoto(record));
    const candidate=records.get(active.aiResultId),result=isResult(candidate)&&candidate.styleId===active.styleId&&active.aiSourceId===candidate.id&&source?.id===candidate.id?candidate:null;
    if(sourceURL)URL.revokeObjectURL(sourceURL);
    sourceVersion++;referenceVersion++;preparing=false;
    sourceFile=source?new File([source.sourceBlob],'lookbom-photo.jpg',{type:source.sourceBlob.type}):null;
    sourceURL=sourceFile?URL.createObjectURL(sourceFile):'';sourceName=source?'상담 카드의 원본 사진':'';sourceResultId=source?.id||null;currentResultId=result?.id||null;
    restoreReference(result||{});
    panel={...panel,styleId:styleFor(active.styleId).id,bangs:result?.bangs||active.styleOptions?.bangs||active.bangs||'기본',tone:result?.tone||active.styleOptions?.tone||active.tone||'내추럴',compare:50,consent:false};
    error='';notify();return true;
  }

  function currentMatchingResult() {
    const record = records.get(currentResultId);
    return isResult(record) && record.styleId === panel.styleId && (record.bangs||'기본') === panel.bangs && (record.tone||'내추럴') === panel.tone && (record.referenceMode||'catalog')===panel.referenceMode && (panel.referenceMode!=='custom'||record.referenceId===referenceId) ? record : null;
  }

  function imageUploadHTML() {
    const source = sourceURL ? `<img src="${e(sourceURL)}" alt="합성할 내 원본 사진"><span class="ai-image-tag">원본 사진</span>` : `<span class="ai-upload-empty">${icon('image',35)}<strong>내 사진을 올려주세요</strong><span>얼굴과 머리 전체가 잘 보이는<br>정면 사진이 좋아요.</span></span>`;
    return `<div class="ai-upload-visual ${sourceURL?'has-image':''}" data-ai-dropzone>${source}<input id="ai-photo-input" type="file" accept="image/jpeg,image/png,image/webp" hidden><button type="button" class="${sourceURL?'ai-replace-photo':'btn btn-primary'}" data-ai="pick-photo" ${busy||preparing?'disabled':''}>${icon(sourceURL?'edit':'plus',18)}${sourceURL?'사진 바꾸기':'사진 선택'}</button></div><button type="button" class="btn btn-secondary ai-camera-launch" data-ai="camera" ${busy||preparing?'disabled':''}>${icon('camera',18)}카메라로 촬영하기</button><button type="button" class="ai-text-button ai-ar-launch" data-ai="live-ar" ${busy||preparing?'disabled':''}>실시간 헤어 카메라로 체험하기</button><div class="ai-photo-meta"><span>${e(sourceName || 'JPG · PNG · WebP / 최대 15MB')}</span>${sourceURL?'<span>이 브라우저에 준비됨</span>':''}</div>`;
  }

  function comparisonHTML(record) {
    const label=isARRecord(record)?'실시간 헤어 체험':'AI 합성 결과';
    return `<div class="ai-result-visual"><div class="ai-compare-stage"><img class="ai-result-image" src="${e(record.resultURL)}" alt="${e(styleFor(record.styleId).name)} ${e(label)}"><div class="ai-original-layer" style="clip-path:inset(0 ${100-panel.compare}% 0 0)"><img src="${e(record.sourceURL)}" alt="합성 전 원본 사진"></div><div class="ai-compare-line" style="left:${panel.compare}%"><span>${icon('sliders',19)}</span></div><div class="ai-compare-labels"><span>원본</span><span>${isARRecord(record)?'헤어 체험':'AI 미리보기'}</span></div><input class="ai-compare-slider" type="range" min="0" max="100" value="${panel.compare}" aria-label="원본과 ${e(label)} 비교"></div><p class="ai-comparison-instruction">슬라이더를 움직여 원본과 비교해 보세요.</p></div>`;
  }

  function restoreReference(record) {
    if(referenceURL)URL.revokeObjectURL(referenceURL);
    referenceFile=record.referenceBlob instanceof Blob?new File([record.referenceBlob],'lookbom-reference.jpg',{type:record.referenceBlob.type}):null;
    referenceURL=referenceFile?URL.createObjectURL(referenceFile):'';referenceName=record.referenceName||'';referenceId=record.referenceId||null;
    panel.referenceMode=referenceFile?'custom':'catalog';
  }
  function referenceReady(){return panel.referenceMode==='catalog'||!!referenceFile;}
  async function selectReference(file){
    if(busy||preparing||!file)return;
    const version=++referenceVersion;preparing=true;error='';notify();rerender();
    try{
      const prepared=await normalizePhoto(file,{maxBytes:2*1024*1024,maxEdge:1024});
      if(disposed||version!==referenceVersion)return;
      if(referenceURL)URL.revokeObjectURL(referenceURL);
      referenceFile=prepared;referenceURL=URL.createObjectURL(prepared);referenceName=file.name.slice(0,80);referenceId=crypto.randomUUID();
      currentResultId=null;panel.referenceMode='custom';panel.consent=false;
    }catch(reason){error=requestMessage(reason,'참고 사진을 준비하지 못했어요.');}
    finally{if(version===referenceVersion){preparing=false;notify();rerender();}}
  }
  function referenceHTML(style,disabled){
    const custom=panel.referenceMode==='custom';
    return `<div class="ai-reference-modes" role="group" aria-label="헤어스타일 참고 방식"><button type="button" data-ai-ref-mode="catalog" aria-pressed="${!custom}" ${disabled?'disabled':''}>룩봄 스타일</button><button type="button" data-ai-ref-mode="custom" aria-pressed="${custom}" ${disabled?'disabled':''}>내 참고 사진</button></div>${custom?`<div class="ai-custom-reference">${referenceURL?`<img src="${e(referenceURL)}" alt="적용할 헤어스타일 참고 사진">`:`<span>${icon('image',25)}<strong>원하는 헤어 사진을 올려주세요</strong></span>`}<input id="ai-reference-input" type="file" accept="image/jpeg,image/png,image/webp" hidden><button type="button" class="btn btn-secondary" data-ai="pick-reference" ${disabled?'disabled':''}>${referenceURL?'참고 사진 바꾸기':'참고 사진 선택'}</button><p>${e(referenceName||'본인 소유 또는 사용 허락을 받은 사진')}<br>헤어스타일만 참고하며 사진 속 인물의 얼굴은 사용하지 않아요.</p></div>`:`<div class="ai-style-reference"><img class="ai-reference-image" src="./assets/style-${e(style.id)}.webp" alt="${e(style.name)} 헤어스타일 참고 사진"><div><span>선택한 스타일</span><strong>${e(style.name)}</strong><p>${e(style.length)} · ${e(style.mood)}</p></div><span class="badge">헤어 참고</span></div>`}`;
  }

  function render() {
    if (disposed) return;
    const style = styleFor(panel.styleId), result = currentMatchingResult();
    const optionsDisabled = busy || preparing;
    const statusText = checking ? 'AI 연결 확인 중' : authenticated===false ? 'AI 생성은 로그인 후 사용할 수 있어요' : ready ? 'AI 합성 요청 준비됨' : 'AI 연결 설정을 마무리 중이에요';
    ctx.openModal(`<section class="ai-modal" data-ai-root aria-labelledby="ai-heading"><header class="ai-heading"><span class="ai-kicker">LOOKBOM · AI HAIR STUDIO</span><h2 id="ai-heading">내 사진으로,<br class="ai-mobile-break"> 다음 스타일을 만나보세요.</h2><p>얼굴과 표정을 유지하도록 요청하고, 고른 헤어스타일을 사진에 적용해요.</p></header><div class="ai-workspace"><div class="ai-photo-column">${result?comparisonHTML(result):imageUploadHTML()}${result?`<div class="ai-photo-meta"><span>${isARRecord(result)?'카메라로 담은 실시간 헤어 체험':'AI로 생성한 스타일 미리보기'}</span><button type="button" class="ai-text-button" data-ai="replace" ${optionsDisabled?'disabled':''}>다른 사진으로 합성</button></div>`:''}</div><div class="ai-options">${referenceHTML(style,optionsDisabled)}<label class="ai-select-label">${panel.referenceMode==='custom'?'상담 카드 스타일 분류':'헤어스타일'}<select id="ai-style-choice" ${optionsDisabled?'disabled':''}>${ctx.styles.map(item=>`<option value="${e(item.id)}" ${panel.styleId===item.id?'selected':''}>${e(item.name)}</option>`).join('')}</select></label><div class="ai-select-row"><label class="ai-select-label">앞머리<select id="ai-bangs-choice" ${optionsDisabled?'disabled':''}>${BANGS.map(value=>`<option ${panel.bangs===value?'selected':''}>${e(value)}</option>`).join('')}</select></label><label class="ai-select-label">컬러<select id="ai-tone-choice" ${optionsDisabled?'disabled':''}>${TONES.map(value=>`<option ${panel.tone===value?'selected':''}>${e(value)}</option>`).join('')}</select></label></div><div class="ai-connection ${ready?'is-ready':''}">${icon(ready?'check-circle':'info',17)}<span>${statusText}</span>${!ready&&!checking?'<button type="button" data-ai="check">다시 확인</button>':''}</div>${authenticated===false?'<a class="btn btn-secondary ai-signin" href="'+e(signInURL(globalThis.location?.pathname))+'" target="_top">ChatGPT로 로그인하고 AI 사용하기</a>':''}${preparing?'<div class="ai-preparing" role="status"><span class="ai-spinner"></span>사진을 준비하고 있어요.</div>':''}${busy?`<div class="ai-progress" role="status"><div><span class="ai-spinner"></span><strong>나에게 맞춰 합성하고 있어요.</strong><span id="ai-elapsed">${elapsedText()}</span></div><div class="ai-progress-track"><span></span></div><p>사진에 따라 시간이 걸릴 수 있어요.<br>이 안내창을 닫아도 합성은 계속돼요.<br>브라우저 탭은 열린 상태로 유지해 주세요.</p><button type="button" class="ai-text-button" data-ai="cancel">응답 대기 종료</button></div>`:`<label class="ai-consent"><input id="ai-consent" type="checkbox" ${panel.consent?'checked':''}><span>원본·참고 사진을 OpenAI에 전송해 AI 합성하는 데 동의합니다</span></label><p class="ai-privacy">본인 사진 또는 사용 허락을 받은 사진만 올려주세요. 사진을 선택할 때는 전송하지 않으며, 아래 합성 버튼을 누를 때 OpenAI에 전송합니다.</p><button type="button" class="btn btn-primary ai-generate" data-ai="generate" ${!sourceFile||!ready||authenticated!==true||!referenceReady()||!panel.consent||optionsDisabled?'disabled':''}>${icon('sparkles',19)}${result?'이 조건으로 다시 합성':'AI 헤어 합성하기'}</button><p class="ai-fee-note">이미지 생성 시 연결한 OpenAI API 사용료가 발생합니다.</p>`}${error?`<div class="ai-error" role="alert">${icon('info',18)}<p>${e(error)}</p></div>`:''}${result?`<div class="ai-result-actions"><button type="button" class="btn btn-lilac" data-ai="use-result">이 결과로 상담 카드 만들기</button><button type="button" class="btn btn-secondary" data-ai="download">${icon('download',17)}${isARRecord(result)?'체험 사진 저장':'합성 사진 저장'}</button></div>`:''}<p class="ai-result-caution">AI 미리보기는 얼굴의 세부가 달라질 수 있어요. 실제 모질·손상도와 시술 가능 범위는 디자이너와 확인해 주세요.</p></div></div>${sortedResults().length?`<div class="ai-history"><div><strong>이 브라우저에 저장한 결과</strong><span>최근 결과 · 상담 사진 포함 최대 6개 보관</span></div><div class="ai-history-items">${sortedResults().map(record=>`<button type="button" data-ai-result="${e(record.id)}" class="${record.id===currentResultId?'active':''}" ${optionsDisabled?'disabled':''} aria-label="${e(styleFor(record.styleId).name)} 저장 결과 보기"><img src="${e(record.resultURL)}" alt=""><span>${e(styleFor(record.styleId).name)}</span></button>`).join('')}</div></div>`:''}<footer class="ai-storage-footer"><span>${storageWarning?e(storageWarning):'원본과 결과는 이 브라우저에 저장되며 다른 기기에 자동 공유되지 않아요.'}</span>${sourceURL||records.size?'<button type="button" class="ai-text-button" data-ai="clear" '+(optionsDisabled?'disabled':'')+'>사진과 결과 지우기</button>':''}</footer></section>`, {wide:true,onMount:bindPanel});
  }

  function elapsedText() { const seconds = Math.max(0,Math.floor((performance.now()-startedAt)/1000)); return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`; }
  function updateElapsed() { const node=document.querySelector('#ai-elapsed'); if(node)node.textContent=elapsedText(); }

  async function selectFile(file) {
    if (busy || preparing || !file) return;
    const version = ++sourceVersion;
    preparing = true; error=''; notify(); rerender();
    try {
      const prepared = await normalizePhoto(file);
      if (disposed || version!==sourceVersion) return;
      if (sourceURL) URL.revokeObjectURL(sourceURL);
      sourceFile = prepared; sourceURL = URL.createObjectURL(prepared); sourceName=file.name.slice(0,80);
      currentResultId=null; sourceResultId=null; panel.consent=false;
      return prepared;
    } catch(reason) { if(version===sourceVersion)error=requestMessage(reason,'사진을 준비하지 못했어요.'); }
    finally { if(version===sourceVersion){preparing=false;notify();rerender();} }
  }

  function bindPanel(container) {
    // The shared modal content container survives renders; this section does not.
    // Bind to the new section so the previous render's listeners disappear with it.
    const host=container.querySelector('[data-ai-root]');
    if(!host)return;
    host.addEventListener('click', event => {
      const button=event.target.closest('[data-ai],[data-ai-result],[data-ai-ref-mode]'); if(!button)return;
      if(button.dataset.aiResult){selectResult(button.dataset.aiResult);return;}
      if(button.dataset.aiRefMode&&!busy&&!preparing){panel.referenceMode=button.dataset.aiRefMode;currentResultId=null;panel.consent=false;error='';render();return;}
      const action=button.dataset.ai;
      if(action==='live-ar')ctx.openAR?.(panel.styleId);
      if(action==='camera'&&ctx.camera){const settings={...panel};ctx.camera.open({onCapture:async file=>{await selectFile(file);open(settings);},onCancel:()=>open(settings)});}
      if(action==='pick-reference')host.querySelector('#ai-reference-input')?.click();
      if(action==='pick-photo')host.querySelector('#ai-photo-input')?.click();
      if(action==='replace'){currentResultId=null;panel.consent=false;render();document.querySelector('#ai-photo-input')?.click();}
      if(action==='check'){error='';checkHealth();}
      if(action==='generate')generate();
      if(action==='cancel')controller?.abort();
      if(action==='download')downloadResult(currentResultId);
      if(action==='use-result')useResult();
      if(action==='clear'){
        ctx.openModal(`<section class="ai-delete-confirm"><span class="ai-kicker">MY PHOTOS</span><h2>사진과 결과를 지울까요?</h2><p>이 브라우저에 보관한 원본과 AI 합성 결과가 삭제됩니다. 상담 카드에 담은 합성 사진도 함께 해제돼요.</p><div><button type="button" class="btn btn-secondary" id="ai-keep-photos">계속 보관</button><button type="button" class="btn btn-primary" id="ai-delete-photos">사진과 결과 지우기</button></div></section>`,{onMount:dialog=>{dialog.querySelector('#ai-keep-photos').addEventListener('click',render);dialog.querySelector('#ai-delete-photos').addEventListener('click',async()=>{const cleared=await clear();render();ctx.toast(cleared?'이 브라우저의 원본과 합성 결과를 지웠어요.':'화면의 사진을 지웠지만 브라우저 저장소 삭제는 확인하지 못했어요.');});}});
      }
    });
    host.addEventListener('change',event=>{
      if(event.target.id==='ai-photo-input')selectFile(event.target.files?.[0]);
      if(event.target.id==='ai-reference-input')selectReference(event.target.files?.[0]);
      if(event.target.id==='ai-consent'){
        panel.consent=event.target.checked;
        const button=host.querySelector('[data-ai="generate"]');if(button)button.disabled=!sourceFile||!ready||authenticated!==true||!referenceReady()||!panel.consent||busy||preparing;
      }
      const key={'ai-style-choice':'styleId','ai-bangs-choice':'bangs','ai-tone-choice':'tone'}[event.target.id];
      if(key&&!busy){panel[key]=event.target.value;panel.consent=false;error='';render();}
    });
    host.addEventListener('input',event=>{
      if(event.target.classList.contains('ai-compare-slider')){
        panel.compare=Number(event.target.value);
        const before=host.querySelector('.ai-original-layer'),line=host.querySelector('.ai-compare-line');
        if(before)before.style.clipPath=`inset(0 ${100-panel.compare}% 0 0)`;
        if(line)line.style.left=`${panel.compare}%`;
      }
    });
    const dropzone=host.querySelector('[data-ai-dropzone]');
    dropzone?.addEventListener('dragover',event=>{event.preventDefault();if(!busy)dropzone.classList.add('is-dragging');});
    dropzone?.addEventListener('dragleave',()=>dropzone.classList.remove('is-dragging'));
    dropzone?.addEventListener('drop',event=>{event.preventDefault();dropzone.classList.remove('is-dragging');if(!busy)selectFile(event.dataTransfer.files[0]);});
  }

  async function generate() {
    if (busy || preparing || !sourceFile || !ready || authenticated!==true || !referenceReady() || !panel.consent) return;
    busy=true;error='';startedAt=performance.now();controller=new AbortController();
    const requestSource=sourceFile;
    const requestSourceVersion=sourceVersion;
    const options={styleId:panel.styleId,bangs:panel.bangs,tone:panel.tone,referenceMode:panel.referenceMode,referenceId:panel.referenceMode==='custom'?referenceId:null};
    const requestReference=panel.referenceMode==='custom'?referenceFile:null;
    const requestController=controller;
    const timeout=setTimeout(()=>requestController.abort(),170000);
    ticker=setInterval(updateElapsed,1000);
    notify();render();
    try {
      const reference=requestReference||await hairstyleReference(styleFor(options.styleId));
      const body=new FormData();
      body.append('photo',requestSource,'lookbom-photo.jpg');body.append('reference',reference,'lookbom-style.jpg');
      body.append('referenceMode',options.referenceMode);body.append('styleId',options.styleId);body.append('bangs',options.bangs);body.append('tone',options.tone);body.append('hair',JSON.stringify(selectedHairValues(ctx.getState().hair)));
      const response=await fetch('/api/try-on',{method:'POST',body,credentials:'same-origin',signal:requestController.signal});
      let data;
      try{data=await response.json();}catch{throw new Error('서버 응답을 읽지 못했어요. 새로고침 후 결과를 확인해 주세요.');}
      if(!response.ok){if(response.status===401)authenticated=false;throw new Error(data?.error?.message||'헤어 합성을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.');}
      const resultBlob=imageDataBlob(data.image);
      const record={id:crypto.randomUUID(),...options,sourceBlob:requestSource,resultBlob,referenceBlob:requestReference,referenceName:options.referenceMode==='custom'?referenceName:'',model:String(data.model||'OpenAI'),requestId:typeof data.requestId==='string'?data.requestId:'',createdAt:typeof data.createdAt==='string'?data.createdAt:new Date().toISOString()};
      unsavedIds.add(record.id);remember(record);
      if(sourceVersion===requestSourceVersion){currentResultId=record.id;sourceResultId=record.id;panel.compare=50;panel.consent=false;}
      try{await saveRecord(record);unsavedIds.delete(record.id);await prune([record.id]);channel?.postMessage({type:'saved'});}catch{storageWarning='사진을 이 브라우저에 저장하지 못했어요. 이 화면을 닫기 전에 결과를 내려받아 주세요.';}
      ctx.toast('내 사진에 헤어스타일을 합성했어요.');
    }catch(reason){
      error=requestController.signal.aborted?'응답 대기를 종료했어요. 요청이 서버에서 계속 처리될 수 있으며 API 사용료가 발생했을 수 있어요. 바로 재시도하면 중복 요청이 될 수 있습니다.':requestMessage(reason,'헤어 합성을 완료하지 못했어요.');
    }finally{
      clearTimeout(timeout);clearInterval(ticker);ticker=null;controller=null;busy=false;notify();rerender();
    }
  }

  function useResult() {
    const record=currentMatchingResult();if(!record||busy)return;
    const card=ctx.getState().card;
    if(['completed','cancelled'].includes(card?.status)){
      if(!ctx.startNewConsultation)throw new Error('기존 상담을 남겨 두고 새 상담을 먼저 시작해 주세요.');
      ctx.startNewConsultation({retry:card.status==='cancelled',clearDate:true});
    }
    const patch={styleId:record.styleId,styleOptions:{bangs:record.bangs||'기본',tone:record.tone||'내추럴'},photoId:record.id,aiResultId:record.id,aiSourceId:record.id,aiModel:record.model||null,aiGeneratedAt:record.createdAt||null};
    const applied=()=>{ctx.setState({selectedStyle:record.styleId});ctx.closeModal();ctx.toast(isARRecord(record)?'헤어 체험 사진을 상담 카드에 담았어요.':'합성 결과를 상담 카드에 담았어요.');};
    if(ctx.applyCustomerEdit){ctx.applyCustomerEdit(patch,{onApplied:applied});return;}
    if(ctx.consultationAction)ctx.consultationAction('edit',patch);else ctx.updateCard({...patch,status:'draft',sent:false,designerNote:''});
    applied();
  }

  function downloadResult(id=currentResultId) {
    const record=records.get(id);if(!isResult(record))return;
    const anchor=document.createElement('a');anchor.href=record.resultURL;anchor.download=`lookbom-${record.styleId}-${record.id.slice(0,8)}.${record.resultBlob.type==='image/png'?'png':record.resultBlob.type==='image/jpeg'?'jpg':'webp'}`;
    document.body.append(anchor);anchor.click();anchor.remove();ctx.toast(isARRecord(record)?'헤어 체험 사진을 저장했어요.':'AI 합성 사진을 저장했어요.');
  }

  async function importARResult({sourceFile:source,resultFile:result,styleId,provider='snap',model}={}) {
    if(busy||preparing)throw new Error('진행 중인 사진 처리를 마친 뒤 다시 시도해 주세요.');
    const arModel=provider==='lookbom-web-ar'?'LOOKBOM WebAR':provider==='snap'?'Snap Camera Kit AR':null;
    if(!arModel||(model!==undefined&&model!==arModel))throw new Error('헤어 체험 사진의 정보를 확인하지 못했어요. 다시 촬영해 주세요.');
    if(styleFor(styleId)?.id!==styleId||!(source instanceof Blob)||!(result instanceof Blob)||!ALLOWED_TYPES.has(source.type)||!ALLOWED_TYPES.has(result.type)||!source.size||!result.size||source.size>MAX_OUTGOING_BYTES||result.size>MAX_OUTGOING_BYTES)throw new Error('AR 촬영 결과를 읽지 못했어요. 다시 촬영해 주세요.');
    sourceVersion++;
    if(sourceURL)URL.revokeObjectURL(sourceURL);
    sourceFile=new File([source],'lookbom-ar-original.jpg',{type:source.type});
    sourceURL=URL.createObjectURL(sourceFile);sourceName='헤어 체험 촬영 원본';
    const record={id:crypto.randomUUID(),styleId,bangs:'기본',tone:'내추럴',referenceMode:'catalog',referenceId:null,sourceBlob:source,resultBlob:result,model:arModel,provider,requestId:'',createdAt:new Date().toISOString()};
    unsavedIds.add(record.id);remember(record);currentResultId=record.id;sourceResultId=record.id;
    panel={...panel,styleId,bangs:'기본',tone:'내추럴',referenceMode:'catalog',compare:50,consent:false};
    try{await saveRecord(record);unsavedIds.delete(record.id);await prune();channel?.postMessage({type:'saved'});}catch{storageWarning='AR 사진을 이 브라우저에 저장하지 못했어요. 중요한 결과는 내려받아 주세요.';}
    useResult();notify();return publicRecord(records.get(record.id));
  }

  async function clear({includeServicePhotos=false}={}) {
    if(busy) return false;
    await hydrate();
    sourceVersion++;referenceVersion++;storageEpoch++;
    if(referenceURL)URL.revokeObjectURL(referenceURL);referenceFile=null;referenceURL='';referenceName='';referenceId=null;panel.referenceMode='catalog';
    let failed=false;
    const removing=Array.from(records.values()).filter(record=>includeServicePhotos||!isServicePhoto(record)).map(record=>record.id);
    try{if(includeServicePhotos){const database=await openDatabase();await new Promise((resolve,reject)=>{const transaction=database.transaction(DB_STORE,'readwrite');transaction.objectStore(DB_STORE).clear();transaction.oncomplete=resolve;transaction.onerror=transaction.onabort=reject;});}else await removeRecords(removing);}catch{failed=true;}
    removing.forEach(release);
    if(sourceURL)URL.revokeObjectURL(sourceURL);
    sourceFile=null;sourceURL='';sourceName='';sourceResultId=null;currentResultId=null;error='';preparing=false;panel.consent=false;
    storageWarning=failed?'브라우저 저장소를 지우지 못했을 수 있어요. 브라우저의 사이트 데이터 설정에서도 확인해 주세요.':'';
    const patch={photoId:null,aiResultId:null,aiSourceId:null,aiModel:null,aiGeneratedAt:null};
    if(ctx.consultationAction){
      const cards=ctx.getAllConsultations?.()||[ctx.getState().card];
      for(const card of cards)ctx.consultationAction('remove-media',includeServicePhotos?{all:true}:{ids:removing},{cardId:card.id});
    }else ctx.updateCard(patch);
    channel?.postMessage({type:'cleared',ids:removing,persistentDeleted:!failed});notify();return !failed;
  }

  function open(options={}) {
    if(disposed)return;
    if(!busy){
      if(['catalog','custom'].includes(options.referenceMode))panel.referenceMode=options.referenceMode;
      panel={...panel,styleId:styleFor(options.styleId||ctx.getState().selectedStyle).id,bangs:BANGS.includes(options.bangs)?options.bangs:'기본',tone:TONES.includes(options.tone)?options.tone:'내추럴',consent:false,compare:50};
      const match=sortedResults().find(record=>record.styleId===panel.styleId&&(record.bangs||'기본')===panel.bangs&&(record.tone||'내추럴')===panel.tone&&(record.referenceMode||'catalog')===panel.referenceMode&&(panel.referenceMode!=='custom'||record.referenceId===referenceId));
      currentResultId=match&&(!sourceFile||sourceResultId===match.id)?match.id:null;
      error='';
    }
    render();hydrate();checkHealth();
  }

  function dispose(){disposed=true;controller?.abort();clearInterval(ticker);sourceVersion++;referenceVersion++;mediaSelectionVersion++;if(referenceURL)URL.revokeObjectURL(referenceURL);Array.from(records.keys()).forEach(release);if(sourceURL)URL.revokeObjectURL(sourceURL);listeners.clear();channel?.close();databasePromise?.then(database=>database.close()).catch(()=>{});}

  async function saveSourceForCard() {
    if(busy||preparing)throw new Error('사진 처리가 끝난 뒤 상담 카드를 만들어 주세요.');
    await hydrate();
    if(!sourceFile)throw new Error('상담 카드에 담을 내 사진을 먼저 선택해 주세요.');
    const existing=records.get(sourceResultId);
    if(existing)return publicRecord(existing);
    const epoch=storageEpoch,version=sourceVersion;
    const record={id:crypto.randomUUID(),kind:'consultation-photo',provider:'user-photo',styleId:styleFor(ctx.getState().selectedStyle).id,sourceBlob:sourceFile,createdAt:new Date().toISOString()};
    try{await saveRecord(record);}catch{throw new Error('사진을 브라우저에 저장하지 못했어요. 저장 공간과 사이트 데이터 권한을 확인해 주세요.');}
    if(disposed||epoch!==storageEpoch||version!==sourceVersion){
      await removeRecords([record.id]).catch(()=>{});
      throw new Error('사진이 바뀌었어요. 현재 사진을 확인하고 다시 담아 주세요.');
    }
    const entry=remember(record);sourceResultId=record.id;
    await prune();channel?.postMessage({type:'saved'});notify();
    return publicRecord(entry);
  }

  async function saveServicePhoto(file,{consentScope,cardId}={}) {
    if(disposed||busy||preparing)throw new Error('사진 처리가 끝난 뒤 다시 촬영해 주세요.');
    if(!['record','promotion'].includes(consentScope))throw new Error('고객이 사진 사용 범위를 직접 고른 뒤 촬영해 주세요.');
    if(!(file instanceof Blob))throw new Error('촬영한 결과 사진을 확인해 주세요.');
    if(typeof cardId!=='string'||!cardId.trim())throw new Error('결과 사진을 남길 상담을 확인해 주세요.');
    const available=ctx.getAllConsultations?.()||[ctx.getState().card];
    const card=available.find(value=>value?.id===cardId);
    if(!card||!['confirmed','completed'].includes(card.status))throw new Error('함께 확정한 상담에서 결과 사진을 남겨 주세요.');
    const consentedAt=new Date().toISOString(),epoch=storageEpoch;
    const source=await normalizePhoto(file);await hydrate();
    if(disposed||epoch!==storageEpoch)throw new Error('사진 저장이 취소됐어요. 다시 촬영해 주세요.');
    const record={id:crypto.randomUUID(),kind:'service-photo',provider:'salon-local-photo',styleId:card.styleId,sourceBlob:source,cardId,consentScope,consentedAt,createdAt:new Date().toISOString()};
    try{await saveRecord(record);}catch{throw new Error('결과 사진을 브라우저에 저장하지 못했어요. 다시 시도해 주세요.');}
    if(disposed||epoch!==storageEpoch){await removeRecords([record.id]).catch(()=>{});throw new Error('사진 저장이 취소됐어요. 다시 촬영해 주세요.');}
    const entry=remember(record);channel?.postMessage({type:'saved'});notify();return publicServicePhoto(entry);
  }

  async function deleteServicePhoto(id) {
    await hydrate();const record=records.get(id);
    if(!record)return false;
    if(!isServicePhoto(record))throw new Error('시술 결과 사진을 확인해 주세요.');
    storageEpoch++;
    await removeRecords([id]);release(id);channel?.postMessage({type:'deleted',ids:[id],persistentDeleted:true});notify();return true;
  }

  return {open,openResult,selectCardMedia,getState,importARResult,saveSourceForCard,saveServicePhoto,getServicePhoto(id){return publicServicePhoto(records.get(id));},deleteServicePhoto,getCardSourceURL,getSourceFile(){return sourceFile;},async setSourceFile(file){const prepared=await selectFile(file);if(!prepared)throw new Error(error||'사진 준비를 마친 뒤 다시 시도해 주세요.');return prepared;},subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},getResultURL(id){return records.get(id)?.resultURL||'';},getSourceURL(id){return id?records.get(id)?.sourceURL||'':sourceURL;},getResult(id){const record=records.get(id);return isResult(record)?publicRecord(record):null;},hydrate,clear,downloadResult,dispose};
}
