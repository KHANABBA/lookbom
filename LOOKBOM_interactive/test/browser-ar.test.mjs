import test from 'node:test';
import assert from 'node:assert/strict';
import { createBrowserARDriver } from '../web/browser-ar.js';

const config = {
  provider:'lookbom-web-ar', ready:true,
  styles:['layered','bob','parting','softbob','wave','color'].map(styleId => ({styleId,profileId:styleId})),
};
function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
async function until(check) { for (let i = 0; i < 50; i++) { if (check()) return; await Promise.resolve(); } assert.fail('Asynchronous stage was not reached'); }

function fixture(options = {}) {
  const calls = { imported:0, created:0, modes:0, media:0, stopped:0, disposed:0, rendered:[], redrawn:[], draw:[], constraints:[], encoded:[], signals:[], styles:[], initialStyles:[] };
  const order = [];
  const frames = new Map();
  const states = [];
  let frameId = 0, clock = 100, canvasId = 0;
  let stats = { faces:1, state:'tracked', rendered:true };
  const encoders = [];
  class Track extends EventTarget {
    readyState = 'live';
    getSettings() { return { facingMode:options.facing || 'user' }; }
    stop() { calls.stopped++; order.push('track-stop'); this.readyState = 'ended'; this.dispatchEvent(new Event('ended')); }
  }
  const track = new Track();
  const stream = { getTracks:() => [track], getVideoTracks:() => [track] };
  class Video extends EventTarget {
    kind = 'video'; videoWidth = options.width || 1600; videoHeight = options.height || 900; readyState = options.readyState ?? 2;
    currentTime = 0;
    pixels = 'camera-frame-A';
    async play() { order.push('video-play'); if (options.playError) throw options.playError; return options.playPromise; }
    pause() { order.push('video-pause'); }
    remove() { order.push('video-remove'); }
  }
  const video = new Video();
  const canvases = [];
  function createCanvas() {
    const canvas = {
      kind:'canvas', id:++canvasId, width:0, height:0, style:{ transform:'', transformOrigin:'' }, pixels:'', layers:[],
      getContext(type) {
        assert.equal(type, '2d');
        return { drawImage(source, x, y, width, height) {
          assert.equal(x, 0); assert.equal(y, 0);
          if (options.targetDrawError && canvas === target) throw options.targetDrawError;
          calls.draw.push({ target:canvas, source, width, height });
          if (source.kind === 'video' || !String(source.pixels).startsWith('overlay:')) {
            canvas.pixels = source.pixels;
            canvas.layers = [source.pixels];
          } else {
            canvas.layers.push(source.pixels);
            canvas.pixels += '+' + source.pixels;
          }
        } };
      },
      toBlob(callback, type) {
        assert.equal(type, 'image/jpeg');
        const data = { id:canvas.id, width:canvas.width, height:canvas.height, pixels:canvas.pixels };
        calls.encoded.push(data); order.push('encode-' + canvas.id);
        const complete = () => callback(new Blob([JSON.stringify(data)], { type }));
        if (options.delayEncoding) encoders.push(complete); else complete();
      },
    };
    canvases.push(canvas);
    return canvas;
  }
  const target = createCanvas();
  let engine;
  const module = { async createBrowserHairEngine({ canvas, signal, styleId }) {
    calls.created++; calls.signals.push(signal); order.push('engine-create');
    assert.ok(config.styles.some(entry => entry.styleId === styleId)); calls.initialStyles.push(styleId);
    let lastTimestamp = -Infinity;
    let lastSource = null, lastParams = null, processedSource = null;
    function prepareBase(params) {
      processedSource = options.cleanupBase && params.removeHair && params.showHair && lastSource
        ? {kind:'canvas', width:params.width || lastParams.width, height:params.height || lastParams.height, pixels:'cleaned:' + lastSource.pixels}
        : null;
      if (processedSource && options.wrongCleanupDimensions) processedSource.width++;
    }
    const concrete = {
      canvas,
      async setMode(mode) { assert.equal(mode, 'VIDEO'); calls.modes++; order.push('engine-mode'); if (options.modeError) throw options.modeError; return options.modePromise; },
      process(source, params) {
        assert.equal(source.kind, 'canvas', 'tracking sees a frozen full-frame snapshot');
        assert.equal(params.occlusion, true);
        assert.ok(params.timestamp > lastTimestamp);
        lastTimestamp = params.timestamp;
        canvas.width = params.width; canvas.height = params.height;
        canvas.pixels = 'overlay:' + source.pixels;
        lastSource = source; lastParams = params; prepareBase(params);
        calls.rendered.push({ source, pixels:source.pixels, params }); order.push('engine-process');
        return { ...stats, rawLandmarks:'never expose this', poseMatrix:[1, 2, 3] };
      },
      redraw(params) { calls.redrawn.push(params); prepareBase(params); return { ...stats }; },
      setStyle(id) { assert.ok(config.styles.some(entry => entry.styleId === id)); calls.styles.push(id); },
      getProcessedSource() { return processedSource; },
      dispose() { calls.disposed++; order.push('engine-dispose'); return options.disposePromise; },
    };
    engine = concrete;
    if (options.engineError) throw options.engineError;
    return options.enginePromise || concrete;
  } };
  const driver = createBrowserARDriver({
    async importEngine() { calls.imported++; order.push('engine-import'); if (options.importError) throw options.importError; return options.importPromise || module; },
    async getUserMedia(constraints) { calls.media++; calls.constraints.push(constraints); order.push('media-request'); if (options.mediaError) throw options.mediaError; return options.mediaPromise || stream; },
    createVideo:() => video, createCanvas,
    requestFrame(callback) { const id = ++frameId; frames.set(id, callback); return id; },
    cancelFrame(id) { frames.delete(id); }, now:() => clock, intervalMs:0,
    onState:value => states.push(value),
  });
  return {
    driver, calls, target, video, track, stream, states, order, frames, canvases, encoders,
    setStats(value) { stats = value; }, get engine() { return engine; }, module,
    frame() { clock += 60; const pending = [...frames.entries()]; frames.clear(); for (const [, callback] of pending) callback(clock); },
  };
}

test('driver construction and unsupported styles request no model or camera', async () => {
  const f = fixture();
  assert.equal(f.calls.imported, 0); assert.equal(f.calls.media, 0);
  await assert.rejects(f.driver.start({ config, canvas:f.target, styleId:'unknown' }), error => error.code === 'style_unavailable');
  assert.equal(f.calls.imported, 0); assert.equal(f.calls.media, 0);
  await assert.rejects(f.driver.start({ config:{ ...config, styles:[{ styleId:'bob', profileId:'wave' }] }, canvas:f.target, styleId:'bob' }), error => error.code === 'setup_required');
  assert.equal(f.calls.media, 0);
});

test('portrait preview preserves the whole aspect ratio while capture retains its larger source', async () => {
  const f = fixture({width:1080,height:1920});
  await f.driver.start({config,canvas:f.target,styleId:'bob'});
  assert.deepEqual([f.target.width,f.target.height],[540,960]);
  assert.equal(f.calls.rendered[0].params.removeHair,true);
  const payload=await f.driver.capture();
  const source=JSON.parse(await payload.sourceFile.text());
  assert.deepEqual([source.width,source.height],[864,1536]);
  assert.equal(f.calls.rendered.at(-1).params.smoothPose,false,'saved source uses its exact raw pose');
  assert.deepEqual([f.calls.rendered.at(-1).params.width,f.calls.rendered.at(-1).params.height],[540,960],'capture keeps the observed-background coordinate system');
  assert.equal(source.pixels,'camera-frame-A');
  assert.equal(f.driver.getState().status,'stopped');
});

test('explicit start requests video only and displays a whole-frame composite with CSS-only mirroring', async () => {
  const f = fixture();
  await f.driver.start({ config, canvas:f.target, styleId:'bob' });
  assert.equal(f.calls.media, 1); assert.equal(f.calls.constraints[0].audio, false);
  assert.equal(f.calls.constraints[0].video.facingMode.ideal, 'user');
  assert.deepEqual([f.target.width, f.target.height], [960, 540]);
  assert.equal(f.target.style.transform, 'scaleX(-1)');
  assert.equal(f.target.pixels, 'camera-frame-A+overlay:camera-frame-A');
  assert.equal(f.driver.getState().activeLens, true);
  assert.equal(f.driver.getState().poseValid, true);
  assert.equal(f.driver.getState().faceDetected, true);
  assert.equal(f.driver.getState().trackingStatus, 'tracked');
  assert.equal(f.driver.getState().alignmentScale, 1.08);
  assert.equal(f.driver.getState().alignmentLift, 1.4);
  assert.equal(f.calls.rendered[0].params.scale, 1.08);
  assert.equal(f.calls.rendered[0].params.lift, 1.4);
  assert.ok(f.order.indexOf('media-request') < f.order.indexOf('engine-import'));
  assert.ok(f.order.indexOf('video-play') < f.order.indexOf('engine-import'));
  assert.deepEqual([...new Set(f.states.map(state => state.startupStage).filter(Boolean))], ['permission','video','models']);
  assert.equal(f.driver.getState().startupStage, null);
  assert.ok(f.states.every(state => !('rawLandmarks' in state) && !('poseMatrix' in state)));
  const stopped = f.driver.stop();
  assert.equal(f.track.readyState, 'ended', 'stop releases hardware synchronously');
  assert.equal(f.frames.size, 0);
  await stopped;
  assert.equal(f.calls.disposed, 1);
  assert.equal(f.target.style.transform, '');
});

test('no face and rejected pose keep the camera live but block AR capture', async () => {
  const f = fixture();
  f.setStats({ faces:0, state:'no_face', rendered:false });
  await f.driver.start({ config, canvas:f.target, styleId:'bob' });
  assert.equal(f.driver.getState().status, 'playing');
  assert.equal(f.driver.getState().activeLens, false);
  await assert.rejects(f.driver.capture(), error => error.code === 'capture_unavailable');
  f.setStats({ faces:1, state:'fit_rejected', rendered:false }); f.frame();
  assert.equal(f.driver.getState().faceDetected, true); assert.equal(f.driver.getState().poseValid, false);
  assert.equal(f.driver.getState().trackingStatus, 'fit_rejected');
  await assert.rejects(f.driver.capture(), error => error.code === 'capture_unavailable');
  assert.equal(f.calls.encoded.length, 0);
  await f.driver.dispose();
});

test('permitted raw preview keeps moving through deferred engine and mode, then composes the same-time frame exactly once', async () => {
  const created = deferred(), mode = deferred(), f = fixture({enginePromise:created.promise,modePromise:mode.promise});
  const pending = f.driver.start({config,canvas:f.target,styleId:'bob'});
  await until(() => f.calls.created === 1);
  assert.equal(f.calls.media,1);assert.ok(f.order.indexOf('video-play') < f.order.indexOf('engine-import'));
  assert.equal(f.driver.getState().status,'starting');assert.equal(f.driver.getState().previewMode,'raw-loading');
  assert.deepEqual([f.driver.getState().activeLens,f.driver.getState().faceDetected,f.driver.getState().poseValid],[false,false,false]);
  assert.equal(f.target.pixels,'camera-frame-A');assert.equal(f.target.style.transform,'scaleX(-1)');
  assert.deepEqual([f.target.width,f.target.height],[960,540]);assert.equal(f.frames.size,1);
  await assert.rejects(f.driver.capture(),error=>error.code==='capture_unavailable');
  assert.throws(()=>f.driver.setAlignment({scale:1.1}),error=>error.code==='busy');
  f.video.pixels='raw-frame-B';f.frame();
  assert.equal(f.target.pixels,'raw-frame-B');assert.equal(f.calls.rendered.length,0);assert.equal(f.frames.size,1);
  created.resolve(f.engine);await until(()=>f.calls.modes===1);
  assert.equal(f.driver.getState().previewMode,'raw-loading');assert.equal(f.driver.getState().status,'starting');
  f.video.pixels='raw-frame-C';f.frame();
  assert.equal(f.target.pixels,'raw-frame-C');assert.equal(f.calls.rendered.length,0);assert.equal(f.calls.encoded.length,0);
  assert.equal(f.video.currentTime,0);assert.equal(f.frames.size,1);
  mode.resolve();await pending;
  assert.equal(f.calls.rendered.length,1,'first AR composition cannot be skipped because the raw frame time is unchanged');
  assert.equal(f.calls.rendered[0].pixels,'raw-frame-C');assert.equal(f.target.pixels,'raw-frame-C+overlay:raw-frame-C');
  assert.equal(f.driver.getState().previewMode,'ar');assert.equal(f.driver.getState().status,'playing');
  assert.equal(f.driver.getState().activeLens,true);assert.equal(f.frames.size,1,'handoff transfers one scheduler');
  f.video.pixels='ar-frame-D';f.frame();
  assert.equal(f.target.pixels,'ar-frame-D+overlay:ar-frame-D');assert.equal(f.calls.rendered.length,2);assert.equal(f.frames.size,1);
  assert.equal(f.calls.media,1);assert.equal(f.calls.encoded.length,0);await f.driver.dispose();
});

test('raw preview waits for playback and usable dimensions, preserves both ratios and never substitutes a raw AR capture', async () => {
  const play=deferred(),created=deferred(),f=fixture({playPromise:play.promise,enginePromise:created.promise,readyState:0,width:1080,height:1920,facing:'environment'});
  const pending=f.driver.start({config,canvas:f.target,styleId:'wave',facing:'environment'});
  await until(()=>f.order.includes('video-play'));
  assert.equal(f.calls.imported,0);assert.equal(f.driver.getState().previewMode,'none');assert.equal(f.frames.size,0);
  play.resolve();await Promise.resolve();await Promise.resolve();
  assert.equal(f.calls.imported,0,'model startup waits for playable source dimensions');assert.equal(f.target.pixels,'');
  f.video.readyState=2;f.video.dispatchEvent(new Event('loadedmetadata'));
  await until(()=>f.calls.created===1);
  assert.equal(f.driver.getState().previewMode,'raw-loading');assert.deepEqual([f.target.width,f.target.height],[540,960]);
  assert.equal(f.target.style.transform,'');assert.equal(f.target.pixels,'camera-frame-A');
  f.video.videoWidth=1920;f.video.videoHeight=1080;f.video.pixels='landscape-raw';f.frame();
  assert.deepEqual([f.target.width,f.target.height],[960,540]);assert.equal(f.target.pixels,'landscape-raw');
  await assert.rejects(f.driver.capture(),error=>error.code==='capture_unavailable');assert.equal(f.calls.encoded.length,0);
  f.setStats({faces:0,state:'no_face',rendered:false});created.resolve(f.engine);await pending;
  assert.equal(f.driver.getState().previewMode,'ar');assert.equal(f.driver.getState().status,'playing');
  assert.equal(f.driver.getState().activeLens,false);await assert.rejects(f.driver.capture(),error=>error.code==='capture_unavailable');
  assert.doesNotThrow(()=>f.driver.setAlignment({scale:1.1}),'established no-face manual alignment remains available after AR starts');
  assert.equal(f.calls.encoded.length,0);await f.driver.dispose();
});

test('stop while VIDEO mode is pending retires raw callbacks and late completion cannot revive the camera', async () => {
  const mode=deferred(),f=fixture({modePromise:mode.promise});
  const pending=f.driver.start({config,canvas:f.target,styleId:'softbob'});
  const rejected=assert.rejects(pending,error=>error.code==='cancelled');
  await until(()=>f.calls.modes===1);
  assert.equal(f.driver.getState().previewMode,'raw-loading');const queued=[...f.frames.values()];
  const stopping=f.driver.stop();assert.equal(f.track.readyState,'ended');assert.equal(f.frames.size,0);
  assert.equal(f.video.srcObject,null);assert.equal(f.target.style.transform,'');
  const draws=f.calls.draw.length;for(const callback of queued)callback(1000);
  assert.equal(f.calls.draw.length,draws);assert.equal(f.frames.size,0);
  mode.resolve();await rejected;await stopping;
  assert.equal(f.driver.getState().status,'stopped');assert.equal(f.driver.getState().previewMode,'none');
  assert.equal(f.calls.rendered.length,0);assert.equal(f.calls.encoded.length,0);assert.equal(f.calls.disposed,1);
});

test('raw drawing failure releases the permitted camera before importing the hair engine', async () => {
  const f=fixture({targetDrawError:Error('private canvas failure')});
  await assert.rejects(f.driver.start({config,canvas:f.target,styleId:'bob'}),error=>error.code==='camera_frame'&&!error.message.includes('private'));
  assert.equal(f.calls.media,1);assert.equal(f.calls.imported,0);assert.equal(f.calls.created,0);
  assert.equal(f.track.readyState,'ended');assert.equal(f.video.srcObject,null);assert.equal(f.frames.size,0);
  assert.equal(f.driver.getState().previewMode,'none');assert.equal(f.calls.encoded.length,0);await f.driver.dispose();
});

test('capture retracks the exact saved snapshot and waits for complete teardown', async () => {
  const disposal = deferred();
  const f = fixture({ disposePromise:disposal.promise });
  await f.driver.start({ config, canvas:f.target, styleId:'bob' });
  f.video.pixels = 'camera-frame-B';
  let resolved = false;
  const pending = f.driver.capture().then(value => { resolved = true; return value; });
  await until(() => f.calls.disposed === 1);
  assert.equal(f.track.readyState, 'ended'); assert.equal(resolved, false);
  disposal.resolve();
  const payload = await pending;
  assert.equal(payload.provider, 'lookbom-web-ar'); assert.equal(payload.model, 'LOOKBOM WebAR');
  assert.equal(payload.styleId, 'bob');
  const original = JSON.parse(await payload.sourceFile.text());
  const result = JSON.parse(await payload.resultFile.text());
  assert.deepEqual([original.width, original.height], [1536, 864]);
  assert.deepEqual([result.width, result.height], [1536, 864]);
  assert.equal(original.pixels, 'camera-frame-B');
  assert.equal(result.pixels, 'camera-frame-B+overlay:camera-frame-B');
  assert.equal(f.calls.rendered.at(-1).pixels, original.pixels);
  assert.ok(f.order.indexOf('track-stop') < f.order.indexOf('engine-dispose'));
  assert.equal(f.driver.getState().status, 'stopped');
});

test('a face disappearing in the capture snapshot never returns a raw camera AR result', async () => {
  const f = fixture();
  await f.driver.start({ config, canvas:f.target, styleId:'bob' });
  f.setStats({ faces:0, state:'no_face', rendered:false });
  await assert.rejects(f.driver.capture(), error => error.code === 'face_required');
  assert.equal(f.calls.encoded.length, 0);
  assert.equal(f.driver.getState().activeLens, false);
  assert.equal(f.track.readyState, 'live');
  f.setStats({ faces:1, state:'tracked', rendered:true }); f.frame();
  assert.equal(f.driver.getState().activeLens, true);
  assert.equal(f.driver.getState().errorCode, null, 'tracking recovery clears capture-position guidance');
  await f.driver.stop();
});

test('original toggle disables capture without discarding the categorical pose state', async () => {
  const f = fixture();
  await f.driver.start({ config, canvas:f.target, styleId:'bob' });
  f.driver.setShowHair(false);
  assert.equal(f.driver.getState().showHair, false); assert.equal(f.driver.getState().activeLens, false);
  assert.equal(f.driver.getState().poseValid, true);
  await assert.rejects(f.driver.capture(), error => error.code === 'capture_unavailable');
  f.driver.setShowHair(true);
  assert.equal(f.driver.getState().activeLens, true);
  await assert.rejects(f.driver.applyStyle('unknown'), error => error.code === 'style_unavailable');
  assert.equal(f.driver.getState().styleId, 'bob');
  await f.driver.stop();
});

test('late camera permission response after stop releases every returned track', async () => {
  const permission = deferred(), f = fixture({ mediaPromise:permission.promise });
  const pending = f.driver.start({ config, canvas:f.target, styleId:'bob' });
  const rejected = assert.rejects(pending, error => error.code === 'cancelled');
  await until(() => f.calls.media === 1);
  assert.equal(f.driver.getState().startupStage, 'permission');
  assert.equal(f.calls.imported, 0);
  await f.driver.stop(); permission.resolve(f.stream); await rejected;
  assert.equal(f.track.readyState, 'ended'); assert.equal(f.calls.disposed, 0);
  assert.equal(f.calls.imported, 0); assert.equal(f.driver.getState().startupStage, null);
  assert.equal(f.calls.rendered.length, 0); assert.equal(f.driver.getState().status, 'stopped');
});

test('stop during model loading releases the permitted camera immediately and disposes a late engine', async () => {
  const created = deferred(), f = fixture({ enginePromise:created.promise });
  const pending = f.driver.start({ config, canvas:f.target, styleId:'bob' });
  const rejected = assert.rejects(pending, error => error.code === 'cancelled');
  await until(() => f.calls.created === 1);
  assert.equal(f.calls.media, 1); assert.equal(f.driver.getState().startupStage, 'models');
  const stopping = f.driver.stop();
  assert.equal(f.track.readyState, 'ended', 'model loading cannot retain the permitted camera after stop');
  assert.equal(f.driver.getState().startupStage, null);
  await stopping; created.resolve(f.engine); await rejected;
  assert.equal(f.calls.disposed, 1); assert.equal(f.calls.rendered.length, 0);
  assert.equal(f.calls.signals[0].aborted, true);
});

test('denied camera permission fails before importing any model and a later explicit retry can start', async () => {
  const options = { mediaError:new DOMException('private browser detail', 'NotAllowedError') };
  const f = fixture(options);
  await assert.rejects(f.driver.start({config,canvas:f.target,styleId:'bob'}), error => error.code === 'camera_permission' && !error.message.includes('private'));
  assert.equal(f.calls.media, 1); assert.equal(f.calls.imported, 0); assert.equal(f.calls.created, 0);
  assert.equal(f.driver.getState().status, 'error'); assert.equal(f.driver.getState().startupStage, null);
  assert.deepEqual(f.states.filter(state => state.startupStage).map(state => state.startupStage), ['permission']);
  options.mediaError = null;
  await f.driver.start({config,canvas:f.target,styleId:'wave'});
  assert.equal(f.calls.media, 2); assert.equal(f.calls.imported, 1);
  assert.equal(f.driver.getState().styleId, 'wave'); assert.equal(f.driver.getState().startupStage, null);
  await f.driver.stop();
});

test('model import and initialization failures release the already permitted stream', async () => {
  for (const options of [{importError:new TypeError('download failed')}, {engineError:new Error('renderer failed')}]) {
    const f = fixture(options);
    await assert.rejects(f.driver.start({config,canvas:f.target,styleId:'bob'}), error => ['ar_network','ar_unsupported'].includes(error.code));
    assert.equal(f.calls.media, 1); assert.equal(f.calls.stopped, 1);
    assert.equal(f.track.readyState, 'ended'); assert.equal(f.calls.rendered.length, 0);
    assert.equal(f.driver.getState().status, 'error'); assert.equal(f.driver.getState().startupStage, null);
    await f.driver.dispose();
  }
});

test('stop during the model import prevents a late module from creating an engine', async () => {
  const imported = deferred(), f = fixture({importPromise:imported.promise});
  const pending = f.driver.start({config,canvas:f.target,styleId:'bob'});
  const rejected = assert.rejects(pending, error => error.code === 'cancelled');
  await until(() => f.calls.imported === 1);
  const stopping = f.driver.stop();
  assert.equal(f.track.readyState, 'ended');
  await stopping; imported.resolve(f.module); await rejected;
  assert.equal(f.calls.created, 0); assert.equal(f.driver.getState().startupStage, null);
});

test('a late engine from a cancelled start cannot stop or overwrite a successful restart', async () => {
  const created = deferred(), options = {enginePromise:created.promise}, f = fixture(options);
  const first = f.driver.start({config,canvas:f.target,styleId:'bob'});
  const cancelled = assert.rejects(first, error => error.code === 'cancelled');
  await until(() => f.calls.created === 1);
  const oldEngine = f.engine;
  await f.driver.stop();
  options.enginePromise = null; f.track.readyState = 'live';
  await f.driver.start({config,canvas:f.target,styleId:'color'});
  created.resolve(oldEngine); await cancelled;
  assert.equal(f.driver.getState().status, 'playing'); assert.equal(f.driver.getState().styleId, 'color');
  assert.equal(f.driver.getState().startupStage, null); assert.equal(f.track.readyState, 'live');
  assert.equal(f.calls.disposed, 1);
  await f.driver.stop();
  assert.equal(f.calls.disposed, 2); assert.equal(f.calls.stopped, 2);
});

test('a track ending while models initialize fails closed and disposes a later engine', async () => {
  const created = deferred(), f = fixture({enginePromise:created.promise});
  const pending = f.driver.start({config,canvas:f.target,styleId:'bob'});
  const rejected = assert.rejects(pending, error => error.code === 'cancelled');
  await until(() => f.calls.created === 1);
  f.track.readyState = 'ended'; f.track.dispatchEvent(new Event('ended'));
  assert.equal(f.driver.getState().errorCode, 'camera_ended'); assert.equal(f.driver.getState().startupStage, null);
  created.resolve(f.engine); await rejected;
  assert.equal(f.calls.disposed, 1); assert.equal(f.calls.rendered.length, 0);
});

test('video playback denial is distinct from permission denial and releases every resource', async () => {
  const f = fixture({playError:new DOMException('private autoplay detail', 'NotAllowedError')});
  await assert.rejects(f.driver.start({config,canvas:f.target,styleId:'bob'}), error => error.code === 'camera_playback' && !error.message.includes('private'));
  assert.equal(f.calls.media, 1); assert.equal(f.calls.imported, 0); assert.equal(f.calls.created, 0);
  assert.equal(f.driver.getState().errorCode, 'camera_playback'); assert.equal(f.driver.getState().startupStage, null);
  assert.equal(f.track.readyState, 'ended'); assert.equal(f.video.srcObject, null);
  assert.equal(f.calls.disposed, 0); assert.equal(f.calls.rendered.length, 0);
});

test('stop during asynchronous JPEG encoding suppresses the obsolete capture', async () => {
  const f = fixture({ delayEncoding:true });
  await f.driver.start({ config, canvas:f.target, styleId:'bob' });
  const pending = f.driver.capture();
  const rejected = assert.rejects(pending, error => error.code === 'cancelled');
  await until(() => f.encoders.length === 2);
  await f.driver.stop(); f.encoders.forEach(complete => complete()); await rejected;
  assert.equal(f.track.readyState, 'ended'); assert.equal(f.calls.disposed, 1);
});

test('ended camera track fails closed and forbids capture immediately', async () => {
  const f = fixture({ facing:'environment' });
  await f.driver.start({ config, canvas:f.target, styleId:'bob', facing:'environment' });
  assert.equal(f.target.style.transform, '');
  f.track.readyState = 'ended'; f.track.dispatchEvent(new Event('ended'));
  assert.equal(f.driver.getState().status, 'error');
  assert.equal(f.driver.getState().errorCode, 'camera_ended');
  await assert.rejects(f.driver.capture(), error => error.code === 'capture_unavailable');
  assert.equal(f.frames.size, 0);
});

test('dispose also awaits renderer teardown when stop was already requested', async () => {
  const disposal = deferred(), f = fixture({ disposePromise:disposal.promise });
  await f.driver.start({ config, canvas:f.target, styleId:'bob' });
  const stopping = f.driver.stop();
  let disposed = false;
  const disposing = f.driver.dispose().then(() => { disposed = true; });
  await Promise.resolve(); await Promise.resolve();
  assert.equal(disposed, false);
  disposal.resolve(); await Promise.all([stopping, disposing]);
  assert.equal(disposed, true); assert.equal(f.calls.disposed, 1);
});

test('pagehide during a pending camera request cancels the session and the late stream', async () => {
  const savedWindow = globalThis.window;
  const targetWindow = new EventTarget();
  globalThis.window = targetWindow;
  try {
    const permission = deferred(), f = fixture({ mediaPromise:permission.promise });
    const pending = f.driver.start({ config, canvas:f.target, styleId:'bob' });
    const rejected = assert.rejects(pending, error => error.code === 'cancelled');
    await until(() => f.calls.media === 1);
    targetWindow.dispatchEvent(new Event('pagehide'));
    assert.equal(f.driver.getState().status, 'stopped');
    permission.resolve(f.stream); await rejected;
    assert.equal(f.track.readyState, 'ended'); assert.equal(f.calls.disposed, 0);
    assert.equal(f.calls.imported, 0); assert.equal(f.driver.getState().startupStage, null);
  } finally {
    if (savedWindow === undefined) delete globalThis.window; else globalThis.window = savedWindow;
  }
});

test('manual alignment redraws the same frozen frame and is used for subsequent capture', async () => {
  const f = fixture();
  await f.driver.start({ config, canvas:f.target, styleId:'bob' });
  const processed = f.calls.rendered.length;
  f.video.pixels = 'camera-frame-not-yet-processed';
  const updated = f.driver.setAlignment({ scale:1.23, lift:2.5 });
  assert.equal(updated.alignmentScale, 1.23); assert.equal(updated.alignmentLift, 2.5);
  assert.equal(f.calls.rendered.length, processed, 'manual placement redraw does not infer another frame');
  assert.equal(f.target.pixels, 'camera-frame-A+overlay:camera-frame-A');
  assert.deepEqual(f.calls.redrawn.at(-1), { showHair:true, removeHair:true, sideBack:false, occlusion:true, scale:1.23, lift:2.5 });
  assert.equal(f.states.at(-1).alignmentScale, 1.23);
  f.driver.setShowHair(false);
  assert.equal(f.calls.redrawn.at(-1).scale, 1.23); assert.equal(f.calls.redrawn.at(-1).lift, 2.5);
  f.driver.setShowHair(true);
  await f.driver.capture();
  assert.equal(f.calls.rendered.at(-1).params.scale, 1.23);
  assert.equal(f.calls.rendered.at(-1).params.lift, 2.5);
  assert.equal(f.track.readyState, 'ended');
});

test('invalid alignment is atomic, never redraws, and does not stop the camera', async () => {
  const f = fixture();
  await f.driver.start({ config, canvas:f.target, styleId:'bob' });
  const before = f.driver.getState();
  for (const value of [null, [], {}, { extra:1 }, { scale:'1.1' }, { scale:NaN }, { lift:Infinity },
    { scale:.649 }, { scale:1.451 }, { lift:-3.1 }, { lift:5.1 },
    { scale:1.2, lift:NaN }, { scale:undefined }, { lift:null }]) {
    assert.throws(() => f.driver.setAlignment(value), error => error.code === 'alignment_invalid');
    assert.deepEqual(f.driver.getState(), before);
  }
  assert.equal(f.calls.redrawn.length, 0);
  assert.equal(f.calls.disposed, 0); assert.equal(f.calls.stopped, 0);
  assert.equal(f.track.readyState, 'live');
  await f.driver.stop();
});

test('alignment boundaries and partial updates work without a face while capture stays blocked', async () => {
  const f = fixture();
  f.setStats({ faces:0, state:'no_face', rendered:false });
  await f.driver.start({ config, canvas:f.target, styleId:'bob' });
  f.driver.setAlignment({ scale:.65, lift:-3 });
  assert.equal(f.driver.getState().alignmentScale, .65); assert.equal(f.driver.getState().alignmentLift, -3);
  f.driver.setAlignment({ scale:1.45 });
  assert.equal(f.driver.getState().alignmentScale, 1.45); assert.equal(f.driver.getState().alignmentLift, -3);
  f.driver.setAlignment({ lift:5 });
  assert.equal(f.driver.getState().alignmentLift, 5);
  assert.equal(f.driver.getState().status, 'playing');
  assert.equal(f.driver.getState().activeLens, false);
  await assert.rejects(f.driver.capture(), error => error.code === 'capture_unavailable');
  await f.driver.stop();
});

test('alignment is blocked during capture and each new start restores owned defaults', async () => {
  const f = fixture({ delayEncoding:true });
  await f.driver.start({ config:{ ...config, alignment:{ scale:.8, lift:-2 } }, canvas:f.target, styleId:'bob' });
  assert.equal(f.calls.rendered[0].params.scale, 1.08, 'server style configuration cannot override the owned placement defaults');
  f.driver.setAlignment({ scale:1.2, lift:3 });
  const capturing = f.driver.capture();
  await until(() => f.encoders.length === 2);
  assert.throws(() => f.driver.setAlignment({ scale:1, lift:0 }), error => error.code === 'busy');
  assert.equal(f.driver.getState().alignmentScale, 1.2);
  f.encoders.splice(0).forEach(complete => complete());
  await capturing;
  // Simulate a fresh live track returned on the next permission request.
  f.track.readyState = 'live';
  await f.driver.start({ config, canvas:f.target, styleId:'bob' });
  assert.equal(f.driver.getState().alignmentScale, 1.08); assert.equal(f.driver.getState().alignmentLift, 1.4);
  await f.driver.dispose();
});

test('all six profiles initialize and capture their exact catalog style identity', async () => {
  for (const {styleId} of config.styles) {
    const f = fixture();
    await f.driver.start({config, canvas:f.target, styleId});
    assert.deepEqual(f.calls.initialStyles, [styleId]);
    assert.equal(f.driver.getState().styleId, styleId);
    const result = await f.driver.capture();
    assert.equal(result.styleId, styleId);
    assert.equal(result.provider, 'lookbom-web-ar');
    assert.equal(f.calls.stopped, 1);
  }
});

test('switching all six profiles redraws the same frame without a new camera request or inference', async () => {
  const f = fixture();
  await f.driver.start({config, canvas:f.target, styleId:'layered'});
  const processed = f.calls.rendered.length;
  f.video.pixels = 'unprocessed-frame';
  for (const {styleId} of config.styles) {
    const state = await f.driver.applyStyle(styleId);
    assert.equal(state.styleId, styleId);
    assert.equal(f.target.pixels, 'camera-frame-A+overlay:camera-frame-A');
    assert.equal(f.calls.rendered.length, processed);
  }
  assert.deepEqual(f.calls.styles, config.styles.map(entry => entry.styleId));
  assert.equal(f.calls.media, 1); assert.equal(f.calls.created, 1);
  assert.equal((await f.driver.capture()).styleId, 'color');
});

test('invalid or duplicated profiles and external asset fields never initialize the renderer', async () => {
  for (const styles of [
    [{styleId:'bob',profileId:'wave'}], [{styleId:'bob',profileId:'unknown'}],
    [{styleId:'bob',profileId:'bob',modelUrl:'https://untrusted.invalid/model.obj'}],
    [{styleId:'bob',profileId:'bob'}, {styleId:'bob',profileId:'bob'}],
  ]) {
    const f = fixture();
    await assert.rejects(f.driver.start({config:{...config,styles},canvas:f.target,styleId:'bob'}), error => error.code === 'setup_required');
    assert.equal(f.calls.imported, 0); assert.equal(f.calls.media, 0);
  }
  const f = fixture();
  await f.driver.start({config,canvas:f.target,styleId:'wave'});
  await assert.rejects(f.driver.applyStyle('unknown'), error => error.code === 'style_unavailable');
  assert.equal(f.driver.getState().styleId, 'wave'); assert.equal(f.calls.styles.length, 0);
  await f.driver.stop();
});

test('style and cleanup changes cannot race an asynchronous capture', async () => {
  const f = fixture({delayEncoding:true});
  await f.driver.start({config,canvas:f.target,styleId:'softbob'});
  const pending = f.driver.capture();
  await until(() => f.encoders.length === 2);
  await assert.rejects(f.driver.applyStyle('color'), error => error.code === 'capture_unavailable');
  assert.throws(() => f.driver.setHairCleanup(true), error => error.code === 'busy');
  assert.throws(() => f.driver.setSideBack(true), error => error.code === 'busy');
  f.encoders.splice(0).forEach(complete => complete());
  const payload = await pending;
  assert.equal(payload.styleId, 'softbob'); assert.equal(f.calls.styles.length, 0);
});

test('hair cleanup redraw and capture use a same-frame processed base while saved source stays untouched', async () => {
  const f = fixture({cleanupBase:true});
  f.setStats({faces:1,state:'tracked',rendered:true,hairCleanupStatus:'ready',hairCleanupApplied:true,mask:'private pixels'});
  await f.driver.start({config,canvas:f.target,styleId:'parting'});
  assert.equal(f.driver.getState().removeHair, true);
  assert.equal(f.driver.getState().hairCleanupStatus, 'ready');
  f.video.pixels = 'next-not-yet-processed';
  f.driver.setHairCleanup(true);
  assert.equal(f.target.pixels, 'cleaned:camera-frame-A+overlay:camera-frame-A');
  assert.equal(f.calls.rendered.length, 1);
  assert.equal(f.driver.getState().hairCleanupStatus, 'ready');
  assert.equal(f.driver.getState().hairCleanupApplied, true);
  assert.equal('mask' in f.driver.getState(), false);
  f.driver.setShowHair(false);
  assert.equal(f.target.pixels, 'camera-frame-A+overlay:camera-frame-A', 'original comparison never uses the cleanup canvas');
  f.driver.setShowHair(true);
  const payload = await f.driver.capture();
  const original = JSON.parse(await payload.sourceFile.text());
  const result = JSON.parse(await payload.resultFile.text());
  assert.equal(original.pixels, 'next-not-yet-processed');
  assert.equal(result.pixels, 'cleaned:next-not-yet-processed+overlay:next-not-yet-processed');
  assert.equal(f.calls.rendered.at(-1).params.removeHair, true);
  assert.equal(f.driver.getState().hairCleanupStatus, 'off');
});

test('cleanup status is categorical and unavailable or malformed processed bases fall back to the current source', async () => {
  for (const wrongCleanupDimensions of [false, true]) {
    const f = fixture({cleanupBase:wrongCleanupDimensions,wrongCleanupDimensions});
    await f.driver.start({config,canvas:f.target,styleId:'color'});
    f.setStats({faces:1,state:'tracked',rendered:true,hairCleanupStatus:'unknown-private-detail',hairCleanupApplied:false});
    f.driver.setHairCleanup(true);
    assert.equal(f.driver.getState().hairCleanupStatus, 'unavailable');
    assert.equal(f.driver.getState().hairCleanupApplied, false);
    assert.equal(f.target.pixels, 'camera-frame-A+overlay:camera-frame-A');
    f.setStats({faces:1,state:'tracked',rendered:true,hairCleanupStatus:'partial',hairCleanupApplied:true});
    f.frame();
    assert.equal(f.driver.getState().hairCleanupStatus, 'partial');
    f.driver.setHairCleanup(false);
    assert.equal(f.driver.getState().hairCleanupStatus, 'off');
    assert.equal(f.driver.getState().hairCleanupApplied, false);
    await f.driver.stop();
  }
});

test('side/back volume is opt-in, categorical and resets after stop and a new camera start',async()=>{
  const f=fixture();
  assert.equal(f.driver.getState().sideBack,false);assert.equal(f.driver.getState().hybridSideBackStatus,'off');
  assert.throws(()=>f.driver.setSideBack(true),error=>error.code==='busy');
  f.setStats({faces:1,state:'tracked',rendered:true,hybridSideBackStatus:'active',hybridSideBackApplied:true,hybridYaw:45,sideBackVertices:[1,2,3]});
  await f.driver.start({config,canvas:f.target,styleId:'bob'});
  assert.equal(f.calls.rendered[0].params.sideBack,false);assert.equal(f.driver.getState().hybridSideBackStatus,'off');assert.equal(f.driver.getState().hybridSideBackApplied,false);
  const processed=f.calls.rendered.length;
  f.setStats({faces:1,state:'tracked',rendered:true,hybridSideBackStatus:'ready',hybridSideBackApplied:false});
  f.driver.setSideBack(true);assert.equal(f.calls.redrawn.at(-1).sideBack,true);assert.equal(f.calls.rendered.length,processed);
  assert.equal(f.driver.getState().sideBack,true);assert.equal(f.driver.getState().hybridSideBackStatus,'ready');
  f.setStats({faces:1,state:'tracked',rendered:true,hybridSideBackStatus:'active',hybridSideBackApplied:true,hybridYaw:45,sideBackVertices:[1,2,3]});f.frame();
  assert.equal(f.driver.getState().hybridSideBackStatus,'active');assert.equal(f.driver.getState().hybridSideBackApplied,true);
  assert.ok(f.states.every(s=>!('hybridYaw' in s)&&!('sideBackVertices' in s)&&!('poseMatrix' in s)));
  await f.driver.stop();assert.equal(f.driver.getState().sideBack,false);assert.equal(f.driver.getState().hybridSideBackStatus,'off');assert.equal(f.driver.getState().hybridSideBackApplied,false);
  f.track.readyState='live';await f.driver.start({config,canvas:f.target,styleId:'wave',facing:'environment'});
  assert.equal(f.calls.rendered.at(-1).params.sideBack,false);assert.equal(f.driver.getState().sideBack,false);await f.driver.dispose();
});

test('side/back setting survives alignment, original comparison, cleanup, style, live frames and exact capture',async()=>{
  const f=fixture();f.setStats({faces:1,state:'tracked',rendered:true,hybridSideBackStatus:'active',hybridSideBackApplied:true});
  await f.driver.start({config,canvas:f.target,styleId:'layered'});f.driver.setSideBack(true);
  f.driver.setAlignment({scale:1.2,lift:2});assert.equal(f.calls.redrawn.at(-1).sideBack,true);
  f.driver.setShowHair(false);assert.equal(f.calls.redrawn.at(-1).sideBack,true);assert.equal(f.driver.getState().sideBack,true);
  assert.equal(f.driver.getState().hybridSideBackStatus,'off');assert.equal(f.driver.getState().hybridSideBackApplied,false);
  f.driver.setShowHair(true);assert.equal(f.calls.redrawn.at(-1).sideBack,true);assert.equal(f.driver.getState().hybridSideBackApplied,true);
  f.driver.setHairCleanup(false);assert.equal(f.calls.redrawn.at(-1).sideBack,true);
  await f.driver.applyStyle('color');assert.equal(f.calls.redrawn.at(-1).sideBack,true);
  f.video.pixels='same-frozen-hybrid-frame';f.frame();assert.equal(f.calls.rendered.at(-1).params.sideBack,true);
  const payload=await f.driver.capture();assert.equal(f.calls.rendered.at(-1).params.sideBack,true);assert.equal(f.calls.rendered.at(-1).params.smoothPose,false);
  assert.equal(JSON.parse(await payload.sourceFile.text()).pixels,'same-frozen-hybrid-frame');
  assert.equal(JSON.parse(await payload.resultFile.text()).pixels,'same-frozen-hybrid-frame+overlay:same-frozen-hybrid-frame');
  assert.equal(payload.styleId,'color');assert.equal(f.driver.getState().sideBack,false);assert.equal(f.driver.getState().hybridSideBackStatus,'off');
});

test('invalid side/back settings and unknown diagnostics cannot mutate the setting or expose raw engine data',async()=>{
  const f=fixture();await f.driver.start({config,canvas:f.target,styleId:'softbob'});
  const redrawn=f.calls.redrawn.length;
  for(const value of [1,0,'true',null,{},undefined])assert.throws(()=>f.driver.setSideBack(value),error=>error.code==='alignment_invalid');
  assert.equal(f.calls.redrawn.length,redrawn);assert.equal(f.driver.getState().sideBack,false);
  f.setStats({faces:1,state:'tracked',rendered:true,hybridSideBackStatus:'private-model-state',hybridSideBackApplied:true,sideBackMatrix:[1,2,3]});
  f.driver.setSideBack(true);assert.equal(f.driver.getState().hybridSideBackStatus,'unavailable');assert.equal(f.driver.getState().hybridSideBackApplied,false);
  for(const state of ['no_face','fit_rejected']){
    f.setStats({faces:state==='no_face'?0:1,state,rendered:false,hybridSideBackStatus:'active',hybridSideBackApplied:true});f.frame();
    assert.equal(f.driver.getState().hybridSideBackStatus,'ready');assert.equal(f.driver.getState().hybridSideBackApplied,false);
  }
  f.driver.setSideBack(false);assert.equal(f.calls.redrawn.at(-1).sideBack,false);assert.equal(f.driver.getState().hybridSideBackStatus,'off');
  assert.ok(f.states.every(s=>!('sideBackMatrix' in s)));await f.driver.dispose();
});

test('a side/back redraw failure releases camera resources and clears its state',async()=>{
  const f=fixture();await f.driver.start({config,canvas:f.target,styleId:'parting'});
  f.engine.redraw=()=>{throw Error('private renderer failure');};
  assert.throws(()=>f.driver.setSideBack(true),error=>error.code==='camera_frame');
  assert.equal(f.driver.getState().status,'error');assert.equal(f.driver.getState().sideBack,false);
  assert.equal(f.driver.getState().hybridSideBackStatus,'off');assert.equal(f.driver.getState().hybridSideBackApplied,false);
  assert.equal(f.track.readyState,'ended');assert.equal(f.frames.size,0);await f.driver.dispose();
});
