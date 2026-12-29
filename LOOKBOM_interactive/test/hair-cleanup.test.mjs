import test from 'node:test';
import assert from 'node:assert/strict';
import { reconstructHair, protectedFaceBox, copyConfidenceMask, upsampleHairPatch, CLEANUP_MODEL_URL, CLEANUP_LABELS, createHairCleanup } from '../web/browser-hair/cleanup.mjs';

function fixture(width = 24, height = 20) {
  const count = width * height, rgba = new Uint8ClampedArray(count * 4), masks = Array.from({ length: 6 }, () => new Float32Array(count));
  for (let i = 0; i < count; i++) { rgba.set([90 + i % width, 130, 170, 255], i * 4); masks[0][i] = 1; }
  return { width, height, rgba, confidenceMasks: masks, faceBox: { left: 9, top: 5, right: 15, bottom: 15 }, maxDistance: 4 };
}
function setClass(f, x, y, category, probability = 1) { const index = y * f.width + x; for (const mask of f.confidenceMasks) mask[index] = 0; f.confidenceMasks[category][index] = probability; if (category === 1) f.rgba.set([20, 12, 8, 255], index * 4); return index; }

test('pinned official model and six labels keep hair separate from protected classes', () => {
  assert.match(CLEANUP_MODEL_URL, /selfie_multiclass_256x256\/float32\/1\//);
  assert.deepEqual(CLEANUP_LABELS, ['background', 'hair', 'body-skin', 'face-skin', 'clothes', 'others']);
});

test('confirmed nearby hair is reconstructed from observed background and source inputs stay unchanged', () => {
  const f = fixture(), index = setClass(f, 3, 7, 1), before = new Uint8ClampedArray(f.rgba);
  const result = reconstructHair(f);
  assert.equal(result.alpha[index], 255);
  assert.notDeepEqual(result.rgba.slice(index * 4, index * 4 + 3), before.slice(index * 4, index * 4 + 3));
  assert.deepEqual(f.rgba, before);
  assert.equal(result.stats.filledPixels, 1);
  for (let i = 0; i < f.width * f.height; i++) if (i !== index) { assert.equal(result.alpha[i], 0); assert.deepEqual(result.rgba.slice(i * 4, i * 4 + 4), before.slice(i * 4, i * 4 + 4)); }
});

test('multiple background donors blend local texture without borrowing a protected or contrasting colour',()=>{
  const f=fixture();for(let i=0;i<f.width*f.height;i++)f.rgba.set([100,100,100,255],i*4);
  const target=setClass(f,3,7,1);
  f.rgba.set([112,110,108,255],(5*f.width+3)*4);
  f.rgba.set([250,0,0,255],(6*f.width+4)*4); // observed, but across a strong colour edge
  const clothes=setClass(f,2,6,4);f.rgba.set([0,250,0,255],clothes*4);
  const before=new Uint8ClampedArray(f.rgba),result=reconstructHair(f),rgb=result.rgba.slice(target*4,target*4+3);
  assert.equal(result.alpha[target],255);assert.equal(result.stats.multiDonorFilledPixels,1);
  assert.ok(result.stats.spatialDonorSamples>1&&result.stats.spatialDonorSamples<=9);
  assert.ok(rgb[0]>100&&rgb[0]<=112);assert.ok(rgb[1]>=100&&rgb[1]<=110);assert.ok(rgb[2]>=100&&rgb[2]<=108);
  for(let i=0;i<f.width*f.height;i++)if(i!==target)assert.deepEqual(result.rgba.slice(i*4,i*4+4),before.slice(i*4,i*4+4));
});

test('eligibility-only reconstruction skips spatial fill while preserving morphology and protected writable cells',()=>{
  const f=fixture(44,40);f.faceBox={left:12,top:17,right:30,bottom:36};f.maxDistance=6;
  setClass(f,20,9,1);const border=setClass(f,21,9,5,.9);f.confidenceMasks[1][border]=.05;f.confidenceMasks[0][border]=.05;
  const skin=setClass(f,20,10,2),facePixel=setClass(f,20,22,1),clothes=setClass(f,19,9,4);
  const full=reconstructHair(f),safe=reconstructHair({...f,backgroundFill:false});
  assert.deepEqual(safe.rgba,f.rgba);assert.ok(safe.alpha.every(value=>value===0));assert.deepEqual(safe.writable,full.writable);
  assert.equal(safe.writable[border],1);for(const i of [skin,facePixel,clothes])assert.equal(safe.writable[i],0);
  assert.ok(safe.stats.hairPixels>0);assert.equal(safe.stats.unresolvedHairPixels,safe.stats.hairPixels);
  for(const key of ['filledPixels','reachableHairPixels','multiDonorFilledPixels','spatialDonorSamples'])assert.equal(safe.stats[key],0,key);
  for(const key of ['hairPixels','protectedPixels','backgroundSeedPixels','barrierPixels','transitionPixels','bodyOcclusionPreservedPixels','softEdgeHairPixels','nearHairExpansionPixels'])assert.equal(safe.stats[key],full.stats[key],key);
  assert.ok(full.stats.filledPixels>0);
});

test('face bounds preserve misclassified foreground hair pixels and never source facial colours', () => {
  const f = fixture(), index = setClass(f, 11, 8, 1), original = f.rgba.slice(index * 4, index * 4 + 4);
  const result = reconstructHair(f);
  assert.equal(result.alpha[index], 0); assert.deepEqual(result.rgba.slice(index * 4, index * 4 + 4), original);
});

test('skin, clothes and accessories win over uncertain hair and cannot become background fill sources', () => {
  for (const category of [2, 3, 4, 5]) {
    const f = fixture(), index = setClass(f, 3, 7, 1, 0.8); f.confidenceMasks[category][index] = 0.2;
    const result = reconstructHair(f); assert.equal(result.alpha[index], 0); assert.deepEqual(result.rgba, f.rgba);
  }
});

test('unobserved large holes stay unresolved instead of receiving a flat invented replacement', () => {
  const f = fixture(); f.faceBox = { left: 1, top: 1, right: 3, bottom: 19 };
  for (let y = 5; y < 16; y++) for (let x = 6; x < 20; x++) setClass(f, x, y, 1);
  const result = reconstructHair(f), center = 10 * f.width + 12;
  assert.equal(result.alpha[center], 0);
  assert.ok(result.stats.filledPixels > 0); assert.ok(result.stats.unresolvedHairPixels > 0);
  assert.deepEqual(result.rgba.slice(center * 4, center * 4 + 4), f.rgba.slice(center * 4, center * 4 + 4));
});

test('soft segmentation halos allow background-distance propagation without editing uncertain foreground', () => {
  const f = fixture(40, 30); f.faceBox = {left:27,top:8,right:35,bottom:24}; f.maxDistance = 8;
  // A realistic uncertain boundary ring used to block every route from background
  // seeds into confident hair, even though it is not a confirmed human surface.
  const halo = [];
  for (let y=3;y<=25;y++) for(let x=3;x<=19;x++) {
    if(x===3||x===19||y===3||y===25) {
      const i=setClass(f,x,y,0,0.6); f.confidenceMasks[1][i]=0.2; f.confidenceMasks[5][i]=0.2; halo.push(i);
    } else setClass(f,x,y,1);
  }
  const result=reconstructHair(f);
  assert.ok(result.stats.backgroundSeedPixels>0); assert.ok(result.stats.reachableHairPixels>0);
  assert.ok(result.stats.filledPixels>0); assert.ok(result.stats.transitionPixels>=halo.length);
  for(const i of halo){assert.equal(result.alpha[i],0);assert.deepEqual(result.rgba.slice(i*4,i*4+4),f.rgba.slice(i*4,i*4+4));}
});

test('confirmed clothing still blocks background traversal into enclosed hair', () => {
  const f=fixture(40,30);f.faceBox={left:27,top:8,right:35,bottom:24};f.maxDistance=8;
  for(let y=3;y<=25;y++)for(let x=3;x<=19;x++)setClass(f,x,y,x===3||x===19||y===3||y===25?4:1);
  const result=reconstructHair(f);
  assert.equal(result.stats.filledPixels,0);assert.equal(result.stats.reachableHairPixels,0);
  assert.ok(result.stats.barrierPixels>0);assert.ok(result.stats.unresolvedHairPixels>0);
  assert.deepEqual(result.rgba,f.rgba);
});

test('a connected thin others-labelled hair ring is closed without touching face, clothes or distant accessories', () => {
  const f=fixture(44,40);f.faceBox={left:12,top:17,right:30,bottom:36};f.maxDistance=6;
  const ring=[];
  for(let y=6;y<=15;y++)for(let x=7;x<=34;x++){
    const border=x===7||x===34||y===6||y===15;
    const i=setClass(f,x,y,border?5:1,border?0.9:1);
    if(border){f.confidenceMasks[1][i]=0.05;f.confidenceMasks[0][i]=0.05;f.rgba.set([15,10,8,255],i*4);ring.push(i);}
  }
  const cloth=setClass(f,10,10,4),facePixel=setClass(f,20,22,1),farAccessory=setClass(f,43,9,5),belowChin=setClass(f,8,38,5);
  const result=reconstructHair(f);
  assert.ok(result.stats.nearHairExpansionPixels>=ring.length);
  for(const i of ring){assert.ok(result.alpha[i]>0);assert.equal(result.writable[i],1);}
  for(const i of [cloth,facePixel,farAccessory,belowChin]){assert.equal(result.alpha[i],0);assert.equal(result.writable[i],0);assert.deepEqual(result.rgba.slice(i*4,i*4+4),f.rgba.slice(i*4,i*4+4));}
});

test('head-border expansion never overrides nearby skin or body pixels and cannot jump beyond three pixels', () => {
  const f=fixture(44,40);f.faceBox={left:12,top:17,right:30,bottom:36};f.maxDistance=6;
  setClass(f,20,9,1);
  const skin=setClass(f,21,9,2),faceSkin=setClass(f,20,10,3),clothes=setClass(f,19,9,4),distant=setClass(f,20,5,5);
  const result=reconstructHair(f);
  for(const i of [skin,faceSkin,clothes,distant])assert.equal(result.alpha[i],0);
  assert.deepEqual(result.rgba.slice(distant*4,distant*4+4),f.rgba.slice(distant*4,distant*4+4));
});

test('hair over the observed torso span never becomes a background-coloured hole', () => {
  const f=fixture(40,30);f.faceBox={left:17,top:3,right:23,bottom:12};f.maxDistance=8;
  for(let y=15;y<28;y++)for(let x=8;x<32;x++)setClass(f,x,y,4);
  const preserved=[];
  for(let y=16;y<22;y++)for(let x=12;x<16;x++)preserved.push(setClass(f,x,y,1));
  const outside=setClass(f,3,18,1),result=reconstructHair(f);
  for(const i of preserved){assert.equal(result.alpha[i],0);assert.equal(result.writable[i],0);assert.deepEqual(result.rgba.slice(i*4,i*4+4),f.rgba.slice(i*4,i*4+4));}
  assert.ok(result.stats.bodyOcclusionPreservedPixels>=preserved.length);
  assert.equal(result.alpha[outside],255);
});

test('unknown surfaces below the chin remain unresolved, while safe upper hair edges get a soft matte', () => {
  const f=fixture(),unknown=setClass(f,3,18,1),edge=setClass(f,3,2,1,0.65);
  f.confidenceMasks[0][edge]=0.33;f.confidenceMasks[5][edge]=0.02;
  const result=reconstructHair(f);
  assert.equal(result.alpha[unknown],0);assert.ok(result.stats.bodyOcclusionPreservedPixels>0);
  assert.ok(result.alpha[edge]>0&&result.alpha[edge]<255);assert.equal(result.stats.softEdgeHairPixels,1);
});

test('full-resolution matting smooths eligible hair without spreading fill into protected cells', () => {
  const rgba=new Uint8ClampedArray(3*2*4),alpha=new Uint8ClampedArray([255,128,0,255,128,0]),writable=new Uint8Array([1,1,0,1,1,0]);
  for(let i=0;i<6;i++)rgba.set(i%3===2?[0,0,0,255]:[120,160,200,255],i*4);
  const output=upsampleHairPatch({rgba,alpha,writable},3,2,12,8),alphas=new Set();
  for(let y=0;y<8;y++)for(let x=0;x<12;x++){
    const i=(y*12+x)*4;
    if(x>=8)assert.equal(output[i+3],0);
    else if(output[i+3]){assert.deepEqual(output.slice(i,i+3),new Uint8ClampedArray([120,160,200]));alphas.add(output[i+3]);}
  }
  assert.ok(alphas.size>3);
});

test('uncertain or nonfinite classifications fail closed and no face disables cleanup', () => {
  const f = fixture(), index = setClass(f, 3, 7, 1, 0.65);
  let result = reconstructHair(f); assert.equal(result.alpha[index], 0);
  f.confidenceMasks[1][index] = NaN; result = reconstructHair(f); assert.equal(result.alpha[index], 0);
  result = reconstructHair({ ...f, faceBox: null }); assert.deepEqual(result.rgba, f.rgba); assert.equal(result.stats.reason, 'face_not_found');
});

test('face protection handles normalized unmirrored geometry and rejects unusable landmarks', () => {
  assert.deepEqual(protectedFaceBox([{ x: 0.25, y: 0.2 }, { x: 0.75, y: 0.8 }, { x: 0.5, y: 0.5 }], 100, 200), { left: 23, top: 38, right: 77, bottom: 162 });
  assert.equal(protectedFaceBox([], 100, 200), null);
  assert.equal(protectedFaceBox([{x:NaN,y:0.2},{x:0.1,y:0.2},{x:0.1,y:0.2}],100,200),null);
});

test('invalid array dimensions and unbounded fill radius are rejected', () => {
  const f = fixture(); assert.throws(() => reconstructHair({ ...f, width: 0 }), /invalid_dimensions/);
  assert.throws(() => reconstructHair({ ...f, confidenceMasks: f.confidenceMasks.slice(1) }), /invalid_segmentation_input/);
  assert.throws(() => reconstructHair({ ...f, maxDistance: 100 }), /invalid_fill_distance/);
});

test('callback-owned masks are copied and normalized without assuming square camera geometry', () => {
  const values = new Float32Array([0,1,0,1]);
  const mask = {width:2,height:2,getAsFloat32Array(){return values;}};
  const copy = copyConfidenceMask(mask,3,4);
  values.fill(NaN);
  assert.equal(copy.length,12); assert.ok(copy.every(Number.isFinite));
  assert.equal(copy[0],0); assert.equal(copy[1],0.5); assert.equal(copy[2],1);
  assert.throws(()=>copyConfidenceMask({...mask,width:3},3,4),/cleanup_masks_invalid/);
});

function mockCanvas() {
  const canvas = { width: 0, height: 0, draws: [], context: null };
  canvas.context = {
    drawImage(source, ...args) { canvas.draws.push({ source, args }); },
    getImageData(x, y, width, height) { return { data: new Uint8ClampedArray(width * height * 4).fill(150) }; },
    createImageData(width, height) { return { data: new Uint8ClampedArray(width * height * 4) }; },
    putImageData() {},
  };
  canvas.getContext = () => canvas.context; return canvas;
}
function mockSegmenter({ delayed = null, gpuFails = false, badLabels = false, badMasks = false } = {}) {
  const state = { creates: [], calls: [], closed: 0, modes: [] };
  const engine = {
    getLabels() { return badLabels ? ['background','person'] : [...CLEANUP_LABELS]; }, close() { state.closed++; },
    async setOptions(options) { state.modes.push(options.runningMode); },
    segmentForVideo(source, timestamp, callback) { state.calls.push({ source, timestamp, mode: 'VIDEO' }); masks(source, callback); },
    segment(source, callback) { state.calls.push({ source, mode: 'IMAGE' }); masks(source, callback); },
  };
  function masks(source, callback) {
    const count = source.width * source.height;
    const arrays = Array.from({length:6},()=>new Float32Array(count)); arrays[0].fill(1);
    // One outside-face hair patch with background on all sides.
    arrays[0][2 * source.width + 2] = 0; arrays[1][2 * source.width + 2] = 1;
    const result = { confidenceMasks: arrays.map(data => ({ width: badMasks ? source.width + 1 : source.width, height: source.height, getAsFloat32Array() { return data; }, close() { throw Error('callback owns masks'); } })) };
    callback(result);
    for (const data of arrays) data.fill(NaN); // Callback masks cannot be retained.
  }
  return { state, ImageSegmenter: { async createFromOptions(fileset, options) { state.creates.push(options.baseOptions.delegate); if (gpuFails && options.baseOptions.delegate === 'GPU') throw Error('gpu_failed'); if (delayed) await delayed; return engine; } } };
}
const face = [{x:0.35,y:0.25},{x:0.65,y:0.7},{x:0.5,y:0.5}];

test('cleanup is opt-in per frame, redraw never runs inference, and old masks cannot leak into a new source', async () => {
  const mock = mockSegmenter(), canvases = [];
  const cleanup = await createHairCleanup({ ImageSegmenter: mock.ImageSegmenter,spatialFill:true,createCanvas() { const canvas = mockCanvas(); canvases.push(canvas); return canvas; } });
  let result = cleanup.process({}, { width: 64, height: 96, timestamp: 1, enabled: false, landmarks: face });
  assert.equal(mock.state.calls.length, 0); assert.equal(result.stats.hairCleanupStatus, 'off');
  result = cleanup.process({}, { width: 64, height: 96, timestamp: 2, enabled: true, landmarks: face });
  assert.equal(mock.state.calls.length, 1); assert.equal(result.stats.hairCleanupApplied, true);
  assert.equal(result.stats.hairCleanupStatus, 'ready');
  assert.equal(cleanup.redraw(false).stats.hairCleanupStatus, 'off');
  assert.equal(cleanup.redraw(true).stats.hairCleanupApplied, true); assert.equal(mock.state.calls.length, 1);
  cleanup.process({}, { width: 64, height: 96, timestamp: 3, enabled: false, landmarks: face });
  assert.equal(cleanup.redraw(true).stats.hairCleanupStatus, 'unavailable');
  assert.equal(cleanup.redraw(true).stats.reason, 'needs_fresh_frame');
  cleanup.dispose(); cleanup.dispose(); assert.equal(mock.state.closed, 1); assert.ok(canvases.every(canvas => canvas.width === 0 && canvas.height === 0));
});

test('GPU fallback, mode transitions and no-face preservation are explicit', async () => {
  const mock = mockSegmenter({ gpuFails: true });
  const cleanup = await createHairCleanup({ ImageSegmenter: mock.ImageSegmenter, createCanvas: mockCanvas });
  assert.deepEqual(mock.state.creates, ['GPU', 'CPU']);
  let result = cleanup.process({}, { width: 64, height: 96, timestamp: 1, enabled: true });
  assert.equal(result.stats.reason, 'face_not_found'); assert.equal(mock.state.calls.length, 0);
  await cleanup.setMode('IMAGE');
  result = cleanup.process({}, { width: 64, height: 96, enabled: true, landmarks: face });
  assert.equal(result.stats.delegate, 'CPU'); assert.equal(mock.state.calls[0].mode, 'IMAGE');
  await cleanup.setMode('VIDEO');
  cleanup.process({}, { width: 64, height: 96, timestamp: 10, enabled: true, landmarks: face });
  assert.throws(() => cleanup.process({}, { width:64, height:96, timestamp:10, enabled:true, landmarks:face }), /invalid_timestamp/);
  cleanup.dispose(); assert.throws(() => cleanup.redraw(true), /initialization_cancelled/);
});

test('bad label maps reject initialization and malformed masks preserve the original frame', async () => {
  let mock = mockSegmenter({ badLabels: true });
  await assert.rejects(createHairCleanup({ ImageSegmenter: mock.ImageSegmenter, createCanvas: mockCanvas }), /cleanup_labels_invalid/);
  assert.equal(mock.state.closed, 1);
  mock = mockSegmenter({ badMasks: true });
  const cleanup = await createHairCleanup({ ImageSegmenter: mock.ImageSegmenter, createCanvas: mockCanvas });
  const result = cleanup.process({}, { width:64, height:96, timestamp:10, enabled:true, landmarks:face });
  assert.equal(result.stats.hairCleanupStatus, 'unavailable'); assert.equal(result.stats.hairCleanupApplied, false); assert.equal(result.stats.reason, 'segmentation_failed'); cleanup.dispose();
});

test('late initialization after abort closes the returned detector and never exposes it', async () => {
  let resolve; const delayed = new Promise(done => { resolve = done; }), mock = mockSegmenter({ delayed }), controller = new AbortController();
  const pending = createHairCleanup({ ImageSegmenter: mock.ImageSegmenter, signal:controller.signal, createCanvas:mockCanvas });
  controller.abort(); resolve(); await assert.rejects(pending, /initialization_cancelled/); assert.equal(mock.state.closed, 1);
});

test('VIDEO cache resets on disabled, no-face, resize, mode and segmentation failure frames',async()=>{
  let failed=false;
  const detector={getLabels:()=>[...CLEANUP_LABELS],close(){},async setOptions(){},segmentForVideo(source,timestamp,callback){this.segment(source,callback);},segment(source,callback){
    if(failed)throw Error('segment_failed');
    const count=source.width*source.height,arrays=Array.from({length:6},()=>new Float32Array(count));arrays[0].fill(1);
    callback({confidenceMasks:arrays.map(data=>({width:source.width,height:source.height,getAsFloat32Array:()=>data}))});
  }};
  const cleanup=await createHairCleanup({ImageSegmenter:{async createFromOptions(){return detector;}},createCanvas(){
    const canvas=mockCanvas();canvas.context.getImageData=(x,y,width,height)=>{const data=new Uint8ClampedArray(width*height*4);for(let i=0;i<width*height;i++)data.set([100,140,180,255],i*4);return {data};};return canvas;
  }});
  const process=(timestamp,extra={})=>cleanup.process({},{width:64,height:96,timestamp,enabled:true,landmarks:face,...extra}).stats;
  assert.equal(process(10).temporalCacheStatus,'warming');assert.equal(process(30).temporalCacheStatus,'stable');
  process(40,{enabled:false});assert.equal(process(50).temporalCacheReason,'disabled');assert.equal(process(70).temporalCacheStatus,'stable');
  assert.equal(process(80,{landmarks:[]}).reason,'face_not_found');assert.equal(process(90).temporalCacheReason,'face_not_found');
  process(110);assert.equal(process(130,{width:80}).temporalCacheStatus,'warming');process(140);
  await cleanup.setMode('IMAGE');assert.equal(process(150).temporalCacheStatus,'not_applicable');await cleanup.setMode('VIDEO');
  assert.equal(process(170).temporalCacheReason,'mode_change');process(190);
  failed=true;assert.equal(process(210).reason,'segmentation_failed');failed=false;assert.equal(process(230).temporalCacheReason,'segmentation_failed');
  const stats=process(250);for(const key of ['hairCleanupInferenceMs','hairCleanupReconstructionMs','hairCleanupPatchMs','hairCleanupTotalMs'])assert.ok(Number.isFinite(stats[key])&&stats[key]>=0,key);
  assert.ok(stats.hairCleanupTotalMs>=stats.hairCleanupInferenceMs);cleanup.dispose();
});

test('observed temporal background reduces a large spatially unresolved hair region without double counting',async()=>{
  let withHair=false;
  const detector={getLabels:()=>[...CLEANUP_LABELS],close(){},segmentForVideo(source,timestamp,callback){
    const count=source.width*source.height,arrays=Array.from({length:6},()=>new Float32Array(count));arrays[0].fill(1);
    if(withHair)for(let y=0;y<19;y++)for(let x=0;x<19;x++){const i=y*source.width+x;arrays[0][i]=0;arrays[1][i]=1;}
    callback({confidenceMasks:arrays.map(data=>({width:source.width,height:source.height,getAsFloat32Array:()=>data}))});
  }};
  const cleanup=await createHairCleanup({ImageSegmenter:{async createFromOptions(){return detector;}},spatialFill:true,createCanvas(){
    const canvas=mockCanvas();canvas.context.getImageData=(x,y,width,height)=>{const data=new Uint8ClampedArray(width*height*4);for(let i=0;i<width*height;i++)data.set(withHair&&i%width<19&&Math.floor(i/width)<19?[16,9,5,255]:[100,140,180,255],i*4);return {data};};return canvas;
  }});
  cleanup.process({},{width:64,height:96,timestamp:10,enabled:true,landmarks:face});withHair=true;
  const {stats}=cleanup.process({},{width:64,height:96,timestamp:30,enabled:true,landmarks:face});
  assert.equal(stats.temporalCacheStatus,'stable');assert.ok(stats.temporalNewlyFilledPixels>0);assert.ok(stats.spatialFilledPixels>0);
  assert.equal(stats.filledPixels,stats.spatialFilledPixels+stats.temporalNewlyFilledPixels);
  assert.equal(stats.filledPixels,stats.hairPixels);assert.equal(stats.unresolvedHairPixels,0);assert.equal(stats.hairCleanupStatus,'ready');
  cleanup.dispose();
});

test('safe default never fills static hair with guessed spatial colour; only previously observed same-screen background can fill',async()=>{
  let withHair=true;
  const detector={getLabels:()=>[...CLEANUP_LABELS],close(){},segmentForVideo(source,timestamp,callback){
    const count=source.width*source.height,arrays=Array.from({length:6},()=>new Float32Array(count));arrays[0].fill(1);
    if(withHair)for(const i of [2*source.width+2,40*source.width+32]){arrays[0][i]=0;arrays[1][i]=1;}
    callback({confidenceMasks:arrays.map(data=>({width:source.width,height:source.height,getAsFloat32Array:()=>data}))});
  }};
  const layers=[];
  const cleanup=await createHairCleanup({ImageSegmenter:{async createFromOptions(){return detector;}},createCanvas(){
    const canvas=mockCanvas();canvas.context.getImageData=(x,y,width,height)=>{const data=new Uint8ClampedArray(width*height*4);for(let i=0;i<width*height;i++)data.set(withHair&&[2*width+2,40*width+32].includes(i)?[16,9,5,255]:[100,140,180,255],i*4);return {data};};
    canvas.context.putImageData=layer=>layers.push(new Uint8ClampedArray(layer.data));return canvas;
  }});
  const process=timestamp=>cleanup.process({},{width:64,height:96,timestamp,enabled:true,landmarks:face}).stats;
  for(const timestamp of [10,30]){
    const stats=process(timestamp);assert.equal(stats.reconstructionMode,'observed-background-only');assert.equal(stats.spatialFilledPixels,0);assert.equal(stats.filledPixels,0);assert.equal(stats.unresolvedHairPixels,stats.hairPixels);assert.equal(stats.hairCleanupApplied,false);
  }
  assert.equal(layers.length,0);
  withHair=false;process(50);withHair=true;const stats=process(70);
  assert.equal(stats.spatialFilledPixels,0);assert.equal(stats.temporalNewlyFilledPixels,1);assert.equal(stats.filledPixels,1);assert.equal(stats.unresolvedHairPixels,0);
  const last=layers.at(-1),target=(2*64+2)*4,facePixel=(40*64+32)*4;
  assert.deepEqual(last.slice(target,target+4),new Uint8ClampedArray([100,140,180,255]));
  assert.equal(last[facePixel+3],0);cleanup.dispose();
});

test('safe head envelope preserves possible ear/scalp surfaces despite previous background, while far exterior hair can fill',async()=>{
  let withHair=false;const layers=[];
  const detector={getLabels:()=>[...CLEANUP_LABELS],close(){},segmentForVideo(source,timestamp,callback){
    const count=source.width*source.height,arrays=Array.from({length:6},()=>new Float32Array(count));arrays[0].fill(1);
    if(withHair)for(const i of [40*source.width+19,20*source.width+2]){arrays[0][i]=0;arrays[1][i]=1;}
    callback({confidenceMasks:arrays.map(data=>({width:source.width,height:source.height,getAsFloat32Array:()=>data}))});
  }};
  const cleanup=await createHairCleanup({ImageSegmenter:{async createFromOptions(){return detector;}},createCanvas(){
    const canvas=mockCanvas();canvas.context.getImageData=(x,y,width,height)=>{const data=new Uint8ClampedArray(width*height*4);for(let i=0;i<width*height;i++)data.set(withHair&&[40*width+19,20*width+2].includes(i)?[16,9,5,255]:[100,140,180,255],i*4);return {data};};
    canvas.context.putImageData=layer=>layers.push(new Uint8ClampedArray(layer.data));return canvas;
  }});
  cleanup.process({},{width:64,height:96,timestamp:10,enabled:true,landmarks:face});withHair=true;
  const {stats}=cleanup.process({},{width:64,height:96,timestamp:30,enabled:true,landmarks:face});
  assert.equal(stats.headEnvelopeGeometryProxy,true);assert.equal(stats.headEnvelopeMarginPixels,2);assert.equal(stats.headEnvelopePreservedPixels,1);
  assert.equal(stats.temporalNewlyFilledPixels,1);assert.equal(stats.filledPixels,1);assert.equal(stats.unresolvedHairPixels,1);
  const last=layers.at(-1);assert.equal(last[(40*64+19)*4+3],0);assert.equal(last[(20*64+2)*4+3],255);cleanup.dispose();
});
