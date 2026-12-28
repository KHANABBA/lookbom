import test from 'node:test';
import assert from 'node:assert/strict';
import { createBrowserARDriver } from '../web/browser-ar.js';

const config = {
  provider:'lookbom-web-ar', ready:true,
  styles:[{ styleId:'bob', modelUrl:'/assets/hair/lookbom_bob.obj', materialUrl:'/assets/hair/lookbom_bob.mtl' }],
};
function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
async function until(check) { for (let i = 0; i < 50; i++) { if (check()) return; await Promise.resolve(); } assert.fail('Asynchronous stage was not reached'); }

function fixture(options = {}) {
  const calls = { imported:0, created:0, media:0, stopped:0, disposed:0, rendered:[], redrawn:[], draw:[], constraints:[], encoded:[], signals:[] };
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
    kind = 'video'; videoWidth = options.width || 1600; videoHeight = options.height || 900; readyState = 2;
    pixels = 'camera-frame-A';
    async play() {}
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
  const module = { async createBrowserHairEngine({ canvas, signal, modelUrl, materialUrl }) {
    calls.created++; calls.signals.push(signal);
    assert.equal(modelUrl, config.styles[0].modelUrl); assert.equal(materialUrl, config.styles[0].materialUrl);
    let lastTimestamp = -Infinity;
    const concrete = {
      canvas,
      async setMode(mode) { assert.equal(mode, 'VIDEO'); },
      process(source, params) {
        assert.equal(source.kind, 'canvas', 'tracking sees a frozen full-frame snapshot');
        assert.equal(params.occlusion, true);
        assert.ok(params.timestamp > lastTimestamp);
        lastTimestamp = params.timestamp;
        canvas.width = params.width; canvas.height = params.height;
        canvas.pixels = 'overlay:' + source.pixels;
        calls.rendered.push({ source, pixels:source.pixels, params }); order.push('engine-process');
        return { ...stats, rawLandmarks:'never expose this', poseMatrix:[1, 2, 3] };
      },
      redraw(params) { calls.redrawn.push(params); return { ...stats }; },
      dispose() { calls.disposed++; order.push('engine-dispose'); return options.disposePromise; },
    };
    engine = concrete;
    return options.enginePromise || concrete;
  } };
  const driver = createBrowserARDriver({
    async importEngine() { calls.imported++; return module; },
    async getUserMedia(constraints) { calls.media++; calls.constraints.push(constraints); return options.mediaPromise || stream; },
    createVideo:() => video, createCanvas,
    requestFrame(callback) { const id = ++frameId; frames.set(id, callback); return id; },
    cancelFrame(id) { frames.delete(id); }, now:() => clock, intervalMs:0,
    onState:value => states.push(value),
  });
  return {
    driver, calls, target, video, track, stream, states, order, frames, canvases, encoders,
    setStats(value) { stats = value; }, get engine() { return engine; },
    frame() { clock += 60; const pending = [...frames.entries()]; frames.clear(); for (const [, callback] of pending) callback(clock); },
  };
}

test('driver construction and unsupported styles request no model or camera', async () => {
  const f = fixture();
  assert.equal(f.calls.imported, 0); assert.equal(f.calls.media, 0);
  await assert.rejects(f.driver.start({ config, canvas:f.target, styleId:'wave' }), error => error.code === 'style_unavailable');
  assert.equal(f.calls.imported, 0); assert.equal(f.calls.media, 0);
  await assert.rejects(f.driver.start({ config:{ ...config, styles:[{ ...config.styles[0], modelUrl:'https://invalid.example/lookbom_bob.obj' }] }, canvas:f.target, styleId:'bob' }), error => error.code === 'setup_required');
  assert.equal(f.calls.media, 0);
});

test('explicit start requests video only and displays a whole-frame composite with CSS-only mirroring', async () => {
  const f = fixture();
  await f.driver.start({ config, canvas:f.target, styleId:'bob' });
  assert.equal(f.calls.media, 1); assert.equal(f.calls.constraints[0].audio, false);
  assert.equal(f.calls.constraints[0].video.facingMode.ideal, 'user');
  assert.deepEqual([f.target.width, f.target.height], [1600, 900]);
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
  await assert.rejects(f.driver.applyStyle('layered'), error => error.code === 'style_unavailable');
  assert.equal(f.driver.getState().styleId, 'bob');
  await f.driver.stop();
});

test('late camera permission response after stop releases every returned track', async () => {
  const permission = deferred(), f = fixture({ mediaPromise:permission.promise });
  const pending = f.driver.start({ config, canvas:f.target, styleId:'bob' });
  const rejected = assert.rejects(pending, error => error.code === 'cancelled');
  await until(() => f.calls.media === 1);
  await f.driver.stop(); permission.resolve(f.stream); await rejected;
  assert.equal(f.track.readyState, 'ended'); assert.equal(f.calls.disposed, 1);
  assert.equal(f.calls.rendered.length, 0); assert.equal(f.driver.getState().status, 'stopped');
});

test('late engine creation after stop is disposed without requesting camera permission', async () => {
  const created = deferred(), f = fixture({ enginePromise:created.promise });
  const pending = f.driver.start({ config, canvas:f.target, styleId:'bob' });
  const rejected = assert.rejects(pending, error => error.code === 'cancelled');
  await until(() => f.calls.created === 1);
  await f.driver.stop(); created.resolve(f.engine); await rejected;
  assert.equal(f.calls.media, 0); assert.equal(f.calls.disposed, 1);
  assert.equal(f.calls.signals[0].aborted, true);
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
    assert.equal(f.track.readyState, 'ended'); assert.equal(f.calls.disposed, 1);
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
  assert.deepEqual(f.calls.redrawn.at(-1), { showHair:true, occlusion:true, scale:1.23, lift:2.5 });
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
  await f.driver.start({ config:{ ...config, styles:[{ ...config.styles[0], alignment:{ scale:.8, lift:-2 } }] }, canvas:f.target, styleId:'bob' });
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
